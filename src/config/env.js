'use strict';

const path = require('path');
const { z } = require('zod');

require('dotenv').config({
  path: process.env.DOTENV_PATH || path.resolve(__dirname, '../../.env'),
  quiet: true,
});

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z.string().default('*'),

  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('sl_travel'),
  DB_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),

  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_FALLBACK_MODEL: z.string().optional().default('gemini-3.1-flash-lite'),
  GEMINI_API_BASE: z.string().url().default('https://generativelanguage.googleapis.com/v1beta'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  AI_RATE_LIMIT_PER_15_MIN: z.coerce.number().int().positive().default(10),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_AVATAR_FOLDER: z.string().default('sl-travel/avatars'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  MAIL_FROM: z.string().optional().default(''),

  AVATAR_MAX_MB: z.coerce.number().positive().max(20).default(5),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const env = parsed.data;

if (env.NODE_ENV === 'production' && env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

module.exports = Object.freeze({
  nodeEnv: env.NODE_ENV,
  isTest: env.NODE_ENV === 'test',
  isProduction: env.NODE_ENV === 'production',
  port: env.PORT,
  corsOrigins: env.CORS_ORIGINS === '*' ? '*' : env.CORS_ORIGINS.split(',').map((s) => s.trim()),
  db: {
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectionLimit: env.DB_CONNECTION_LIMIT,
  },
  auth: {
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    saltRounds: env.BCRYPT_SALT_ROUNDS,
  },
  ai: {
    apiKey: env.GEMINI_API_KEY.trim(),
    model: env.GEMINI_MODEL,
    fallbackModel: env.GEMINI_FALLBACK_MODEL || null,
    apiBase: env.GEMINI_API_BASE,
    timeoutMs: env.AI_TIMEOUT_MS,
    rateLimitPer15Min: env.AI_RATE_LIMIT_PER_15_MIN,
  },
  mail: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    user: env.SMTP_USER.trim(),
    password: env.SMTP_PASSWORD.trim(),
    from: env.MAIL_FROM.trim() || env.SMTP_USER.trim(),
    isConfigured: Boolean(env.SMTP_USER.trim() && env.SMTP_PASSWORD.trim()),
  },
  cloudinary: {
      cloudName: env.CLOUDINARY_CLOUD_NAME.trim(),
      apiKey: env.CLOUDINARY_API_KEY.trim(),
      apiSecret: env.CLOUDINARY_API_SECRET.trim(),
      avatarFolder: env.CLOUDINARY_AVATAR_FOLDER.trim().replace(/^\/+|\/+$/g, ''),
      maxAvatarBytes: Math.round(env.AVATAR_MAX_MB * 1024 * 1024),
      isConfigured: Boolean(
        env.CLOUDINARY_CLOUD_NAME.trim() && env.CLOUDINARY_API_KEY.trim() && env.CLOUDINARY_API_SECRET.trim(),
      ),
  },
});
