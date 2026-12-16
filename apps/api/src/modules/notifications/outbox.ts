import { setTimeout as delay } from 'node:timers/promises';
import type { Pool, PoolClient } from 'pg';
import type { Notifier } from './config.ts';
import { buildNoticeMessages, type NoticeItem, type NoticeMessage } from './message.ts';
import type { BotResult } from './telegram-bot.ts';

const CHAT_BATCH = 20;
const CONCURRENCY = 5;
const SECOND_MS = 1_000;
const SEND_BUDGET_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MIN_CALL_BUDGET_MS = 1_000;
const SENDS_PER_SECOND = 25;

export type OnDispatchError = (message: string) => void;

interface DispatchClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

interface ClaimedRow {
  id: number;
  chat_id: string;
  solution_id: string;
  title: string;
  domain_label: string;
  claim_token: string;
}

interface ChatBatch {
  chatId: string;
  items: NoticeItem[];
  claimToken: string;
}

function claimable(alias: string): string {
  return `(${alias}.state IN ('pending', 'failed')
    OR (${alias}.state = 'sending' AND ${alias}.claimed_at < NOW() - INTERVAL '5 minutes'))`;
}

const ENQUEUE_SQL = `
  INSERT INTO telegram_deliveries (chat_id, solution_id, sync_log_id)
  SELECT subscriber.chat_id, s.id, $2::integer
  FROM unnest($1::varchar[]) WITH ORDINALITY AS u(id, ord)
  JOIN ai_solutions s ON s.id = u.id
  CROSS JOIN telegram_subscribers subscriber
  WHERE subscriber.all_domains OR EXISTS (
    SELECT 1 FROM telegram_subscriber_domains choice
    WHERE choice.chat_id = subscriber.chat_id AND choice.domain_slug = s.domain
  )
  ORDER BY u.ord, subscriber.chat_id
  FOR KEY SHARE OF subscriber
  ON CONFLICT (chat_id, solution_id) DO NOTHING`;

const CANCEL_SQL = `
  UPDATE telegram_deliveries d
  SET state = 'cancelled', claimed_at = NULL, updated_at = NOW()
  FROM ai_solutions s
  WHERE s.id = d.solution_id AND ${claimable('d')}
    AND (s.is_archived = TRUE OR d.created_at < NOW() - INTERVAL '7 days')`;

// Khoá chat trong câu claim; lease giữ quyền sở hữu sau khi câu lệnh commit.
const CLAIM_SQL = `
  WITH claimed_chats AS MATERIALIZED (
    SELECT subscriber.chat_id, priority.min_retries, priority.first_id
    FROM telegram_subscribers subscriber
    CROSS JOIN LATERAL (
      SELECT min(d.retry_count) AS min_retries, min(d.id) AS first_id
      FROM telegram_deliveries d JOIN ai_solutions s ON s.id = d.solution_id
      WHERE d.chat_id = subscriber.chat_id AND ${claimable('d')}
        AND NOT s.is_archived AND d.created_at >= NOW() - INTERVAL '7 days'
    ) priority
    WHERE priority.first_id IS NOT NULL AND subscriber.chat_id <> ALL($1::bigint[])
      AND NOT EXISTS (
        SELECT 1 FROM telegram_deliveries live
        WHERE live.chat_id = subscriber.chat_id AND live.state = 'sending'
          AND live.claimed_at >= NOW() - INTERVAL '5 minutes'
      )
    ORDER BY priority.min_retries, priority.first_id
    LIMIT ${CHAT_BATCH}
    FOR NO KEY UPDATE OF subscriber SKIP LOCKED
  ), claimed AS (
    UPDATE telegram_deliveries d
    SET state = 'sending', claimed_at = NOW(), updated_at = NOW()
    FROM claimed_chats c, ai_solutions s
    WHERE d.chat_id = c.chat_id AND s.id = d.solution_id AND NOT s.is_archived
      AND ${claimable('d')} AND d.created_at >= NOW() - INTERVAL '7 days'
    RETURNING d.id, d.chat_id, d.solution_id, d.claimed_at, c.min_retries, c.first_id
  )
  SELECT c.id, c.chat_id, c.solution_id, s.title,
    COALESCE(NULLIF(t.display_label, ''), s.domain) AS domain_label, c.claimed_at::text AS claim_token
  FROM claimed c
  JOIN ai_solutions s ON s.id = c.solution_id
  LEFT JOIN tag_definitions t ON t.group_key = 'domain' AND t.slug = s.domain
  ORDER BY c.min_retries, c.first_id, c.id`;

