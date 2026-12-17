import * as React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  headingLevel?: 'h1' | 'h2';
}

export function EmptyState({ icon: Icon, title, description, action, headingLevel: Heading = 'h2' }: EmptyStateProps) {
  return (
    // Theo .empty của mẫu: viền đứt 1.5px, radius 12px, nền surface, padding 32px 18px.
    <div className="flex flex-col items-center gap-2 rounded-[12px] border-[1.5px] border-dashed border-line-strong bg-surface px-[18px] py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-[var(--radius-lg)] bg-lav text-brand">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <Heading className="text-xl font-bold">{title}</Heading>
      <p className="max-w-[52ch] text-ink-muted">{description}</p>
      {action}
    </div>
  );
}
