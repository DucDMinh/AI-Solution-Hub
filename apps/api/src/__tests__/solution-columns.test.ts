import { getTableColumns } from 'drizzle-orm';
import { aiSolutions, tagDefinitions } from '@aih/db';
import { TagDefinitionSchema } from '@aih/contracts';
import { describe, expect, it } from 'vitest';
import {
  filterAndSortSolutions, parseListQuery, solutionTagLabels, type RawSolutionRow,
} from '../modules/solutions/list-query.ts';
import {
  LIST_INDEX_COLUMNS, LIST_INDEX_SQL, PAGE_ROWS_SQL, DETAIL_ROW_SQL, TAG_DEFINITION_COLUMNS, TAG_DEFINITION_ORDER_BY, TAG_LABELS_SQL,
} from '../modules/solutions/solution-columns.ts';
import { solutionsTableHandler } from './mock-pool.ts';

const HEAVY_COLUMNS = ['summary', 'reason', 'operation_details', 'metrics_json', 'metrics_raw', 'sources_json', 'images_json', 'videos_json'];
const DB_COLUMNS = Object.values(getTableColumns(aiSolutions)).map((column) => column.name);
const TAG_DB_COLUMNS = Object.values(getTableColumns(tagDefinitions)).map((column) => column.name);

describe('TAG_DEFINITION_COLUMNS / TAG_LABELS_SQL (snapshot thẻ, CR-062 task-04)', () => {
  it('mọi cột tồn tại trong bảng Drizzle tag_definitions', () => {
    for (const column of TAG_DEFINITION_COLUMNS) expect(TAG_DB_COLUMNS, column).toContain(column);
  });

  it('đúng 8 trường TagDefinitionDTO mà buildTagGroups và cache đọc, không thừa không thiếu', () => {
    expect([...TAG_DEFINITION_COLUMNS].sort()).toEqual(Object.keys(TagDefinitionSchema.shape).sort());
    expect(new Set(TAG_DEFINITION_COLUMNS).size).toBe(TAG_DEFINITION_COLUMNS.length);
  });

  it('mọi cột ORDER BY tồn tại và khoá đúng thứ tự group_key, sort_order, display_label', () => {
    for (const column of TAG_DEFINITION_ORDER_BY) expect(TAG_DB_COLUMNS, column).toContain(column);
    expect([...TAG_DEFINITION_ORDER_BY]).toEqual(['group_key', 'sort_order', 'display_label']);
  });

  it('TAG_LABELS_SQL ghép đúng từ hai danh sách trên, không có *', () => {
    expect(TAG_LABELS_SQL).toBe(
      `SELECT ${TAG_DEFINITION_COLUMNS.join(', ')} FROM tag_definitions ORDER BY group_key, sort_order, display_label`,
    );
    expect(TAG_LABELS_SQL).not.toContain('*');
  });
});

describe('LIST_INDEX_COLUMNS', () => {
  it('mọi cột tồn tại trong bảng Drizzle ai_solutions (tên cột DB)', () => {
    for (const column of LIST_INDEX_COLUMNS) expect(DB_COLUMNS, column).toContain(column);
  });

  it('không có cột nặng và không trùng', () => {
    for (const column of HEAVY_COLUMNS) expect(LIST_INDEX_COLUMNS).not.toContain(column);
    expect(new Set(LIST_INDEX_COLUMNS).size).toBe(LIST_INDEX_COLUMNS.length);
  });

  it('LIST_INDEX_SQL liệt kê đúng các cột, không có *', () => {
    expect(LIST_INDEX_SQL).toBe(`SELECT ${LIST_INDEX_COLUMNS.join(', ')} FROM ai_solutions`);
    expect(LIST_INDEX_SQL).not.toContain('*');
  });

  it('giữ các cột mà comparator CR-061 và lọc đọc, không còn scrolled_at (CR-067)', () => {
    expect(LIST_INDEX_COLUMNS).toEqual(expect.arrayContaining(['read_at', 'is_read', 'is_liked', 'status', 'synced_at']));
    expect(LIST_INDEX_COLUMNS).not.toContain('scrolled_at');
  });

  it('cột auto-cover không nằm ở pha chỉ mục, nhưng tồn tại trong schema Drizzle và đọc đầy đủ ở pha 2 (CR-069)', () => {
    for (const column of ['auto_cover_url', 'auto_cover_attempted_at', 'auto_cover_cursor', 'auto_cover_sources_key']) {
      expect(LIST_INDEX_COLUMNS, column).not.toContain(column);
      expect(DB_COLUMNS, column).toContain(column);
    }
    // Pha 2 và Chi tiết đọc `SELECT *` → luôn thấy auto_cover_url.
    expect(PAGE_ROWS_SQL).toBe('SELECT * FROM ai_solutions WHERE id = ANY($1::text[])');
    expect(DETAIL_ROW_SQL).toBe('SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1');
  });
});

