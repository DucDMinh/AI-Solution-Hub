import { createDb } from '@aih/db';
import { runSync } from './modules/sync/service.ts';
import { sheetsClientFromEnv } from './modules/sync/sheets-client.ts';
import { ApiError } from './plugins/errors.ts';

async function syncOnce(): Promise<number> {
  const client = sheetsClientFromEnv();
  if (!client) {
    console.error('[sheet-sync] Thiếu cấu hình Google Sheets.');
    return 1;
  }

  const pool = createDb();
  try {
    const result = await runSync(pool, client, () => {
      console.error('[sheet-sync] Lỗi hệ thống khi xử lý dữ liệu.');
    }, 'cron');
    // Chi tiết lỗi dòng đã có trong sync_logs. Log tiến trình chỉ ghi ID và trạng thái.
    console.log(`[sheet-sync] id=${result.syncId} status=${result.status} rows=${result.totalRows}`);
    return result.status === 'success' ? 0 : 1;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'SYNC_RUNNING') {
      console.log('[sheet-sync] Bỏ qua vì đang có một đợt đồng bộ khác.');
      return 0;
    }
    throw error;
  } finally {
    await pool.end();
  }
}

void syncOnce().then((exitCode) => {
  process.exitCode = exitCode;
}).catch(() => {
  // Lỗi kết nối có thể chứa thông tin từ cấu hình DB.
  console.error('[sheet-sync] Không thể chạy đồng bộ. Kiểm tra cấu hình và kết nối PostgreSQL.');
  process.exitCode = 1;
});
