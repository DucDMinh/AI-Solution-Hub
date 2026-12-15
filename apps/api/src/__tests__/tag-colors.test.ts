// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { backfillTagColors } from '../modules/tags/colors.ts';
import { createMockPool, emptyResult } from './mock-pool.ts';
import { createFakeTagTable, type FakeLiveSolution } from './tag-table-fake.ts';

const HEX_COLOR = /^#[0-9a-f]{6}$/;

type Seed = Parameters<typeof createFakeTagTable>[0];

function tagPool(seed: Seed, liveSolutions: FakeLiveSolution[] = []) {
  const table = createFakeTagTable(seed, liveSolutions);
  const { pool, calls } = createMockPool((sql, params) => table.handle(sql, params) ?? emptyResult());
  return { pool, calls, rows: table.rows };
}

function colorOf(rows: { id: number; color_hex: string | null }[], id: number): string | null | undefined {
  return rows.find((row) => row.id === id)?.color_hex;
}

describe('Gán màu riêng cho thẻ (CR-058)', () => {
  it('backfill: ô trống được gán màu, ô trùng được gán cho thẻ id lớn hơn, thẻ id nhỏ nhất giữ màu', async () => {
    const { pool, rows } = tagPool([
      { id: 1, group_key: 'domain', slug: 'a', color_hex: '#1565c0' },
      { id: 2, group_key: 'custom_tag', slug: 'b', color_hex: '#1565c0' },
      { id: 3, group_key: 'custom_tag', slug: 'c', color_hex: null },
      { id: 4, group_key: 'tech_type', slug: 'd', color_hex: '#2e7d32' },
    ]);

    await backfillTagColors(pool);

    expect(colorOf(rows, 1)).toBe('#1565c0');
    expect(colorOf(rows, 4)).toBe('#2e7d32');
    expect(colorOf(rows, 2)).toMatch(HEX_COLOR);
    expect(colorOf(rows, 3)).toMatch(HEX_COLOR);
    const colors = rows.map((row) => row.color_hex);
    expect(new Set(colors).size).toBe(4);
  });

  it('backfill: tên tự do thành definition ở device trước custom, bỏ tên đã định nghĩa ở nhóm khác và tên quá 120 ký tự', async () => {
    const { pool, rows } = tagPool(
      [{ id: 1, group_key: 'domain', slug: 'Nông nghiệp' }],
      [
        { tags_json: ['  Trợ lý  ', 'nông nghiệp', 'x'.repeat(121)], custom_tags: ['trợ LÝ', 'Kiểm tra'] },
      ],
    );

    await backfillTagColors(pool);

    const created = rows.filter((row) => row.id > 1).map((row) => ({
      group_key: row.group_key, slug: row.slug, display_label: row.display_label, sort_order: row.sort_order,
    }));
    expect(created).toEqual([
      { group_key: 'device_tag', slug: 'Trợ lý', display_label: 'Trợ lý', sort_order: 1 },
      { group_key: 'custom_tag', slug: 'Kiểm tra', display_label: 'Kiểm tra', sort_order: 1 },
    ]);
    expect(created.every((row) => row.slug.length > 0)).toBe(true);
  });

  it('backfill: chỉ đọc bài chưa archive', async () => {
    const { pool, calls } = tagPool([]);

    await backfillTagColors(pool);

    const read = calls.find(({ sql }) => sql.includes('FROM ai_solutions'));
    expect(read?.sql).toContain('NOT is_archived');
  });

  it('POST không gửi màu: thẻ mới nhận màu chưa dùng ở mọi nhóm', async () => {
    const { pool, rows } = tagPool([
      { id: 1, group_key: 'domain', slug: 'a', color_hex: '#1565c0' },
      { id: 2, group_key: 'device_tag', slug: 'b', color_hex: '#2e7d32' },
    ]);
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags', payload: { group_key: 'custom_tag', display_label: 'Mới' },
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    const created = colorOf(rows, response.json().data.id);
    expect(created).toMatch(HEX_COLOR);
    expect(created).not.toBe('#1565c0');
    expect(created).not.toBe('#2e7d32');
  });

  it('POST chọn màu đã thuộc thẻ khác: 409 TAG_COLOR_CONFLICT nêu tên thẻ, rollback, không chèn', async () => {
    const { pool, calls } = tagPool([
      { id: 1, group_key: 'domain', slug: 'chatbot', display_label: 'Chatbot', color_hex: '#1565c0' },
    ]);
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags', payload: { group_key: 'custom_tag', display_label: 'Khác', color_hex: '#1565C0' },
    });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('TAG_COLOR_CONFLICT');
    expect(response.json().error.message).toContain('Chatbot');
    expect(calls.some(({ sql }) => sql.startsWith('INSERT INTO tag_definitions'))).toBe(false);
    expect(calls.at(-1)?.sql).toBe('ROLLBACK');
  });

  it('PATCH color_hex null: gán màu tự động khác màu cũ', async () => {
    const { pool, rows } = tagPool([
      { id: 1, group_key: 'custom_tag', slug: 'a', color_hex: '#1565c0' },
      { id: 2, group_key: 'custom_tag', slug: 'b', color_hex: '#2e7d32' },
    ]);
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'PATCH', url: '/api/tags/1', payload: { color_hex: null } });
    await app.close();

    expect(response.statusCode).toBe(200);
    const color = colorOf(rows, 1);
    expect(color).toMatch(HEX_COLOR);
    expect(color).not.toBe('#1565c0');
    expect(color).not.toBe('#2e7d32');
  });

  it('PATCH chọn màu của thẻ khác: 409, không UPDATE thẻ, rollback', async () => {
    const { pool, calls } = tagPool([
      { id: 1, group_key: 'custom_tag', slug: 'a', color_hex: '#1565c0' },
      { id: 2, group_key: 'custom_tag', slug: 'doi-tac', display_label: 'Đối tác', color_hex: '#2e7d32' },
    ]);
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'PATCH', url: '/api/tags/1', payload: { color_hex: '#2e7d32' } });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('TAG_COLOR_CONFLICT');
    expect(response.json().error.message).toContain('Đối tác');
    expect(calls.some(({ sql }) => sql.startsWith('UPDATE tag_definitions SET display_label'))).toBe(false);
    expect(calls.at(-1)?.sql).toBe('ROLLBACK');
  });

  it('PATCH không gửi color_hex: giữ nguyên màu cũ', async () => {
    const { pool, rows } = tagPool([{ id: 1, group_key: 'custom_tag', slug: 'a', color_hex: '#1565c0' }]);
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'PATCH', url: '/api/tags/1', payload: { display_label: 'Mới' } });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(colorOf(rows, 1)).toBe('#1565c0');
  });

  it('gộp: màu thẻ nguồn được giải phóng để thẻ sau dùng lại, thẻ đích giữ màu', async () => {
    const { pool, rows } = tagPool([
      { id: 1, group_key: 'device_tag', slug: 'nguon', color_hex: '#1565c0' },
      { id: 2, group_key: 'device_tag', slug: 'dich', color_hex: '#2e7d32' },
    ]);
    const app = await buildApp({ pool });
    const merged = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [1], targetTagId: 2 },
    });
    const created = await app.inject({ method: 'POST', url: '/api/tags', payload: { group_key: 'custom_tag', display_label: 'Sau gộp' } });
    await app.close();

    expect(merged.statusCode).toBe(200);
    expect(rows.some((row) => row.id === 1)).toBe(false);
    expect(colorOf(rows, 2)).toBe('#2e7d32');
    expect(colorOf(rows, created.json().data.id)).toBe('#1565c0');
  });

  it('giữ màu đã có dù không phải #rrggbb, chỉ gán ô trống', async () => {
    const { pool, rows } = tagPool([
      { id: 1, group_key: 'custom_tag', slug: 'a', color_hex: 'red' },
      { id: 2, group_key: 'custom_tag', slug: 'b', color_hex: '   ' },
    ]);

    await backfillTagColors(pool);

    expect(colorOf(rows, 1)).toBe('red');
    expect(colorOf(rows, 2)).toMatch(HEX_COLOR);
  });

  it('tên NFC/NFD và có khoảng trắng đầu cuối chỉ tạo một definition, GET không còn mục id null', async () => {
    const nfc = 'Trợ lý'.normalize('NFC');
    const nfd = 'Trợ lý'.normalize('NFD');
    const { pool, rows } = tagPool([], [{ tags_json: [nfc, `  ${nfd} `], custom_tags: [] }]);

    await backfillTagColors(pool);

    expect(rows.filter((row) => row.group_key === 'device_tag')).toHaveLength(1);
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'GET', url: '/api/tags' });
    await app.close();

    const items = (response.json().data as { tags: { id: number | null }[] }[]).flatMap((group) => group.tags);
    expect(items.filter((item) => item.id === null)).toEqual([]);
  });

  it('PATCH gửi lại đúng màu đang có (kể cả khác hoa thường) không bị 409, dù thẻ khác cùng màu', async () => {
    const { pool } = tagPool([
      { id: 1, group_key: 'custom_tag', slug: 'a', color_hex: '#1565c0' },
      { id: 2, group_key: 'custom_tag', slug: 'b', color_hex: '#1565C0' },
    ]);
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'PATCH', url: '/api/tags/2', payload: { color_hex: '#1565c0' } });
    await app.close();

    expect(response.statusCode).toBe(200);
  });

  it('gán màu hai lượt: lượt hai không ghi gì', async () => {
    const { pool, calls } = tagPool([{ id: 1, group_key: 'domain', slug: 'a', color_hex: null }], [
      { tags_json: ['Mới'], custom_tags: [] },
    ]);

    await backfillTagColors(pool);
    const firstRunEnd = calls.length;
    await backfillTagColors(pool);

    expect(calls.slice(0, firstRunEnd).some(({ sql }) => sql.startsWith('UPDATE tag_definitions SET color_hex'))).toBe(true);
    expect(calls.slice(firstRunEnd).filter(({ sql }) => /^(INSERT|UPDATE|DELETE)/.test(sql))).toEqual([]);
  });

  it('GET /api/tags không ghi dữ liệu, kể cả khi có thẻ tự do chưa định nghĩa', async () => {
    const { pool, calls, rows } = tagPool(
      [{ id: 1, group_key: 'domain', slug: 'a', color_hex: null }],
      [{ tags_json: ['Chưa định nghĩa'], custom_tags: [] }],
    );
    const app = await buildApp({ pool });
    const response = await app.inject({ method: 'GET', url: '/api/tags' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(calls.some(({ sql }) => /^(INSERT|UPDATE|DELETE)/.test(sql))).toBe(false);
    expect(rows).toHaveLength(1);
  });
});
