import * as React from 'react';
import { Table } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorCallout } from './error-callout';

interface DataTableProps {
  label: string;
  state: 'loading' | 'error' | 'empty' | 'ready';
  emptyMessage?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

/** Wrapper cuộn ngang (role="region" tabindex=0 do `Table` cung cấp) + trạng thái chung design §4. */
export function DataTable({ label, state, emptyMessage = 'Chưa có dữ liệu.', onRetry, children }: DataTableProps) {
  if (state === 'loading') {
    return (
      <div aria-busy="true" aria-label={label} className="flex flex-col gap-2">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-11 w-full" />
        ))}
      </div>
    );
  }
  if (state === 'error') return <ErrorCallout message={`Không tải được ${label}.`} onRetry={onRetry} />;
  if (state === 'empty') {
    return <p className="rounded-[var(--radius-lg)] border-[1.5px] border-dashed border-line-strong bg-surface px-[1.125rem] py-8 text-center text-ink-muted">{emptyMessage}</p>;
  }
  return <Table aria-label={label}>{children}</Table>;
}
