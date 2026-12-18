import * as React from 'react';
import { cn } from '@/lib/utils';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'min-h-24 w-full rounded-[var(--radius-md)] border border-input bg-surface px-[11px] py-[9px] text-base text-ink shadow-xs placeholder:text-ink-faint disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
});
