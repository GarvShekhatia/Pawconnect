import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function resolvePostgresSsl(connectionString, sslFlag) {
  if (sslFlag === 'false' || sslFlag === 'disable') return false;
  if (sslFlag === 'true' || sslFlag === 'require') {
    return { rejectUnauthorized: false };
  }
  if (
    connectionString &&
    (/sslmode=require/i.test(connectionString) ||
      /\.(?:render\.com|neon\.tech|supabase\.co)(?:[:/]|$)/i.test(connectionString))
  ) {
    return { rejectUnauthorized: false };
  }
  return false;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().optional(),
  SERVER_PORT: z.coerce.number().int().positive().default(8080),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().trim().optional(),
  POSTGRES_SSL: z.enum(['true', 'false', 'require', 'disable']).optional(),
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().default('pawconnect'),
  POSTGRES_USER: z.string().default('pawconnect'),
  POSTGRES_PASSWORD: z.string().default('pawconnect_local_dev_pw'),
  STORAGE_PROVIDER: z.enum(['minio', 'cloudinary']).optional(),
  MINIO_ENDPOINT: z.string().default('http://localhost:9000'),
  MINIO_ROOT_USER: z.string().default('pawconnect_minio'),
  MINIO_ROOT_PASSWORD: z.string().default('pawconnect_minio_dev_pw'),
  MINIO_BUCKET: z.string().default('pawconnect-media'),
  MINIO_REGION: z.string().default('us-east-1'),
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
  CLOUDINARY_FOLDER: z.string().trim().default('pawconnect'),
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

const storageProvider =
  parsed.STORAGE_PROVIDER ||
  (parsed.CLOUDINARY_CLOUD_NAME && parsed.CLOUDINARY_API_KEY && parsed.CLOUDINARY_API_SECRET
    ? 'cloudinary'
    : 'minio');

if (
  storageProvider === 'cloudinary' &&
  (!parsed.CLOUDINARY_CLOUD_NAME || !parsed.CLOUDINARY_API_KEY || !parsed.CLOUDINARY_API_SECRET)
) {
  throw new Error(
    'STORAGE_PROVIDER=cloudinary requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET'
  );
}

export const env = {
  nodeEnv: parsed.NODE_ENV,
  serverPort: parsed.PORT || parsed.SERVER_PORT,
  corsAllowedOrigins: parsed.CORS_ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  frontendUrl: parsed.FRONTEND_URL.replace(/\/+$/, ''),
  db: {
    connectionString: parsed.DATABASE_URL || null,
    host: parsed.POSTGRES_HOST,
    port: parsed.POSTGRES_PORT,
    database: parsed.POSTGRES_DB,
    user: parsed.POSTGRES_USER,
    password: parsed.POSTGRES_PASSWORD,
    ssl: resolvePostgresSsl(parsed.DATABASE_URL, parsed.POSTGRES_SSL),
  },
  storage: {
    provider: storageProvider,
    endpoint: parsed.MINIO_ENDPOINT,
    accessKey: parsed.MINIO_ROOT_USER,
    secretKey: parsed.MINIO_ROOT_PASSWORD,
    bucket: parsed.MINIO_BUCKET,
    region: parsed.MINIO_REGION,
    cloudinary: {
      cloudName: parsed.CLOUDINARY_CLOUD_NAME || null,
      apiKey: parsed.CLOUDINARY_API_KEY || null,
      apiSecret: parsed.CLOUDINARY_API_SECRET || null,
      folderPrefix: parsed.CLOUDINARY_FOLDER,
    },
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
