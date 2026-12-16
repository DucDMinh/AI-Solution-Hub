import { emptyResult, rowsResult, type MockResult } from './mock-pool.ts';
import { LIST_INDEX_SQL } from '../modules/solutions/solution-columns.ts';

export interface FakeTagRow {
  id: number;
  group_key: string;
  slug: string;
  display_label: string;
  color_hex: string | null;
  sort_order: number;
  is_active: boolean;
  aliases: unknown;
}

export interface FakeLiveSolution {
  tags_json?: unknown;
  custom_tags?: unknown;
}

type SeedTag = Pick<FakeTagRow, 'id' | 'group_key' | 'slug'> & Partial<FakeTagRow>;

interface NewDefinition {
  groupKey: string;
  slug: string;
  displayLabel: string;
  colorHex: string | null;
  sortOrder: number;
  isActive: boolean;
}

/**
 * Bảng tag_definitions giả trong bộ nhớ cho test gán màu: giữ trạng thái qua INSERT/UPDATE/DELETE
 * mà write.ts và colors.ts phát ra. Câu lệnh không thuộc bảng này trả `undefined` để handler gọi
 * còn lại xử lý.
 */
export function createFakeTagTable(seed: SeedTag[], liveSolutions: FakeLiveSolution[] = []) {
  const rows: FakeTagRow[] = seed.map((tag) => ({
    display_label: tag.slug, color_hex: null, sort_order: 0, is_active: true, aliases: [], ...tag,
  }));
  let nextId = Math.max(0, ...rows.map((row) => row.id)) + 1;

  const findRow = (id: unknown) => rows.find((row) => row.id === id);

  /** Mô phỏng ON CONFLICT (group_key, slug) DO NOTHING: trùng thì không chèn và không trả dòng. */
  function insertDefinition(tag: NewDefinition): MockResult {
    if (rows.some((row) => row.group_key === tag.groupKey && row.slug === tag.slug)) return emptyResult();
    const row: FakeTagRow = {
      id: nextId, group_key: tag.groupKey, slug: tag.slug, display_label: tag.displayLabel,
      color_hex: tag.colorHex, sort_order: tag.sortOrder, is_active: tag.isActive, aliases: [],
    };
    nextId += 1;
    rows.push(row);
    return rowsResult([row]);
  }

  function handle(sql: string, params: unknown[]): MockResult | undefined {
    if (sql.startsWith('INSERT INTO tag_definitions (group_key, slug, display_label, color_hex')) {
      const [groupKey, slug, displayLabel, colorHex, sortOrder, isActive] = params as [
        string, string, string, string | null, number, boolean,
      ];
      return insertDefinition({ groupKey, slug, displayLabel, colorHex, sortOrder, isActive });
    }
    // writeSolutions chèn nhóm domain bằng 3 cột, sort_order và is_active lấy mặc định.
    if (sql.startsWith("INSERT INTO tag_definitions (group_key, slug, display_label) VALUES ('domain'")) {
      const [slug, displayLabel] = params as [string, string];
      return insertDefinition({ groupKey: 'domain', slug, displayLabel, colorHex: null, sortOrder: 0, isActive: true });
    }
    if (sql.startsWith('UPDATE tag_definitions SET color_hex')) {
      const [id, colorHex] = params as [number, string];
      const row = findRow(id);
      if (row) row.color_hex = colorHex;
      return emptyResult();
    }
    if (sql.startsWith('UPDATE tag_definitions SET display_label')) {
      const [id, label, colorHex, sortOrder, isActive] = params as [number, string, string | null, number, boolean];
      const row = findRow(id);
      if (row) Object.assign(row, { display_label: label, color_hex: colorHex, sort_order: sortOrder, is_active: isActive });
      return emptyResult();
    }
    if (sql.startsWith('DELETE FROM tag_definitions')) {
      const [ids] = params as [number[]];
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        if (ids.includes(rows[index]?.id ?? -1)) rows.splice(index, 1);
      }
      return emptyResult();
    }
    if (sql.startsWith('SELECT tags_json, custom_tags FROM ai_solutions')) return rowsResult(liveSolutions);
    // GET /api/tags đếm từ chỉ mục nhẹ (LIST_INDEX_SQL); dòng giả chỉ cần tags và cờ mặc định.
    if (sql === LIST_INDEX_SQL) {
      return rowsResult(liveSolutions.map((solution) => ({
        domain: null, tech_type: null, scale_tier: null, is_archived: false,
        is_read: false, is_shortlisted: false, is_liked: false, status: 'new', ...solution,
      })));
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM tag_definitions')) {
      return rowsResult(rows.map((row) => ({ ...row })));
    }
    return undefined;
  }

  return { handle, rows };
}
