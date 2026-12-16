'use client';

import { apiRequest } from './api-client';

const writes = new Set<Promise<void>>();

export function markSolutionsScrolled(ids: string[]): Promise<void> {
  const write = apiRequest('/api/solutions/scrolled', {
    method: 'POST',
    body: JSON.stringify({ ids }),
    keepalive: true,
    signal: AbortSignal.timeout(10_000),
  }).then(() => undefined);
  writes.add(write);
  const release = () => { writes.delete(write); };
  void write.then(release, release);
  return write;
}

async function waitForWrites(): Promise<void> {
  while (writes.size > 0) await Promise.allSettled(writes);
}

export function afterScrolledWrites(): Promise<void> | undefined {
  return writes.size ? waitForWrites() : undefined;
}
