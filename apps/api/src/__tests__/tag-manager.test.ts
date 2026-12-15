// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseSheetRows, SHEET_COLUMNS, type SheetTagDefinition } from '@aih/core';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult, rowsResult } from './mock-pool.ts';

function definition(id: number, slug: string, groupKey = 'custom_tag') {
  return { id, slug, group_key: groupKey, display_label: slug, sort_order: 0, color_hex: null, is_active: true, aliases: [] };
}

describe('Quản lý thẻ', () => {
  it('tạo và gắn thẻ tùy chỉnh trong cùng giao dịch', async () => {
    const { pool, calls } = createMockPool((sql) => {
      if (sql.includes('INSERT INTO tag_definitions')) return rowsResult([definition(3, 'kiem-tra')]);
      if (sql.includes('SELECT custom_tags')) return rowsResult([{ custom_tags: ['existing'] }]);
      return emptyResult();
    });
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags',
      payload: { group_key: 'custom_tag', display_label: 'Kiểm tra', solution_id: 'a' },
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(response.json().data).toMatchObject({ id: 3, slug: 'kiem-tra' });
    expect(calls.find(({ sql }) => sql.includes('SET custom_tags'))?.params).toEqual(['a', '["existing","kiem-tra"]']);
    expect(calls.at(-1)?.sql).toBe('COMMIT');
  });

  it('từ chối gộp giữa thẻ Sheet và thẻ tùy chỉnh trước khi sửa dữ liệu', async () => {
    const { pool, calls } = createMockPool((sql) =>
      sql.includes('FROM tag_definitions') ? rowsResult([definition(1, 'a'), definition(2, 'b', 'device_tag')]) : emptyResult(),
    );
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [1], targetTagId: 2 },
    });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('TAG_GROUP_MISMATCH');
    expect(calls.some(({ sql }) => /^(UPDATE|DELETE)/.test(sql))).toBe(false);
    expect(calls.at(-1)?.sql).toBe('ROLLBACK');
  });

  it('gộp thẻ Sheet trong đúng cột, giữ alias và xóa nguồn sau khi chuyển liên kết', async () => {
    const { pool, calls } = createMockPool((sql) => {
      if (sql.includes('FROM tag_definitions')) return rowsResult([
        { ...definition(1, 'old', 'device_tag'), display_label: 'Tên cũ', aliases: ['older'] },
        definition(2, 'new', 'device_tag'),
        definition(3, 'old'),
      ]);
      if (sql.includes('AS tag_values')) return rowsResult([{ id: 'a', tag_values: ['Old', 'keep', 'new', 'older', 'Tên cũ'] }]);
      return emptyResult();
    });
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [1], targetTagId: 2 },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(calls.filter(({ sql }) => sql.startsWith('UPDATE ai_solutions'))).toEqual([
      { sql: 'UPDATE ai_solutions SET tags_json = $2::jsonb WHERE id = $1', params: ['a', '["new","keep"]'] },
    ]);
    expect(calls.find(({ sql }) => sql.startsWith('UPDATE tag_definitions'))?.params).toEqual([2, '["old","Tên cũ","older"]']);
    const rewriteAt = calls.findIndex(({ sql }) => sql.startsWith('UPDATE ai_solutions'));
    const deleteAt = calls.findIndex(({ sql }) => sql.startsWith('DELETE FROM tag_definitions'));
    expect(calls[deleteAt]?.params).toEqual([[1]]);
    expect(deleteAt).toBeGreaterThan(rewriteAt);
    expect(calls.some(({ sql }) => sql.includes('telegram_subscriber_domains'))).toBe(false);
    expect(calls.at(-1)?.sql).toBe('COMMIT');
  });

  it.each([null, 'telegram_subscriber_domains'])('gộp lĩnh vực tương thích với bảng Telegram %s', async (relation) => {
    const { pool, calls } = createMockPool((sql) => {
      if (sql === 'SELECT * FROM tag_definitions') {
        return rowsResult([definition(1, 'source', 'domain'), definition(2, 'target', 'domain')]);
      }
      if (sql.startsWith('SELECT to_regclass')) return rowsResult([{ relation }]);
      return emptyResult();
    });
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [1], targetTagId: 2 },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(calls.some(({ sql }) => sql.includes("to_regclass('telegram_subscriber_domains')"))).toBe(true);
    const remap = calls.filter(({ sql }) => /^(INSERT INTO|DELETE FROM) telegram_subscriber_domains/.test(sql));
    expect(remap.map(({ params }) => params)).toEqual(relation ? [[['source'], 'target'], [['source']]] : []);
    expect(calls.at(-1)?.sql).toBe('COMMIT');
  });

  it('gộp thẻ custom_tag không truy vấn bảng Telegram', async () => {
    const { pool, calls } = createMockPool((sql) => sql === 'SELECT * FROM tag_definitions'
      ? rowsResult([definition(1, 'source'), definition(2, 'target')])
      : emptyResult(),
    );
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [1], targetTagId: 2 },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(calls.some(({ sql }) => sql.includes('telegram_subscriber_domains'))).toBe(false);
  });

  it('giữ slug và liên kết khi đổi thông tin hiển thị và ẩn thẻ', async () => {
    const { pool, calls } = createMockPool((sql) => sql.includes('FROM tag_definitions')
      ? rowsResult([{ ...definition(1, 'original'), display_label: 'Tên cũ' }])
      : emptyResult());
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'PATCH', url: '/api/tags/1', payload: { display_label: 'Tên mới', is_active: false, color_hex: '#123456', sort_order: 2 },
    });
    await app.close();

    expect(response.json().data).toEqual({ id: 1, slug: 'original' });
    expect(calls.find(({ sql }) => sql.startsWith('UPDATE tag_definitions'))?.params).toEqual([
      1, 'Tên mới', '#123456', 2, false, '["Tên cũ"]',
    ]);
    expect(calls.some(({ sql }) => /^(UPDATE|INSERT|DELETE)/.test(sql) && sql.includes('ai_solutions'))).toBe(false);
  });

  it('khi cấu hình thẻ tổng hợp, giữ giá trị đang gắn và tra đúng nhóm nguồn', async () => {
    const { pool, calls } = createMockPool((sql) => {
      if (sql.includes('CROSS JOIN LATERAL')) return rowsResult([{ value: 'Thiết bị cũ' }]);
      if (sql.includes('INSERT INTO tag_definitions')) return rowsResult([definition(9, 'Thiết bị cũ', 'device_tag')]);
      return emptyResult();
    });
    const app = await buildApp({ pool });
    const response = await app.inject({
      method: 'POST', url: '/api/tags',
      payload: { group_key: 'device_tag', existing_value: 'Thiết bị cũ', display_label: 'Tên mới' },
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(calls.find(({ sql }) => sql.includes('CROSS JOIN LATERAL'))?.sql).toContain('solution.tags_json');
    expect(calls.find(({ sql }) => sql.includes('INSERT INTO tag_definitions'))?.params).toEqual([
      'device_tag', 'Thiết bị cũ', 'Tên mới', null, 0, true,
    ]);
  });

  it.each([
    { sheetDefinition: true, expected: ['new-device', 'old-custom'] },
    { sheetDefinition: false, expected: ['old-device', 'new-device', 'old-custom'] },
  ])('chỉ áp dụng alias Sheet khi đồng bộ, có định nghĩa Sheet: $sheetDefinition', ({ sheetDefinition, expected }) => {
    const cells: Partial<Record<(typeof SHEET_COLUMNS)[number], string>> = {
      id: 'a', title: 'A', domain: 'Nông nghiệp', techType: 'software', status: 'archive', addedDate: '2026-12-01',
      location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
      tags: 'old-device|new-device|old-custom', updatedAt: '2026-12-01 09:30',
    };
    const definitions: SheetTagDefinition[] = [
      { group_key: 'custom_tag', slug: 'old-device', display_label: 'Custom', aliases: ['old-custom'] },
    ];
    if (sheetDefinition) definitions.push(
      { group_key: 'device_tag', slug: 'new-device', display_label: 'New Device', aliases: ['old-device'] },
    );
    const parsed = parseSheetRows([SHEET_COLUMNS.map((column) => cells[column] ?? '')], definitions);

    expect(parsed.rowErrors).toHaveLength(0);
    expect(parsed.solutions[0]?.tags).toEqual(expected);
  });
});
