// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

/** pg ném Error có `code`; mock pool mô phỏnh đúng bề mặt đó. */
function pgError(code: string): Error {
  return Object.assign(new Error(`pg error ${code}`), { code });
}

async function getSchedule(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  const app = await buildApp({ pool });
  // Không gửi header token nào — route schedule công khai theo hợp đồng CR-028.
  const response = await app.inject({ method: 'GET', url: '/api/sync/schedule' });
  await app.close();
  return { response, calls };
}

async function postSchedule(payload: Record<string, unknown>, handler: MockHandler) {
  const { pool: schedulePool, calls } = createMockPool(handler);
  const { pool } = createMockPool(() => emptyResult()); // pool chính — POST schedule không đụng tới
  const app = await buildApp({ pool, syncSchedulePool: schedulePool });
  const response = await app.inject({
    method: 'POST',
    url: '/api/sync/schedule',
    payload,
  });
  await app.close();
  return { response, calls };
}

/** Mock thành công: có job → alter_job → đọc lại đúng biểu thức vừa áp. */
function happyAlterHandler() {
  let applied: string | null = null;
  const handler: MockHandler = (sql, params) => {
    if (sql.includes('SELECT jobid FROM cron.job')) return rowsResult([{ jobid: 7 }]);
    if (sql.includes('cron.alter_job')) {
      applied = String(params[1]);
      return rowsResult([{ alter_job: 7 }]);
    }
    if (sql.includes('WHERE jobid = $1')) return rowsResult([{ schedule: applied }]);
    return emptyResult();
  };
  return handler;
}

function alterCalls(calls: Array<{ sql: string; params: unknown[] }>) {
  return calls.filter((call) => call.sql.includes('cron.alter_job'));
}

describe('GET /api/sync/schedule — công khai, đọc từ cron.job (CR-028)', () => {
  it('có job → 200: giờ VN parse từ lịch + cron gốc, không cần token', async () => {
    const { response } = await getSchedule((sql) => {
      if (sql.includes('SELECT schedule FROM cron.job')) {
        return rowsResult([{ schedule: '15 1,7,13 * * *' }]);
      }
      return emptyResult();
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      times: ['08:15', '14:15', '20:15'],
      cron: '15 1,7,13 * * *',
      jobExists: true,
      readable: true,
      editable: true,
    });
  });

  it('thiếu schema cron (42P01) → 200: jobExists:false, readable:false (UI đọc được)', async () => {
    const { response } = await getSchedule(() => {
      throw pgError('42P01');
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      times: [],
      cron: null,
      jobExists: false,
      readable: false,
      editable: false,
    });
  });

  it('schema có nhưng chưa có job → 200: jobExists:false, readable:true, editable:false', async () => {
    const { response } = await getSchedule(() => emptyResult());
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      times: [],
      cron: null,
      jobExists: false,
      readable: true,
      editable: false,
    });
  });

  it('lịch dạng lạ → 200: vẫn trả cron gốc, editable:false, không đoán giờ', async () => {
    const { response } = await getSchedule((sql) => {
      if (sql.includes('SELECT schedule FROM cron.job')) {
        return rowsResult([{ schedule: '*/15 * * * *' }]);
      }
      return emptyResult();
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      times: [],
      cron: '*/15 * * * *',
      jobExists: true,
      readable: true,
      editable: false,
    });
  });

  it('thiếu quyền đọc (42501) → 503 SYNC_SCHEDULE_FORBIDDEN_DB', async () => {
    const { response } = await getSchedule(() => {
      throw pgError('42501');
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_FORBIDDEN_DB');
  });
});

