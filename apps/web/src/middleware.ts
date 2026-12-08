import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'aih_session';

/**
 * Gác route ở edge theo sự hiện diện của cookie. Tính hợp lệ do API kiểm tra:
 * mọi 401 phía client chuyển về /login (xem lib/use-resource).
 */
export function middleware(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const login = new URL('/login', request.url);
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (next !== '/') login.searchParams.set('next', next);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!api/|_next/|login$|favicon\\.ico$).*)'],
};
