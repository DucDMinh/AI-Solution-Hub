'use client';

import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { PortfolioSettings } from './portfolio-document';

const OPTIONS = [
  ['includeImages', 'Ảnh'],
  ['includeSummaryTable', 'Bảng tổng hợp'],
  ['includeNotes', 'Ghi chú nội bộ'],
] as const;

export function PortfolioSettingsForm({ settings, onChange }: {
  settings: PortfolioSettings;
  onChange: (settings: PortfolioSettings) => void;
}) {
  const id = React.useId();
  const set = (patch: Partial<PortfolioSettings>) => onChange({ ...settings, ...patch });
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-3 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm print:hidden">
      <h2 id={`${id}-heading`} className="border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold">Cấu hình hồ sơ</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-title`}>Tên hồ sơ</Label>
          <Input id={`${id}-title`} value={settings.title} onChange={(event) => set({ title: event.target.value })} />
        </div>
        <div>
          <Label htmlFor={`${id}-creator`}>Đơn vị / người lập</Label>
          <Input id={`${id}-creator`} value={settings.creator} onChange={(event) => set({ creator: event.target.value })} />
        </div>
      </div>
      <div>
        <Label htmlFor={`${id}-introduction`}>Lời mở đầu</Label>
        <Textarea id={`${id}-introduction`} value={settings.introduction} onChange={(event) => set({ introduction: event.target.value })} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {OPTIONS.map(([key, label]) => (
          <div key={key} className="flex items-center gap-1">
            <Switch id={`${id}-${key}`} autoComplete="off" checked={settings[key]} onCheckedChange={(checked) => set({ [key]: checked })} />
            <Label htmlFor={`${id}-${key}`}>{label}</Label>
          </div>
        ))}
      </div>
    </section>
  );
}
