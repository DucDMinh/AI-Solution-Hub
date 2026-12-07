import { z } from 'zod';

/**
 * Auth DTO (API_SPEC §4).
 * Cookie-based opaque session, không dùng Bearer JWT cho contract hiện tại.
 */

export const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
export type LoginDTO = z.infer<typeof LoginSchema>;

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
});
export type ChangePasswordDTO = z.infer<typeof ChangePasswordSchema>;

export const SessionSchema = z.object({
  authenticated: z.boolean(),
  user: z.object({ username: z.string().min(1) }).nullable(),
});
export type SessionDTO = z.infer<typeof SessionSchema>;
