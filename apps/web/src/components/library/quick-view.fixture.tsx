import * as React from 'react';
import { vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { clearResourceCache } from '@/lib/use-resource';
import { LibraryScreen } from './library-screen';

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Bài trên server: chưa thích, chưa đọc, chưa rút gọn, Cần xem xét, không hardware, không ảnh. */
export function row(index: number, patch: Partial<SolutionDTO> = {}): SolutionDTO {
  return {
    ...mockSolutions[0], id: `q-${index}`, title: `Bài ${index}`, status: 'new', isArchived: false,
    isRead: false, isLiked: false, isShortlisted: false, feasibility: 'pending', hardware: undefined,
    imageUrl: undefined, metrics: undefined, sources: undefined, deployYear: null, ...patch,
  };
}

function matchesServer(item: SolutionDTO, params: URLSearchParams): boolean {
  const read = params.get('read');
  if (read !== null && item.isRead !== (read === 'true')) return false;
  const search = params.get('search');
  if (search && !item.title.includes(search)) return false;
  const status = params.get('status');
  if (status && !status.split(',').includes(item.status)) return false;
  if (params.get('liked') === 'true' && !item.isLiked) return false;
  if (params.get('shortlisted') === 'true' && !item.isShortlisted) return false;
  const feasibility = params.get('feasibility');
  return !feasibility || feasibility.split(',').includes(item.feasibility);
}

interface ApiOptions {
  failPatch?: boolean;
  /** PATCH treo mãi: kiểm tra nút đang lưu vẫn giữ focus. */
  holdPatch?: boolean;
}

type PatchBody = { is_liked?: boolean; is_read?: boolean; is_shortlisted?: boolean; feasibility?: SolutionDTO['feasibility'] };

/** Bỏ Shortlist đưa Khả thi về Cần xem xét, như server (CR-057). */
function applyPatch(rows: SolutionDTO[], path: string, body: string): SolutionDTO {
  const id = decodeURIComponent(path.split('/')[3]);
  const patch = JSON.parse(body) as PatchBody;
  const target = rows.find((item) => item.id === id)!;
  if (patch.is_liked !== undefined) target.isLiked = patch.is_liked;
  if (patch.is_read !== undefined) target.isRead = patch.is_read;
  if (patch.is_shortlisted !== undefined) target.isShortlisted = patch.is_shortlisted;
  if (patch.feasibility !== undefined) target.feasibility = patch.feasibility;
  else if (patch.is_shortlisted === false) target.feasibility = 'pending';
  return { ...target };
}

/** API giả: danh sách phân trang theo `pageSize`/`page` và bộ lọc URL; PATCH cập nhật bài trong bộ nhớ. */
export function stubApi(rows: SolutionDTO[], options: ApiOptions = {}) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path.endsWith('pageSize=100')) return json({ data: [] });
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: rows.length } });
    if (init?.method === 'PATCH') {
      if (options.holdPatch) return new Promise<Response>(() => undefined);
      if (options.failPatch) return json({ error: { code: 'INTERNAL', message: 'x' } }, 500);
      return json({ data: applyPatch(rows, path, String(init.body)) });
    }
    const params = new URL(path, 'http://localhost').searchParams;
    const size = Number(params.get('pageSize') ?? 10);
    const page = Number(params.get('page') ?? 1);
    const matched = rows.filter((item) => matchesServer(item, params));
    return json({
      data: matched.slice((page - 1) * size, page * size),
      pagination: { total: matched.length, totalPages: Math.max(1, Math.ceil(matched.length / size)) },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** `matchMedia` giả có listener: đổi `setWide` để mô phỏng kéo cửa sổ qua 1280px. */
export function stubWide(initial: boolean) {
  let wide = initial;
  const listeners = new Set<() => void>();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      get matches() { return wide && query === '(min-width: 1280px)'; },
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }),
  });
  return {
    setWide(next: boolean) {
      wide = next;
      listeners.forEach((listener) => listener());
    },
  };
}

/** Đặt URL trình duyệt cho màn; test cũng gán `url.search` của mock `next/navigation` cùng giá trị. */
export function setLocation(variant: 'home' | 'library', search = '') {
  const path = variant === 'home' ? '/' : '/solutions';
  window.history.replaceState(null, '', search ? `${path}?${search}` : path);
}

export function shell(variant: 'home' | 'library') {
  return (
    <ToastProvider>
      <PicksProvider>
        <LibraryScreen variant={variant} />
      </PicksProvider>
    </ToastProvider>
  );
}

export function resetState() {
  cleanup();
  clearResourceCache();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'matchMedia');
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
}

export const titleLink = (title: string) => screen.findByRole('link', { name: `Xem chi tiết: ${title}` });
/** Bảng xem nhanh: dưới xl là hộp thoại (role dialog), từ xl là vùng phụ (aside). */
export const panelFor = (title: string) => screen.queryByRole('dialog', { name: `Xem nhanh: ${title}` })
  ?? screen.queryByRole('complementary', { name: `Xem nhanh: ${title}` });
export const findPanel = (title: string) => waitFor(() => {
  const panel = panelFor(title);
  if (!panel) throw new Error(`chưa mở bảng ${title}`);
  return panel;
});
export const cardOf = async (title: string) => (await titleLink(title)).closest('li')!;
export const inCard = async (title: string, name: string) => within(await cardOf(title)).getByRole('button', { name });
export function closeByX() {
  fireEvent.click(screen.getByRole('button', { name: 'Đóng xem nhanh' }));
}
