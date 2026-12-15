import type { Pool, PoolClient } from 'pg';
import type { Notifier } from './config.ts';
import { buildNoticeMessages, truncateToLength, type NoticeItem, type NoticeMessage } from './message.ts';
import type { SendResult, TelegramClient } from './telegram-client.ts';

const CHANNEL = 'telegram';
const LEASE_MINUTES = 5;
const SEND_BUDGET_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const LAST_ERROR_MAX_LENGTH = 300;

export type OnDispatchError = (message: string) => void;

interface ClaimedRow {
  id: number;
  solution_id: string;
  title: string;
  domain_label: string;
}

// Dòng pending/failed, hoặc sending đã quá lease (worker chết giữa chừng) thì được nhận lại.
function claimablePredicate(alias: string): string {
  return `${alias}.channel = '${CHANNEL}'
    AND (${alias}.state IN ('pending', 'failed')
      OR (${alias}.state = 'sending' AND ${alias}.claimed_at < NOW() - INTERVAL '${LEASE_MINUTES} minutes'))`;
}

const ENQUEUE_SQL = `
  INSERT INTO notification_deliveries (solution_id, channel, sync_log_id)
  SELECT u.id, '${CHANNEL}', $2::integer
  FROM unnest($1::varchar[]) WITH ORDINALITY AS u(id, ord)
  ORDER BY u.ord
  ON CONFLICT (solution_id, channel) DO NOTHING`;

const CANCEL_ARCHIVED_SQL = `
  UPDATE notification_deliveries d
  SET state = 'cancelled', claimed_at = NULL, updated_at = NOW()
  FROM ai_solutions s
  WHERE s.id = d.solution_id
    AND s.is_archived = TRUE
    AND ${claimablePredicate('d')}`;

// Một câu lệnh vừa claim vừa lấy dữ liệu tin; FOR UPDATE SKIP LOCKED để hai lượt không nhận cùng dòng.
const CLAIM_SQL = `
  WITH claimed AS (
    UPDATE notification_deliveries d
    SET state = 'sending', claimed_at = NOW(), updated_at = NOW()
    WHERE d.id IN (
      SELECT q.id FROM notification_deliveries q
      WHERE ${claimablePredicate('q')}
      ORDER BY q.id
      FOR UPDATE SKIP LOCKED
    )
    RETURNING d.id, d.solution_id
  )
  SELECT c.id, c.solution_id, s.title, COALESCE(t.display_label, s.domain) AS domain_label
  FROM claimed c
  JOIN ai_solutions s ON s.id = c.solution_id
  LEFT JOIN tag_definitions t ON t.group_key = 'domain' AND t.slug = s.domain
  ORDER BY c.id`;

const MARK_SENT_SQL = `
  UPDATE notification_deliveries
  SET state = 'sent', sent_at = NOW(), claimed_at = NULL, updated_at = NOW()
  WHERE id = ANY($1::int[])`;

const MARK_NOTIFIED_SQL = `
  UPDATE ai_solutions s
  SET notified_at = NOW()
  WHERE s.id = ANY($1::varchar[])
    AND s.notified_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM notification_deliveries d
      WHERE d.solution_id = s.id AND d.state <> 'sent'
    )`;

const MARK_FAILED_SQL = `
  UPDATE notification_deliveries
  SET state = 'failed', retry_count = retry_count + 1, last_error = $2, claimed_at = NULL, updated_at = NOW()
  WHERE id = ANY($1::int[])`;

const REQUEUE_SQL = `
  UPDATE notification_deliveries
  SET state = 'pending', claimed_at = NULL, updated_at = NOW()
  WHERE id = ANY($1::int[]) AND state = 'sending'`;

// Gọi trong transaction của đợt đồng bộ, cùng lúc ghi bài mới (chưa gửi gì ở đây).
export async function enqueueNewSolutions(
  tx: Pick<PoolClient, 'query'>,
  solutionIds: string[],
  syncLogId: number,
): Promise<void> {
  if (solutionIds.length === 0) return;
  await tx.query(ENQUEUE_SQL, [solutionIds, syncLogId]);
}

