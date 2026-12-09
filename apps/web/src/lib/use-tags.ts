'use client';

import { api } from './api-client';
import { useResource } from './use-resource';

export interface TagOption {
  slug: string;
  displayLabel: string;
  /** Số solution chưa archive mang giá trị này (`GET /api/tags`). */
  count?: number;
}

export interface TagGroup {
  groupKey: string;
  tags: TagOption[];
}

/** Danh mục tag từ API. Lỗi hoặc đang tải thì trả rỗng: UI rơi về slug, không chặn màn hình. */
export function useTagGroups(): TagGroup[] {
  const groups = useResource('tags', () => api.get<TagGroup[]>('/api/tags'));
  return groups.status === 'ready' && Array.isArray(groups.data) ? groups.data : [];
}

export function tagOptions(groups: TagGroup[], ...groupKeys: string[]): TagOption[] {
  return groups.filter((group) => groupKeys.includes(group.groupKey)).flatMap((group) => group.tags.filter((tag) => tag.slug));
}

export function labelFor(options: TagOption[], slug: string): string {
  return options.find((option) => option.slug === slug)?.displayLabel ?? slug;
}
