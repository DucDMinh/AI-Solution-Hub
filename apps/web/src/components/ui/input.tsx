import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ className, type = 'text', ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-11 w-full rounded-[var(--radius-md)] border border-input bg-surface px-[11px] py-[9px] text-base text-ink shadow-xs placeholder:text-ink-faint disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
});