const OWNED = "id = ANY($1::int[]) AND state = 'sending' AND claimed_at = $2::timestamptz";

// Chat có thể dừng hoặc đổi lĩnh vực trong khi chờ tới lượt gửi.
const AVAILABLE_SQL = `
  WITH invalid AS (
    UPDATE telegram_deliveries d
    SET state = 'cancelled', claimed_at = NULL, updated_at = NOW()
    FROM ai_solutions s, telegram_subscribers subscriber
    WHERE s.id = d.solution_id AND subscriber.chat_id = d.chat_id
      AND d.id = ANY($1::int[]) AND d.state = 'sending' AND d.claimed_at = $2::timestamptz
      AND (s.is_archived OR d.created_at < NOW() - INTERVAL '7 days'
        OR (NOT subscriber.all_domains AND NOT EXISTS (
          SELECT 1 FROM telegram_subscriber_domains choice
          WHERE choice.chat_id = d.chat_id AND choice.domain_slug = s.domain
        )))
    RETURNING d.id
  )
  SELECT id FROM telegram_deliveries
  WHERE ${OWNED} AND NOT EXISTS (SELECT 1 FROM invalid WHERE invalid.id = telegram_deliveries.id)`;


const MARK_SENT_SQL = `
  UPDATE telegram_deliveries
  SET state = 'sent', sent_at = NOW(), last_error = NULL, claimed_at = NULL, updated_at = NOW()
  WHERE ${OWNED}`;

const MARK_FAILED_SQL = `
  UPDATE telegram_deliveries
  SET state = 'failed', retry_count = retry_count + 1, last_error = $3, claimed_at = NULL, updated_at = NOW()
  WHERE ${OWNED}`;

const REQUEUE_SQL = `
  UPDATE telegram_deliveries
  SET state = 'pending', claimed_at = NULL, updated_at = NOW()
  WHERE ${OWNED}`;

// Bỏ kết quả blocked cũ nếu người nhận đã /stop rồi đăng ký lại.
const DELETE_BLOCKED_SQL = `
  DELETE FROM telegram_subscribers subscriber
  WHERE subscriber.chat_id = $3::bigint AND EXISTS (
    SELECT 1 FROM telegram_deliveries
    WHERE chat_id = subscriber.chat_id AND ${OWNED}
  )`;

const MARK_NOTIFIED_SQL = `
  UPDATE ai_solutions s SET notified_at = NOW()
  WHERE s.notified_at IS NULL
    AND EXISTS (SELECT 1 FROM telegram_deliveries sent WHERE sent.solution_id = s.id AND sent.state = 'sent')
    AND NOT EXISTS (SELECT 1 FROM telegram_deliveries waiting WHERE waiting.solution_id = s.id
      AND waiting.state IN ('pending', 'sending', 'failed'))`;

const PRUNE_SQL = `
  DELETE FROM telegram_deliveries
  WHERE state IN ('sent', 'cancelled') AND updated_at < NOW() - INTERVAL '30 days'`;

export async function enqueueNewSolutions(
  tx: Pick<PoolClient, 'query'>,
  solutionIds: string[],
  syncLogId: number,
): Promise<void> {
  if (solutionIds.length === 0) return;
  await tx.query(ENQUEUE_SQL, [solutionIds, syncLogId]);
}

