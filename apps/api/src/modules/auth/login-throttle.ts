import type { FastifyRequest } from 'fastify';

export const MAX_FAILURES = 10;
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Mỗi lần argon2id verify cần ~64MB; máy 512MB nên chỉ cho chạy đồng thời 2 lần. */
export const MAX_CONCURRENT_VERIFICATIONS = 2;
const MAX_TRACKED_IPS = 5000;

interface Bucket {
  count: number;
  resetAt: number;
}

export type ThrottleTicket =
  | { allowed: false; retryAfterSeconds: number }
  | { allowed: true; finish: (outcome: 'failed' | 'not_counted') => void };

/**
 * IP của client sau proxy Vercel → Render: `request.ip` là IP của proxy, dùng nó sẽ khiến một kẻ tấn công
 * chặn luôn mọi người dùng. Lấy phần tử đầu của X-Forwarded-For (Vercel ghi IP client vào đó).
 * Giới hạn: gọi thẳng vào Render thì header này giả mạo được; trần đồng thời là lớp chặn còn lại.
 */
export function clientIp(request: FastifyRequest): string {
  const header = request.headers['x-forwarded-for'];
  const first = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
  return first ? first.slice(0, 64) : request.ip;
}

/** Bộ đếm trong bộ nhớ của một process: mất khi restart, không chia sẻ giữa nhiều instance. */
export function createLoginThrottle(now: () => number = Date.now) {
  const buckets = new Map<string, Bucket>();
  let running = 0;

  function bucketFor(ip: string): Bucket {
    const current = buckets.get(ip);
    if (current && current.resetAt > now()) return current;
    buckets.delete(ip);
    // Map giữ thứ tự chèn: bỏ mục cũ nhất để header giả mạo không làm phình bộ nhớ.
    const oldest = buckets.keys().next().value;
    if (buckets.size >= MAX_TRACKED_IPS && oldest !== undefined) buckets.delete(oldest);
    const fresh = { count: 0, resetAt: now() + FAILURE_WINDOW_MS };
    buckets.set(ip, fresh);
    return fresh;
  }

  return {
    begin(ip: string): ThrottleTicket {
      const bucket = bucketFor(ip);
      if (bucket.count >= MAX_FAILURES) {
        return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now()) / 1000) };
      }
      if (running >= MAX_CONCURRENT_VERIFICATIONS) return { allowed: false, retryAfterSeconds: 1 };
      running += 1;
      // Giữ chỗ trước khi verify để request song song không vượt được ngưỡng; đúng mật khẩu thì hoàn lại.
      bucket.count += 1;
      return {
        allowed: true,
        finish: (outcome) => {
          running -= 1;
          if (outcome === 'not_counted') bucket.count -= 1;
        },
      };
    },
  };
}
