// @vitest-environment node
// CR-069 giai đoạn 2: DTO nhận `autoCoverUrl` CHỈ khi URL http/https hợp lệ; thiếu/rác thì bỏ hẳn
// khỏi JSON. `imageUrl` (ảnh Sheet) giữ nguyên ở mọi trường hợp — client cũ không đổi hành vi.
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { serializeSolution, type SolutionRowForSerialize } from '../modules/solutions/serialize.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler } from './mock-pool.ts';

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'a', title: 'Mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt', hardware: null, software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', metrics_json: [], sources_json: [], operation_details: 'Bước 1',
    images_json: ['https://sheet.test/anh.jpg'], videos_json: [], tags_json: [], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, is_liked: false, is_read: false, custom_tags: [], evaluated_at: null, synced_at: null,
    notified_at: null, is_archived: false, auto_cover_url: null, ...overrides,
  };
}

const VALID_URL = 'https://cdn.test/og.jpg';
const GARBAGE = ['', '   ', 'javascript:alert(1)', 'ftp://cdn.test/x.jpg', 'khong-phai-url', 'https://', '//cdn.test/x.jpg'];

async function appWith(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  return { app: await buildApp({ pool }), calls };
}

function solutionsHandler(rows: Array<Record<string, unknown>>): MockHandler {
  return (sql, params) => {
    const found = rows.find((item) => item.id === params[0]);
    if (sql.includes('UPDATE ai_solutions')) {
      const [, feasibility, internal_note, is_shortlisted, , is_liked, is_read] = params;
      return rowsResult([{ ...found, feasibility, internal_note, is_shortlisted, is_liked, is_read }]);
    }
    if (sql.includes('WHERE id = $1')) return rowsResult(found ? [found] : []);
    if (sql.includes('FROM tag_definitions ORDER BY')) return rowsResult([]);
    if (sql.startsWith('SELECT') && sql.includes('FROM ai_solutions')) return solutionsTableHandler(rows)(sql, params);
    return emptyResult();
  };
}

describe('serializeSolution — autoCoverUrl (CR-069)', () => {
  it('URL http/https hợp lệ → trường autoCoverUrl có trong DTO', () => {
    for (const url of [VALID_URL, 'http://cdn.test/a.png', 'https://x.test/b.jpg?w=1#f']) {
      const dto = serializeSolution(row({ auto_cover_url: url }) as unknown as SolutionRowForSerialize);
      expect(dto.autoCoverUrl).toBe(url);
    }
  });

  it('thiếu cột / null / chuỗi rỗng / URL rác → KHÔNG có trường autoCoverUrl', () => {
    const withoutColumn = row();
    delete withoutColumn.auto_cover_url;
    const cases: unknown[] = [null, undefined, ...GARBAGE, 123, { url: VALID_URL }];
    for (const value of cases) {
      const dto = serializeSolution(row({ auto_cover_url: value }) as unknown as SolutionRowForSerialize);
      expect(dto.autoCoverUrl, JSON.stringify(value)).toBeUndefined();
      expect(Object.hasOwn(dto, 'autoCoverUrl'), JSON.stringify(value)).toBe(false);
    }
    expect(serializeSolution(withoutColumn as unknown as SolutionRowForSerialize).autoCoverUrl).toBeUndefined();
  });

  it('cả ảnh Sheet lẫn ảnh nguồn đều có → imageUrl giữ ảnh Sheet, autoCoverUrl là URL nguồn', () => {
    const dto = serializeSolution(row({ auto_cover_url: VALID_URL }) as unknown as SolutionRowForSerialize);
    expect(dto.imageUrl).toBe('https://sheet.test/anh.jpg');
    expect(dto.autoCoverUrl).toBe(VALID_URL);
  });
});

describe('GET/POST đường API trả autoCoverUrl (CR-069)', () => {
  it('danh sách: hàng có URL nguồn → autoCoverUrl; hàng không có/rác → thiếu trường', async () => {
    const rows = [
      row({ id: 'ok', auto_cover_url: VALID_URL }),
      row({ id: 'none', auto_cover_url: null }),
      row({ id: 'junk', auto_cover_url: 'javascript:alert(1)' }),
    ];
    const { app } = await appWith(solutionsHandler(rows));
    const response = await app.inject({ method: 'GET', url: '/api/solutions' });
    await app.close();

    expect(response.statusCode).toBe(200);
    const byId = new Map((response.json().data as Array<Record<string, unknown>>).map((item) => [item.id, item]));
    expect(byId.get('ok')?.autoCoverUrl).toBe(VALID_URL);
    expect(byId.get('ok')?.imageUrl).toBe('https://sheet.test/anh.jpg');
    expect(byId.get('none')).not.toHaveProperty('autoCoverUrl');
    expect(byId.get('junk')).not.toHaveProperty('autoCoverUrl');
    // Client cũ: JSON không có key lạ, các trường cũ vẫn nguyên.
    expect(response.body).not.toContain('"autoCoverUrl":null');
    expect(byId.get('none')).toHaveProperty('imageUrl');
  });

  it('chi tiết: autoCoverUrl có/không đúng theo cột DB', async () => {
    const { app } = await appWith(solutionsHandler([row({ auto_cover_url: VALID_URL })]));
    const ok = await app.inject({ method: 'GET', url: '/api/solutions/a' });
    await app.close();
    expect(ok.json().data.autoCoverUrl).toBe(VALID_URL);

    const { app: app2 } = await appWith(solutionsHandler([row({ auto_cover_url: 'rác' })]));
    const junk = await app2.inject({ method: 'GET', url: '/api/solutions/a' });
    await app2.close();
    expect(junk.json().data).not.toHaveProperty('autoCoverUrl');
  });

  it('PATCH evaluation: bản ghi có URL nguồn thì phản hồi giữ autoCoverUrl', async () => {
    const { app } = await appWith(solutionsHandler([row({ auto_cover_url: VALID_URL })]));
    const response = await app.inject({
      method: 'PATCH', url: '/api/solutions/a/evaluation', payload: { is_shortlisted: true },
    });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ id: 'a', isShortlisted: true, autoCoverUrl: VALID_URL });
  });
});
