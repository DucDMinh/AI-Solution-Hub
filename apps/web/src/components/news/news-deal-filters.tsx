import * as React from 'react';
import { Search } from 'lucide-react';
import { NEWS_DEALS_SEARCH_MAX_LENGTH, type NewsClusterOptionsResponse } from '@aih/contracts';
import { LibrarySelect } from '@/components/library/library-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiEnvelope } from '@/lib/api-client';
import type { DealFilter } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';

export const NEWS_DEAL_GROUP_LABELS: Record<DealFilter, string> = {
  all: 'Tất cả nhóm',
  image: 'Ảnh (API)',
  chat: 'Chat & Gói thuê bao',
};
const GROUP_OPTIONS: readonly { value: DealFilter; label: string }[] = [
  { value: 'all', label: NEWS_DEAL_GROUP_LABELS.all },
  { value: 'image', label: NEWS_DEAL_GROUP_LABELS.image },
  { value: 'chat', label: NEWS_DEAL_GROUP_LABELS.chat },
];
const CLUSTER_OPTIONS_PAGE_SIZE = 100;
interface ClusterOption {
  value: string;
  label: string;
  description?: string;
}
const ALL_CLUSTERS: ClusterOption = { value: '', label: 'Tất cả cụm tin' };

async function loadClusterOptions() {
  const options = new Map<string, ClusterOption>();
  let page = 1;
  let totalPages: number;
  do {
    const result = await apiEnvelope<NewsClusterOptionsResponse>(`/api/news/cluster-options?page=${page}&pageSize=${CLUSTER_OPTIONS_PAGE_SIZE}`);
    for (const { code, title } of result.data) options.set(code, { value: code, label: code, description: title });
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return [...options.values()];
}

function ClusterFilter({ code, onSelect }: { code: string; onSelect: (code: string) => void }) {
  const resource = useResource('news-cluster-options', loadClusterOptions);
  const options = [ALL_CLUSTERS, ...(resource.status === 'ready' ? resource.data : [])];
  const selected: ClusterOption = options.find((option) => option.value === code) ?? { value: code, label: code };
  if (!options.includes(selected)) options.push(selected);
  const displayValue = selected.description ? `${selected.label} · ${selected.description}` : selected.label;

  return (
    <div className="min-w-0">
      <div className="grid min-w-0 gap-1.5">
        <span className="text-sm font-semibold">Cụm tin</span>
        <LibrarySelect label="Cụm tin" displayValue={displayValue} options={options} selected={[code]} onSelect={onSelect} />
      </div>
      {resource.status === 'loading' ? <p role="status" className="mt-1 text-xs text-ink-muted">Đang tải cụm tin…</p> : null}
      {resource.status === 'error' ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted">
          <span>Không tải được cụm tin.</span>
          <Button variant="ghost" size="sm" onClick={resource.reload}>Thử lại cụm tin</Button>
        </div>
      ) : null}
    </div>
  );
}

interface NewsDealFiltersProps {
  keyword: string;
  code: string;
  group: DealFilter;
  canClear: boolean;
  searchInput: React.Ref<HTMLInputElement>;
  onKeywordChange: (keyword: string) => void;
  onClusterChange: (code: string) => void;
  onGroupChange: (group: DealFilter) => void;
  onClear: () => void;
}

export function NewsDealFilters({
  keyword, code, group, canClear, searchInput, onKeywordChange, onClusterChange, onGroupChange, onClear,
}: NewsDealFiltersProps) {
  return (
    <div role="group" aria-label="Tìm và lọc deal" className="grid min-w-0 items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-3 shadow-sm min-[501px]:grid-cols-2 sm:p-[1.125rem] lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.15fr)_minmax(0,.83fr)_auto]">
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold min-[501px]:col-span-2 lg:col-span-1">
        Tìm kiếm deal
        <span className="relative block min-w-0">
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-ink-muted" />
          <Input ref={searchInput} type="search" value={keyword} maxLength={NEWS_DEALS_SEARCH_MAX_LENGTH}
            placeholder="Tên deal, nhà cung cấp hoặc nội dung…" autoComplete="off" className="pl-9 font-normal"
            onChange={(event) => onKeywordChange(event.target.value)} />
        </span>
      </label>
      <ClusterFilter code={code} onSelect={onClusterChange} />
      <div className="grid min-w-0 gap-1.5">
        <span className="text-sm font-semibold">Nhóm</span>
        <LibrarySelect label="Nhóm" displayValue={NEWS_DEAL_GROUP_LABELS[group]} options={GROUP_OPTIONS}
          selected={[group]} onSelect={onGroupChange} />
      </div>
      <Button variant="outline" className="justify-self-start lg:mt-[1.625rem]" disabled={!canClear} onClick={onClear}>Xóa lọc</Button>
    </div>
  );
}
