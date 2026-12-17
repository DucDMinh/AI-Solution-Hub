import * as React from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ErrorCallout({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    // Theo .callout của mẫu: radius 10px, padding 12px 14px.
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-[10px] bg-[var(--danger-bg)] px-3.5 py-3 text-[var(--danger-ink)]">
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      <p className="min-w-0 flex-1">{message}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry}>
          Thử lại
        </Button>
      ) : null}
    </div>
  );
}
