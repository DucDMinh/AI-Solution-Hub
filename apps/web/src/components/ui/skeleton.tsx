import * as React from 'react';
import { cn } from '@/lib/utils';

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

export function Skeleton({ className, ...props }: SkeletonProps) {
  // Theo .sk của mẫu: dải gradient lavender 7px; cn() không merge nên không kèm bg-muted.
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-[7px] [background-image:linear-gradient(90deg,var(--lav-2),var(--surface-soft),var(--lav-2))]', className)}
      {...props}
    />
  );
}
