'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FEASIBILITY } from '@/lib/solution-view';
import { EVALUATION_LEVELS, NOTE_MAX_LENGTH, useEvaluation } from '@/lib/use-evaluation';
import { useUnsavedWarning } from './use-unsaved-warning';

/** Lưu các trường người dùng đã sửa khi bấm Lưu (R-28). `dirtyRef` để bảng đầy đủ hỏi trước khi đóng. */
export function EvaluationPanel({ solution, dirtyRef }: { solution: SolutionDTO; dirtyRef?: { current: boolean } }) {
  const { saveEvaluation } = usePicks();
  const form = useEvaluation({ solution, saveEvaluation });
  useUnsavedWarning(form.dirty);
  React.useEffect(() => {
    if (!dirtyRef) return undefined;
    dirtyRef.current = form.dirty;
    // Form unmount (đang tải bài khác): không để cờ chưa lưu của form cũ làm bảng hỏi xác nhận oan.
    return () => { dirtyRef.current = false; };
  }, [dirtyRef, form.dirty]);
  return (
    <Card className="p-4">
      <form onSubmit={form.save} aria-busy={form.saving} className="flex flex-col gap-3">
        <fieldset disabled={form.saving} className="flex flex-col">
          <legend className="mb-1 font-bold">Đánh giá</legend>
          {EVALUATION_LEVELS.map((level) => (
            <label key={level} className="flex min-h-11 items-center gap-3 text-sm leading-normal">
              <input
                type="radio"
                name="feasibility"
                value={level}
                checked={form.feasibility === level}
                onChange={() => form.setFeasibility(level)}
                className="size-5 shrink-0"
              />
              <span className="min-w-0">{FEASIBILITY[level].label}</span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor="internal-note" className="leading-normal">
            Ghi chú nội bộ{form.feasibility === 'not_feasible' ? ' (bắt buộc: nêu lý do không khả thi)' : ''}
          </Label>
          <Textarea
            id="internal-note"
            className="min-w-0 leading-relaxed"
            value={form.note}
            maxLength={NOTE_MAX_LENGTH}
            disabled={form.saving}
            aria-required={form.feasibility === 'not_feasible'}
            onChange={(event) => form.setNote(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={form.saving || !form.dirty}>{form.saving ? 'Đang lưu' : 'Lưu đánh giá'}</Button>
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
