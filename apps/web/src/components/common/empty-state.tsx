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
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-xl)] border border-dashed border-line-strong bg-surface-muted px-4 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-[var(--radius-lg)] bg-surface-sage text-brand">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <Heading className="text-xl font-bold">{title}</Heading>
      <p className="max-w-[52ch] text-ink-muted">{description}</p>
      {action}
    </div>
  );
}