export async function dispatchPending(
  pool: Pool,
  notifier: Notifier,
  onError: OnDispatchError,
  clock: DispatchClock = { now: () => performance.now(), sleep: delay },
): Promise<void> {
  try {
    const window = new SendWindow(clock);
    await pool.query(CANCEL_SQL);
    await runDispatch(pool, notifier, onError, window);
    await pool.query(MARK_NOTIFIED_SQL);
    await pool.query(PRUNE_SQL);
  } catch {
    reportSafely(onError, 'Lỗi xử lý hàng chờ thông báo Telegram.');
  }
}

async function runDispatch(pool: Pool, notifier: Notifier, onError: OnDispatchError, window: SendWindow): Promise<void> {
  const processed = new Set<string>();
  while (window.canSend()) {
    const batches = await claimChats(pool, [...processed]);
    if (batches.length === 0) return;
    for (const batch of batches) processed.add(batch.chatId);
    let next = 0;
    const work = async () => {
      for (let batch = batches[next++]; batch; batch = batches[next++]) {
        try {
          await sendChat(pool, notifier, batch, window, onError);
        } catch {
          reportSafely(onError, 'Lỗi cập nhật trạng thái gửi Telegram; dòng chưa ghi kết quả chờ hết lease.');
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, work));
  }
}

async function claimChats(pool: Pool, processed: string[]): Promise<ChatBatch[]> {
  const { rows } = await pool.query<ClaimedRow>(CLAIM_SQL, [processed]);
  const byChat = new Map<string, ChatBatch>();
  for (const row of rows) {
    let batch = byChat.get(row.chat_id);
    if (batch === undefined) {
      batch = { chatId: row.chat_id, claimToken: row.claim_token, items: [] };
      byChat.set(row.chat_id, batch);
    }
    batch.items.push({
      deliveryId: row.id, solutionId: row.solution_id, title: row.title, domainLabel: row.domain_label,
    });
  }
  return [...byChat.values()];
}

async function sendChat(pool: Pool, notifier: Notifier, batch: ChatBatch, window: SendWindow, onError: OnDispatchError): Promise<void> {
  const messages = buildNoticeMessages(batch.items, notifier.webBaseUrl);
  const chat = { id: batch.chatId, nextSend: 0 };
  let offset = 0;
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index];
    // buildNoticeMessages partitions items without reordering them.
    const items = batch.items.slice(offset, offset + message.deliveryIds.length);
    offset += items.length;
    const outcome = await sendMessage(pool, notifier, chat, items, batch.claimToken, window, onError);
    if (outcome === 'skipped') continue;
    if (outcome === null) {
      await requeue(pool, messages.slice(index), batch.claimToken);
      return;
    }
    const { result, deliveryIds } = outcome;
    if (result.status === 'sent') {
      await pool.query(MARK_SENT_SQL, [deliveryIds, batch.claimToken]);
      continue;
    }
    if (result.status === 'blocked') {
      await pool.query(DELETE_BLOCKED_SQL, [deliveryIds, batch.claimToken, batch.chatId]);
      return;
    }
    // Chỉ tin xảy ra lỗi tăng retry_count. Các tin còn lại chờ lượt kế tiếp.
    const reason = result.status === 'timeout' ? 'Quá thời gian chờ Telegram' : 'Telegram không nhận tin';
    await pool.query(MARK_FAILED_SQL, [deliveryIds, batch.claimToken, reason]);
    await requeue(pool, messages.slice(index + 1), batch.claimToken);
    reportSafely(onError, `Gửi tin Telegram lỗi (sẽ thử lại): ${reason}.`);
    return;
  }
}

interface SendingChat {
  id: string;
  nextSend: number;
}

type MessageResult = { result: Exclude<BotResult, { status: 'rate_limited' }>; deliveryIds: number[] };

