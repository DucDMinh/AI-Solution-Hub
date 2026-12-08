import * as React from 'react';
import { cn } from '@/lib/utils';

export type Strength = 'weak' | 'medium' | 'strong';

/** Yếu = chưa đạt policy (≥8 ký tự, có số). */
export function passwordStrength(password: string): Strength {
  if (password.length < 8 || !/\d/.test(password)) return 'weak';
  const extras = [password.length >= 12, /[A-Z]/.test(password) && /[a-z]/.test(password), /[^A-Za-z0-9]/.test(password)];
  return extras.filter(Boolean).length >= 2 ? 'strong' : 'medium';
}

const LEVEL: Record<Strength, { text: string; width: string; color: string }> = {
  weak: { text: 'Yếu', width: 'w-1/3', color: 'bg-[var(--danger-ink)]' },
  medium: { text: 'Vừa', width: 'w-2/3', color: 'bg-[var(--warn-ink)]' },
  strong: { text: 'Mạnh', width: 'w-full', color: 'bg-[var(--success-ink)]' },
};

export function StrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const level = LEVEL[passwordStrength(password)];
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden="true" className="h-1 flex-1 rounded-[var(--radius-pill)] bg-muted">
        <div className={cn('h-1 rounded-[var(--radius-pill)]', level.width, level.color)} />
      </div>
      <p className="text-xs text-ink-muted">Độ mạnh: {level.text}</p>
    </div>
  );
}