type Row = RawSolutionRow;

const HEAVY = {
  summary: 'Tóm tắt nặng', reason: 'Lý do nặng', operation_details: 'Bước nặng', metrics_json: [{ v: 1 }],
  metrics_raw: 'raw nặng', sources_json: [{ name: 'Nguồn', url: 'https://example.test' }], images_json: ['ảnh'], videos_json: ['video'],
};

function row(overrides: Partial<Row>): Row {
  return {
    id: 'x', title: 'Giải pháp', domain: 'tourism', tech_type: 'software', status: 'new',
    added_date: '2026-01-01', sheet_updated_at: '2026-01-01T00:00:00Z', synced_at: '2026-01-01T00:00:00Z',
    is_archived: false, feasibility: 'pending', scale_tier: 'small', is_shortlisted: false, is_liked: false,
    is_read: false, read_at: null, tags_json: [], custom_tags: [], location: 'HCM', hardware: null,
    software: 'AI', impact: 'Hiệu quả', internal_note: null, ...HEAVY, ...overrides,
  };
}

// Mỗi cột tìm kiếm có một từ khoá chỉ nằm ở đúng cột đó: bỏ cột khỏi chỉ mục thì bài đó không còn khớp.
const SEARCH_COLUMNS = ['title', 'location', 'hardware', 'software', 'impact', 'internal_note'] as const;
const SEARCH_ROWS: Row[] = SEARCH_COLUMNS.map((column) => row({ id: `only-${column}`, [column]: `khoa-${column}` }));

// Fixture có read_at, dấu tiếng Việt, tag dạng mảng/chuỗi, NULL và hoà ở mọi khoá sắp xếp.
const FULL_ROWS: Row[] = [
  row({ id: 'r1', title: 'Nhận diện khuôn mặt', tags_json: ['camera'], sheet_updated_at: '2026-01-05T00:00:00Z', is_read: true, read_at: '2026-03-02T00:00:00Z', is_shortlisted: true, feasibility: 'feasible' }),
  row({ id: 'r2', title: 'Cà phê thông minh', domain: 'fnb', tech_type: 'hybrid', is_read: true, read_at: '2026-03-05T00:00:00Z', feasibility: null, sheet_updated_at: null, is_liked: true, custom_tags: ['indoor'] }),
  row({ id: 'r3', title: 'Đánh giá nhà hàng', status: 'archive', is_read: true, read_at: null, sheet_updated_at: '2026-01-03T00:00:00Z', feasibility: 'not_feasible', is_shortlisted: true, scale_tier: null, location: 'Hà Nội' }),
  row({ id: 'r4', title: 'Cảm biến nhiệt', tags_json: 'sensor|camera', added_date: '2026-01-02', sheet_updated_at: '2026-01-05T00:00:00Z' }),
  row({ id: 'r5', title: 'Ghi chú', custom_tags: '["indoor"]', is_liked: true, is_read: true, read_at: '2026-03-02T00:00:00Z', sheet_updated_at: '2026-01-04T00:00:00Z' }),
  row({ id: 'r6', is_archived: true, is_read: true, read_at: '2026-04-01T00:00:00Z', sheet_updated_at: '2026-01-06T00:00:00Z' }),
  row({ id: 'r7', title: 'Nhận diện giọng nói', feasibility: 'feasible', sheet_updated_at: '2026-01-02T00:00:00Z', scale_tier: 'medium', tags_json: ['camera'], custom_tags: ['indoor'] }),
  row({ id: 'r8', title: 'Du lịch', domain: 'tourism', sheet_updated_at: '2026-01-05T00:00:00Z', added_date: '2026-01-09', is_read: true, read_at: null, status: 'new' }),
];

