'use client';

import * as React from 'react';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { LIBRARY_PATH } from '@/lib/library-paths';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <EmptyState
        icon={TriangleAlert}
        headingLevel="h1"
        title="Đã xảy ra lỗi"
        description="Không tải được nội dung. Thử lại hoặc quay về Thư viện giải pháp."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button onClick={reset}>Thử lại</Button>
            <Link
              href={LIBRARY_PATH}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-line px-4 text-sm font-semibold"
            >
              Về Thư viện
            </Link>
          </div>
        }
      />
    </main>
  );
}
