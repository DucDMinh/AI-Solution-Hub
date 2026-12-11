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

export function tagOptions(groups: TagGroup[], ...groupKeys: string[]): TagOption[] {
  return groups.filter((group) => groupKeys.includes(group.groupKey)).flatMap((group) => group.tags.filter((tag) => tag.slug));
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
