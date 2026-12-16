import * as React from 'react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { ApiError } from './api-client';

export const NOTE_MAX_LENGTH = 10_000;

export const EVALUATION_LEVELS = ['pending', 'feasible', 'not_feasible'] as const;

export const NOTE_REQUIRED_MESSAGE = 'Chọn "Không khả thi" thì phải ghi lý do.';
export const SAVED_EVALUATION_MESSAGE = 'Đã lưu đánh giá.';
export const SAVE_FAILED_MESSAGE = 'Không lưu được đánh giá. Kiểm tra kết nối rồi thử lại.';

export type EvaluationNotice = { kind: 'saved' | 'error'; text: string };

type Draft = { feasibility: SolutionDTO['feasibility']; note: string };

interface UseEvaluationOptions {
  solution: SolutionDTO;
  saveEvaluation: (id: string, patch: EvaluationPatch) => Promise<SolutionDTO>;
}

/**
 * Bản nháp chỉ lưu trường đã sửa, để thay đổi Shortlist vẫn cập nhật trường chưa sửa.
 */
export function useEvaluation({ solution, saveEvaluation }: UseEvaluationOptions) {
  const server: Draft = { feasibility: solution.feasibility, note: solution.internalNote ?? '' };
  const [draft, setDraft] = React.useState<Partial<Draft>>({});
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<EvaluationNotice>();
  const feasibility = draft.feasibility ?? server.feasibility;
  const note = draft.note ?? server.note;
  const dirty = draft.feasibility !== undefined || draft.note !== undefined;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !dirty) return;
    if (feasibility === 'not_feasible' && !note.trim()) {
      setNotice({ kind: 'error', text: NOTE_REQUIRED_MESSAGE });
      return;
    }
    setSaving(true);
    setNotice(undefined);
    try {
      // CR-056: chỉ khi form đổi khả thi thì kéo Shortlist theo; lần chỉ sửa ghi chú không gửi khóa này.
      // CR-061: đổi sang Khả thi thì đánh dấu đã đọc trong cùng request; các giá trị khác không gửi `is_read`, để không bỏ Đã đọc.
      const becomesFeasible = draft.feasibility === 'feasible';
      await saveEvaluation(solution.id, {
        feasibility: draft.feasibility,
        internal_note: draft.note,
        is_shortlisted: draft.feasibility === undefined ? undefined : becomesFeasible,
        ...(becomesFeasible ? { is_read: true } : {}),
      });
      setDraft({});
      setNotice({ kind: 'saved', text: SAVED_EVALUATION_MESSAGE });
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof ApiError ? error.message : SAVE_FAILED_MESSAGE,
      });
    } finally {
      setSaving(false);
    }
  }

  function edit<Field extends keyof Draft>(field: Field, value: Draft[Field]) {
    setDraft((current) => ({ ...current, [field]: value === server[field] ? undefined : value }));
    setNotice(undefined);
  }

  return {
    feasibility,
    note,
    saving,
    notice,
    dirty,
    setFeasibility: (value: Draft['feasibility']) => edit('feasibility', value),
    setNote: (value: string) => edit('note', value),
    save,
  };
}
