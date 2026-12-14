import type { Pool, PoolClient } from 'pg';
import { nextUnusedTagColor, normalizeTagColor } from '@aih/core';
import { stringList, tagLookupKey } from '../solutions/list-query.ts';
import { inTransaction, lockSolutionTags } from '../sync/sync-shared.ts';

/** Giá trị tự do dài hơn ngưỡng này không tạo thẻ (CR-058). */
const MAX_FREE_TAG_LENGTH = 120;

/** Device trước: tên có ở cả hai cột chỉ tạo một definition thuộc device_tag. */
const FREE_TAG_SOURCES = [
  { column: 'tags_json', groupKey: 'device_tag' },
  { column: 'custom_tags', groupKey: 'custom_tag' },
] as const;

interface DefinitionRow {
  group_key: string;
  slug: string;
  display_label: string;
  sort_order: number;
  aliases: unknown;
}

interface LiveSolutionTags {
  tags_json: unknown;
  custom_tags: unknown;
}

function knownNamesOf(definitions: DefinitionRow[]): Set<string> {
  return new Set(
    definitions.flatMap((tag) => [tag.slug, tag.display_label, ...stringList(tag.aliases)]).map((name) => tagLookupKey(name)),
  );
}

function maxSortOrder(definitions: DefinitionRow[], groupKey: string): number {
  return Math.max(0, ...definitions.filter((tag) => tag.group_key === groupKey).map((tag) => tag.sort_order));
}

/** Tên tự do của một cột, trim, bỏ rỗng/quá dài/đã biết, mỗi tên một lần, theo thứ tự khóa. */
function freeNamesFor(
  solutions: LiveSolutionTags[], column: 'tags_json' | 'custom_tags', known: Set<string>,
): string[] {
  const found = new Map<string, string>();
  for (const solution of solutions) {
    for (const raw of stringList(solution[column])) {
      const value = raw.trim();
      const key = tagLookupKey(value);
      if (!value || value.length > MAX_FREE_TAG_LENGTH || known.has(key) || found.has(key)) continue;
      found.set(key, value);
    }
  }
  return [...found.keys()].sort().map((key) => found.get(key) ?? key);
}

async function insertFreeTagDefinitions(
  tx: PoolClient, groupKey: string, labels: string[], definitions: DefinitionRow[],
): Promise<void> {
  let sortOrder = maxSortOrder(definitions, groupKey);
  for (const label of labels) {
    sortOrder += 1;
    await tx.query(
      'INSERT INTO tag_definitions (group_key, slug, display_label, color_hex, sort_order, is_active) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (group_key, slug) DO NOTHING',
      [groupKey, label, label, null, sortOrder, true],
    );
  }
}

/** Tạo definition cho thẻ chỉ có trong `tags_json`/`custom_tags` của bài chưa archive. */
async function createMissingFreeTags(tx: PoolClient): Promise<void> {
  const { rows: definitions } = await tx.query<DefinitionRow>(
    'SELECT group_key, slug, display_label, sort_order, aliases FROM tag_definitions',
  );
  const { rows: solutions } = await tx.query<LiveSolutionTags>(
    'SELECT tags_json, custom_tags FROM ai_solutions WHERE NOT is_archived',
  );
  const known = knownNamesOf(definitions);
  for (const { column, groupKey } of FREE_TAG_SOURCES) {
    const labels = freeNamesFor(solutions, column, known);
    await insertFreeTagDefinitions(tx, groupKey, labels, definitions);
    for (const label of labels) known.add(tagLookupKey(label));
  }
}

/** Chỉ ô trống (null hoặc toàn khoảng trắng) được gán; màu đã có được giữ nguyên, kể cả khi không phải #rrggbb. */
function keptColorOf(value: string | null): string | null {
  const color = value === null ? '' : normalizeTagColor(value);
  return color === '' ? null : color;
}

/**
 * Ô trống và ô trùng được gán màu mới; trong nhóm trùng, thẻ id nhỏ nhất giữ màu. `releasedColor`
 * là màu vừa bị bỏ (PATCH color_hex null) và không được cấp lại ngay cho chính thẻ đó.
 */
async function fillTagColors(tx: PoolClient, releasedColor?: string | null): Promise<void> {
  const { rows } = await tx.query<{ id: number; color_hex: string | null }>(
    'SELECT id, color_hex FROM tag_definitions ORDER BY id',
  );
  const keeperIdByColor = new Map<string, number>();
  const pendingIds: number[] = [];
  for (const row of rows) {
    const color = keptColorOf(row.color_hex);
    if (color && !keeperIdByColor.has(color)) keeperIdByColor.set(color, row.id);
    else pendingIds.push(row.id);
  }
  const used = new Set(keeperIdByColor.keys());
  if (releasedColor) used.add(normalizeTagColor(releasedColor));
  for (const id of pendingIds) {
    const color = nextUnusedTagColor(used);
    used.add(color);
    await tx.query('UPDATE tag_definitions SET color_hex = $2, updated_at = NOW() WHERE id = $1', [id, color]);
  }
}

/**
 * Tạo definition cho thẻ tự do rồi gán màu cho mọi thẻ trống/trùng. Gọi trong transaction đã giữ
 * `lockSolutionTags`, sau khi ghi thẻ/Solutions.
 */
export async function assignTagColors(tx: PoolClient, releasedColor?: string | null): Promise<void> {
  await createMissingFreeTags(tx);
  await fillTagColors(tx, releasedColor);
}

/** Một lượt khi API khởi động (server.ts), dưới cùng lock với mọi ghi tag/Solutions. */
export function backfillTagColors(pool: Pool): Promise<void> {
  return inTransaction(pool, async (tx) => {
    await lockSolutionTags(tx);
    await assignTagColors(tx);
  });
}
