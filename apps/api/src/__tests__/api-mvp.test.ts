import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createLoginThrottle, FAILURE_WINDOW_MS, MAX_FAILURES } from '../modules/auth/login-throttle.ts';
import { hashPassword } from '../modules/auth/password.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

const SESSION_ROW = { session_id: 7, user_id: 1, username: 'admin' };
const AUTH_COOKIE = { cookie: 'aih_session=valid-token' };

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'a', title: 'Mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt', hardware: null, software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', metrics_json: [], sources_json: [], operation_details: 'Bước 1',
    images_json: [], videos_json: [], tags_json: [], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, custom_tags: [], evaluated_at: null, synced_at: null, notified_at: null,
    is_archived: false, ...overrides,
  };
}

async function appWith(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  return { app: await buildApp({ pool }), calls };
}

function solutionsHandler(rows: Array<Record<string, unknown>>, definitions: unknown[] = []): MockHandler {
  return (sql, params) => {
    if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
    const found = rows.find((item) => item.id === params[0]);
    if (sql.includes('UPDATE ai_solutions')) {
      const [, feasibility, internal_note, is_shortlisted] = params;
      return rowsResult([{ ...found, feasibility, internal_note, is_shortlisted }]);
    }
    if (sql.includes('WHERE id = $1')) return rowsResult(found ? [found] : []);
    if (sql.includes('FROM tag_definitions ORDER BY')) return rowsResult(definitions);
    if (sql.includes('tags_json, custom_tags, is_archived') || sql === 'SELECT * FROM ai_solutions') return rowsResult(rows);
    return emptyResult();
  };
}

async function patchEvaluation(stored: Record<string, unknown>, payload: Record<string, unknown>, id = 'a') {
  const { app, calls } = await appWith(solutionsHandler([stored]));
  const response = await app.inject({ method: 'PATCH', url: `/api/solutions/${id}/evaluation`, headers: AUTH_COOKIE, payload });
  await app.close();
  const update = calls.find((call) => call.sql.includes('UPDATE ai_solutions'));
  return { response, update, sql: calls.map((call) => call.sql) };
}

describe('PATCH /api/solutions/:id/evaluation', () => {
  it('cập nhật feasibility + note trong transaction và set evaluated_at', async () => {
    const { response, update, sql } = await patchEvaluation(row(), { feasibility: 'feasible', internal_note: 'Ổn' });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ id: 'a', feasibility: 'feasible', internalNote: 'Ổn' });
    expect(update?.params).toEqual(['a', 'feasible', 'Ổn', false, true]);
    expect(sql).toContain('BEGIN');
    expect(sql.at(-1)).toBe('COMMIT');
  });

  it('shortlist bản ghi archived được phép, không đổi evaluated_at', async () => {
    const stored = row({ is_archived: true, feasibility: 'not_feasible' });
    const { response, update } = await patchEvaluation(stored, { is_shortlisted: true });
    expect(response.statusCode).toBe(200);
    expect(update?.params).toEqual(['a', 'not_feasible', null, true, false]);
  });

  it('not_feasible thiếu ghi chú → 400 NOTE_REQUIRED, rollback, không ghi', async () => {
    for (const payload of [{ feasibility: 'not_feasible' }, { feasibility: 'not_feasible', internal_note: '  ' }]) {
      const { response, update, sql } = await patchEvaluation(row(), payload);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('NOTE_REQUIRED');
      expect(update).toBeUndefined();
      expect(sql.at(-1)).toBe('ROLLBACK');
    }
    const cleared = await patchEvaluation(row({ feasibility: 'not_feasible', internal_note: 'Đắt' }), { internal_note: '' });
    expect(cleared.response.statusCode).toBe(400);
  });

  it('ghi chú toàn khoảng trắng lưu thành null; ký tự NUL bị từ chối', async () => {
    const blank = await patchEvaluation(row(), { feasibility: 'feasible', internal_note: '   ' });
    expect(blank.update?.params[2]).toBeNull();
    const nul = await patchEvaluation(row(), { internal_note: 'a\u0000b' });
    expect(nul.response.statusCode).toBe(400);
    expect(nul.update).toBeUndefined();
  });

  it('not_feasible dùng ghi chú đang lưu khi body không gửi note', async () => {
    const { response } = await patchEvaluation(row({ internal_note: 'Đắt' }), { feasibility: 'not_feasible' });
    expect(response.statusCode).toBe(200);
  });

  it('từ chối status, body rỗng; id lạ → 404', async () => {
    expect((await patchEvaluation(row(), { status: 'archive' })).response.statusCode).toBe(400);
    expect((await patchEvaluation(row(), {})).response.statusCode).toBe(400);
    const missing = await patchEvaluation(row(), { is_shortlisted: true }, 'nope');
    expect(missing.response.statusCode).toBe(404);
    expect(missing.response.json().error.code).toBe('SOLUTION_NOT_FOUND');
  });

  it('không có session → 401', async () => {
    const { app } = await appWith(() => emptyResult());
    const response = await app.inject({ method: 'PATCH', url: '/api/solutions/a/evaluation', payload: { is_shortlisted: true } });
    expect(response.statusCode).toBe(401);
    await app.close();
  });
});

