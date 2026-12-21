import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import type { LibraryQuery, LibraryView } from '@/lib/library-query';
import type { useResource } from '@/lib/use-resource';
import type { TagOption } from '@/lib/use-tags';
import { EmptyResults, type OtherTab } from './library-empty-results';
import type { OpenQuickViewHandler } from './solution-card';
import { SolutionGrid, SolutionGridSkeleton } from './solution-grid';

export type Page = { data: SolutionDTO[]; pagination: { total: number; totalPages: number } };
export type LoadedPage = Page & { fetchedBefore: number };
export type ResourceState = ReturnType<typeof useResource<LoadedPage>>;

interface LibraryResultsProps {
  query: LibraryQuery;
  view: LibraryView;
  domains: TagOption[];
  tagLabels: TagOption[];
  resource: ResourceState;
  data: LoadedPage | undefined;
  /** Bài còn trong danh sách sau khi áp thay đổi chưa lưu (`visibleSolutions`). */
  shown: SolutionDTO[];
  onClear: () => void;
  onToggleTag: (slug: string) => void;
  onOpen: OpenQuickViewHandler;
  /** Bảng xem nhanh đang đứng cạnh lưới (từ xl). */
  beside: boolean;
  /** Bài đang mở trong bảng xem nhanh, để đánh dấu thẻ. */
  activeId?: string;
  otherTab?: OtherTab;
}

/** Hiển thị một trang của danh sách trong phạm vi đang mở. */
export function LibraryResults({ onClear, resource, data, shown, otherTab, ...gridProps }: LibraryResultsProps) {
  const { query } = gridProps;
  const total = data?.pagination.total ?? 0;

  if (resource.status === 'loading') return <SolutionGridSkeleton />;
  if (resource.status === 'error') return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={resource.reload} />;
  if (!data) return <SolutionGridSkeleton />;
  if (total === 0) return <EmptyResults query={query} onClear={onClear} otherTab={otherTab} />;
  // Trang vượt tổng hoặc cả trang vừa bị ẩn: giữ skeleton tới khi tải lại xong, không báo "không có kết quả" sai.
  if (shown.length === 0) {
    // Cả trang bị ẩn và lượt tải nền lỗi: cho thử lại thay vì skeleton mãi; đang tải nền thì vẫn skeleton.
    if (resource.refreshFailed) return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={resource.reload} />;
    return <SolutionGridSkeleton />;
  }
  return <SolutionGrid solutions={shown} {...gridProps} />;
}
