import { describe, expect, it } from 'vitest';
import type { TagDefinitionDTO, TagGroupDTO } from '@aih/contracts';
import { buildTagGroups, type TagCountScope } from '../modules/tags/read.ts';
import { tagLookupKey, type RawSolutionRow } from '../modules/solutions/list-query.ts';
import { createSolutionCache } from '../modules/solutions/solution-cache.ts';
import {
  LIST_INDEX_COLUMNS, LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL,
} from '../modules/solutions/solution-columns.ts';
import { createMockPool, rowsResult } from './mock-pool.ts';
import { createCacheDb, solutionRow, startApp } from './solution-cache-fixture.ts';
import { createFakeTagTable } from './tag-table-fake.ts';

// Định nghĩa theo đúng thứ tự `ORDER BY group_key, sort_order, display_label` của DB.
// `alpha` và `beta` cùng alias `shared`: sắp theo id thì `beta` (id 3) thắng; sắp theo DB thì `alpha` thắng.
const DEFINITIONS: TagDefinitionDTO[] = [
  definition(4, 'custom_tag', 'ai-ho-tro', 'AI hỗ trợ', 1),
  definition(2, 'device_tag', 'camera', 'Camera AI', 1, ['Vision']),
  definition(7, 'device_tag', 'alpha', 'Alpha', 2, ['shared']),
  definition(3, 'device_tag', 'beta', 'Beta', 3, ['shared']),
  definition(1, 'domain', 'tourism', 'Du lịch', 1),
  definition(6, 'domain', 'agri', 'Nông nghiệp', 2),
  definition(10, 'scale_tier', 'small', 'Nhỏ', 1),
  definition(11, 'scale_tier', 'large', 'Lớn', 2),
  definition(8, 'tech_type', 'software', 'Phần mềm', 1),
  definition(9, 'tech_type', 'hybrid', 'Lai', 2),
];

// Năm bài: `a` và `b` là ví dụ thường, `c` có scale_tier NULL và thẻ lạ, `d` là bài archived (không được đếm),
// `e` có scrolled_at nên ở trang chủ thuộc archive dù status là archive.
const FULL_ROWS: RawSolutionRow[] = [
  fullRow('a', { tags_json: ['Vision'], custom_tags: ['ai-ho-tro'], is_shortlisted: true }),
  fullRow('b', { tech_type: 'hybrid', scale_tier: 'large', status: 'archive', is_read: true, is_liked: true, tags_json: ['shared'] }),
  fullRow('c', {
    domain: 'agri', scale_tier: null, scrolled_at: '2026-12-01T00:00:00Z', tags_json: ['camera', 'Tag lạ'], custom_tags: ['Mẫu mới'],
  }),
  fullRow('d', { is_archived: true, is_shortlisted: true, is_liked: true, tags_json: ['camera'], custom_tags: ['ai-ho-tro'] }),
  fullRow('e', {
    domain: 'agri', tech_type: 'hybrid', status: 'archive', scrolled_at: '2026-11-01T00:00:00Z', is_read: true, is_shortlisted: true,
    custom_tags: ['Mẫu mới'],
  }),
];

// Thứ tự nhóm và thẻ như `GET /api/tags`: nhóm theo lần đầu xuất hiện trong định nghĩa, thẻ lạ nối cuối nhóm.
const TAG_ORDER: [string, string][] = [
  ['custom_tag', 'ai-ho-tro'], ['custom_tag', 'Mẫu mới'],
  ['device_tag', 'camera'], ['device_tag', 'alpha'], ['device_tag', 'beta'], ['device_tag', 'Tag lạ'],
  ['domain', 'tourism'], ['domain', 'agri'],
  ['scale_tier', 'small'], ['scale_tier', 'large'],
  ['tech_type', 'software'], ['tech_type', 'hybrid'],
];

// Số đếm kỳ vọng tính tay theo logic đếm cũ của `readTagGroups` (trước task-04), cùng thứ tự TAG_ORDER.
const SCOPE_CASES: [string, TagCountScope, number[]][] = [
  ['không lọc', {}, [1, 2, 2, 0, 1, 1, 2, 2, 2, 1, 2, 2]],
  ['read=true', { read: true }, [0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 2]],
  ['read=false', { read: false }, [1, 1, 2, 0, 0, 1, 1, 1, 1, 0, 2, 0]],
  ['shortlisted=true', { shortlisted: true }, [1, 1, 1, 0, 0, 0, 1, 1, 2, 0, 1, 1]],
  ['liked=true', { liked: true }, [0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1]],
  ['status=archive', { statuses: ['archive'] }, [0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 2]],
  ['home=1 & archive (scrolled_at tính là archive)', { home: true, statuses: ['archive'] }, [0, 2, 1, 0, 1, 1, 1, 2, 1, 1, 1, 2]],
  ['home=1 & new', { home: true, statuses: ['new'] }, [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0]],
];

