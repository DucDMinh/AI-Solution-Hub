'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FEASIBILITY } from '@/lib/solution-view';
import { EVALUATION_LEVELS, NOTE_MAX_LENGTH, useEvaluation } from '@/lib/use-evaluation';

const NOTICE_CLASS = 'rounded-[var(--radius-md)] bg-[var(--danger-bg)] p-3 text-sm text-[var(--danger-ink)]';
const TRIGGER_CLASS =
  'gap-2 rounded-[var(--radius-md)] px-3 text-sm font-semibold hover:bg-surface-sage focus-visible:outline-2 focus-visible:outline-brand';

interface EvaluationDialogProps {
  solution: SolutionDTO;
  onSaved: (solution: SolutionDTO) => void;
}

interface FieldsProps {
  id: string;
  feasibility: SolutionDTO['feasibility'];
  note: string;
  saving: boolean;
  onFeasibility: (value: SolutionDTO['feasibility']) => void;
  onNote: (value: string) => void;
}

/** 3 trạng thái + ô ghi chú — phần hiển thị thuần túy, không tự lưu. */
function Fields({ id, feasibility, note, saving, onFeasibility, onNote }: FieldsProps) {
  return (
    <>
      <fieldset disabled={saving} className="flex flex-col">
        <legend className="mb-1 font-bold">Mức khả thi</legend>
        {EVALUATION_LEVELS.map((level) => (
          <label key={level} className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="radio"
              name={`${id}-feasibility`}
              value={level}
              checked={feasibility === level}
              onChange={() => onFeasibility(level)}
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
          maxLength={NOTE_MAX_LENGTH}
          disabled={saving}
          aria-required={feasibility === 'not_feasible'}
          onChange={(event) => onNote(event.target.value)}
        />
      </div>
    </>
  );
}

/**
 * Đánh giá nhanh ngay trên thẻ Library (CR-020): cùng API và quy tắc R-28 với
 * EvaluationPanel — dùng Dialog sẵn có; lỗi API giữ nguyên bản nháp đang nhập.
 */
export function EvaluationDialog({ solution, onSaved }: EvaluationDialogProps) {
  const [open, setOpen] = React.useState(false);
  const evaluation = useEvaluation({ solution, onSaved });
  const { feasibility, note, saving, notice, setFeasibility, setNote } = evaluation;
  const id = React.useId();

  // Đóng chỉ khi lưu thành công; thất bại thì giữ dialog + dữ liệu đang nhập.
  const submit = async (event: React.FormEvent) => {
    if (await evaluation.save(event)) {
      evaluation.reset();
      setOpen(false);
    }
  };

  // Đang lưu thì chặn mọi đường đóng (Huỷ/Esc/onOpenChange); đóng thì bỏ bản nháp.
  const changeOpen = (nextOpen: boolean) => {
    if (!nextOpen && evaluation.saving) return;
    setOpen(nextOpen);
    if (!nextOpen) evaluation.reset();
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger aria-label={`Đánh giá: ${solution.title}`} className={TRIGGER_CLASS}>
        Đánh giá
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} aria-busy={saving} className="flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>Đánh giá: {solution.title}</DialogTitle>
            <DialogDescription>Chọn mức khả thi và ghi chú nội bộ — chỉ lưu khi bấm Lưu.</DialogDescription>
          </DialogHeader>
          <Fields id={id} feasibility={feasibility} note={note} saving={saving}
            onFeasibility={setFeasibility} onNote={setNote} />
          {notice ? <p role="alert" className={NOTICE_CLASS}>{notice.text}</p> : null}
          <DialogFooter>
            <DialogClose type="button" disabled={saving} className="rounded-[var(--radius-md)] border border-line px-3 font-semibold">
              Huỷ
            </DialogClose>
            <Button type="submit" disabled={saving}>{saving ? 'Đang lưu' : 'Lưu'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
