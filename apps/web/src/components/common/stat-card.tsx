import * as React from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** `value` undefined = đang tải; chuỗi dùng cho trạng thái không có số (vd "—"). */
export function StatCard({ label, value }: { label: string; value: number | string | undefined }) {
  return (
    // Theo .stat của mẫu: cao 82px, nhãn 12px ink-soft, số 23px đậm.
    <Card className="flex min-h-[82px] flex-col justify-center gap-1 px-[13px] py-3 shadow-sm">
      <p className="text-xs text-ink-soft">{label}</p>
      {value === undefined ? (
        <Skeleton className="h-7 w-12" />
      ) : (
        <p className="text-[1.4375rem] leading-tight font-bold tabular-nums">{value}</p>
      )}
    </Card>
  );
}
