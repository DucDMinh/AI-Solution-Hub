import type { TagDefinitionDTO, TagGroupDTO, TagGroupKey, TagItemDTO } from '@aih/contracts';
import { solutionTagLabels, stringList, tagLookupKey, tagSlugs } from '../solutions/list-query.ts';
import { homeStatus } from '../solutions/home-status.ts';

/** Nhóm trùng tên một cột của solution: giá trị nằm ở cột đó, không nằm trong mảng tag. */
const COLUMN_GROUPS = ['domain', 'tech_type', 'scale_tier'] as const;

/** Cột chỉ mục nhẹ (`LIST_INDEX_COLUMNS`) mà việc đếm cần; hàng đầy đủ của solution cũng thoả kiểu này. */
export type SolutionTagRow = Record<(typeof COLUMN_GROUPS)[number], string | null> & {
  tags_json: unknown;
  custom_tags: unknown;
  is_archived: boolean;
  is_read?: boolean;
  is_shortlisted?: boolean;
  is_liked?: boolean;
  status: string;
  scrolled_at?: string | Date | null;
};

/** Phạm vi đếm số bài; `undefined` ở mỗi trường nghĩa là không lọc theo trường đó. */
export interface TagCountScope {
  home?: boolean;
  read?: boolean;
  shortlisted?: boolean;
  liked?: boolean;
  /** Chỉ đếm bài có một trong các trạng thái (CR-050); không đổi danh sách nhóm và thẻ. */
  statuses?: readonly string[];
}

type CountedSolution = SolutionTagRow & { filterTags: Set<string> };

/** Cột chứa tag tự do và nhóm trả về cho tag không có definition. */
const FREE_TAG_SOURCES = [
  { column: 'tags_json', groupKey: 'device_tag' },
  { column: 'custom_tags', groupKey: 'custom_tag' },
] as const;

/** Thêm vào cuối nhóm các tag chỉ có trong dữ liệu (SPECIFICATIONS §13 mục 11). */
function appendUndefinedTags(
  groups: Map<TagGroupKey, TagItemDTO[]>,
  definitions: readonly TagDefinitionDTO[],
  liveSolutions: CountedSolution[],
  countedSolutions: CountedSolution[],
): void {
  // Khớp definition ở bất kỳ nhóm nào (kể cả đang ẩn) thì không trả lặp.
  const defined = new Set(
    definitions.flatMap((tag) => [tag.slug, tag.display_label, ...stringList(tag.aliases)]).map((name) => tagLookupKey(name)),
  );

  for (const { column, groupKey } of FREE_TAG_SOURCES) {
    const found = new Map<string, string>();
    for (const row of liveSolutions) {
      for (const value of stringList(row[column])) {
        const key = tagLookupKey(value);
        if (!defined.has(key) && !found.has(key)) found.set(key, value);
      }
    }
    if (found.size === 0) continue;

    const list = groups.get(groupKey) ?? [];
    let sortOrder = Math.max(0, ...definitions.filter((tag) => tag.group_key === groupKey).map((tag) => tag.sort_order));
    for (const [key, slug] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
      sortOrder += 1;
      // Đếm trên cả hai cột, giống cách filter theo tag và đếm tag có definition.
      const count = countedSolutions.filter((row) => row.filterTags.has(key)).length;
      list.push({ id: null, groupKey, slug, displayLabel: slug, colorHex: null, sortOrder, isActive: true, aliases: [], count });
    }
    groups.set(groupKey, list);
  }
}

/** Đầu vào đếm thẻ: định nghĩa đã sắp như `GET /api/tags`, và chỉ mục nhẹ của mọi bài (kể cả archived). */
export interface TagCountSnapshot {
  definitions: readonly TagDefinitionDTO[];
  rows: readonly SolutionTagRow[];
}

/** Nhóm và đếm thẻ từ snapshot cache, không I/O. Logic đếm giữ nguyên bản đọc DB trước đây (CR-062). */
export function buildTagGroups(snapshot: TagCountSnapshot, scope: TagCountScope = {}): TagGroupDTO[] {
  const { definitions } = snapshot;
  const labels = solutionTagLabels([...definitions].sort((a, b) => a.id - b.id));
  const liveSolutions: CountedSolution[] = [];
  for (const row of snapshot.rows) {
    if (row.is_archived) continue;
    liveSolutions.push({ ...row, filterTags: new Set(tagSlugs(row, labels).map((name) => tagLookupKey(name))) });
  }
  const countedSolutions = liveSolutions.filter((row) => (
    (scope.read === undefined || (row.is_read ?? false) === scope.read) &&
    (scope.shortlisted === undefined || (row.is_shortlisted ?? false) === scope.shortlisted) &&
    (scope.liked === undefined || (row.is_liked ?? false) === scope.liked) &&
    (!scope.statuses || scope.statuses.includes(scope.home ? homeStatus(row) : row.status))
  ));

  const groups = new Map<TagGroupKey, TagItemDTO[]>();
  for (const tag of definitions) {
    const aliases = stringList(tag.aliases);
    const column = COLUMN_GROUPS.find((name) => name === tag.group_key);
    const acceptedNames = new Set([tag.slug, tag.display_label, ...aliases].map((name) => tagLookupKey(name)));
    const count = countedSolutions.filter((row) => (
      column ? acceptedNames.has(tagLookupKey(row[column] ?? '')) : row.filterTags.has(tagLookupKey(tag.slug))
    )).length;
    const item: TagItemDTO = {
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
  appendUndefinedTags(groups, definitions, liveSolutions, countedSolutions);
  return [...groups.entries()].map(([groupKey, tags]) => ({ groupKey, tags }));
}
