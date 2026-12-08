'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError } from '@/lib/api-client';
import { FEASIBILITY } from '@/lib/solution-view';
import { redirectToLogin } from '@/lib/use-resource';
import { useUnsavedWarning } from './use-unsaved-warning';

const LEVELS = ['pending', 'feasible', 'not_feasible'] as const;

type Notice = { kind: 'saved' | 'error'; text: string };

interface EvaluationPanelProps {
  solution: SolutionDTO;
  onSaved: (solution: SolutionDTO) => void;
}

/** Không autosave: feasibility và ghi chú chỉ được gửi cùng nhau khi bấm Lưu. */
function useEvaluation({ solution, onSaved }: EvaluationPanelProps) {
  const [feasibility, setFeasibility] = React.useState(solution.feasibility);
  const [note, setNote] = React.useState(solution.internalNote ?? '');
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<Notice>();
  const dirty = feasibility !== solution.feasibility || note !== (solution.internalNote ?? '');
  useUnsavedWarning(dirty);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (feasibility === 'not_feasible' && !note.trim()) {
      setNotice({ kind: 'error', text: 'Chọn "Không khả thi" thì phải ghi lý do.' });
      return;
    }
    setSaving(true);
    setNotice(undefined);
    try {
      const url = `/api/solutions/${encodeURIComponent(solution.id)}/evaluation`;
      const saved = await api.patch<SolutionDTO>(url, { feasibility, internal_note: note });
      onSaved(saved);
      setNote(saved.internalNote ?? '');
      setFeasibility(saved.feasibility);
      setNotice({ kind: 'saved', text: 'Đã lưu đánh giá.' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) redirectToLogin();
      const text = error instanceof ApiError ? error.message : 'Không lưu được đánh giá. Kiểm tra kết nối rồi thử lại.';
      setNotice({ kind: 'error', text });
    } finally {
      setSaving(false);
    }
  }

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setNotice(undefined);
  };
  return { feasibility, setFeasibility: edit(setFeasibility), note, setNote: edit(setNote), saving, notice, dirty, save };
}

export function EvaluationPanel(props: EvaluationPanelProps) {
  const form = useEvaluation(props);
  return (
    <Card className="p-4">
      <form onSubmit={form.save} aria-busy={form.saving} className="flex flex-col gap-3">
        <fieldset disabled={form.saving} className="flex flex-col">
          <legend className="mb-1 font-bold">Đánh giá</legend>
          {LEVELS.map((level) => (
            <label key={level} className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="radio"
                name="feasibility"
                value={level}
                checked={form.feasibility === level}
                onChange={() => form.setFeasibility(level)}
                className="size-5"
              />
              {FEASIBILITY[level].label}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor="internal-note">
            Ghi chú nội bộ{form.feasibility === 'not_feasible' ? ' (bắt buộc: nêu lý do không khả thi)' : ''}
          </Label>
          <Textarea
            id="internal-note"
            value={form.note}
            maxLength={10_000}
            disabled={form.saving}
            aria-required={form.feasibility === 'not_feasible'}
            onChange={(event) => form.setNote(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={form.saving}>{form.saving ? 'Đang lưu' : 'Lưu đánh giá'}</Button>
        {form.notice?.kind === 'error' ? (
          <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--danger-bg)] p-3 text-sm text-[var(--danger-ink)]">{form.notice.text}</p>
        ) : null}
        <p role="status" className="text-sm text-ink-muted">
          {form.notice?.kind === 'saved' ? form.notice.text : form.dirty ? 'Có thay đổi chưa lưu.' : ''}
        </p>
      </form>
    </Card>
  );
}
