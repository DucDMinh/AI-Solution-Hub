import type { Pool, PoolClient } from 'pg';
import { inTransaction, lockSolutionTags } from '../sync/sync-shared.ts';

export interface DomainChoice {
  id: number;
  slug: string;
  display_label: string;
}

export interface Preferences {
  allDomains: boolean;
  selected: Set<string>;
  domains: DomainChoice[];
}

export type Selection = { enabled: boolean; tagId?: number };
export type SelectionResult =
  | { status: 'unregistered' | 'invalid' }
  | { status: 'updated'; preferences: Preferences };

export async function subscribe(pool: Pool, chatId: string): Promise<void> {
  await pool.query('INSERT INTO telegram_subscribers (chat_id) VALUES ($1) ON CONFLICT (chat_id) DO NOTHING', [chatId]);
}

export async function unsubscribe(pool: Pool, chatId: string): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM telegram_subscribers WHERE chat_id = $1', [chatId]);
  return Boolean(rowCount);
}

export async function observedRegistration(pool: Pool, chatId: string): Promise<string | undefined> {
  // JavaScript Date truncates PostgreSQL timestamps to milliseconds.
  const { rows: [registration] } = await pool.query<{ registered_at: string }>(
    'SELECT created_at::text AS registered_at FROM telegram_subscribers WHERE chat_id = $1', [chatId],
  );
  return registration?.registered_at;
}

export async function unsubscribeObserved(pool: Pool, chatId: string, registeredAt: string): Promise<void> {
  await pool.query(
    'DELETE FROM telegram_subscribers WHERE chat_id = $1 AND created_at = $2::timestamptz', [chatId, registeredAt],
  );
}

async function readPreferences(db: Pool | PoolClient, chatId: string, lock: boolean): Promise<Preferences | null> {
  const sql = 'SELECT all_domains FROM telegram_subscribers WHERE chat_id = $1';
  const { rows: [subscriber] } = await db.query<{ all_domains: boolean }>(lock ? sql + ' FOR UPDATE' : sql, [chatId]);
  if (!subscriber) return null;
  const { rows: domains } = await db.query<DomainChoice>(
    "SELECT id, slug, display_label FROM tag_definitions WHERE group_key = 'domain' AND is_active ORDER BY sort_order, id",
  );
  const selected = new Set<string>();
  if (!subscriber.all_domains) {
    const { rows } = await db.query<{ domain_slug: string }>(
      'SELECT domain_slug FROM telegram_subscriber_domains WHERE chat_id = $1', [chatId],
    );
    for (const row of rows) selected.add(row.domain_slug);
  }
  return { allDomains: subscriber.all_domains, selected, domains };
}

export function preferencesFor(pool: Pool, chatId: string): Promise<Preferences | null> {
  return readPreferences(pool, chatId, false);
}

function nextPreferences(current: Preferences, selection: Selection): Preferences | 'invalid' {
  if (selection.tagId === undefined) {
    return selection.enabled === current.allDomains
      ? current
      : { ...current, allDomains: selection.enabled, selected: new Set() };
  }
  const domain = current.domains.find(({ id }) => id === selection.tagId);
  if (!domain) return 'invalid';
  if (selection.enabled === (current.allDomains || current.selected.has(domain.slug))) return current;

  const selected = current.allDomains
    ? new Set(current.domains.map(({ slug }) => slug))
    : new Set(current.selected);
  if (selection.enabled) selected.add(domain.slug);
  else selected.delete(domain.slug);
  return { ...current, allDomains: false, selected };
}

async function savePreferences(tx: PoolClient, chatId: string, preferences: Preferences): Promise<void> {
  await tx.query('UPDATE telegram_subscribers SET all_domains = $2, updated_at = now() WHERE chat_id = $1', [
    chatId, preferences.allDomains,
  ]);
  await tx.query('DELETE FROM telegram_subscriber_domains WHERE chat_id = $1', [chatId]);
  if (!preferences.allDomains && preferences.selected.size > 0) {
    await tx.query(
      'INSERT INTO telegram_subscriber_domains (chat_id, domain_slug) SELECT $1, unnest($2::text[])',
      [chatId, [...preferences.selected]],
    );
  }
}

async function removeExcludedDeliveries(tx: PoolClient, chatId: string, selected: Set<string>): Promise<void> {
  await tx.query(
    `DELETE FROM telegram_deliveries AS delivery USING ai_solutions AS solution
     WHERE delivery.chat_id = $1 AND delivery.solution_id = solution.id
       AND delivery.state IN ('pending', 'failed')
       AND (solution.domain IS NULL OR NOT (solution.domain = ANY($2::text[])))`,
    [chatId, [...selected]],
  );
}

export function applySelection(pool: Pool, chatId: string, selection: Selection): Promise<SelectionResult> {
  return inTransaction(pool, async (tx) => {
    // Cùng thứ tự khoá với sync và gộp thẻ, để callback không chèn lại slug vừa được gộp.
    await lockSolutionTags(tx);
    const current = await readPreferences(tx, chatId, true);
    if (!current) return { status: 'unregistered' };
    const preferences = nextPreferences(current, selection);
    if (preferences === 'invalid') return { status: 'invalid' };
    if (preferences !== current) {
      await savePreferences(tx, chatId, preferences);
      if (!selection.enabled) await removeExcludedDeliveries(tx, chatId, preferences.selected);
    }
    return { status: 'updated', preferences };
  });
}
