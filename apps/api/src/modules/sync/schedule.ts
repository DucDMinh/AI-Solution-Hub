import type { Pool } from 'pg';
import { ScheduleValidationError, buildCronExpression, parseCronExpression } from '@aih/core';
import type { SyncScheduleDTO } from '@aih/contracts';
import { ApiError } from '../../plugins/errors.ts';

/** Job pg_cron do CR-027 tạo; mọi đọc/ghi lịch đi theo đúng job này. */
export const SYNC_CRON_JOB_NAME = 'sheet-sync-3x';

/** pg báo thiếu quyền (42501) hoặc thiếu schema/table `cron` (42P01) qua `error.code`. */
const FORBIDDEN_PG_CODES = new Set(['42501', '42P01']);

function pgCode(error: unknown): string | undefined {
  return (error as { code?: string }).code;
}

function forbiddenDbError(action: string): ApiError {
  return new ApiError(
    503,
    'SYNC_SCHEDULE_FORBIDDEN_DB',
    `Không thể ${action} lịch cron: thiếu quyền trên schema cron hoặc thiếu DATABASE_URL_SESSION.`,
  );
}

function toCronExpression(times: string[]): string {
  try {
    return buildCronExpression(times);
  } catch (error) {
    if (error instanceof ScheduleValidationError) {
      throw new ApiError(400, 'VALIDATION_ERROR', error.message);
    }
    throw error;
  }
}

/** Số liệu hiển thị từ biểu thức đọc được: giờ VN + bật/tắt nút Lưu. */
function displayOf(cron: string | null): Pick<SyncScheduleDTO, 'times' | 'editable'> {
  if (!cron) return { times: [], editable: false };
  const parsed = parseCronExpression(cron);
  return parsed.supported ? { times: parsed.times, editable: true } : { times: [], editable: false };
}

/**
 * Đọc lịch hiện tại (GET) qua pool chính — chỉ SELECT `cron.job`, chạy được qua pooler.
 * Thiếu schema `cron` (42P01) là tình trạng hiển thị, không phải lỗi: `jobExists:false, readable:false`.
 * Thiếu quyền (42501) → 503 SYNC_SCHEDULE_FORBIDDEN_DB.
 */
export async function readSchedule(pool: Pool): Promise<SyncScheduleDTO> {
  try {
    const result = await pool.query<{ schedule: string }>(
      'SELECT schedule FROM cron.job WHERE jobname = $1',
      [SYNC_CRON_JOB_NAME],
    );
    const row = result.rows[0];
    const { times, editable } = displayOf(row?.schedule ?? null);
    return { times, cron: row?.schedule ?? null, jobExists: row !== undefined, readable: true, editable };
  } catch (error) {
    if (pgCode(error) === '42P01') {
      return { times: [], cron: null, jobExists: false, readable: false, editable: false };
    }
    if (pgCode(error) === '42501') throw forbiddenDbError('đọc');
    throw error;
  }
}

/**
 * Áp lịch mới (POST): validate → `cron.alter_job` trên pool session
 * (DATABASE_URL_SESSION, không fallback `DATABASE_URL`) → **đọc lại** `cron.job.schedule`
 * và so sánh với biểu thức đã áp — lệch = lỗi, không báo thành công giả.
 */
export async function updateSchedule(pool: Pool | null, times: string[]): Promise<SyncScheduleDTO> {
  const expression = toCronExpression(times);
  if (!pool) {
    throw new ApiError(503, 'SYNC_SCHEDULE_FORBIDDEN_DB', 'Chưa cấu hình DATABASE_URL_SESSION cho kết nối session (5432).');
  }
  try {
    const job = await pool.query<{ jobid: number }>(
      'SELECT jobid FROM cron.job WHERE jobname = $1',
      [SYNC_CRON_JOB_NAME],
    );
    const jobId = job.rows[0]?.jobid;
    if (jobId === undefined) {
      throw new ApiError(409, 'SYNC_SCHEDULE_MISSING', `Chưa có job cron "${SYNC_CRON_JOB_NAME}" để sửa lịch.`);
    }
    await pool.query('SELECT cron.alter_job($1, schedule := $2)', [jobId, expression]);
    const after = await pool.query<{ schedule: string }>(
      'SELECT schedule FROM cron.job WHERE jobid = $1',
      [jobId],
    );
    const applied = after.rows[0]?.schedule;
    if (applied !== expression) {
      throw new ApiError(500, 'SYNC_SCHEDULE_VERIFY_MISMATCH', 'Lịch đọc lại khác lịch vừa áp, vui lòng kiểm tra lại.');
    }
    return { times, cron: applied, jobExists: true, readable: true, editable: true };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (FORBIDDEN_PG_CODES.has(pgCode(error) ?? '')) throw forbiddenDbError('sửa');
    throw error;
  }
}
