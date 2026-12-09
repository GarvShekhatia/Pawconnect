import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SERVER_PORT: z.coerce.number().int().positive().default(8080),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().default('pawconnect'),
  POSTGRES_USER: z.string().default('pawconnect'),
  POSTGRES_PASSWORD: z.string().default('pawconnect_local_dev_pw'),
  MINIO_ENDPOINT: z.string().default('http://localhost:9000'),
  MINIO_ROOT_USER: z.string().default('pawconnect_minio'),
  MINIO_ROOT_PASSWORD: z.string().default('pawconnect_minio_dev_pw'),
  MINIO_BUCKET: z.string().default('pawconnect-media'),
  MINIO_REGION: z.string().default('us-east-1'),
  MAIL_HOST: z.string().default('localhost'),
  MAIL_PORT: z.coerce.number().int().positive().default(1025),
  MAIL_FROM: z.string().default('no-reply@pawconnect.local'),
  JWT_SECRET: z.string().min(32).default('pawconnect_local_dev_jwt_secret_key_that_is_over_64_characters_long_123456'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(7),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_FULL_NAME: z.string().default('PawConnect Admin'),
  AI_SERVICE_URL: z.string().default('http://localhost:8001'),
  AI_SERVICE_API_KEY: z.string().default('pawconnect_local_internal_ai_token'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(2500),
});

const parsed = envSchema.parse(process.env);

export const env = {
  nodeEnv: parsed.NODE_ENV,
  serverPort: parsed.SERVER_PORT,
  corsAllowedOrigins: parsed.CORS_ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  frontendUrl: parsed.FRONTEND_URL.replace(/\/+$/, ''),
  db: {
    host: parsed.POSTGRES_HOST,
    port: parsed.POSTGRES_PORT,
    database: parsed.POSTGRES_DB,
    user: parsed.POSTGRES_USER,
    password: parsed.POSTGRES_PASSWORD,
  },
  storage: {
    endpoint: parsed.MINIO_ENDPOINT,
    accessKey: parsed.MINIO_ROOT_USER,
    secretKey: parsed.MINIO_ROOT_PASSWORD,
    bucket: parsed.MINIO_BUCKET,
    region: parsed.MINIO_REGION,
  },
  mail: {
    host: parsed.MAIL_HOST,
    port: parsed.MAIL_PORT,
    from: parsed.MAIL_FROM,
  },
  jwt: {
    secret: parsed.JWT_SECRET,
    expiresIn: parsed.JWT_EXPIRES_IN,
    refreshExpiresInDays: parsed.REFRESH_EXPIRES_IN_DAYS,
  },
  admin: {
    email: parsed.ADMIN_EMAIL || null,
    password: parsed.ADMIN_PASSWORD || null,
    fullName: parsed.ADMIN_FULL_NAME,
  },
  ai: {
    baseUrl: parsed.AI_SERVICE_URL.replace(/\/+$/, ''),
    apiKey: parsed.AI_SERVICE_API_KEY,
    timeoutMs: parsed.AI_TIMEOUT_MS,
  },
};