async function sendMessage(
  pool: Pool,
  notifier: Notifier,
  chat: SendingChat,
  items: NoticeItem[],
  claimToken: string,
  window: SendWindow,
  onError: OnDispatchError,
): Promise<MessageResult | 'skipped' | null> {
  const ownership = [items.map((item) => item.deliveryId), claimToken];
  while (await window.wait(chat.nextSend)) {
    const { rows } = await pool.query<{ id: number }>(AVAILABLE_SQL, ownership);
    const owned = new Set(rows.map((row) => row.id));
    const current = buildNoticeMessages(items.filter((item) => owned.has(item.deliveryId)), notifier.webBaseUrl)[0];
    if (current === undefined) return 'skipped';

    // Nếu chat khác vừa gặp 429 trong lúc đọc DB, chờ lại trước khi gọi Telegram.
    const permit = window.start(chat.nextSend);
    if (permit === null) continue;
    chat.nextSend = permit.time + SECOND_MS;
    const result = await sendSafely(notifier.client, chat.id, current.text, permit.timeout);
    if (result.status === 'rate_limited') {
      if (!window.defer(result.retryAfterSeconds * SECOND_MS)) {
        reportSafely(onError, 'Dừng lượt gửi Telegram (HTTP 429); phần chưa gửi chờ đợt sau.');
      }
      continue;
    }
    if (result.status === 'timeout' && permit.timeout < REQUEST_TIMEOUT_MS) {
      window.stop();
      return null;
    }
    return { result, deliveryIds: current.deliveryIds };
  }
  return null;
}

async function sendSafely(client: Notifier['client'], chatId: string, text: string, timeout: number): Promise<BotResult> {
  try {
    return await client.sendMessage(chatId, text, timeout);
  } catch {
    return { status: 'failed', message: 'Gọi Telegram lỗi không xác định' };
  }
}

async function requeue(pool: Pool, messages: NoticeMessage[], claimToken: string): Promise<void> {
  if (messages.length > 0) await pool.query(REQUEUE_SQL, [messages.flatMap((message) => message.deliveryIds), claimToken]);
}

class SendWindow {
  private readonly deadline: number;
  private readonly starts: number[] = [];
  private pauseUntil = 0;

  private readonly clock: DispatchClock;

  constructor(clock: DispatchClock) {
    this.clock = clock;
    this.deadline = clock.now() + SEND_BUDGET_MS;
  }

  canSend(): boolean {
    return this.fits(Math.max(this.clock.now(), this.pauseUntil));
  }

  stop(): void {
    this.pauseUntil = this.deadline;
  }

  defer(ms: number): boolean {
    this.pauseUntil = Math.max(this.pauseUntil, this.clock.now() + ms);
    return this.canSend();
  }

  async wait(notBefore: number): Promise<boolean> {
    while (true) {
      const time = this.clock.now();
      const ready = this.readyAt(time, notBefore);
      if (!this.fits(ready)) return false;
      if (ready === time) return true;
      await this.clock.sleep(ready - time);
    }
  }

  start(notBefore: number): { time: number; timeout: number } | null {
    const time = this.clock.now();
    if (!this.fits(time) || this.readyAt(time, notBefore) > time) return null;
    this.starts.push(time);
    return { time, timeout: Math.min(REQUEST_TIMEOUT_MS, this.deadline - time) };
  }

  private readyAt(time: number, notBefore: number): number {
    while (this.starts.length > 0 && this.starts[0] <= time - SECOND_MS) this.starts.shift();
    const rateReady = this.starts.length === SENDS_PER_SECOND ? this.starts[0] + SECOND_MS : time;
    return Math.max(rateReady, this.pauseUntil, notBefore);
  }

  private fits(time: number): boolean {
    return time <= this.deadline - MIN_CALL_BUDGET_MS;
  }
}

function reportSafely(onError: OnDispatchError, message: string): void {
  try {
    onError(message);
  } catch {
    // Logger lỗi không được làm hỏng lượt gửi.
  }
}
