// Cột đọc ở pha 1 (cache chỉ mục, lọc, sắp xếp, đếm, điều hướng). Mọi cột mà `RawSolutionRow`,
// `filterAndSortSolutions`, comparator, `navigation`, `tagSlugs`, `homeStatus` đọc phải có ở đây.
// Thêm cột mới mà logic lọc đọc thì thêm vào đây. Không đưa cột nặng (summary, reason, operation_details,
// metrics_json, metrics_raw, sources_json, images_json, videos_json) vào danh sách này.
export const LIST_INDEX_COLUMNS = [
  'id',
  'title',
  'domain',
  'tech_type',
  'status',
  'scrolled_at',
  'added_date',
  'sheet_updated_at',
  'synced_at',
  'is_archived',
  'feasibility',
  'scale_tier',
  'is_shortlisted',
  'is_liked',
  'is_read',
  'read_at',
  'tags_json',
  'custom_tags',
  'location',
  'hardware',
  'software',
  'impact',
  'internal_note',
] as const;

export const LIST_INDEX_SQL = `SELECT ${LIST_INDEX_COLUMNS.join(', ')} FROM ai_solutions`;

/** Pha 2: đầy đủ cột, chỉ cho id của trang hiện tại. */
export const PAGE_ROWS_SQL = 'SELECT * FROM ai_solutions WHERE id = ANY($1::text[])';

export const DETAIL_ROW_SQL = 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1';

// Định nghĩa thẻ đọc một lần cho snapshot, dùng chung cho nhãn `/api/solutions` và số đếm `/api/tags`.
// Đúng 8 trường của `TagDefinitionDTO` (không `SELECT *`, không `created_at`/`updated_at`); test khoá với schema.
export const TAG_DEFINITION_COLUMNS = [
  'id',
  'group_key',
  'slug',
  'display_label',
  'color_hex',
  'sort_order',
  'is_active',
  'aliases',
] as const;

// Thứ tự nhóm và thẻ của `GET /api/tags`. Nhãn tự sắp lại theo id trong code, nên thứ tự này chỉ quyết định nhóm/thẻ.
export const TAG_DEFINITION_ORDER_BY = ['group_key', 'sort_order', 'display_label'] as const;

export const TAG_LABELS_SQL = `SELECT ${TAG_DEFINITION_COLUMNS.join(', ')} FROM tag_definitions ORDER BY ${TAG_DEFINITION_ORDER_BY.join(', ')}`;
