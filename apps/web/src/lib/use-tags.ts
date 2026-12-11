'use client';

import { api } from './api-client';
import type { LibraryTab, ReadScope } from './library-query';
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

/** Chỉ dùng để đếm trong Library; tên và danh mục tiếp tục đọc từ API không có phạm vi. `tab` chỉ có ở trang chủ (CR-050). */
export function useScopedTagCounts(readScope: ReadScope, tab: LibraryTab | undefined) {
  const status = tab === undefined ? '' : `&status=${tab}`;
  const path = `/api/tags?read=${readScope}${status}`;
  const resource = useResource(path, async () => readScope === undefined ? [] : api.get<TagGroup[]>(path), { swr: true });
  return {
    groups: resource.status === 'ready' && Array.isArray(resource.data) ? resource.data : [],
    refresh: resource.refresh,
  };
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
