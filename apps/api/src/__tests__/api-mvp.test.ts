import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler } from './mock-pool.ts';
import { LIST_INDEX_SQL, PAGE_ROWS_SQL } from '../modules/solutions/solution-columns.ts';

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'a', title: 'Mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt', hardware: null, software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', metrics_json: [], sources_json: [], operation_details: 'Bước 1',
    images_json: [], videos_json: [], tags_json: [], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, is_liked: false, is_read: false, custom_tags: [], evaluated_at: null, synced_at: null, notified_at: null,
    is_archived: false, ...overrides,
  };
}

async function appWith(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  return { app: await buildApp({ pool }), calls };
}

function solutionsHandler(rows: Array<Record<string, unknown>>, definitions: unknown[] = []): MockHandler {
  return (sql, params) => {
    const found = rows.find((item) => item.id === params[0]);
    if (sql.includes('UPDATE ai_solutions')) {
      const [, feasibility, internal_note, is_shortlisted, , is_liked, is_read] = params;
      return rowsResult([{ ...found, feasibility, internal_note, is_shortlisted, is_liked, is_read }]);
    }
    if (sql.includes('WHERE id = $1')) return rowsResult(found ? [found] : []);
    if (sql.includes('FROM tag_definitions ORDER BY')) return rowsResult(definitions);
    if (sql.includes('tags_json, custom_tags, is_archived')) return rowsResult(rows);
    if (sql === LIST_INDEX_SQL || sql === PAGE_ROWS_SQL) return solutionsTableHandler(rows)(sql, params);
    return emptyResult();
  };
}

async function patchEvaluation(stored: Record<string, unknown>, payload: Record<string, unknown>, id = 'a') {
  const { app, calls } = await appWith(solutionsHandler([stored]));
  const response = await app.inject({ method: 'PATCH', url: `/api/solutions/${id}/evaluation`, payload });
  await app.close();
  const update = calls.find((call) => call.sql.includes('UPDATE ai_solutions'));
  return { response, update, sql: calls.map((call) => call.sql) };
}

describe('PATCH /api/solutions/:id/evaluation', () => {
  it('cập nhật feasibility + note trong transaction và set evaluated_at', async () => {
    const { response, update, sql } = await patchEvaluation(row(), { feasibility: 'feasible', internal_note: 'Ổn' });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ id: 'a', feasibility: 'feasible', internalNote: 'Ổn' });
    expect(update?.params).toEqual(['a', 'feasible', 'Ổn', false, true, false, false]);
    expect(sql).toContain('BEGIN');
    expect(sql.at(-1)).toBe('COMMIT');
  });

  it('shortlist bản ghi archived được phép, không đổi evaluated_at', async () => {
    const stored = row({ is_archived: true, feasibility: 'not_feasible' });
    const { response, update } = await patchEvaluation(stored, { is_shortlisted: true });
    expect(response.statusCode).toBe(200);
    expect(update?.params).toEqual(['a', 'not_feasible', null, true, false, false, false]);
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

  it('không cần cookie: request ẩn danh ghi được shortlist', async () => {
    const { response, update } = await patchEvaluation(row(), { is_shortlisted: true });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ id: 'a', isShortlisted: true });
    expect(update?.params).toEqual(['a', 'pending', null, true, false, false, false]);
  });

  it.each([true, false])('lưu is_liked và is_read=%s độc lập với đánh giá', async (value) => {
    const stored = row({ feasibility: 'not_feasible', internal_note: 'Đắt', is_shortlisted: true, is_liked: !value, is_read: !value });
    const liked = await patchEvaluation(stored, { is_liked: value });
    expect(liked.response.statusCode).toBe(200);
    expect(liked.response.json().data).toMatchObject({ isLiked: value, isRead: !value });
    expect(liked.update?.params).toEqual(['a', 'not_feasible', 'Đắt', true, false, value, !value]);

    const read = await patchEvaluation(stored, { is_read: value });
    expect(read.response.statusCode).toBe(200);
    expect(read.response.json().data).toMatchObject({ isLiked: !value, isRead: value });
    expect(read.update?.params).toEqual(['a', 'not_feasible', 'Đắt', true, false, !value, value]);
  });

  it('chuyển bài sang Khả thi khi shortlist và giữ ghi chú', async () => {
    const stored = row({ feasibility: 'not_feasible', internal_note: 'Đắt', is_read: true });
    const { response, update } = await patchEvaluation(stored, { is_shortlisted: true, feasibility: 'feasible' });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ isShortlisted: true, feasibility: 'feasible', internalNote: 'Đắt' });
    expect(update?.params).toEqual(['a', 'feasible', 'Đắt', true, true, false, true]);
  });

  it('CR-061: read_at đặt trong cùng UPDATE theo is_read đang lưu (không thêm tham số)', async () => {
    const { update } = await patchEvaluation(row(), { is_read: true });
    expect(update?.sql).toContain('read_at = CASE WHEN NOT $7::boolean THEN NULL WHEN is_read THEN read_at ELSE NOW() END');
    expect(update?.params).toHaveLength(7);
  });
});

