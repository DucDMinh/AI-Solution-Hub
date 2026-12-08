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

export async function readTagGroups(pool: Pool): Promise<Array<{ groupKey: string; tags: Array<Record<string, unknown>> }>> {
  const [tagResult, solutionResult] = await Promise.all([
    pool.query<TagDefinitionRow>('SELECT * FROM tag_definitions ORDER BY group_key, sort_order, display_label'),
    pool.query<{ tags_json: unknown; custom_tags: unknown; is_archived: boolean }>(
      'SELECT tags_json, custom_tags, is_archived FROM ai_solutions',
    ),
  ]);

  const sourceTagsPerSolution = solutionResult.rows
    .filter((row) => !row.is_archived)
    .map((row) => [...stringList(row.tags_json), ...stringList(row.custom_tags)].map(lower));

  const groups = new Map<string, Array<Record<string, unknown>>>();
  for (const tag of tagResult.rows) {
    const aliases = stringList(tag.aliases);
    const acceptedNames = [tag.slug, tag.display_label, ...aliases].map(lower);
    const count = sourceTagsPerSolution.filter((sourceTags) => acceptedNames.some((name) => sourceTags.includes(name))).length;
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
  return [...groups.entries()].map(([groupKey, tags]) => ({ groupKey, tags }));
}
