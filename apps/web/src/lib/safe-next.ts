const BASE = 'http://same-origin.invalid';

/** Chỉ chấp nhận path cùng origin cho `?next=`; mọi thứ khác về `/`. */
export function safeNext(value: string | string[] | null | undefined): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return '/';
  }
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (url.origin !== BASE || path.startsWith('//') || url.pathname === '/login') return '/';
  return path;
}
