import * as React from 'react';
import { DirectFullView } from '@/components/detail/full-view-panel';
import { detailContextQueryString, parseLibraryQuery, tabFromUrl } from '@/lib/library-query';

interface DetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DetailPage({ params, searchParams }: DetailPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // Không mang trang: link quay lại/bài trước/bài tiếp giữ filter ngày nhưng không mang trang.
  // Giữ `status=<tab>` từ URL (kể cả `new`) để ngữ cảnh tab không bị chuẩn hoá mất (CR-050).
  // Mở thẳng hoặc tải lại (D1): nền là Thư viện, bảng nằm trên.
  const detailQuery = detailContextQueryString(parseLibraryQuery(query), tabFromUrl(query.status));
  return <DirectFullView id={decodeURIComponent(id)} query={detailQuery} />;
}
