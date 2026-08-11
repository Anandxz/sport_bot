import 'dotenv/config';
import { z } from 'zod';

const optionalSecret = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalProvider = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const normalized = value.trim().toLowerCase();
    return normalized || undefined;
  },
  z.enum(['gemini', 'deepseek']).optional(),
);

const httpUrl = z.string().trim().min(1).url().refine(
  (value) => /^https?:\/\//i.test(value),
  { message: 'Must use an HTTP or HTTPS URL.' },
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_ORIGIN: httpUrl,
  SUPABASE_URL: httpUrl,
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  LLM_PROVIDER: optionalProvider,
  GEMINI_API_KEY: optionalSecret,
  GEMINI_MODEL: optionalSecret,
  DEEPSEEK_API_KEY: optionalSecret,
  DEEPSEEK_MODEL: optionalSecret,
});

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  const issue = parsedEnvironment.error.issues[0];
  const variableName = String(issue.path[0] ?? 'environment');
  const rawValue = process.env[variableName];

  if (rawValue === undefined || rawValue.trim() === '') {
    throw new Error(`Missing required environment variable: ${variableName}`);
  }

  if (variableName === 'SUPABASE_URL' && /^(postgres|postgresql):\/\//i.test(rawValue)) {
    throw new Error(
      'Invalid SUPABASE_URL: use the Project URL (https://<project-ref>.supabase.co), not the PostgreSQL connection string.',
    );
  }

  throw new Error(`Invalid environment variable: ${variableName}`);
}

export const env = Object.freeze({
  nodeEnv: parsedEnvironment.data.NODE_ENV,
  port: parsedEnvironment.data.PORT,
  frontendOrigin: parsedEnvironment.data.FRONTEND_ORIGIN,
  supabaseUrl: parsedEnvironment.data.SUPABASE_URL,
  supabaseServiceRoleKey: parsedEnvironment.data.SUPABASE_SERVICE_ROLE_KEY,
  ai: Object.freeze({
    provider: parsedEnvironment.data.LLM_PROVIDER ?? null,
    geminiApiKey: parsedEnvironment.data.GEMINI_API_KEY ?? null,
    geminiModel: parsedEnvironment.data.GEMINI_MODEL ?? null,
    deepseekApiKey: parsedEnvironment.data.DEEPSEEK_API_KEY ?? null,
    deepseekModel: parsedEnvironment.data.DEEPSEEK_MODEL ?? null,
    timeoutMs: 20_000,
  }),
});