describe('giới hạn đăng nhập', () => {
  const login = (app: Awaited<ReturnType<typeof buildApp>>, password: string, ip: string) =>
    app.inject({
      method: 'POST', url: '/api/auth/login',
      headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` },
      payload: { username: 'admin', password },
    });

  it('sai quá ngưỡng → 429 + Retry-After; lần đúng không bị tính; IP khác không ảnh hưởng', async () => {
    const password_hash = await hashPassword('correct');
    const { app } = await appWith((sql) =>
      sql.includes('FROM app_users WHERE username') ? rowsResult([{ id: 1, username: 'admin', password_hash }]) : emptyResult());
    for (let i = 0; i < MAX_FAILURES - 1; i += 1) expect((await login(app, 'wrong', '1.1.1.1')).statusCode).toBe(401);
    expect((await login(app, 'correct', '1.1.1.1')).statusCode).toBe(200);
    expect((await login(app, 'wrong', '1.1.1.1')).statusCode).toBe(401);
    const blocked = await login(app, 'correct', '1.1.1.1');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await login(app, 'correct', '2.2.2.2')).statusCode).toBe(200);
    await app.close();
  }, 60_000);

  it('trần đồng thời chặn thêm xác thực; hết cửa sổ thì IP được thử lại', () => {
    let time = 0;
    const throttle = createLoginThrottle(() => time);
    const first = throttle.begin('a');
    const second = throttle.begin('b');
    expect(throttle.begin('c')).toEqual({ allowed: false, retryAfterSeconds: 1 });
    if (!first.allowed || !second.allowed) throw new Error('phải được phép');
    first.finish('not_counted');
    second.finish('not_counted');
    for (let i = 0; i < MAX_FAILURES; i += 1) {
      const ticket = throttle.begin('a');
      if (ticket.allowed) ticket.finish('failed');
    }
    expect(throttle.begin('a').allowed).toBe(false);
    time = FAILURE_WINDOW_MS + 1;
    expect(throttle.begin('a').allowed).toBe(true);
  });
});

describe('GET /api/tags — tag chỉ có trong dữ liệu', () => {
  it('thêm device_tag/custom_tag, không lặp tag đã có definition, bỏ archived', async () => {
    const definitions = [
      { id: 1, group_key: 'domain', slug: 'tourism', display_label: 'Tourism', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
      { id: 2, group_key: 'custom_tag', slug: 'chatbot', display_label: 'Chatbot', color_hex: null, sort_order: 4, is_active: true, aliases: [] },
    ];
    const rows = [
      row({ id: 'a', tags_json: ['tourism', 'kiosk', 'chatbot'], custom_tags: ['eco'] }),
      row({ id: 'b', tags_json: ['Kiosk'] }),
      row({ id: 'c', is_archived: true, tags_json: ['hidden'], custom_tags: ['eco'] }),
    ];
    const { app } = await appWith(solutionsHandler(rows, definitions));
    const response = await app.inject({ method: 'GET', url: '/api/tags', headers: AUTH_COOKIE });
    await app.close();
    const groups = response.json().data as Array<{ groupKey: string; tags: Array<{ slug: string }> }>;
    const byKey = Object.fromEntries(groups.map((group) => [group.groupKey, group.tags]));
    expect(byKey.device_tag).toEqual([
      { id: null, groupKey: 'device_tag', slug: 'kiosk', displayLabel: 'kiosk', colorHex: null, sortOrder: 1, isActive: true, aliases: [], count: 2 },
    ]);
    expect(byKey.custom_tag?.map((tag) => tag.slug)).toEqual(['chatbot', 'eco']);
    expect(byKey.custom_tag?.[1]).toMatchObject({ id: null, sortOrder: 5, count: 1 });
  });
});

describe('thứ tự new trước archive', () => {
  const rows = [
    row({ id: 'arch-newest', status: 'archive', sheet_updated_at: '2026-03-01T00:00:00Z', feasibility: 'feasible' }),
    row({ id: 'new-old', sheet_updated_at: '2026-01-01T00:00:00Z' }),
    row({ id: 'new-recent', sheet_updated_at: '2026-02-01T00:00:00Z' }),
  ];

  it.each([
    ['newest', ['new-recent', 'new-old', 'arch-newest']],
    ['oldest', ['new-old', 'new-recent', 'arch-newest']],
    ['feasible_first', ['new-recent', 'new-old', 'arch-newest']],
  ])('sort=%s; previous/next cùng thứ tự', async (sort, expected) => {
    const { app } = await appWith(solutionsHandler(rows));
    const list = await app.inject({ method: 'GET', url: `/api/solutions?sort=${sort}`, headers: AUTH_COOKIE });
    expect((list.json().data as Array<{ id: string }>).map((item) => item.id)).toEqual(expected);
    const detail = await app.inject({ method: 'GET', url: `/api/solutions/${expected[1]}?sort=${sort}`, headers: AUTH_COOKIE });
    expect(detail.json()).toMatchObject({ previousId: expected[0], nextId: expected[2] });
    await app.close();
  });
});
