'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError } from '@/lib/api-client';
import { FEASIBILITY } from '@/lib/solution-view';

const LEVELS = ['pending', 'feasible', 'not_feasible'] as const;

type Notice = { kind: 'error'; text: string };

type Draft = { feasibility: SolutionDTO['feasibility']; note: string };

interface EvaluationPopoverProps {
  solution: SolutionDTO;
  onSaved: (solution: SolutionDTO) => void;
}

/**
 * Đánh giá nhanh ngay trên thẻ Library (CR-020): cùng API và quy tắc R-28 với
 * EvaluationPanel — không autosave, `not_feasible` bắt buộc ghi chú. Lỗi API giữ
 * nguyên bản nháp đang nhập để người dùng sửa rồi thử lại.
 */
export function EvaluationPopover({ solution, onSaved }: EvaluationPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft>();
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<Notice>();
  const id = React.useId();
  const server: Draft = { feasibility: solution.feasibility, note: solution.internalNote ?? '' };
  const { feasibility, note } = draft ?? server;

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
      setDraft(undefined);
      setOpen(false);
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Không lưu được đánh giá. Kiểm tra kết nối rồi thử lại.';
      setNotice({ kind: 'error', text });
    } finally {
      setSaving(false);
    }
  }

  function edit(change: Partial<Draft>) {
    const next = { feasibility, note, ...change };
    setDraft(next.feasibility === server.feasibility && next.note === server.note ? undefined : next);
    setNotice(undefined);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        // Huỷ/Esc: bỏ bản nháp + thông báo; dữ liệu đang nhập chỉ giữ lại khi dialog còn mở (lỗi API).
        if (!nextOpen) {
          setDraft(undefined);
          setNotice(undefined);
        }
      }}
    >
      <DialogTrigger
        aria-label={`Đánh giá: ${solution.title}`}
        className="gap-2 rounded-[var(--radius-md)] px-3 text-sm font-semibold hover:bg-surface-sage focus-visible:outline-2 focus-visible:outline-brand"
      >
        Đánh giá
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={save} aria-busy={saving} className="flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>Đánh giá: {solution.title}</DialogTitle>
            <DialogDescription>Chọn mức khả thi và ghi chú nội bộ — chỉ lưu khi bấm Lưu.</DialogDescription>
          </DialogHeader>
          <fieldset disabled={saving} className="flex flex-col">
            <legend className="mb-1 font-bold">Mức khả thi</legend>
            {LEVELS.map((level) => (
              <label key={level} className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="radio"
                  name={`${id}-feasibility`}
                  value={level}
                  checked={feasibility === level}
                  onChange={() => edit({ feasibility: level })}
                  className="size-5"
                />
                {FEASIBILITY[level].label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-note`}>
              Ghi chú nội bộ{feasibility === 'not_feasible' ? ' (bắt buộc: nêu lý do không khả thi)' : ''}
            </Label>
            <Textarea
              id={`${id}-note`}
              value={note}
              maxLength={10_000}
              disabled={saving}
              aria-required={feasibility === 'not_feasible'}
              onChange={(event) => edit({ note: event.target.value })}
            />
          </div>
          {notice ? (
            <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--danger-bg)] p-3 text-sm text-[var(--danger-ink)]">
              {notice.text}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose type="button" className="rounded-[var(--radius-md)] border border-line px-3 font-semibold">
              Huỷ
            </DialogClose>
            <Button type="submit" disabled={saving}>{saving ? 'Đang lưu' : 'Lưu'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
