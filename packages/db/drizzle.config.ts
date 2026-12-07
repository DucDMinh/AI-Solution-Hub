import type { Config } from 'drizzle-kit';

export default {
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  // `generate` không cần kết nối DB (không cần dbCredentials thật).
  // `db:migrate` (src/migrate.ts) và client đọc DATABASE_URL riêng, fail-fast nếu thiếu.
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
} satisfies Config;
