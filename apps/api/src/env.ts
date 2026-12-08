import { z } from 'zod';

const DEV_SESSION_SECRET = 'development-only-session-secret-32-chars!';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().min(1),
    SESSION_SECRET: z.string().min(32).optional(),
    ADMIN_USERNAME: z.string().min(1).optional(),
    ADMIN_PASSWORD: z.string().min(1).optional(),
  })
  .transform((env) => ({
    ...env,
    // Production bắt buộc SESSION_SECRET thật từ môi trường; chỉ dev/test mới dùng default.
    SESSION_SECRET:
      env.SESSION_SECRET ?? (env.NODE_ENV === 'production' ? undefined : DEV_SESSION_SECRET),
  }))
  .refine((env) => env.NODE_ENV !== 'production' || env.SESSION_SECRET !== undefined, {
    message: 'SESSION_SECRET là bắt buộc khi NODE_ENV=production',
    path: ['SESSION_SECRET'],
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return EnvSchema.parse(source);
}
