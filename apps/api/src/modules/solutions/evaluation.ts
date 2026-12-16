import type { Pool, PoolClient } from 'pg';
import type { EvaluationPatch } from '@aih/contracts';
import { ApiError } from '../../plugins/errors.ts';
import type { SolutionRowForSerialize } from './serialize.ts';

async function applyPatch(client: PoolClient, id: string, patch: EvaluationPatch): Promise<SolutionRowForSerialize> {
  // Khóa row để quy tắc "not_feasible cần ghi chú" xét đúng giá trị đang lưu.
  const current = await client.query<SolutionRowForSerialize>('SELECT * FROM ai_solutions WHERE id = $1 FOR UPDATE', [id]);
  const row = current.rows[0];
  if (!row) throw new ApiError(404, 'SOLUTION_NOT_FOUND', 'Không tìm thấy giải pháp.');

  const feasibility = patch.feasibility ?? row.feasibility;
  const note = patch.internal_note === undefined ? row.internal_note : patch.internal_note?.trim() ? patch.internal_note : null;
  const touchesEvaluation = patch.feasibility !== undefined || patch.internal_note !== undefined;
  if (touchesEvaluation && feasibility === 'not_feasible' && !note?.trim()) {
    throw new ApiError(400, 'NOTE_REQUIRED', 'Cần ghi chú lý do khi đánh giá không khả thi.');
  }
  const evaluationChanged =
    (feasibility ?? 'pending') !== (row.feasibility ?? 'pending') || (note ?? '') !== (row.internal_note ?? '');

  // CR-061: read_at dùng is_read ĐANG LƯU (giá trị cũ trong SET): bỏ đọc xoá, đã đọc sẵn giữ nguyên, chưa đọc → đặt bây giờ.
  const updated = await client.query<SolutionRowForSerialize>(
    `UPDATE ai_solutions
     SET feasibility = $2, internal_note = $3, is_shortlisted = $4,
         evaluated_at = CASE WHEN $5::boolean THEN NOW() ELSE evaluated_at END,
         is_liked = $6, is_read = $7,
         read_at = CASE WHEN NOT $7::boolean THEN NULL WHEN is_read THEN read_at ELSE NOW() END
     WHERE id = $1
     RETURNING *`,
    [
      id, feasibility, note, patch.is_shortlisted ?? row.is_shortlisted, evaluationChanged,
      patch.is_liked ?? row.is_liked ?? false, patch.is_read ?? row.is_read ?? false,
    ],
  );
  return updated.rows[0] as SolutionRowForSerialize;
}

/** Cập nhật đánh giá trong một transaction. Bản ghi archived vẫn được đánh giá/shortlist. */
export async function updateEvaluation(pool: Pool, id: string, patch: EvaluationPatch): Promise<SolutionRowForSerialize> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = await applyPatch(client, id, patch);
    await client.query('COMMIT');
    return row;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
