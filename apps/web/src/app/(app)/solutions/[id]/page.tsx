import * as React from 'react';
import { DetailScreen } from '@/components/detail/detail-screen';
import { libraryQueryString, parseLibraryQuery } from '@/lib/library-query';

interface DetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DetailPage({ params, searchParams }: DetailPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <DetailScreen id={decodeURIComponent(id)} query={libraryQueryString(parseLibraryQuery(query))} />;
}
