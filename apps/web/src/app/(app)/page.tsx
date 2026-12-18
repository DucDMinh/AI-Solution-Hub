import * as React from 'react';
import { LibraryScreen } from '@/components/library/library-screen';

// Suspense: LibraryScreen đọc useSearchParams().
export default function HomePage() {
  return (
    <React.Suspense>
      <LibraryScreen variant="home" />
    </React.Suspense>
  );
}
