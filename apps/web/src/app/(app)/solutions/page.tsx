import * as React from 'react';
import { LibraryScreen } from '@/components/library/library-screen';

// Suspense: LibraryScreen đọc useSearchParams().
export default function LibraryPage() {
  return (
    <React.Suspense>
      <LibraryScreen variant="library" />
    </React.Suspense>
  );
}