describe('buildTagGroups: số đếm khớp đường đọc DB cũ (CR-062 task-04)', () => {
  it.each(SCOPE_CASES)('%s: đúng kỳ vọng, và hàng chiếu LIST_INDEX_COLUMNS cho cùng kết quả hàng đầy đủ', (_name, scope, counts) => {
    const full = buildTagGroups({ definitions: DEFINITIONS, rows: FULL_ROWS }, scope);
    const projected = buildTagGroups({ definitions: DEFINITIONS, rows: FULL_ROWS.map(projectIndexRow) }, scope);
    expect(flatten(full)).toEqual(TAG_ORDER.map(([groupKey, slug], index) => [groupKey, slug, counts[index]]));
    expect(projected).toEqual(full);
  });

  it('cột chiếu có đúng LIST_INDEX_COLUMNS, không kèm cột nặng', () => {
    expect(Object.keys(projectIndexRow(fullRow('a'))).sort()).toEqual([...LIST_INDEX_COLUMNS].sort());
  });
});

describe('snapshot cache: định nghĩa thẻ', () => {
  it('giữ thứ tự DB, đóng băng nông, nhãn dựng theo id', async () => {
    const { pool } = createMockPool((sql) => {
      if (sql === LIST_INDEX_SQL) return rowsResult(FULL_ROWS);
      if (sql === TAG_LABELS_SQL) return rowsResult(DEFINITIONS);
      return rowsResult([]);
    });
    const snapshot = await createSolutionCache(pool, { ttlMs: 300_000 }).snapshot();
    expect(snapshot.definitions.map((tag) => tag.id)).toEqual(DEFINITIONS.map((tag) => tag.id));
    expect(Object.isFrozen(snapshot.definitions)).toBe(true);
    expect(Object.isFrozen(snapshot.definitions[0])).toBe(true);
    expect(snapshot.tagLabels.get(tagLookupKey('shared', 'device_tag'))).toEqual(['beta', 'Beta', 'shared']);
  });
});

describe('GET /api/tags đọc từ cùng snapshot với /api/solutions', () => {
  it('trong TTL: hai lượt /api/tags và một lượt /api/solutions chỉ đọc một lần ai_solutions và một lần tag_definitions', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' })], { tags: createFakeTagTable(TAG_SEED) });
    const app = await startApp(db, { solutionCache: { ttlMs: 300_000 } });
    for (const url of ['/api/tags', '/api/tags?read=false&status=new%2Carchive&home=1', '/api/solutions?page=1&pageSize=10']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
    }
    await app.close();
    expect(db.reads).toEqual({ list: 1, detail: 0, tags: 1 });
    // Mọi câu chạm hai bảng, không chỉ câu khớp nguyên chuỗi: SELECT thừa trong route (kể cả /api/tags) làm test đỏ.
    const solutionSql = db.calls.map((call) => call.sql).filter((sql) => sql.includes('FROM ai_solutions'));
    const tagSql = db.calls.map((call) => call.sql).filter((sql) => sql.includes('FROM tag_definitions'));
    expect(solutionSql).toEqual([LIST_INDEX_SQL, PAGE_ROWS_SQL]);
    expect(tagSql).toEqual([TAG_LABELS_SQL]);
  });

  it('PATCH đánh giá đổi is_read: GET /api/tags?read=true đếm lại ở lượt kế tiếp', async () => {
    const db = createCacheDb([solutionRow({ id: 'a' })], { tags: createFakeTagTable(TAG_SEED) });
    const app = await startApp(db, { solutionCache: { ttlMs: 300_000 } });
    expect(countOf(await app.inject('/api/tags?read=true'), 'device_tag', 'ai')).toBe(0);
    const patched = await app.inject({ method: 'PATCH', url: '/api/solutions/a/evaluation', payload: { is_read: true } });
    expect(patched.statusCode).toBe(200);
    expect(countOf(await app.inject('/api/tags?read=true'), 'device_tag', 'ai')).toBe(1);
    await app.close();
  });

  it('POST, PATCH và merge thẻ: GET /api/tags kế tiếp thấy nhãn mới, thẻ mới, và thẻ đã gộp biến mất', async () => {
    const tags = createFakeTagTable([
      { id: 1, group_key: 'custom_tag', slug: 'ai-ho-tro', display_label: 'AI hỗ trợ' },
      { id: 2, group_key: 'custom_tag', slug: 'tro-ly', display_label: 'Trợ lý' },
    ]);
    const db = createCacheDb([solutionRow({ id: 'a', custom_tags: ['ai-ho-tro'] })], { tags });
    const app = await startApp(db, { solutionCache: { ttlMs: 300_000 } });

    const first = await app.inject('/api/tags');
    expect(customTagItems(first).map((tag) => tag.slug)).toEqual(['ai-ho-tro', 'tro-ly']);

    expect((await app.inject({ method: 'PATCH', url: '/api/tags/1', payload: { display_label: 'Trợ lý ảo' } })).statusCode).toBe(200);
    expect(customTagItems(await app.inject('/api/tags')).find((tag) => tag.id === 1)?.displayLabel).toBe('Trợ lý ảo');

    expect((await app.inject({
      method: 'POST', url: '/api/tags', payload: { group_key: 'custom_tag', display_label: 'Thẻ mới' },
    })).statusCode).toBe(201);
    expect(customTagItems(await app.inject('/api/tags')).some((tag) => tag.displayLabel === 'Thẻ mới')).toBe(true);

    expect((await app.inject({
      method: 'POST', url: '/api/tags/merge', payload: { sourceTagIds: [2], targetTagId: 1 },
    })).statusCode).toBe(200);
    expect(customTagItems(await app.inject('/api/tags')).some((tag) => tag.id === 2)).toBe(false);
    await app.close();
  });
});

