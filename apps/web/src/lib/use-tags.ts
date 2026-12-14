'use client';

import { api } from './api-client';
import { libraryFacetParams, type LibrarySection } from './library-query';
import { useResource, type ResourceOptions } from './use-resource';

export interface TagOption {
  slug: string;
  displayLabel: string;
  colorHex?: string | null;
  isActive?: boolean;
  aliases?: string[];
  /** Số solution chưa archive mang giá trị này (`GET /api/tags`). */
  count?: number;
}

export interface TagGroup {
  groupKey: string;
  tags: TagOption[];
}

/** Danh mục tag từ API. Lỗi hoặc đang tải thì trả rỗng: UI rơi về slug, không chặn màn hình. */
export function useTagGroups(options?: ResourceOptions): TagGroup[] {
  const groups = useResource('tags', () => api.get<TagGroup[]>('/api/tags'), options);
  return groups.status === 'ready' && Array.isArray(groups.data) ? groups.data : [];
}

/** Số đếm Lĩnh vực/Thẻ theo phạm vi của mục, gộp hai tab ở trang chủ. */
export function useScopedTagCounts(section: LibrarySection, membershipRevision: number) {
  const path = `/api/tags?${libraryFacetParams(section)}`;
  const resource = useResource(`${path}:${membershipRevision}`, () => api.get<TagGroup[]>(path), { swr: true });
  const ready = resource.status === 'ready' && Array.isArray(resource.data);
  return { groups: ready ? resource.data : [], ready };
}

/**
 * Thẻ của các nhóm, theo đúng thứ tự tham số: nhóm đứng trước được `findTag` ưu tiên.
 * Thứ tự nhóm API trả về (ORDER BY group_key đặt custom trước device) không được dùng để tra cứu.
 */
export function tagOptions(groups: TagGroup[], ...groupKeys: string[]): TagOption[] {
  return groupKeys.flatMap((key) => groups.filter((group) => group.groupKey === key).flatMap((group) => group.tags.filter((tag) => tag.slug)));
}

/** Thẻ dùng cho màu và tên chung (thẻ giải pháp, bộ lọc, Chi tiết): device_tag trước, rồi custom_tag. */
export function resolveTag(groups: TagGroup[], value: string): TagOption | undefined {
  return findTag(tagOptions(groups, 'device_tag', 'custom_tag'), value);
}

export interface TagIdentity {
  id: number | null;
  groupKey: string;
  slug: string;
}

/**
 * Màu (chữ thường) của mọi thẻ đang có, trừ chính thẻ `editing`. Editor dùng để ẩn màu gợi ý
 * đã thuộc thẻ khác; chính thẻ đang sửa giữ màu của nó để chọn lại được.
 * Định danh theo `id`; khi thiếu id thì theo cặp `groupKey` + `slug`, vì cùng slug có thể nằm ở hai nhóm.
 */
export function takenColors(
  groups: ReadonlyArray<{
    groupKey: string;
    tags: ReadonlyArray<{ id?: number | null; slug: string; colorHex?: string | null }>;
  }>,
  editing?: TagIdentity,
): string[] {
  const colors: string[] = [];
  for (const group of groups) {
    for (const tag of group.tags) {
      if (tag.colorHex && !isSameTag(group.groupKey, tag, editing)) colors.push(tag.colorHex.toLowerCase());
    }
  }
  return colors;
}

function isSameTag(
  groupKey: string,
  tag: { id?: number | null; slug: string },
  editing: TagIdentity | undefined,
): boolean {
  if (!editing) return false;
  const tagId = tag.id ?? null;
  if (tagId !== null && editing.id !== null) return tagId === editing.id;
  return groupKey === editing.groupKey && tag.slug === editing.slug;
}

export function labelFor(options: TagOption[], slug: string): string {
  return findTag(options, slug)?.displayLabel ?? slug;
}

export function findTag(options: TagOption[], value: string): TagOption | undefined {
  const key = value.toLowerCase();
  return options.find((option) => option.slug.toLowerCase() === key) ??
    options.find((option) => option.displayLabel.toLowerCase() === key ||
      option.aliases?.some((alias) => alias.toLowerCase() === key));
}
