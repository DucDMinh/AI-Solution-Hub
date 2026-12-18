import { SlotFullView } from '@/components/detail/full-view-panel';
import { detailContextQueryString, parseLibraryQuery, tabFromUrl } from '@/lib/library-query';

interface FullDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Mở từ trong app (soft navigation): chặn `/solutions/[id]` và đưa bảng vào slot @full, nền giữ màn đang mở (Q7). */
export default async function InterceptedDetailPage({ params, searchParams }: FullDetailPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const detailQuery = detailContextQueryString(parseLibraryQuery(query), tabFromUrl(query.status));
  return <SlotFullView id={decodeURIComponent(id)} query={detailQuery} />;
}
