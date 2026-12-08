import * as React from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** `value` undefined = đang tải; chuỗi dùng cho trạng thái không có số (vd "—"). */
export function StatCard({ label, value }: { label: string; value: number | string | undefined }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-ink-muted">{label}</p>
      {value === undefined ? (
        <Skeleton className="mt-2 h-8 w-12" />
      ) : (
        <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      )}
    </Card>
  );
}
