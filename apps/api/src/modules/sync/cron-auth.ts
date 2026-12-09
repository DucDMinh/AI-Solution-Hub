import { timingSafeEqual } from 'node:crypto';
import { ApiError } from '../../plugins/errors.ts';

/** Đọc env tại thời điểm request (pattern `sheetsClientFromEnv`); thiếu/rỗng trả null. */
export function syncCronTokenFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.SYNC_CRON_TOKEN?.trim();
  return token ? token : null;
}

/**
 * Xác thực token cho `POST /api/sync/cron` — kiểm TRƯỚC khi chạy sync (fail-closed, R-44).
 * Không bao giờ đưa giá trị token vào message lỗi hay log.
 */
export function assertSyncCronToken(configured: string | null, header: string | string[] | undefined): void {
  if (!configured) {
    throw new ApiError(503, 'SYNC_CRON_NOT_CONFIGURED', 'Chưa cấu hình SYNC_CRON_TOKEN cho lượt gọi cron.');
  }
  // Header rỗng/không phải chuỗi đơn (pg_net luôn gửi đúng một giá trị) coi như thiếu credentials.
  if (typeof header !== 'string' || header.length === 0) {
    throw new ApiError(401, 'SYNC_CRON_UNAUTHORIZED', 'Thiếu header x-sync-token.');
  }
  const expected = Buffer.from(configured, 'utf8');
  const actual = Buffer.from(header, 'utf8');
  // Kiểm độ dài trước vì timingSafeEqual ném lỗi khi khác độ dài; độ dài không phải secret.
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new ApiError(403, 'SYNC_CRON_FORBIDDEN', 'Header x-sync-token không đúng.');
  }
}
