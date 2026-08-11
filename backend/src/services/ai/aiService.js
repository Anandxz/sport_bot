import { ApiError } from '../../utils/ApiError.js';
import { createDeepseekProvider } from './deepseekProvider.js';
import { createGeminiProvider } from './geminiProvider.js';
import { buildGameExtractionPrompt } from './gameExtractionPrompt.js';
import {
  GAME_EXTRACTION_FIELDS,
  gameExtractionJsonSchema,
  gameExtractionSchema,
} from './gameExtractionSchema.js';

const providerConfiguration = {
  gemini: { key: 'geminiApiKey', model: 'geminiModel', keyName: 'GEMINI_API_KEY', modelName: 'GEMINI_MODEL' },
  deepseek: { key: 'deepseekApiKey', model: 'deepseekModel', keyName: 'DEEPSEEK_API_KEY', modelName: 'DEEPSEEK_MODEL' },
};

function configurationError(message) {
  return new ApiError(503, 'AI_NOT_CONFIGURED', message);
}

function resolveProvider(config, providerFactories) {
  if (!config.provider) {
    throw configurationError('Automatic game extraction is not configured.');
  }

  const required = providerConfiguration[config.provider];
  if (!required) {
    throw configurationError('The selected extraction provider is not supported.');
  }
  if (!config[required.key]) {
    throw configurationError(`${required.keyName} is required when LLM_PROVIDER=${config.provider}`);
  }
  if (!config[required.model]) {
    throw configurationError(`${required.modelName} is required when LLM_PROVIDER=${config.provider}`);
  }

  return providerFactories[config.provider]({
    apiKey: config[required.key],
    model: config[required.model],
    timeoutMs: config.timeoutMs,
  });
}

function normalizedNullableString(value) {
  if (value === null) return null;
  const normalized = value.trim();
  return normalized || null;
}

function normalizeExtraction(extraction, supportedSports, now) {
  const providerMissing = new Set(extraction.missingFields);
  const normalized = {
    sport: normalizedNullableString(extraction.sport)?.toLowerCase() ?? null,
    venueName: normalizedNullableString(extraction.venueName),
    locationLabel: normalizedNullableString(extraction.locationLabel),
    startsAt: normalizedNullableString(extraction.startsAt),
    availableSpots: extraction.availableSpots,
    maxNotificationDistanceKm: extraction.maxNotificationDistanceKm,
  };

  for (const field of providerMissing) normalized[field] = null;

  if (normalized.sport && !supportedSports.includes(normalized.sport)) {
    normalized.sport = null;
  }

  const hasExplicitOffset = normalized.startsAt
    && /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized.startsAt);
  const parsedStart = hasExplicitOffset ? Date.parse(normalized.startsAt) : Number.NaN;
  if (!Number.isFinite(parsedStart) || parsedStart <= now.getTime()) {
    normalized.startsAt = null;
  }

  return {
    ...normalized,
    missingFields: GAME_EXTRACTION_FIELDS.filter((field) => normalized[field] === null),
  };
}

export function createAiService({
  config,
  sportService,
  now = () => new Date(),
  providerFactories = {
    gemini: createGeminiProvider,
    deepseek: createDeepseekProvider,
  },
}) {
  return {
    async extractGameDetails(text) {
      const provider = resolveProvider(config, providerFactories);
      const activeSports = await sportService.listActiveSports();
      const supportedSports = activeSports.map((sport) => sport.slug.toLowerCase());
      const currentTime = now();
      const prompt = buildGameExtractionPrompt({ text, supportedSports, now: currentTime });
      const rawOutput = await provider.extract({
        ...prompt,
        jsonSchema: gameExtractionJsonSchema,
      });

      let parsedJson;
      try {
        parsedJson = JSON.parse(rawOutput);
      } catch {
        throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The extraction provider returned invalid structured data.');
      }

      const parsed = gameExtractionSchema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The extraction provider returned invalid structured data.');
      }

      return normalizeExtraction(parsed.data, supportedSports, currentTime);
    },
  };
}
