import { loadEnv } from './env.ts';
import { buildApp } from './app.ts';
import { createDb } from '@aih/db';
import { backfillTagColors } from './modules/tags/colors.ts';

export async function startServer(): Promise<void> {
  const env = loadEnv();
  const pool = createDb();
  const app = await buildApp({ logger: true, pool, enableAutoCover: true });
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  // Gán màu cho thẻ cũ một lần sau khi đã mở cổng, để lock chờ không làm chậm việc bind port; lỗi chỉ ghi log.
  void backfillTagColors(pool)
    .catch((error: unknown) => {
      app.log.error({ err: error }, 'Gán màu thẻ lúc khởi động thất bại');
    })
    // Backfill ghi `tag_definitions` (nhãn/màu); xong thì vô hiệu cache, thành công hay lỗi.
    .finally(() => app.solutionCache.invalidate());
}

// Không dùng top-level await: tsx biên dịch package này sang CJS.
void startServer().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
