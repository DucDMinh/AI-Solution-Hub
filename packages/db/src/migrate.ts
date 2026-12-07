import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from './client';

async function main(): Promise<void> {
  const pool = createDb();
  try {
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: join(process.cwd(), 'drizzle'),
    });
    console.log('[migrate] Tất cả migration đã áp dụng.');
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('[migrate] Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
