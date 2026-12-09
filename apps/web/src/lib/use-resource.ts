'use client';

import * as React from 'react';

export type Resource<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: Error };

type Result<T> = { key: string; resource: Resource<T> };

const REFRESH_EVENT = 'aih:resources-refresh';

/** Báo mọi `useResource` đang mounted tải lại nền (vd sau một lượt đồng bộ). */
export function refreshResources(): void {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Tải cho một `requestKey`: một lần đầu, sau đó là các lần tải nền. Tải nền không bao giờ đưa về
 * `loading` hay `error`, và phản hồi cũ về muộn không đè phản hồi mới hơn.
 */
function startRequests<T>(requestKey: string, load: () => Promise<T>, publish: (result: Result<T>) => void) {
  let active = true;
  let issued = 0;
  let applied = 0;
  const run = (background: boolean) => {
    const order = ++issued;
    load().then(
      (data) => {
        if (!active || order < applied) return;
        applied = order;
        publish({ key: requestKey, resource: { status: 'ready', data } });
      },
      (error: Error) => {
        if (!active || background || applied > 0) return;
        publish({ key: requestKey, resource: { status: 'error', error } });
      },
    );
  };
  run(false);
  return { refresh: () => run(true), stop: () => { active = false; } };
}

/**
 * Fetch phía client theo `key`. `reload()` tải lại từ đầu (qua `loading`);
 * `refresh()` và `refreshResources()` tải nền, giữ dữ liệu đang hiển thị.
 */
export function useResource<T>(
  key: string,
  load: () => Promise<T>,
): Resource<T> & { reload: () => void; refresh: () => void } {
  const [attempt, setAttempt] = React.useState(0);
  const requestKey = `${key}#${attempt}`;
  const [result, setResult] = React.useState<Result<T>>();
  const loadRef = React.useRef(load);
  loadRef.current = load;
  const refreshRef = React.useRef<() => void>(() => undefined);

  React.useEffect(() => {
    const requests = startRequests(requestKey, () => loadRef.current(), setResult);
    refreshRef.current = requests.refresh;
    window.addEventListener(REFRESH_EVENT, requests.refresh);
    return () => {
      requests.stop();
      window.removeEventListener(REFRESH_EVENT, requests.refresh);
    };
  }, [requestKey]);

  const reload = React.useCallback(() => setAttempt((value) => value + 1), []);
  const refresh = React.useCallback(() => refreshRef.current(), []);
  const resource: Resource<T> = result?.key === requestKey ? result.resource : { status: 'loading' };
  return { ...resource, reload, refresh };
}
