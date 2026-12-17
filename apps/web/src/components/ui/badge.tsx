import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'success' | 'warn' | 'danger' | 'info' | 'info-strong';
}

// Theo .tag của mẫu NTA v2 (pill 22px, nền lav-2, chữ brand-ink). Cỡ chữ giữ 12px (sàn đọc của design-tokens §12).
const variantClass: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-lav-2 text-brand-ink',
  secondary: 'bg-secondary text-secondary-foreground',
  outline: 'border border-line-strong text-ink-muted',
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
        'inline-flex h-[22px] items-center rounded-full px-2.5 text-xs whitespace-nowrap',
        variant === 'info-strong' ? 'font-bold' : 'font-medium',
        variantClass[variant],
        className,
      )}
      {...props}
    />
  );
}
