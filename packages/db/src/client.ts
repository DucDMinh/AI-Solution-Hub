import { Pool, types, type PoolClient } from 'pg';

// Cột DATE không có múi giờ: giữ nguyên chuỗi YYYY-MM-DD. Mặc định `pg` đổi thành Date lúc
// 00:00 giờ máy, nên ở UTC+7 ngày bị lùi một hôm khi chuyển sang ISO.
types.setTypeParser(types.builtins.DATE, (value) => value);

let pool: Pool | null = null;

/**
 * Tạo (hoặc trả về singleton) pg Pool sử dụng DATABASE_URL.
 * Ném ngay nếu DATABASE_URL không được cấu hình (fail-fast tại runtime,
 * không ném khi chỉ import module — cho phép typecheck/lint/test chưa có DB).
 */
export function createDb(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      '[db] DATABASE_URL is required but not set in environment',
    );
  }
  if (!pool) {
    pool = new Pool({ connectionString: url });
  }
  return pool;
}

/**
 * Singleton pg Pool. Truy cập lần đầu tiên sẽ gọi createDb() → ném nếu
 * DATABASE_URL thiếu. Không in ra secret/connection string.
 */
export const db: Pool = new Proxy({} as Pool, {
  get(_target, prop: string) {
    return createDb()[prop as keyof Pool];
  },
});

/**
 * Chạy hàm `fn` trong một transaction (BEGIN/COMMIT/ROLLBACK). Giải phóng
 * client sau khi xong. Không in secret.
 */
export async function transaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const poolInstance = createDb();
  const client = await poolInstance.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
