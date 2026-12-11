import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'success' | 'warn' | 'danger' | 'info' | 'info-strong';
}

const variantClass: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-brand-soft text-brand',
  secondary: 'bg-secondary text-secondary-foreground',
  outline: 'border border-input text-ink-muted',
  success: 'bg-[var(--success-bg)] text-[var(--success-ink)]',
  warn: 'bg-[var(--warn-bg)] text-[var(--warn-ink)]',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger-ink)]',
  info: 'bg-[var(--info-bg)] text-[var(--info-ink)]',
  'info-strong': 'bg-[var(--info-ink)] text-surface',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-5 items-center rounded-[var(--radius-sm)] px-2 py-0.5 text-xs',
        variant === 'info-strong' ? 'font-bold' : 'font-semibold',
        variantClass[variant],
        className,
      )}
      {...props}
    />
  );
}
