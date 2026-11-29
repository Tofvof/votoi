import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const optionalSecret = z.preprocess(
  (value) => value === '' ? undefined : value,
  z.string().min(1).optional(),
);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().regex(/^[1-9]\d*[smhd]$/).default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:3000'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  EMAIL_PROVIDER_API_KEY: optionalSecret,
  EMAIL_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional()),



});

export type AppConfig = Omit<z.infer<typeof schema>, 'COOKIE_SECURE'> & { COOKIE_SECURE: boolean };

export function getConfig(): AppConfig {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message).join('; ')}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.COOKIE_SECURE === 'false') {
    throw new Error('Invalid environment configuration: COOKIE_SECURE must be true in production');
  }
  if (parsed.data.NODE_ENV === 'production' && (/REPLACE|placeholder/i.test(parsed.data.JWT_ACCESS_SECRET) || new URL(parsed.data.FRONTEND_ORIGIN).protocol !== 'https:')) {
    throw new Error('Production requires a private signing secret and HTTPS frontend origin');
  }
  return {
    ...parsed.data,
    COOKIE_SECURE: parsed.data.COOKIE_SECURE === undefined
      ? parsed.data.NODE_ENV === 'production'
      : parsed.data.COOKIE_SECURE === 'true',
  };
}
