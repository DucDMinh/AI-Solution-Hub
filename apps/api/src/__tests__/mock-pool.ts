import type { Pool, PoolClient } from 'pg';
import { DETAIL_ROW_SQL, LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';

export interface QueryCall {
  sql: string;
  params: unknown[];
}

export interface MockResult {
  rows: unknown[];
  rowCount: number;
}

export type MockHandler = (sql: string, params: unknown[]) => MockResult | Promise<MockResult>;

/**
 * Recording pool giả lập cho test: mọi query (kể cả qua client của transaction)
 * đều được ghi vào `calls` để assert hành vi BEGIN/COMMIT/ROLLBACK, không chỉ status.
 */
export function createMockPool(handler: MockHandler): { pool: Pool; calls: QueryCall[] } {
  const calls: QueryCall[] = [];

  const run = async (sql: string, params?: unknown[]): Promise<MockResult> => {
    const recorded: QueryCall = { sql, params: params ?? [] };
    calls.push(recorded);
    return handler(recorded.sql, recorded.params);
  };

  // Test double chỉ triển khai đúng bề mặt service dùng (query/connect/release);
  // cast qua unknown có chủ đích vì PoolClient đầy đủ của pg rất rộng.
  const client = {
    query: (sql: string, params?: unknown[]) => run(String(sql), params),
    release: () => undefined,
  } as unknown as PoolClient;

  const pool = {
    query: (sql: string, params?: unknown[]) => run(String(sql), params),
    connect: async () => client,
    end: async () => undefined,
  } as unknown as Pool;

  return { pool, calls };
}

export function rowsResult<T>(rows: T[]): MockResult {
  return { rows, rowCount: rows.length };
}

export function emptyResult(): MockResult {
  return { rows: [], rowCount: 0 };
}

type TableRow = Record<string, unknown>;

export interface SolutionsTableOptions {
  tagDefinitions?: TableRow[];
}

/** Tên cột trong `SELECT <cột> FROM`; `*` trả null nghĩa là lấy đủ cột. */
function selectedColumns(sql: string): string[] | null {
  const list = /^SELECT (.+?) FROM /s.exec(sql)?.[1] ?? '';
  if (list.trim() === '*') return null;
  return list.split(',').map((column) => column.trim());
}

/** Chiếu như Postgres: cột không nêu trong SQL thì mất khỏi dòng; cột được nêu mà fixture thiếu thì là NULL. */
function projectRow(row: TableRow, columns: string[] | null): TableRow {
  if (columns === null) return { ...row };
  return Object.fromEntries(columns.map((column) => [column, row[column] ?? null]));
}

/**
 * Pool giả cho bảng `ai_solutions` theo đúng hai pha của danh sách (CR-062): pha 1 chiếu xuống cột của
 * `LIST_INDEX_SQL`; pha 2 trả hàng đầy đủ theo THỨ TỰ BẢNG (không theo thứ tự id yêu cầu) để code phải tự sắp lại.
 */
export function solutionsTableHandler(rows: TableRow[], options: SolutionsTableOptions = {}): MockHandler {
  return (sql, params) => {
    if (sql === LIST_INDEX_SQL) {
      const columns = selectedColumns(sql);
      return rowsResult(rows.map((row) => projectRow(row, columns)));
    }
    if (sql === PAGE_ROWS_SQL) {
      const ids = Array.isArray(params[0]) ? params[0].map(String) : [];
      return rowsResult(rows.filter((row) => ids.includes(String(row.id))).map((row) => projectRow(row, null)));
    }
    if (sql === DETAIL_ROW_SQL) {
      return rowsResult(rows.filter((row) => row.id === params[0]).slice(0, 1).map((row) => projectRow(row, null)));
    }
    if (sql === TAG_LABELS_SQL) return rowsResult((options.tagDefinitions ?? []).map((tag) => ({ ...tag })));
    return emptyResult();
  };
}
