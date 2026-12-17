'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpenCheck, Search, Sheet } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { LIBRARY_PATH } from '@/lib/library-paths';
import { librarySection, PILL_FILTER_KEYS, type LibraryQuery, type LibraryTab } from '@/lib/library-query';
import { OtherTabEmpty } from './library-tabs';
import { SolutionGridSkeleton } from './solution-grid';

/** Tab kia của trang chủ: `loading` chưa biết còn bài hay không, `error` không kèm số (CR-050). */
export interface OtherTab {
  tab: LibraryTab;
  status: 'loading' | 'ready' | 'error';
  total: number | undefined;
  onSwitch: (tab: LibraryTab) => void;
}

/** Trạng thái rỗng của danh sách. Chỉ báo "đã đọc hết" khi tab kia đã đếm được đúng 0 bài. */
export function EmptyResults({ query, onClear, otherTab }: { query: LibraryQuery; onClear: () => void; otherTab?: OtherTab }) {
  const { readCount, readRevision } = usePicks();
  const section = librarySection(query);
  const search = query.search.trim();
  // Khoảng ngày là điều kiện đang lọc (CR-016), tính cả khi chỉ có một đầu.
  const filtered = PILL_FILTER_KEYS.some((key) => key !== section && query[key]) || Boolean(query.updatedFrom || query.updatedTo);
  if (otherTab?.status === 'loading') return <SolutionGridSkeleton />;
  if (otherTab?.status === 'error') return <OtherTabEmpty otherTab={otherTab.tab} onSwitch={otherTab.onSwitch} />;
  if (otherTab && (otherTab.total ?? 0) > 0) {
    return <OtherTabEmpty otherTab={otherTab.tab} otherTotal={otherTab.total} onSwitch={otherTab.onSwitch} />;
  }
  if (!search && !filtered) {
    if (section !== 'home') {
      return <EmptyState icon={Search} title="Không tìm thấy giải pháp phù hợp" description="Mục này chưa có giải pháp." />;
    }
    if (readCount === 0 && readRevision === 0) {
      return <EmptyState icon={Sheet} title="Chưa có dữ liệu giải pháp" description="Chạy lệnh seed để nạp dữ liệu mẫu, rồi tải lại trang." />;
    }
    return (
      <EmptyState
        icon={BookOpenCheck}
        title="Không còn giải pháp chưa đọc"
        description="Bạn có thể mở mục Đã đọc để xem lại các giải pháp."
        action={<Link href={`${LIBRARY_PATH}?read=1`} className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-brand-hover">Xem mục Đã đọc</Link>}
      />
    );
  }
  return (
    <EmptyState
      icon={Search}
      title="Không tìm thấy giải pháp phù hợp"
      description={filtered ? 'Không có kết quả cho các điều kiện đang lọc.' : `Không có kết quả cho "${search}".`}
      action={<Button onClick={onClear}>{filtered ? 'Xoá bộ lọc' : 'Xoá tìm kiếm'}</Button>}
    />
  );
}
