import type { Pool } from 'pg';
import { stringList } from '../solutions/list-query.ts';

export interface TagDefinitionRow {
  id: number;
  group_key: string;
  slug: string;
  display_label: string;
  color_hex: string | null;
  sort_order: number;
  is_active: boolean;
  aliases: unknown;
}

function lower(value: string): string {
  return value.toLowerCase();
}

/** Nhóm trùng tên một cột của solution: giá trị nằm ở cột đó, không nằm trong mảng tag. */
const COLUMN_GROUPS = ['domain', 'tech_type', 'scale_tier'] as const;

type SolutionTagRow = Record<(typeof COLUMN_GROUPS)[number], string | null> & {
  tags_json: unknown;
  custom_tags: unknown;
  is_archived: boolean;
};

/** Các giá trị (chữ thường) của một solution được tính cho tag thuộc `groupKey`. */
function valuesFor(row: SolutionTagRow, groupKey: string): string[] {
  const column = COLUMN_GROUPS.find((name) => name === groupKey);
  if (!column) return [...stringList(row.tags_json), ...stringList(row.custom_tags)].map(lower);
  const value = row[column];
  return value ? [lower(value)] : [];
}

/** Cột chứa tag tự do và nhóm trả về cho tag không có definition. */
const FREE_TAG_SOURCES = [
  { column: 'tags_json', groupKey: 'device_tag' },
  { column: 'custom_tags', groupKey: 'custom_tag' },
] as const;

/** Thêm vào cuối nhóm các tag chỉ có trong dữ liệu (SPECIFICATIONS §13 mục 11). */
function appendUndefinedTags(
  groups: Map<string, Array<Record<string, unknown>>>,
  definitions: TagDefinitionRow[],
  liveSolutions: SolutionTagRow[],
): void {
  // Khớp definition ở bất kỳ nhóm nào (kể cả đang ẩn) thì không trả lặp.
  const defined = new Set(
    definitions.flatMap((tag) => [tag.slug, tag.display_label, ...stringList(tag.aliases)]).map(lower),
  );

  for (const { column, groupKey } of FREE_TAG_SOURCES) {
    const found = new Map<string, string>();
    for (const row of liveSolutions) {
      for (const value of stringList(row[column])) {
        const key = lower(value);
        if (!defined.has(key) && !found.has(key)) found.set(key, value);
      }
    }
    if (found.size === 0) continue;

    const list = groups.get(groupKey) ?? [];
    let sortOrder = Math.max(0, ...definitions.filter((tag) => tag.group_key === groupKey).map((tag) => tag.sort_order));
    for (const [key, slug] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
      sortOrder += 1;
      // Đếm trên cả hai cột, giống cách filter theo tag và đếm tag có definition.
      const count = liveSolutions.filter((row) => valuesFor(row, groupKey).includes(key)).length;
      list.push({ id: null, groupKey, slug, displayLabel: slug, colorHex: null, sortOrder, isActive: true, aliases: [], count });
    }
    groups.set(groupKey, list);
  }
}

export async function readTagGroups(pool: Pool): Promise<Array<{ groupKey: string; tags: Array<Record<string, unknown>> }>> {
  const [tagResult, solutionResult] = await Promise.all([
    pool.query<TagDefinitionRow>('SELECT * FROM tag_definitions ORDER BY group_key, sort_order, display_label'),
    pool.query<SolutionTagRow>('SELECT domain, tech_type, scale_tier, tags_json, custom_tags, is_archived FROM ai_solutions'),
  ]);

  const liveSolutions = solutionResult.rows.filter((row) => !row.is_archived);

  const groups = new Map<string, Array<Record<string, unknown>>>();
  for (const tag of tagResult.rows) {
    const aliases = stringList(tag.aliases);
    const acceptedNames = [tag.slug, tag.display_label, ...aliases].map(lower);
    const count = liveSolutions.filter((row) => valuesFor(row, tag.group_key).some((value) => acceptedNames.includes(value))).length;
    const item: Record<string, unknown> = {
      id: tag.id,
      groupKey: tag.group_key,
      slug: tag.slug,
      displayLabel: tag.display_label,
      colorHex: tag.color_hex,
      sortOrder: tag.sort_order,
      isActive: tag.is_active,
      aliases,
      count,
    };
    const list = groups.get(tag.group_key) ?? [];
    list.push(item);
    groups.set(tag.group_key, list);
  }
  appendUndefinedTags(groups, tagResult.rows, liveSolutions);
  return [...groups.entries()].map(([groupKey, tags]) => ({ groupKey, tags }));
}
