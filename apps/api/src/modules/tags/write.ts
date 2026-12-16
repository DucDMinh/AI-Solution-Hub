import type { Pool, PoolClient } from 'pg';
import {
  MANAGED_TAG_GROUP_KEYS, type TagCreate, type TagDefinitionDTO, type TagMerge, type TagPatch,
} from '@aih/contracts';
import { normalizeTagColor, slugifyVietnamese } from '@aih/core';
import { ApiError } from '../../plugins/errors.ts';
import { stringList, tagLookupKey } from '../solutions/list-query.ts';
import { inTransaction, lockSolutionTags } from '../sync/sync-shared.ts';
import { assignTagColors } from './colors.ts';

type ManagedGroup = (typeof MANAGED_TAG_GROUP_KEYS)[number];
type FreeGroup = Exclude<ManagedGroup, 'domain'>;

const ARRAY_COLUMN = { device_tag: 'tags_json', custom_tag: 'custom_tags' } as const;

const tagKey = (name: string) => tagLookupKey(name);

function namesOf(tag: TagDefinitionDTO): string[] {
  return [tag.slug, tag.display_label, ...stringList(tag.aliases)];
}

function uniqueNames(names: string[]): string[] {
  const unique = new Map<string, string>();
  for (const name of names) {
    const key = tagKey(name);
    if (key && !unique.has(key)) unique.set(key, name);
  }
  return [...unique.values()];
}

function definitionFor(definitions: TagDefinitionDTO[], id: number): TagDefinitionDTO {
  const definition = definitions.find((tag) => tag.id === id);
  if (!definition) throw new ApiError(404, 'TAG_NOT_FOUND', 'Không tìm thấy thẻ.');
  return definition;
}

function assertAvailable(definitions: TagDefinitionDTO[], groupKey: string, names: string[], ownIds: number[] = []): void {
  const reserved = new Set(names.map(tagKey));
  const conflict = definitions.find((tag) => tag.group_key === groupKey && !ownIds.includes(tag.id) &&
    namesOf(tag).some((name) => reserved.has(tagKey(name))));
  if (conflict) throw new ApiError(409, 'TAG_NAME_CONFLICT', `Tên hoặc slug đã thuộc thẻ “${conflict.display_label}” trong nhóm.`);
}

/** Màu do người dùng chọn không được trùng thẻ khác (CR-058); trùng thì 409 và rollback. */
function assertColorFree(definitions: TagDefinitionDTO[], colorHex: string, ownId?: number): void {
  const holder = definitions.find((tag) => tag.id !== ownId && tag.color_hex !== null && normalizeTagColor(tag.color_hex) === colorHex);
  if (holder) {
    throw new ApiError(409, 'TAG_COLOR_CONFLICT',
      `Màu ${colorHex} đang thuộc thẻ “${holder.display_label}”. Chọn màu khác hoặc để trống để hệ thống tự gán.`);
  }
}

/** `undefined` giữ nguyên màu; `null` xóa để hệ thống gán lại; chuỗi là màu chọn tay (chữ thường). */
function requestedColor(value: string | null | undefined): string | null | undefined {
  return value ? normalizeTagColor(value) : value;
}

function result(tag: TagDefinitionDTO) {
  return { id: tag.id, slug: tag.slug };
}

function writeTransaction<T>(pool: Pool, work: (tx: PoolClient, definitions: TagDefinitionDTO[]) => Promise<T>): Promise<T> {
  return inTransaction(pool, async (tx) => {
    await lockSolutionTags(tx);
    const { rows } = await tx.query<TagDefinitionDTO>('SELECT * FROM tag_definitions');
    return work(tx, rows);
  });
}

async function attachCustomTag(tx: PoolClient, solutionId: string, slug: string): Promise<void> {
  const { rows: [solution] } = await tx.query<{ custom_tags: unknown }>(
    'SELECT custom_tags FROM ai_solutions WHERE id = $1 FOR UPDATE', [solutionId],
  );
  if (!solution) throw new ApiError(404, 'SOLUTION_NOT_FOUND', 'Không tìm thấy giải pháp.');
  const values: unknown[] = Array.isArray(solution.custom_tags) ? solution.custom_tags : [];
  if (values.some((value) => typeof value === 'string' && tagKey(value) === tagKey(slug))) return;
  await tx.query('UPDATE ai_solutions SET custom_tags = $2::jsonb WHERE id = $1', [
    solutionId, JSON.stringify([...values, slug]),
  ]);
}