describe('GET /api/solutions — bộ lọc Thích và Đã đọc', () => {
  it('áp dụng bộ lọc cho danh sách và thứ tự trước/sau', async () => {
    const rows = [
      row({ id: 'unread', is_liked: true, sheet_updated_at: '2026-03-01T00:00:00Z' }),
      row({ id: 'read', is_liked: true, is_read: true, sheet_updated_at: '2026-02-01T00:00:00Z' }),
      row({ id: 'other', is_read: true }),
      row({ id: 'archived', is_liked: true, is_read: true, is_archived: true }),
    ];
    const { app } = await appWith(solutionsHandler(rows));
    try {
      const listCases = [
        ['', ['unread', 'read', 'other']],
        ['read=false', ['unread']],
        ['read=true', ['read', 'other']],
        ['liked=true', ['unread', 'read']],
        ['liked=true&read=true', ['read']],
        ['liked=false', ['other']],
      ] as const;
      for (const [query, ids] of listCases) {
        const list = await app.inject(`/api/solutions?${query}`);
        expect(list.statusCode).toBe(200);
        expect((list.json().data as Array<{ id: string }>).map(({ id }) => id)).toEqual(ids);
      }
      const likedDetail = await app.inject('/api/solutions/read?liked=true');
      expect(likedDetail.json()).toMatchObject({ previousId: 'unread', nextId: null });
      const readDetail = await app.inject('/api/solutions/read?read=true');
      expect(readDetail.json()).toMatchObject({ previousId: null, nextId: 'other' });
      const hiddenDetail = await app.inject('/api/solutions/read?read=false');
      expect(hiddenDetail.json()).toMatchObject({ previousId: null, nextId: null });
      expect((await app.inject('/api/solutions?liked=abc')).statusCode).toBe(400);
      expect((await app.inject('/api/solutions?read=abc')).statusCode).toBe(400);
    } finally {
      await app.close();
    }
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
    const response = await app.inject({ method: 'GET', url: '/api/tags' });
    await app.close();
    const groups = response.json().data as Array<{ groupKey: string; tags: Array<{ slug: string }> }>;
    const byKey = Object.fromEntries(groups.map((group) => [group.groupKey, group.tags]));
    expect(byKey.device_tag).toEqual([
      { id: null, groupKey: 'device_tag', slug: 'kiosk', displayLabel: 'kiosk', colorHex: null, sortOrder: 1, isActive: true, aliases: [], count: 2 },
    ]);
    expect(byKey.custom_tag?.map((tag) => tag.slug)).toEqual(['chatbot', 'eco']);
    expect(byKey.custom_tag?.[1]).toMatchObject({ id: null, sortOrder: 5, count: 1 });
  });

  it('read giới hạn số đếm mà vẫn giữ tag chỉ có ở phần còn lại', async () => {
    const definitions = [
      { id: 1, group_key: 'domain', slug: 'tourism', display_label: 'Tourism', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
    ];
    const rows = [
      row({ id: 'a', tags_json: ['kiosk'] }),
      row({ id: 'b', is_read: true, tags_json: ['camera'] }),
      row({ id: 'c', is_read: true, is_archived: true, tags_json: ['hidden'] }),
    ];
    const { app } = await appWith(solutionsHandler(rows, definitions));
    try {
      const countCases = [
        ['', 2, 1, 1],
        ['read=false', 1, 0, 1],
        ['read=true', 1, 1, 0],
      ] as const;
      for (const [query, tourism, camera, kiosk] of countCases) {
        const response = await app.inject(`/api/tags?${query}`);
        expect(response.statusCode).toBe(200);
        expect(response.json().data).toMatchObject([
          { groupKey: 'domain', tags: [{ slug: 'tourism', count: tourism }] },
          { groupKey: 'device_tag', tags: [{ slug: 'camera', count: camera }, { slug: 'kiosk', count: kiosk }] },
        ]);
      }
      expect((await app.inject('/api/tags?read=abc')).statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });

  it('status (CR-050) chỉ đổi số đếm, không đổi danh sách nhóm và tag', async () => {
    const rows = [
      row({ id: 'a', status: 'new', tags_json: ['kiosk'] }),
      row({ id: 'b', status: 'archive', tags_json: ['camera'] }),
      row({ id: 'c', status: 'archive', is_archived: true, tags_json: ['hidden'] }),
    ];
    const definitions = [
      { id: 1, group_key: 'domain', slug: 'tourism', display_label: 'Tourism', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
    ];
    const { app } = await appWith(solutionsHandler(rows, definitions));
    try {
      const countCases = [
        ['', 2, 1, 1],
        ['status=new', 1, 0, 1],
        ['status=archive', 1, 1, 0],
        ['status=new,archive', 2, 1, 1],
        ['read=false&status=archive', 1, 1, 0],
      ] as const;
      for (const [query, tourism, camera, kiosk] of countCases) {
        const response = await app.inject(`/api/tags?${query}`);
        expect(response.statusCode).toBe(200);
        expect(response.json().data).toMatchObject([
          { groupKey: 'domain', tags: [{ slug: 'tourism', count: tourism }] },
          { groupKey: 'device_tag', tags: [{ slug: 'camera', count: camera }, { slug: 'kiosk', count: kiosk }] },
        ]);
      }
      for (const query of ['status=draft', 'status=', 'status=new,draft']) {
        expect((await app.inject(`/api/tags?${query}`)).statusCode).toBe(400);
      }
    } finally {
      await app.close();
    }
  });

  it('CR-055: đếm riêng Shortlist và Đã thích, kết hợp đọc và trạng thái theo AND', async () => {
    const definitions = [
      { id: 1, group_key: 'domain', slug: 'tourism', display_label: 'Tourism', color_hex: null, sort_order: 1, is_active: true, aliases: [] },
    ];
    const rows = [
      ...Array.from({ length: 5 }, (_, index) => row({
        id: `short-${index}`, is_shortlisted: true, is_liked: index < 2, is_read: index % 2 === 0,
        status: index === 0 ? 'archive' : 'new', tags_json: ['camera'],
      })),
      row({ id: 'liked-only', is_liked: true, tags_json: ['kiosk'] }),
      row({ id: 'read-only', is_read: true, tags_json: ['kiosk'] }),
      row({ id: 'archived', is_shortlisted: true, is_liked: true, is_read: true, is_archived: true, tags_json: ['hidden'] }),
    ];
    const { app } = await appWith(solutionsHandler(rows, definitions));
    try {
      for (const [query, tourism, camera, kiosk] of [
        ['', 7, 5, 2],
        ['shortlisted=true', 5, 5, 0],
        ['liked=true', 3, 2, 1],
        ['read=true', 4, 3, 1],
        ['shortlisted=true&liked=true&read=true&status=archive', 1, 1, 0],
        ['shortlisted=false&liked=false&read=false', 0, 0, 0],
      ] as const) {
        const response = await app.inject(`/api/tags?${query}`);
        expect(response.statusCode).toBe(200);
        expect(response.json().data).toMatchObject([
          { groupKey: 'domain', tags: [{ slug: 'tourism', count: tourism }] },
          { groupKey: 'device_tag', tags: [{ slug: 'camera', count: camera }, { slug: 'kiosk', count: kiosk }] },
        ]);
      }
      for (const query of ['liked=1', 'liked=', 'shortlisted=yes', 'shortlisted=true&shortlisted=false']) {
        expect((await app.inject(`/api/tags?${query}`)).statusCode).toBe(400);
      }
    } finally {
      await app.close();
    }
  });
});

describe('CR-050: sort chung cho cả hai trạng thái', () => {
  const rows = [
    row({ id: 'arch-newest', status: 'archive', sheet_updated_at: '2026-03-01T00:00:00Z', feasibility: 'feasible' }),
    row({ id: 'new-old', sheet_updated_at: '2026-01-01T00:00:00Z' }),
    row({ id: 'new-recent', sheet_updated_at: '2026-02-01T00:00:00Z' }),
  ];

  it.each([
    ['newest', ['arch-newest', 'new-recent', 'new-old']],
    ['oldest', ['new-old', 'new-recent', 'arch-newest']],
    ['feasible_first', ['arch-newest', 'new-recent', 'new-old']],
  ])('sort=%s; danh sách và previous/next cùng một thứ tự', async (sort, expected) => {
    const { app } = await appWith(solutionsHandler(rows));
    const list = await app.inject({ method: 'GET', url: `/api/solutions?sort=${sort}` });
    expect((list.json().data as Array<{ id: string }>).map((item) => item.id)).toEqual(expected);
    const detail = await app.inject({ method: 'GET', url: `/api/solutions/${expected[1]}?sort=${sort}` });
    expect(detail.json()).toMatchObject({ previousId: expected[0], nextId: expected[2] });
    await app.close();
  });
});

describe('GET /api/solutions — loại literal lỗi Sheet khỏi dữ liệu cũ trong DB', () => {
  it('list JSON toàn literal lỗi → field undefined (hành vi field rỗng hiện tại)', async () => {
    const stored = row({
      metrics_json: ['#ERROR!'], images_json: ['#REF!'], videos_json: ['#VALUE!'],
      tags_json: ['#N/A'], custom_tags: ['#CALC!'],
    });
    const { app } = await appWith(solutionsHandler([stored]));
    const detail = await app.inject({ method: 'GET', url: '/api/solutions/a' });
    await app.close();
    expect(detail.statusCode).toBe(200);
    const data = detail.json().data as Record<string, unknown>;
    for (const field of ['metrics', 'imageUrl', 'videoUrl', 'tags', 'customTags']) {
      expect(data[field], field).toBeUndefined();
    }
  });

  it('list JSON trộn literal lỗi → join sạch, giữ giá trị hợp lệ', async () => {
    const stored = row({
      metrics_json: ['5 ms', '#ERROR!', '10 ms'],
      images_json: ['https://x.example/a.png', '#error!'],
      videos_json: ['https://x.example/v.mp4', '#N/A'],
      tags_json: ['camera', '#REF!'],
      custom_tags: ['eco', '#VALUE!'],
    });
    const { app } = await appWith(solutionsHandler([stored]));
    const detail = await app.inject({ method: 'GET', url: `/api/solutions/${stored.id as string}` });
    await app.close();
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data).toMatchObject({
      metrics: '5 ms|10 ms',
      imageUrl: 'https://x.example/a.png',
      videoUrl: 'https://x.example/v.mp4',
      tags: 'camera',
      customTags: 'eco',
    });
  });
});

describe('GET /api/solutions — cột chữ mô tả từ Sheet', () => {
  it.each([
    ['  2024 - nay  ', '  2024 - nay  '],
    ['2025', '2025'],
    [null, null],
  ])('danh sách và chi tiết giữ deployYear %j cùng metrics_json cũ', async (storedYear, expectedYear) => {
    const title = `  ${'t'.repeat(260)}  `;
    const stored = row({ deploy_year: storedYear, title, metrics_json: ['5 ms', '10 ms'] });
    const { app } = await appWith(solutionsHandler([stored]));
    const list = await app.inject({ method: 'GET', url: '/api/solutions' });
    const detail = await app.inject({ method: 'GET', url: '/api/solutions/a' });
    await app.close();
    expect(list.statusCode).toBe(200);
    expect(detail.statusCode).toBe(200);
    const expected = { title, deployYear: expectedYear, metrics: '5 ms|10 ms' };
    expect(list.json().data).toMatchObject([expected]);
    expect(detail.json().data).toMatchObject(expected);
  });
});