const TAG_LABELS = solutionTagLabels([{ group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', aliases: ['Vision'] }]);

type Option = Record<string, string | undefined>;

const DIMENSIONS: Option[][] = [
  [undefined, 'newest', 'oldest', 'feasible_first'].map((sort) => ({ sort })),
  [undefined, 'true', 'false'].map((read) => ({ read })),
  [undefined, 'true', 'false'].map((shortlisted) => ({ shortlisted })),
  [undefined, 'true'].map((liked) => ({ liked })),
  [undefined, '1'].map((home) => ({ home })),
  [undefined, 'new', 'archive'].map((status) => ({ status })),
  [undefined, 'nhận diện', 'camera', 'Hà Nội', 'cà phê'].map((search) => ({ search })),
  [undefined, 'camera', 'camera,indoor', 'sensor'].map((tags) => ({ tags })),
  [{}, { updatedFrom: '2026-01-02', updatedTo: '2026-01-05' }, { updatedFrom: '2026-01-05', updatedTo: '2026-01-02' }],
];

/** Tích Descartes các chiều lọc; mỗi phần tử là một bộ tham số danh sách (undefined = bỏ qua). */
function* queryOptions(dimensions: Option[][], index = 0, picked: Option = {}): Generator<Option> {
  if (index === dimensions.length) {
    yield picked;
    return;
  }
  for (const option of dimensions[index] ?? []) yield* queryOptions(dimensions, index + 1, { ...picked, ...option });
}

function queryFor(options: Option) {
  const raw: Record<string, string> = {};
  for (const [key, value] of Object.entries(options)) if (value !== undefined) raw[key] = value;
  return parseListQuery(raw);
}

describe('test chiếu tương đương: lọc và sắp xếp trên cột nhẹ bằng trên hàng đầy đủ', () => {
  // Ma trận chạy vài giây; timeout mặc định 5 s không đủ khi cả bộ test chạy song song.
  it('ma trận sort × read × shortlisted × liked × home × status × search × tags × khoảng ngày cho cùng kết quả', { timeout: 30_000 }, async () => {
    const projected = (await solutionsTableHandler(FULL_ROWS)(LIST_INDEX_SQL, [])).rows as Row[];
    expect(Object.keys(projected[0] ?? {}).every((key) => (LIST_INDEX_COLUMNS as readonly string[]).includes(key))).toBe(true);

    const mismatches: string[] = [];
    let nonTrivial = 0;
    let total = 0;
    for (const options of queryOptions(DIMENSIONS)) {
      const query = queryFor(options);
      const full = filterAndSortSolutions(FULL_ROWS, query, TAG_LABELS).map((item) => item.id);
      const light = filterAndSortSolutions(projected, query, TAG_LABELS).map((item) => item.id);
      total += 1;
      if (full.length > 1) nonTrivial += 1;
      if (JSON.stringify(full) !== JSON.stringify(light)) {
        mismatches.push(`${JSON.stringify(options)} full=${full.join(',')} light=${light.join(',')}`);
      }
    }
    expect(mismatches).toEqual([]);
    expect(total).toBeGreaterThan(20000);
    expect(nonTrivial).toBeGreaterThan(500);
  });

  // Ca riêng thay cho chiều search của ma trận (ma trận đã chậm): mỗi cột tìm kiếm một bài có từ khoá riêng.
  it.each([...SEARCH_COLUMNS])('từ khoá chỉ nằm ở cột %s trả đúng bài đó, cả trên hàng đầy đủ và hàng chiếu', async (column) => {
    const fullRows = [...FULL_ROWS, ...SEARCH_ROWS];
    const projected = (await solutionsTableHandler(fullRows)(LIST_INDEX_SQL, [])).rows as Row[];
    const query = queryFor({ search: `khoa-${column}` });
    expect(filterAndSortSolutions(fullRows, query, TAG_LABELS).map((item) => item.id)).toEqual([`only-${column}`]);
    expect(filterAndSortSolutions(projected, query, TAG_LABELS).map((item) => item.id)).toEqual([`only-${column}`]);
  });
});