describe('POST /api/sync/schedule — công khai, alter_job rồi đọc lại (CR-028)', () => {
  it('không kèm header token vẫn 200 + alter_job đúng biểu thức + đọc lại khớp', async () => {
    const { response, calls } = await postSchedule(
      { times: ['08:15', '14:15', '20:15'] },
      happyAlterHandler(),
    );
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      times: ['08:15', '14:15', '20:15'],
      cron: '15 1,7,13 * * *',
      jobExists: true,
      readable: true,
      editable: true,
    });
    expect(alterCalls(calls)).toHaveLength(1);
    expect(alterCalls(calls)[0].params).toEqual([7, '15 1,7,13 * * *']);
  });

  it.each([
    { name: 'sai định dạng', times: ['9:15'], reason: /HH:mm/ },
    { name: 'khác phút', times: ['10:00', '10:30'], reason: /chung một phút/ },
    { name: 'trùng mốc', times: ['10:15', '10:15'], reason: /Trùng mốc giờ/ },
    { name: '4 mốc', times: ['08:15', '14:15', '20:15', '21:15'], reason: /1 đến 3 mốc/ },
    { name: 'giờ không hợp lệ', times: ['24:00'], reason: /Giờ không hợp lệ/ },
  ])('400 VALIDATION_ERROR: $name → không ghi DB', async ({ times, reason }) => {
    const { response, calls } = await postSchedule({ times }, happyAlterHandler());
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
    expect(response.json().error.message).toMatch(reason);
    expect(alterCalls(calls)).toHaveLength(0);
  });

  it('thiếu trường times → 400 VALIDATION_ERROR, không ghi DB', async () => {
    const { response, calls } = await postSchedule({}, happyAlterHandler());
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
    expect(alterCalls(calls)).toHaveLength(0);
  });

  it('chưa có job → 409 SYNC_SCHEDULE_MISSING, không ghi DB', async () => {
    const { response, calls } = await postSchedule({ times: ['08:15'] }, () => emptyResult());
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_MISSING');
    expect(alterCalls(calls)).toHaveLength(0);
  });

  it('thiếu env DATABASE_URL_SESSION (không inject pool) → 503, không fallback DATABASE_URL', async () => {
    const saved = process.env.DATABASE_URL_SESSION;
    delete process.env.DATABASE_URL_SESSION;
    try {
      const { pool } = createMockPool(() => emptyResult());
      const app = await buildApp({ pool });
      const response = await app.inject({
        method: 'POST',
        url: '/api/sync/schedule',
        payload: { times: ['08:15'] },
      });
      await app.close();
      expect(response.statusCode).toBe(503);
      expect(response.json().error.code).toBe('SYNC_SCHEDULE_FORBIDDEN_DB');
    } finally {
      if (saved === undefined) delete process.env.DATABASE_URL_SESSION;
      else process.env.DATABASE_URL_SESSION = saved;
    }
  });

  it('lỗi quyền 42501 khi alter → 503 SYNC_SCHEDULE_FORBIDDEN_DB', async () => {
    const { response } = await postSchedule({ times: ['08:15'] }, () => {
      throw pgError('42501');
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_FORBIDDEN_DB');
  });

  it('thiếu schema cron 42P01 khi alter → 503 SYNC_SCHEDULE_FORBIDDEN_DB', async () => {
    const { response } = await postSchedule({ times: ['08:15'] }, () => {
      throw pgError('42P01');
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_FORBIDDEN_DB');
  });

  it('đọc lại khác biểu thức vừa áp → 500 SYNC_SCHEDULE_VERIFY_MISMATCH, không báo thành công', async () => {
    const handler: MockHandler = (sql) => {
      if (sql.includes('SELECT jobid FROM cron.job')) return rowsResult([{ jobid: 7 }]);
      if (sql.includes('cron.alter_job')) return rowsResult([{ alter_job: 7 }]);
      if (sql.includes('WHERE jobid = $1')) return rowsResult([{ schedule: '15 1,7,13 * * *' }]);
      return emptyResult();
    };
    const { response } = await postSchedule({ times: ['08:15'] }, handler);
    expect(response.statusCode).toBe(500);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_VERIFY_MISMATCH');
  });

  it('đọc lại không có dòng job → 500 SYNC_SCHEDULE_VERIFY_MISMATCH (không báo thành công)', async () => {
    const handler: MockHandler = (sql) => {
      if (sql.includes('SELECT jobid FROM cron.job')) return rowsResult([{ jobid: 7 }]);
      if (sql.includes('cron.alter_job')) return rowsResult([{ alter_job: 7 }]);
      if (sql.includes('WHERE jobid = $1')) return rowsResult([]);
      return emptyResult();
    };
    const { response } = await postSchedule({ times: ['08:15'] }, handler);
    expect(response.statusCode).toBe(500);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_VERIFY_MISMATCH');
  });
});