const TAG_SEED = [{ id: 1, group_key: 'device_tag', slug: 'ai', display_label: 'AI' }];

function definition(id: number, groupKey: string, slug: string, displayLabel: string, sortOrder: number, aliases: string[] = []): TagDefinitionDTO {
  return {
    id, group_key: groupKey, slug, display_label: displayLabel, color_hex: null, sort_order: sortOrder, is_active: true, aliases,
  };
}

/** Hàng đầy đủ kiểu `SELECT *`: có cột nặng (không thuộc LIST_INDEX_COLUMNS) để kiểm việc chiếu bỏ chúng. */
function fullRow(id: string, overrides: Partial<RawSolutionRow> = {}): RawSolutionRow {
  return {
    id, title: `Bài ${id}`, domain: 'tourism', tech_type: 'software', status: 'new', scrolled_at: null,
    added_date: '2026-01-01', sheet_updated_at: '2026-01-01T00:00:00Z', synced_at: null, is_archived: false,
    feasibility: 'pending', scale_tier: 'small', is_shortlisted: false, is_liked: false, is_read: false, read_at: null,
    tags_json: [], custom_tags: [], location: 'HCMC', hardware: null, software: 'AI', impact: 'Hiệu quả', internal_note: null,
    summary: 'Tóm tắt', reason: 'Lý do', operation_details: 'Bước 1', metrics_json: [{ metric: 1 }],
    sources_json: [], images_json: [], videos_json: [],
    ...overrides,
  };
}

/** Chiếu như pg với `LIST_INDEX_SQL`: chỉ giữ cột trong danh sách, không kèm cột nặng. */
function projectIndexRow(row: RawSolutionRow): RawSolutionRow {
  return Object.fromEntries(LIST_INDEX_COLUMNS.map((column) => [column, row[column]] as const)) as unknown as RawSolutionRow;
}

function flatten(groups: TagGroupDTO[]): [string, string, number][] {
  return groups.flatMap((group) => group.tags.map((tag): [string, string, number] => [group.groupKey, tag.slug, tag.count]));
}

function customTagItems(response: { json(): unknown }) {
  const body = response.json() as { data: TagGroupDTO[] };
  return body.data.flatMap((group) => (group.groupKey === 'custom_tag' ? group.tags : []));
}

function countOf(response: { json(): unknown }, groupKey: string, slug: string): number | undefined {
  const body = response.json() as { data: TagGroupDTO[] };
  return body.data.find((group) => group.groupKey === groupKey)?.tags.find((tag) => tag.slug === slug)?.count;
}
