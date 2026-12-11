'use client';

import * as React from 'react';

export type Resource<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: Error };

export interface ResourceOptions {
  /**
   * Stale-while-revalidate: lần render đầu của key đã từng tải thành công trả dữ liệu cũ ngay (không loading),
   * và lượt chạy đầu là tải nền. Chỉ bật ở các hook của Thư viện (CR-051).
   */
  swr?: boolean;
}

type Result<T> = { key: string; resource: Resource<T> };
type RequestListener = { onStart: () => void; onBackgroundError: (error: Error) => void };

const REFRESH_EVENT = 'aih:resources-refresh';
/** Đủ cho các tab/bộ lọc đã xem gần đây; entry cũ nhất bị bỏ trước. */
const MAX_CACHED_ENTRIES = 50;

/** Dữ liệu tải thành công của hook `swr`, theo đúng `key` (không dùng `requestKey` có `#attempt`). */
const cache = new Map<string, unknown>();

/** Xoá cache SWR. Vitest setup gọi trước mỗi ca để test không phụ thuộc thứ tự chạy. */
export function clearResourceCache(): void {
  cache.clear();
}

function rememberResource(key: string, data: unknown): void {
  cache.delete(key);
  cache.set(key, data);
  const oldest = cache.keys().next();
  if (cache.size > MAX_CACHED_ENTRIES && !oldest.done) cache.delete(oldest.value);
}

function readCached<T>(key: string): Resource<T> | undefined {
  return cache.has(key) ? { status: 'ready', data: cache.get(key) as T } : undefined;
}

/** Báo mọi `useResource` đang mounted tải lại nền (vd sau một lượt đồng bộ). */
export function refreshResources(): void {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Tải cho một `requestKey`: lượt đầu (`initialBackground` = false thì báo loading/error, true thì chỉ là nền),
 * sau đó là các lần tải nền. Tải nền không bao giờ đưa về `loading` hay `error`, và phản hồi cũ về muộn
 * không đè phản hồi mới hơn.
 */
function startRequests<T>(
  requestKey: string,
  load: () => Promise<T>,
  publish: (result: Result<T>) => void,
  initialBackground: boolean,
  listener: RequestListener,
) {
  let active = true;
  let issued = 0;
  let applied = 0;
  const run = (background: boolean) => {
    const order = ++issued;
    listener.onStart();
    load().then(
      (data) => {
        if (!active || order < applied) return;
        applied = order;
        publish({ key: requestKey, resource: { status: 'ready', data } });
      },
      (error: Error) => {
        if (!active) return;
        // Lỗi tải nền không đè dữ liệu, nhưng được báo để màn hình thoát khỏi trạng thái chờ (CR-051).
        if (background) {
          if (order === issued) listener.onBackgroundError(error);
          return;
        }
        if (applied > 0) return;
        publish({ key: requestKey, resource: { status: 'error', error } });
      },
    );
  };
  run(initialBackground);
  return { refresh: () => run(true), stop: () => { active = false; } };
}

/**
 * Fetch phía client theo `key`. `reload()` tải lại từ đầu (bỏ cache, qua `loading`);
 * `refresh()` và `refreshResources()` tải nền, giữ dữ liệu đang hiển thị.
 */
export function useResource<T>(
  key: string,
  load: () => Promise<T>,
  options: ResourceOptions = {},
): Resource<T> & { reload: () => void; refresh: () => void; refreshFailed: boolean; stale: boolean } {
  const swr = options.swr === true;
  const [attempt, setAttempt] = React.useState(0);
  const requestKey = `${key}#${attempt}`;
  const [result, setResult] = React.useState<Result<T>>();
  const [failure, setFailure] = React.useState<{ key: string; error: Error }>();
  const loadRef = React.useRef(load);
  loadRef.current = load;
  const refreshRef = React.useRef<() => void>(() => undefined);

  React.useEffect(() => {
    // Có cache thì lượt đầu chỉ là nền: lỗi không đè dữ liệu đang hiện.
    const hasCache = swr && cache.has(key);
    const requests = startRequests(requestKey, () => loadRef.current(), (next) => {
      if (swr && next.resource.status === 'ready') rememberResource(key, next.resource.data);
      setResult(next);
    }, hasCache, {
      onStart: () => setFailure(undefined),
      onBackgroundError: (error) => setFailure({ key: requestKey, error }),
    });
    refreshRef.current = requests.refresh;
    window.addEventListener(REFRESH_EVENT, requests.refresh);
    return () => {
      requests.stop();
      window.removeEventListener(REFRESH_EVENT, requests.refresh);
    };
  }, [requestKey, key, swr]);

  const reload = React.useCallback(() => {
    // Bỏ cache để lượt tải lại đi qua loading thay vì hiện dữ liệu cũ.
    if (swr) cache.delete(key);
    setAttempt((value) => value + 1);
  }, [key, swr]);
  const refresh = React.useCallback(() => refreshRef.current(), []);
  const cached = swr ? readCached<T>(key) : undefined;
  const resource: Resource<T> = result?.key === requestKey ? result.resource : cached ?? { status: 'loading' };
  // `refreshFailed`: lượt tải nền mới nhất lỗi; khi bắt đầu lượt nền mới thì về false (vẫn chờ).
  // `stale`: đang hiện dữ liệu cache mà lượt tải của key này chưa thành công (dữ liệu có thể đã cũ).
  const stale = result?.key !== requestKey && cached !== undefined;
  return { ...resource, reload, refresh, refreshFailed: failure?.key === requestKey, stale };
}
