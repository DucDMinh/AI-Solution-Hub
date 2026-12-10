import { z } from 'zod';
import { makeSuccessEnvelope } from './envelope.ts';

/**
 * Contract `GET /api/tags` — shape giữ nguyên 100% theo as-built
 * `apps/api/src/modules/tags/read.ts` (CR-003 §4, GAP MEDIUM #4).
 * Chỉ dùng ở tầng type/compile-time: API không parse runtime nên wire không đổi.
 */

/**
 * 5 nhóm tag đã biết: 3 nhóm trùng cột solution (`COLUMN_GROUPS` trong
 * `apps/api/src/modules/tags/read.ts`) + 2 nhóm tag tự do (`tags_json` / `custom_tags`).
 * Chỉ là danh sách THAM KHẢO cho consumer lọc nhóm quen thuộc — KHÔNG dùng để validate wire.
 */
export const KNOWN_TAG_GROUP_KEYS = ['domain', 'tech_type', 'scale_tier', 'device_tag', 'custom_tag'] as const;
export type KnownTagGroupKey = (typeof KNOWN_TAG_GROUP_KEYS)[number];

/**
 * `groupKey` trên wire là chuỗi bất kỳ: API trả nguyên `tag_definitions.group_key`
 * (cột `varchar(64)`, không có CHECK constraint). Hiện chỉ có `GET /api/tags` (chưa có endpoint
 * tạo nhóm), nhưng DB không chặn nhóm ngoài 5 nhóm known (fixture test acceptance dùng `tech`),
 * nên không được đóng enum ở tầng wire.
 */
export const TagGroupKeySchema = z.string().min(1);
export type TagGroupKey = z.infer<typeof TagGroupKeySchema>;

/**
 * Dòng `tag_definitions` — cột DB snake_case (SPECIFICATIONS §13).
 * API đọc trực tiếp từ Postgres, không parse schema này; giữ đúng shape
 * để `tags/read.ts` thay type khai báo trùng bằng contract.
 * Bỏ `created_at`/`updated_at`: `SELECT *` có trả nhưng API không đọc tới.
 */
export const TagDefinitionSchema = z.object({
  id: z.number().int(),
  group_key: TagGroupKeySchema,
  slug: z.string(),
  display_label: z.string(),
  color_hex: z.string().nullable(),
  sort_order: z.number().int(),
  is_active: z.boolean(),
  aliases: z.unknown(),
});
export type TagDefinitionDTO = z.infer<typeof TagDefinitionSchema>;

/**
 * Item tag trong response (camelCase wire). Tag chỉ có trong dữ liệu (chưa có
 * definition) có `id: null`, `colorHex: null`, `aliases: []` — xem appendUndefinedTags.
 */
export const TagItemSchema = z.object({
  id: z.number().int().nullable(),
  groupKey: TagGroupKeySchema,
  slug: z.string(),
  displayLabel: z.string(),
  colorHex: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  aliases: z.array(z.string()),
  count: z.number().int().min(0),
});
export type TagItemDTO = z.infer<typeof TagItemSchema>;

/** Một nhóm tag: groupKey + item đã đếm trên solution chưa archive. */
export const TagGroupSchema = z.object({
  groupKey: TagGroupKeySchema,
  tags: z.array(TagItemSchema),
});
export type TagGroupDTO = z.infer<typeof TagGroupSchema>;

/** Response `GET /api/tags`: envelope `{ data: TagGroup[] }`. */
export const TagGroupsResponseSchema = makeSuccessEnvelope(z.array(TagGroupSchema));
export type TagGroupsResponse = z.infer<typeof TagGroupsResponseSchema>;

export const MANAGED_TAG_GROUP_KEYS = ['device_tag', 'custom_tag', 'domain'] as const;

const tagText = (max: number) => z.string().trim().min(1).max(max).refine(
  (value) => !value.includes('\u0000') && !value.includes('|'),
);
const metadataFields = {
  display_label: tagText(255),
  color_hex: z.string().regex(/^#[\da-f]{6}$/i).nullable().optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
};

export const TagCreateSchema = z.object({
  ...metadataFields,
  group_key: z.enum(MANAGED_TAG_GROUP_KEYS),
  slug: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  solution_id: z.string().min(1).max(120).refine((value) => !value.includes('\u0000')).optional(),
  existing_value: tagText(120).optional(),
}).strict().refine((body) => (
  (!body.solution_id || body.group_key === 'custom_tag') &&
  (!body.existing_value || (body.group_key !== 'domain' && !body.slug && !body.solution_id))
));
export type TagCreate = z.infer<typeof TagCreateSchema>;

export const TagPatchSchema = z.object(metadataFields).partial().strict().refine(
  (body) => Object.values(body).some((value) => value !== undefined),
);
export type TagPatch = z.infer<typeof TagPatchSchema>;

const TagId = z.number().int().positive().max(2_147_483_647);
export const TagPathIdSchema = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(TagId);
const TagBodyIdSchema = z.union([TagId, TagPathIdSchema]);
export const TagMergeSchema = z.object({
  sourceTagIds: z.array(TagBodyIdSchema).min(1).max(100),
  targetTagId: TagBodyIdSchema,
}).strict().refine(({ sourceTagIds, targetTagId }) => (
  !sourceTagIds.includes(targetTagId) && new Set(sourceTagIds).size === sourceTagIds.length
));
export type TagMerge = z.infer<typeof TagMergeSchema>;
