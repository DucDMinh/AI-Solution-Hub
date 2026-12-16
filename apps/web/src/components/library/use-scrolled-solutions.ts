'use client';

import * as React from 'react';
import { markSolutionsScrolled } from '@/lib/scrolled-solutions';

export function useScrolledSolutions(
  results: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
  page: unknown,
  view: string,
) {
  const submitted = React.useRef(new Set<string>());
  const failed = React.useRef(new Set<string>());
  const [hasError, setHasError] = React.useState(false);

  const submit = React.useCallback((ids: string[]) => {
    for (let start = 0; start < ids.length; start += 100) {
      const batch = ids.slice(start, start + 100);
      for (const id of batch) {
        submitted.current.add(id);
        failed.current.delete(id);
      }
      void markSolutionsScrolled(batch).catch(() => {
        for (const id of batch) failed.current.add(id);
        setHasError(true);
      });
    }
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    const container = results.current;
    if (!container) return;
    const topbar = document.querySelector<HTMLElement>('header.sticky');
    const seen = new WeakSet<HTMLElement>();
    let lastScroll = window.scrollY;
    const sample = () => {
      const scrollingDown = window.scrollY > lastScroll;
      lastScroll = window.scrollY;
      const scrollRoot = document.scrollingElement;
      const reachedBottom = scrollingDown && scrollRoot
        && scrollRoot.scrollHeight > scrollRoot.clientHeight
        && lastScroll + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 1;
      const viewportTop = Math.max(0, topbar?.getBoundingClientRect().bottom ?? 0);
      const viewportBottom = document.documentElement.clientHeight || window.innerHeight;
      const passed: string[] = [];
      for (const card of container.querySelectorAll<HTMLElement>('[data-scroll-solution]')) {
        const id = card.dataset.scrollSolution;
        if (!id || !card.isConnected || submitted.current.has(id)) continue;
        const { top, bottom } = card.getBoundingClientRect();
        if (bottom > viewportTop && top < window.innerHeight) seen.add(card);
        const passedTop = scrollingDown && bottom <= viewportTop && seen.has(card);
        const visibleAtBottom = reachedBottom && top >= viewportTop && bottom <= viewportBottom && bottom > top;
        if (passedTop || visibleAtBottom) passed.push(id);
      }
      if (passed.length) submit(passed);
    };
    sample();
    window.addEventListener('scroll', sample, { passive: true });
    return () => window.removeEventListener('scroll', sample);
  }, [enabled, page, results, submit, view]);

  return {
    hasError,
    retry: () => {
      setHasError(false);
      submit([...failed.current]);
    },
  };
}
