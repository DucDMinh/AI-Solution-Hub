import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { api, ApiError } from './api-client';

/** Giới hạn ghi chú nội bộ — dùng chung cho dialog Library và trang Chi tiết. */
export const NOTE_MAX_LENGTH = 10_000;

export const EVALUATION_LEVELS = ['pending', 'feasible', 'not_feasible'] as const;

export const NOTE_REQUIRED_MESSAGE = 'Chọn "Không khả thi" thì phải ghi lý do.';
export const SAVED_EVALUATION_MESSAGE = 'Đã lưu đánh giá.';
export const SAVE_FAILED_MESSAGE = 'Không lưu được đánh giá. Kiểm tra kết nối rồi thử lại.';

export type EvaluationNotice = { kind: 'saved' | 'error'; text: string };

type Draft = { feasibility: SolutionDTO['feasibility']; note: string };

interface UseEvaluationOptions {
  solution: SolutionDTO;
  onSaved: (solution: SolutionDTO) => void;
}

/**
 * Quy tắc R-28 dùng chung (trang Chi tiết + đánh giá nhanh trên thẻ Library):
 * không autosave — feasibility và ghi chú chỉ gửi cùng nhau khi bấm Lưu;
 * `not_feasible` bắt buộc ghi chú; lỗi API giữ nguyên bản nháp đang nhập.
 */
export function useEvaluation({ solution, onSaved }: UseEvaluationOptions) {
  const server: Draft = { feasibility: solution.feasibility, note: solution.internalNote ?? '' };
  // Chỉ giữ bản nháp khi người dùng đã sửa; chưa sửa thì form đi theo dữ liệu mới nhất.
  const [draft, setDraft] = React.useState<Draft>();
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<EvaluationNotice>();
  const { feasibility, note } = draft ?? server;
  const dirty = feasibility !== server.feasibility || note !== server.note;

  /** Trả `true` khi lưu thành công để component tự đóng dialog (panel chỉ cần onSubmit). */
  async function save(event: React.FormEvent): Promise<boolean> {
    event.preventDefault();
    if (saving) return false;
    if (feasibility === 'not_feasible' && !note.trim()) {
      setNotice({ kind: 'error', text: NOTE_REQUIRED_MESSAGE });
      return false;
    }
    setSaving(true);
    setNotice(undefined);
    try {
      const url = `/api/solutions/${encodeURIComponent(solution.id)}/evaluation`;
      const saved = await api.patch<SolutionDTO>(url, { feasibility, internal_note: note });
      onSaved(saved);
      setDraft(undefined);
      setNotice({ kind: 'saved', text: SAVED_EVALUATION_MESSAGE });
      return true;
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof ApiError ? error.message : SAVE_FAILED_MESSAGE,
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  function edit(change: Partial<Draft>) {
    const next = { feasibility, note, ...change };
    setDraft(next.feasibility === server.feasibility && next.note === server.note ? undefined : next);
    setNotice(undefined);
  }

  /** Bỏ bản nháp + thông báo — dialog gọi khi đóng trước khi lưu xong. */
  function reset() {
    setDraft(undefined);
    setNotice(undefined);
  }

  return {
    feasibility,
    note,
    saving,
    notice,
    dirty,
    setFeasibility: (value: Draft['feasibility']) => edit({ feasibility: value }),
    setNote: (value: string) => edit({ note: value }),
    save,
    reset,
  };
}
