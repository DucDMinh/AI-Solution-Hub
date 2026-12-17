'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { SearchBox } from '@/components/library/search-box';
import { LIBRARY_PATH } from '@/lib/library-paths';

export const TopbarSearchSlot = React.createContext<HTMLDivElement | null>(null);

export function TopbarSearch() {
  const router = useRouter();

  return (
    <SearchBox value="" live={false} onSearch={(value) => {
      const query = value.trim();
      router.push(query ? LIBRARY_PATH + '?' + new URLSearchParams({ search: query }) : LIBRARY_PATH);
    }} />
  );
}
