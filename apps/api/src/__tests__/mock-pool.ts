import type { Pool, PoolClient } from 'pg';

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
