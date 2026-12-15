import { timingSafeEqual } from 'node:crypto';
import { ApiError } from '../../plugins/errors.ts';

export const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';

export function assertWebhookSecret(configured: string | undefined, header: string | string[] | undefined): void {
  if (!configured) {
    throw new ApiError(503, 'TELEGRAM_WEBHOOK_NOT_CONFIGURED', 'Chưa cấu hình webhook Telegram.');
  }
  if (typeof header !== 'string' || header.length === 0) {
    throw new ApiError(401, 'TELEGRAM_WEBHOOK_UNAUTHORIZED', 'Thiếu header xác thực Telegram.');
  }
  const expected = Buffer.from(configured);
  const actual = Buffer.from(header);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new ApiError(403, 'TELEGRAM_WEBHOOK_FORBIDDEN', 'Header xác thực Telegram không đúng.');
  }
}
