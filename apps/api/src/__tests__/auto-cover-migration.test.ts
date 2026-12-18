// @vitest-environment node
// CR-069 giai đoạn 2: artifact migration 0012 phải CHỈ thêm cột — không DROP/UPDATE/DELETE/backfill,
// đúng4 cột trên ai_solutions và1 cột trên sync_logs, có trong journal Drizzle.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const MIGRATION_PATH = fileURLToPath(new URL('../../../../packages/db/drizzle/0012_auto_cover_source_image.sql', import.meta.url));
const JOURNAL_PATH = fileURLToPath(new URL('../../../../packages/db/drizzle/meta/_journal.json', import.meta.url));

const sql = readFileSync(MIGRATION_PATH, 'utf8');
const statements = sql.split('--> statement-breakpoint').map((part) => part.trim()).filter(Boolean);

describe('migration 0012_auto_cover_source_image (CR-069)', () => {
  it('mọi câu lệnh đều là ALTER TABLE ... ADD COLUMN (không DROP/UPDATE/DELETE/backfill)', () => {
    expect(statements.length).toBeGreaterThan(0);
    for (const statement of statements) {
      expect(statement).toMatch(/^ALTER TABLE "\w+" ADD COLUMN "/);
    }
    expect(sql).not.toMatch(/\b(DROP|DELETE|TRUNCATE|UPDATE)\b/i);
    expect(sql).not.toMatch(/ALTER TABLE "\w+" ALTER COLUMN/);
    expect(sql.toLowerCase()).not.toContain('backfill');
  });

  it('đủ4 cột trên ai_solutions và auto_cover_warnings trên sync_logs', () => {
    for (const column of ['auto_cover_url', 'auto_cover_attempted_at', 'auto_cover_cursor', 'auto_cover_sources_key']) {
      expect(sql).toContain(`ADD COLUMN "${column}"`);
    }
    expect(sql).toContain('ALTER TABLE "sync_logs" ADD COLUMN "auto_cover_warnings" integer DEFAULT 0 NOT NULL');
    expect(statements).toHaveLength(5);
  });

  it('journal Drizzle có mục 0012 (migrations được version + commit)', () => {
    const journal = JSON.parse(readFileSync(JOURNAL_PATH, 'utf8')) as { entries: Array<{ tag: string }> };
    expect(journal.entries.map((entry) => entry.tag)).toContain('0012_auto_cover_source_image');
  });
});
