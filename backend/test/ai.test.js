import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createAiService } from '../src/services/ai/aiService.js';
import { createDeepseekProvider } from '../src/services/ai/deepseekProvider.js';
import { createGeminiProvider } from '../src/services/ai/geminiProvider.js';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-placeholder-key';

const { createApp } = await import('../src/app.js');
const FIXED_NOW = new Date('2026-08-09T06:30:00.000Z');

function extraction(overrides = {}) {
  return {
    sport: 'football',
    venueName: 'Pulse Arena',
    locationLabel: 'Koramangala',
    startsAt: '2026-08-10T19:00:00+05:30',
    availableSpots: 2,
    maxNotificationDistanceKm: 5,
    missingFields: [],
    ...overrides,
  };
}

function serviceWithOutput(output, overrides = {}) {
  return createAiService({
    config: {
      provider: 'gemini',
      geminiApiKey: 'test-key',
      geminiModel: 'test-model',
      timeoutMs: 20_000,
      ...overrides.config,
    },
    sportService: {
      async listActiveSports() {
        return [{ slug: 'football' }, { slug: 'badminton' }];
      },
    },
    now: () => FIXED_NOW,
    providerFactories: {
      gemini: () => ({ async extract() { return output; } }),
    },
  });
}

describe('PlayNear Part H AI extraction', () => {
  test('rejects empty and overlong descriptions before invoking AI', async () => {
    let calls = 0;
    const app = createApp({
      services: {
        aiService: { async extractGameDetails() { calls += 1; } },
      },
    });

    await request(app).post('/api/ai/parse-game').send({ text: '   ' }).expect(422);
    await request(app).post('/api/ai/parse-game').send({ text: 'x'.repeat(751) }).expect(422);
    assert.equal(calls, 0);
  });

  test('returns the stable parse endpoint contract', async () => {
    const expected = extraction();
    const app = createApp({
      services: {
        aiService: { async extractGameDetails(text) {
          assert.equal(text, 'Need two football players tomorrow');
          return expected;
        } },
      },
    });

    const response = await request(app)
      .post('/api/ai/parse-game')
      .send({ text: 'Need two football players tomorrow' })
      .expect(200);
    assert.deepEqual(response.body.data, expected);
  });

  test('rejects malformed provider JSON and schema-invalid output', async () => {
    await assert.rejects(
      serviceWithOutput('not-json').extractGameDetails('A game'),
      (error) => error.code === 'AI_INVALID_RESPONSE' && error.status === 502,
    );
    await assert.rejects(
      serviceWithOutput(JSON.stringify({ sport: 'football' })).extractGameDetails('A game'),
      (error) => error.code === 'AI_INVALID_RESPONSE' && error.status === 502,
    );
  });

  test('preserves missing fields without inventing defaults', async () => {
    const result = await serviceWithOutput(JSON.stringify(extraction({
      venueName: null,
      locationLabel: null,
      maxNotificationDistanceKm: null,
      missingFields: ['venueName', 'locationLabel', 'maxNotificationDistanceKm'],
    }))).extractGameDetails('Need two football players tomorrow at 7');

    assert.equal(result.venueName, null);
    assert.equal(result.locationLabel, null);
    assert.equal(result.maxNotificationDistanceKm, null);
    assert.deepEqual(result.missingFields, ['venueName', 'locationLabel', 'maxNotificationDistanceKm']);
  });

  test('nulls unsupported sports and past dates server-side', async () => {
    const result = await serviceWithOutput(JSON.stringify(extraction({
      sport: 'volleyball',
      startsAt: '2026-08-08T19:00:00+05:30',
    }))).extractGameDetails('Volleyball yesterday');

    assert.equal(result.sport, null);
    assert.equal(result.startsAt, null);
    assert.deepEqual(result.missingFields, ['sport', 'startsAt']);
  });

  test('returns one normalized contract for a valid provider result', async () => {
    const result = await serviceWithOutput(JSON.stringify(extraction({
      sport: ' FOOTBALL ',
      venueName: ' Pulse Arena ',
    }))).extractGameDetails('A game');

    assert.deepEqual(result, extraction());
    assert.equal('organizerPhoneShareConsent' in result, false);
    assert.equal('organizerId' in result, false);
  });

  test('supplies current India context and active sports to the anti-invention prompt', async () => {
    let providerInput;
    const service = createAiService({
      config: {
        provider: 'gemini',
        geminiApiKey: 'test-key',
        geminiModel: 'test-model',
        timeoutMs: 20_000,
      },
      sportService: {
        async listActiveSports() { return [{ slug: 'football' }, { slug: 'badminton' }]; },
      },
      now: () => FIXED_NOW,
      providerFactories: {
        gemini: () => ({ async extract(input) {
          providerInput = input;
          return JSON.stringify(extraction());
        } }),
      },
    });
    await service.extractGameDetails('Need five players within 3km');

    assert.match(providerInput.systemInstruction, /2026-08-09T12:00:00\+05:30/);
    assert.match(providerInput.systemInstruction, /football\nbadminton/);
    assert.match(providerInput.systemInstruction, /Do not invent venue names/);
    assert.match(providerInput.systemInstruction, /Do not confuse it with a kilometre value/);
    assert.equal(providerInput.systemInstruction.includes('test-key'), false);
  });

  test('keeps player count and distance separate and switches providers by config only', async () => {
    for (const providerName of ['gemini', 'deepseek']) {
      const providerResult = extraction({
        sport: null,
        venueName: null,
        locationLabel: null,
        startsAt: null,
        availableSpots: 5,
        maxNotificationDistanceKm: 3,
        missingFields: ['sport', 'venueName', 'locationLabel', 'startsAt'],
      });
      const calls = { gemini: 0, deepseek: 0 };
      const service = createAiService({
        config: {
          provider: providerName,
          geminiApiKey: 'gemini-key',
          geminiModel: 'gemini-model',
          deepseekApiKey: 'deepseek-key',
          deepseekModel: 'deepseek-model',
          timeoutMs: 20_000,
        },
        sportService: { async listActiveSports() { return [{ slug: 'football' }]; } },
        now: () => FIXED_NOW,
        providerFactories: {
          gemini: () => ({ async extract() { calls.gemini += 1; return JSON.stringify(providerResult); } }),
          deepseek: () => ({ async extract() { calls.deepseek += 1; return JSON.stringify(providerResult); } }),
        },
      });

      const result = await service.extractGameDetails('Need 5 players within 3km');
      assert.equal(result.availableSpots, 5);
      assert.equal(result.maxNotificationDistanceKm, 3);
      assert.equal(calls[providerName], 1);
      assert.equal(calls[providerName === 'gemini' ? 'deepseek' : 'gemini'], 0);
    }
  });

  test('returns a safe configuration error without exposing a secret', async () => {
    const service = createAiService({
      config: { provider: 'deepseek', deepseekApiKey: null, deepseekModel: 'model', timeoutMs: 20_000 },
      sportService: { async listActiveSports() { return []; } },
      providerFactories: {},
    });
    await assert.rejects(
      service.extractGameDetails('A game'),
      (error) => error.code === 'AI_NOT_CONFIGURED'
        && error.message === 'DEEPSEEK_API_KEY is required when LLM_PROVIDER=deepseek',
    );
  });

  test('Gemini adapter requests structured JSON through the official SDK', async () => {
    let requestPayload;
    const provider = createGeminiProvider({
      apiKey: 'not-used-by-mock',
      model: 'configured-gemini-model',
      timeoutMs: 20_000,
      client: { models: { async generateContent(payload) {
        requestPayload = payload;
        return { text: JSON.stringify(extraction()) };
      } } },
    });
    const output = await provider.extract({
      systemInstruction: 'Return JSON only.',
      userPrompt: 'Game description',
      jsonSchema: { type: 'object' },
    });

    assert.equal(JSON.parse(output).sport, 'football');
    assert.equal(requestPayload.model, 'configured-gemini-model');
    assert.equal(requestPayload.config.responseMimeType, 'application/json');
    assert.deepEqual(requestPayload.config.responseJsonSchema, { type: 'object' });
    assert.equal(requestPayload.config.httpOptions.timeout, 20_000);
  });

  test('DeepSeek adapter requests JSON mode without exposing its key in output', async () => {
    let requestUrl;
    let requestOptions;
    const provider = createDeepseekProvider({
      apiKey: 'deepseek-test-secret',
      model: 'configured-deepseek-model',
      timeoutMs: 20_000,
      async fetchImpl(url, options) {
        requestUrl = url;
        requestOptions = options;
        return {
          ok: true,
          async json() {
            return { choices: [{ message: { content: JSON.stringify(extraction()) } }] };
          },
        };
      },
    });
    const output = await provider.extract({
      systemInstruction: 'Return JSON only.',
      userPrompt: 'Game description',
    });
    const body = JSON.parse(requestOptions.body);

    assert.equal(requestUrl, 'https://api.deepseek.com/chat/completions');
    assert.equal(body.model, 'configured-deepseek-model');
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(JSON.stringify(output).includes('deepseek-test-secret'), false);
  });
});
