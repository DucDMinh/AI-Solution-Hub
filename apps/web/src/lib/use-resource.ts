'use client';

import * as React from 'react';

export type Resource<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: Error };

/** Fetch phía client theo `key`. */
export function useResource<T>(key: string, load: () => Promise<T>): Resource<T> & { reload: () => void } {
  const [attempt, setAttempt] = React.useState(0);
  const requestKey = `${key}#${attempt}`;
  const [result, setResult] = React.useState<{ key: string; resource: Resource<T> }>();
  const loadRef = React.useRef(load);
  loadRef.current = load;

  React.useEffect(() => {
    let active = true;
    loadRef.current().then(
      (data) => {
        if (active) setResult({ key: requestKey, resource: { status: 'ready', data } });
      },
      (error: Error) => {
        if (active) setResult({ key: requestKey, resource: { status: 'error', error } });
      },
    );
    return () => {
      active = false;
    };
  }, [requestKey]);

  const reload = React.useCallback(() => setAttempt((value) => value + 1), []);
  const resource: Resource<T> = result?.key === requestKey ? result.resource : { status: 'loading' };
  return { ...resource, reload };
}
