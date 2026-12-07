import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z
    .string()
    .default('postgresql://postgres:postgres@127.0.0.1:5432/tripora?schema=public'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  FRONTEND_URL: z.string().default('http://localhost:3000'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('tripora-dev-access-secret-key-min-32-chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('tripora-dev-refresh-secret-key-min-32-chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  RAZORPAY_KEY_ID: z.string().default('rzp_test_placeholder'),
  RAZORPAY_KEY_SECRET: z.string().default('razorpay_test_secret_placeholder'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('razorpay_webhook_secret_placeholder'),

  CLOUDINARY_CLOUD_NAME: z.string().default('demo'),
  CLOUDINARY_API_KEY: z.string().default('demo'),
  CLOUDINARY_API_SECRET: z.string().default('demo'),

  RESEND_API_KEY: z.string().default('re_placeholder'),
  EMAIL_FROM: z.string().default('Tripora <noreply@tripora.in>'),

  DEFAULT_COMMISSION_BPS: z.coerce.number().int().min(0).max(5000).default(1000),
  INTERNAL_VENDOR_COMMISSION_BPS: z.coerce.number().int().min(0).max(5000).default(0),
  HOLD_DURATION_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  HOLD_CLEANUP_INTERVAL_MS: z.coerce.number().int().min(5000).default(30000),
});

export const env = envSchema.parse(process.env);
