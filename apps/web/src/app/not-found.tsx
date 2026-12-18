import * as React from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { LIBRARY_PATH } from '@/lib/library-paths';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <EmptyState
        icon={Compass}
        headingLevel="h1"
        title="Không tìm thấy trang"
        description="Địa chỉ này không tồn tại hoặc màn hình chưa được phát hành."
        action={
          <Link href={LIBRARY_PATH} className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-primary px-4 text-sm font-medium text-primary-foreground">
            Về Thư viện
          </Link>
        }
      />
    </main>
  );
}
