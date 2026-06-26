import dotenv from 'dotenv';

dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: parseInt(process.env.PORT ?? '4000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongoUri: required('MONGODB_URI', 'mongodb://127.0.0.1:27017/bito?replicaSet=rs0'),
  jwtSecret: required('JWT_SECRET', 'super-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  paymentWebhookSecret: required('PAYMENT_WEBHOOK_SECRET', 'whsec_change_me'),
  reportCacheTtlMs: parseInt(process.env.REPORT_CACHE_TTL_MS ?? '60000', 10),
  seedOnStart: (process.env.SEED_ON_START ?? 'false').toLowerCase() === 'true',
} as const;

export const isProd = env.nodeEnv === 'production';
