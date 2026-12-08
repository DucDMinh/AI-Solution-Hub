import { loadEnv } from './env.ts';
import { buildApp } from './app.ts';
import { createDb } from '@aih/db';
import { bootstrapAdmin } from './modules/auth/bootstrap.ts';

export async function startServer(): Promise<void> {
  const env = loadEnv();
  const app = await buildApp({ logger: true, pool: createDb(), bootstrapAdmin: false });
  await bootstrapAdmin(app.pool);
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

// Không dùng top-level await: tsx biên dịch package này sang CJS.
void startServer().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