// Không bao giờ ném: lỗi được báo qua onError dưới dạng chuỗi đã an toàn.
export async function dispatchPending(
  pool: Pool,
  notifier: Notifier,
  onError: OnDispatchError,
): Promise<void> {
  try {
    await runDispatch(pool, notifier, onError);
  } catch (error) {
    reportSafely(onError, `Gửi Telegram lỗi: ${describeError(error)}`);
  }
}

async function runDispatch(pool: Pool, notifier: Notifier, onError: OnDispatchError): Promise<void> {
  const deadline = Date.now() + SEND_BUDGET_MS;
  await pool.query(CANCEL_ARCHIVED_SQL);
  const items = await claimDeliveries(pool);
  const messages = buildNoticeMessages(items, notifier.webBaseUrl);

  for (let index = 0; index < messages.length; index += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      await requeueFrom(pool, messages, index, 'hết ngân sách 30 giây của lượt', onError);
      return;
    }
    const timeoutMs = Math.min(REQUEST_TIMEOUT_MS, remainingMs);
    const result = await sendSafely(notifier.client, messages[index].text, timeoutMs);
    if (result.status === 'sent') {
      await markSent(pool, messages[index]);
      continue;
    }
    // Timeout chỉ là "hết ngân sách" khi lời gọi bị cắt bởi phần còn lại của lượt.
    const budgetSpent = result.status === 'timeout' && remainingMs < REQUEST_TIMEOUT_MS;
    if (result.status === 'rate_limited' || budgetSpent) {
      const reason = result.status === 'rate_limited' ? 'Telegram trả HTTP 429' : 'hết ngân sách của lượt';
      await requeueFrom(pool, messages, index, reason, onError);
      return;
    }
    const failure = describeFailure(result, timeoutMs);
    await pool.query(MARK_FAILED_SQL, [messages[index].deliveryIds, truncateToLength(failure, LAST_ERROR_MAX_LENGTH)]);
    reportSafely(onError, `Gửi tin Telegram lỗi (sẽ thử lại): ${failure}`);
  }
}

async function claimDeliveries(pool: Pool): Promise<NoticeItem[]> {
  const result = await pool.query<ClaimedRow>(CLAIM_SQL);
  return result.rows
    .map((row) => ({
      deliveryId: row.id,
      solutionId: row.solution_id,
      title: row.title,
      domainLabel: row.domain_label,
    }))
    .sort((left, right) => left.deliveryId - right.deliveryId);
}

async function markSent(pool: Pool, message: NoticeMessage): Promise<void> {
  await pool.query(MARK_SENT_SQL, [message.deliveryIds]);
  await pool.query(MARK_NOTIFIED_SQL, [message.solutionIds]);
}

// Dòng từ tin hiện tại trở đi quay về pending mà không tăng retry_count.
async function requeueFrom(
  pool: Pool,
  messages: NoticeMessage[],
  fromIndex: number,
  reason: string,
  onError: OnDispatchError,
): Promise<void> {
  const deliveryIds = messages.slice(fromIndex).flatMap((message) => message.deliveryIds);
  await pool.query(REQUEUE_SQL, [deliveryIds]);
  reportSafely(onError, `Dừng lượt gửi Telegram (${reason}); ${deliveryIds.length} dòng chờ đợt sau.`);
}

// Client được coi là không đáng tin khi ném: không để lỗi lạ chảy vào log/last_error.
async function sendSafely(client: TelegramClient, text: string, timeoutMs: number): Promise<SendResult> {
  try {
    return await client.sendMessage(text, timeoutMs);
  } catch {
    return { status: 'failed', message: 'Gọi Telegram lỗi không xác định' };
  }
}

function describeFailure(result: SendResult, timeoutMs: number): string {
  if (result.status === 'timeout') return `Quá thời gian chờ Telegram (${timeoutMs} ms)`;
  if (result.status === 'failed') return result.message;
  return 'Telegram không nhận tin';
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'lỗi không xác định';
}

function reportSafely(onError: OnDispatchError, message: string): void {
  try {
    onError(message);
  } catch {
    // onError là logger: lỗi của nó không được làm hỏng lượt gửi.
  }
}