async function existingTagValue(tx: PoolClient, groupKey: FreeGroup, expected: string): Promise<string> {
  const { rows: [match] } = await tx.query<{ value: string }>(
    `SELECT tag.value
     FROM ai_solutions AS solution
     CROSS JOIN LATERAL jsonb_array_elements_text(
       CASE WHEN jsonb_typeof(solution.${ARRAY_COLUMN[groupKey]}) = 'array'
         THEN solution.${ARRAY_COLUMN[groupKey]} ELSE '[]'::jsonb END
     ) AS tag(value)
     WHERE NOT solution.is_archived AND lower(normalize(btrim(tag.value))) = $1 LIMIT 1`,
    [tagKey(expected)],
  );
  if (!match) throw new ApiError(404, 'TAG_NOT_FOUND', 'Không còn tìm thấy thẻ này trong dữ liệu giải pháp.');
  return match.value.trim();
}

export function createTag(pool: Pool, body: TagCreate) {
  return writeTransaction(pool, async (tx, definitions) => {
    const { group_key, display_label, color_hex, sort_order, is_active, solution_id, existing_value } = body;
    const maxLength = group_key === 'domain' ? 64 : 120;
    const slug = existing_value && group_key !== 'domain'
      ? await existingTagValue(tx, group_key, existing_value)
      : body.slug ?? slugifyVietnamese(display_label, maxLength);
    if (!slug || slug.length > maxLength) {
      throw new ApiError(400, 'VALIDATION_ERROR', `Slug phải có từ 1 đến ${maxLength} ký tự.`);
    }
    assertAvailable(definitions, group_key, [slug, display_label]);
    const colorHex = requestedColor(color_hex) ?? null;
    if (colorHex) assertColorFree(definitions, colorHex);
    const { rows: [tag] } = await tx.query<TagDefinitionDTO>(
      `INSERT INTO tag_definitions (group_key, slug, display_label, color_hex, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [group_key, slug, display_label, colorHex, sort_order ?? 0, is_active ?? true],
    );
    if (!tag) throw new Error('Tag insert returned no row');
    if (solution_id) await attachCustomTag(tx, solution_id, slug);
    await assignTagColors(tx);
    return result(tag);
  });
}

export function patchTag(pool: Pool, id: number, patch: TagPatch) {
  return writeTransaction(pool, async (tx, definitions) => {
    const tag = definitionFor(definitions, id);
    const label = patch.display_label ?? tag.display_label;
    const aliases = stringList(tag.aliases);
    if (tagKey(label) !== tagKey(tag.display_label)) {
      assertAvailable(definitions, tag.group_key, [label], [id]);
      if (tagKey(tag.display_label) !== tagKey(tag.slug)) aliases.push(tag.display_label);
    }
    const color = requestedColor(patch.color_hex);
    // Gửi lại đúng màu đang có (web làm vậy khi chỉ đổi nhãn) không phải chọn màu mới, nên không kiểm trùng.
    if (color && color !== requestedColor(tag.color_hex)) assertColorFree(definitions, color, id);
    const nextColor = color === undefined ? tag.color_hex : color;
    await tx.query(
      `UPDATE tag_definitions SET display_label = $2, color_hex = $3, sort_order = $4,
       is_active = $5, aliases = $6::jsonb, updated_at = NOW() WHERE id = $1`,
      [id, label, nextColor, patch.sort_order ?? tag.sort_order, patch.is_active ?? tag.is_active,
        JSON.stringify(uniqueNames(aliases))],
    );
    await assignTagColors(tx, color === null ? tag.color_hex : null);
    return result(tag);
  });
}

async function rewriteArray(
  tx: PoolClient, groupKey: FreeGroup, names: string[], slug: string,
): Promise<void> {
  const column = ARRAY_COLUMN[groupKey];
  const accepted = new Set(names);
  const { rows } = await tx.query<{ id: string; tag_values: unknown }>(
    `SELECT id, ${column} AS tag_values FROM ai_solutions AS solution
     WHERE EXISTS (
       SELECT 1 FROM jsonb_array_elements_text(
         CASE WHEN jsonb_typeof(solution.${column}) = 'array' THEN solution.${column} ELSE '[]'::jsonb END
       ) AS tag(value) WHERE lower(normalize(btrim(tag.value))) = ANY($1::text[])
     ) FOR UPDATE`, [names],
  );
  for (const row of rows) {
    if (!Array.isArray(row.tag_values)) continue;
    const values: unknown[] = [];
    let added = false;
    for (const value of row.tag_values as unknown[]) {
      if (typeof value !== 'string' || !accepted.has(tagKey(value))) values.push(value);
      else if (!added) {
        values.push(slug);
        added = true;
      }
    }
    await tx.query(`UPDATE ai_solutions SET ${column} = $2::jsonb WHERE id = $1`, [row.id, JSON.stringify(values)]);
  }
}

async function remapSubscriberDomains(tx: PoolClient, sourceSlugs: string[], target: string): Promise<void> {
  const { rows: [check] } = await tx.query<{ relation: string | null }>(
    "SELECT to_regclass('telegram_subscriber_domains') AS relation",
  );
  if (!check?.relation) return;

  await tx.query(
    `INSERT INTO telegram_subscriber_domains (chat_id, domain_slug)
     SELECT subscriber.chat_id, $2 FROM telegram_subscribers AS subscriber
     WHERE EXISTS (
       SELECT 1 FROM telegram_subscriber_domains AS choice
       WHERE choice.chat_id = subscriber.chat_id AND choice.domain_slug = ANY($1::text[])
     ) FOR KEY SHARE OF subscriber
     ON CONFLICT (chat_id, domain_slug) DO NOTHING`,
    [sourceSlugs, target],
  );
  await tx.query('DELETE FROM telegram_subscriber_domains WHERE domain_slug = ANY($1::text[])', [sourceSlugs]);
}

export function mergeTags(pool: Pool, { sourceTagIds, targetTagId }: TagMerge) {
  return writeTransaction(pool, async (tx, definitions) => {
    const target = definitionFor(definitions, targetTagId);
    const sources = sourceTagIds.map((id) => definitionFor(definitions, id));
    const group = target.group_key;
    if (sources.some((tag) => tag.group_key !== group)) {
      throw new ApiError(409, 'TAG_GROUP_MISMATCH', 'Chỉ có thể gộp thẻ thuộc cùng một nhóm.');
    }
    if (group !== 'device_tag' && group !== 'custom_tag' && group !== 'domain') {
      throw new ApiError(409, 'TAG_GROUP_FIXED', 'Nhóm này chỉ hỗ trợ chỉnh thông tin hiển thị.');
    }
    if (group === 'domain' && target.slug.length > 64) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Slug lĩnh vực vượt quá 64 ký tự.');
    }
    const targetNames = namesOf(target);
    const aliases = uniqueNames([...stringList(target.aliases), ...sources.flatMap(namesOf)])
      .filter((name) => ![target.slug, target.display_label].some((existing) => tagKey(name) === tagKey(existing)));
    assertAvailable(definitions, group, [...targetNames, ...aliases], [targetTagId, ...sourceTagIds]);
    const names = uniqueNames([...targetNames, ...aliases]).map(tagKey);
    if (group === 'domain') {
      await tx.query('UPDATE ai_solutions SET domain = $2 WHERE lower(normalize(btrim(domain))) = ANY($1::text[]) AND domain <> $2', [
        names, target.slug,
      ]);
      await remapSubscriberDomains(tx, sources.map(({ slug }) => slug), target.slug);
    } else {
      await rewriteArray(tx, group, names, target.slug);
    }
    await tx.query('UPDATE tag_definitions SET aliases = $2::jsonb, updated_at = NOW() WHERE id = $1', [targetTagId, JSON.stringify(aliases)]);
    await tx.query('DELETE FROM tag_definitions WHERE id = ANY($1::int[])', [sourceTagIds]);
    // Xóa nguồn đã giải phóng màu của nó; thẻ đích giữ màu, chỉ gán lại nếu đang trống/trùng.
    await assignTagColors(tx);
    return result(target);
  });
}
