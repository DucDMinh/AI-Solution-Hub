import { describe, expect, it } from 'vitest';
import { DETAIL_ROW_SQL, LIST_INDEX_COLUMNS, LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';
import { solutionsTableHandler } from './mock-pool.ts';

const ROWS = [
  { id: 'a', title: 'Bài A', summary: 'Tóm tắt A', sheet_updated_at: '2026-01-01T00:00:00Z' },
  { id: 'b', title: 'Bài B', summary: 'Tóm tắt B', sheet_updated_at: '2026-01-02T00:00:00Z' },
  { id: 'c', title: 'Bài C', summary: 'Tóm tắt C' },
];

describe('solutionsTableHandler', () => {
  it('pha 1 chiếu từng dòng xuống đúng cột của LIST_INDEX_SQL', async () => {
    const result = await solutionsTableHandler(ROWS)(LIST_INDEX_SQL, []);
    expect(result.rows[0]).toMatchObject({ id: 'a', title: 'Bài A', sheet_updated_at: '2026-01-01T00:00:00Z' });
    expect(result.rows[0]).not.toHaveProperty('summary');
  });

  it('cột được nêu trong SQL mà fixture thiếu thì là NULL, không bị bỏ', async () => {
    const result = await solutionsTableHandler([{ id: 'a' }])(LIST_INDEX_SQL, []);
    expect(Object.keys(result.rows[0] ?? {})).toEqual([...LIST_INDEX_COLUMNS]);
  });

  it('pha 2 trả hàng đầy đủ theo thứ tự bảng, không theo thứ tự id yêu cầu', async () => {
    const result = await solutionsTableHandler(ROWS)(PAGE_ROWS_SQL, [['c', 'a']]);
    expect(result.rows.map((row) => (row as { id: string }).id)).toEqual(['a', 'c']);
    expect((result.rows[0] as { summary: string }).summary).toBe('Tóm tắt A');
  });

  it('Chi tiết trả đúng một dòng đầy đủ theo id', async () => {
    const result = await solutionsTableHandler(ROWS)(DETAIL_ROW_SQL, ['b']);
    expect(result.rows).toEqual([ROWS[1]]);
  });

  it('TAG_LABELS_SQL trả nhãn thẻ được truyền vào; SQL lạ trả rỗng', async () => {
    const definitions = [{ group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', aliases: [] }];
    expect((await solutionsTableHandler(ROWS, { tagDefinitions: definitions })(TAG_LABELS_SQL, [])).rows).toEqual(definitions);
    expect(await solutionsTableHandler(ROWS)('UPDATE ai_solutions SET x = 1', [])).toEqual({ rows: [], rowCount: 0 });
  });
});
