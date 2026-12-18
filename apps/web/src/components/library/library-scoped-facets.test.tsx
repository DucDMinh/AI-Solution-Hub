import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { openFilterRow } from './library-filter-row.fixture';

const location = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(location.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  location.search = '';
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

const json = (body: unknown) => new Response(JSON.stringify(body));
/** Danh sách có cờ chỉ mở trong Thư viện; link `/?cờ` đã được redirect (CR-068). */
const listPath = (search: string) => (/(shortlisted|liked|read)=/.test(search) ? '/solutions' : '/');

const app = () => <ToastProvider><PicksProvider><LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} /></PicksProvider></ToastProvider>;
const combo = (name: string) => screen.getByRole('combobox', { name: new RegExp(`^Lọc theo ${name}(, \\d+ đã chọn)?$`) });

/** Lĩnh vực là chip chọn nhiều luôn hiện (R-21); các nhóm còn lại vẫn là select. */
const domainGroup = () => screen.getByRole('group', { name: 'Lọc theo Lĩnh vực' });
const chip = (label: string) => within(domainGroup()).getByRole('button', { name: label });

/** Số bài của chip: nối qua aria-describedby như option của select (CR-055). */
async function expectChipCount(label: string, count: string) {
  await waitFor(() => {
    const id = chip(label).getAttribute('aria-describedby');
    expect(id && document.getElementById(id)?.textContent).toBe(count);
  });
}

function show(query: string) {
  location.search = query;
  window.history.replaceState(null, '', `${listPath(query)}?${query}`);
}

function matches(row: SolutionDTO, query: URLSearchParams): boolean {
  return [
    ['shortlisted', String(row.isShortlisted)], ['liked', String(row.isLiked)], ['read', String(row.isRead)],
    ['status', row.status], ['domain', row.domain], ['tags', row.tags],
    ['feasibility', row.feasibility], ['techType', row.techType], ['scaleTier', row.scaleTier],
  ].every(([key, value]) => !key || !query.has(key) || query.get(key)?.split(',').includes(value ?? ''))
    && row.title.includes(query.get('search') ?? '');
}

function stubApi(initial: SolutionDTO[], globalTagsAvailable = true) {
  let rows = initial;
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, window.location.origin);
    if (init?.method === 'PATCH') {
      const id = url.pathname.split('/')[3];
      const patch = JSON.parse(String(init.body)) as EvaluationPatch;
      rows = rows.map((row) => row.id !== id ? row : {
        ...row, isShortlisted: patch.is_shortlisted ?? row.isShortlisted, isLiked: patch.is_liked ?? row.isLiked,
        isRead: patch.is_read ?? row.isRead, feasibility: patch.feasibility ?? row.feasibility,
      });
      return json({ data: rows.find((row) => row.id === id) });
    }
    const results = rows.filter((row) => matches(row, url.searchParams));
    if (url.pathname === '/api/tags') {
      if (!url.search && !globalTagsAvailable) return new Response('', { status: 500 });
      return json({ data: [
        { groupKey: 'domain', tags: [
          { slug: 'tourism', displayLabel: 'Du lịch', count: results.filter((row) => row.domain === 'tourism').length },
          { slug: 'heritage', displayLabel: 'Di sản', count: results.filter((row) => row.domain === 'heritage').length },
        ] },
        { groupKey: 'device_tag', tags: [
          { slug: 'camera', displayLabel: 'Camera', count: results.filter((row) => row.tags === 'camera').length },
          { slug: 'kiosk', displayLabel: 'Kiosk', count: results.filter((row) => row.tags === 'kiosk').length },
        ] },
      ] });
    }
    const limit = Number(url.searchParams.get('pageSize') ?? 10);
    return json({ data: results.slice(0, limit), pagination: { total: results.length, totalPages: Math.ceil(results.length / limit) } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function expectOptionCount(label: string, count: string) {
  await waitFor(() => {
    const id = screen.getByRole('option', { name: label }).getAttribute('aria-describedby');
    expect(id && document.getElementById(id)?.textContent).toBe(count);
  });
}

const rows = mockSolutions.map((row, index): SolutionDTO => ({
  ...row, domain: index < 5 ? 'tourism' : 'heritage', tags: index < 5 ? 'camera' : 'kiosk',
  techType: index < 5 ? 'software' : 'hybrid', scaleTier: index < 5 ? 'small' : 'large',
  feasibility: index < 5 ? 'feasible' : 'pending',
  isShortlisted: index < 5, isLiked: index === 0 || index === 5, isRead: index === 1 || index === 5 || index === 6,
}));

it('CR-055: facets use the whole five-item Shortlist, ignore search, and keep selected unavailable options removable', async () => {
  const fetchMock = stubApi(rows, false);
  show('shortlisted=1&search=absent&tags=disappeared');
  const { rerender } = render(app());

  await expectChipCount('Du lịch', '5');
  expect(within(domainGroup()).queryByRole('button', { name: 'Di sản' })).toBeNull();
  fireEvent.click(combo('Công nghệ'));
  await expectOptionCount('Phần mềm', '5');
  expect(screen.queryByRole('option', { name: 'Kết hợp' })).toBeNull();
  fireEvent.keyDown(combo('Công nghệ'), { key: 'Escape' });
  fireEvent.click(combo('Thẻ'));
  await expectOptionCount('Camera', '5');
  await expectOptionCount('disappeared', '0');
  expect(screen.queryByRole('option', { name: 'Kiosk' })).toBeNull();
  fireEvent.click(screen.getByRole('option', { name: 'disappeared' }));
  expect(window.location.search).not.toContain('tags=');
  fireEvent.keyDown(combo('Thẻ'), { key: 'Escape' });
  expect(await screen.findByRole('heading', { name: 'Không tìm thấy giải pháp phù hợp' })).toBeTruthy();

  // Hai cờ cùng áp vào request danh sách, còn Đã đọc quyết định tập nền của bộ lọc.
  show('read=1&shortlisted=1');
  rerender(app());
  await expectChipCount('Du lịch', '1');
  await expectChipCount('Di sản', '2');
  expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?shortlisted=true&read=true&page=1&pageSize=10');
});

it('MINOR-3: chip Lĩnh vực đang focus mà hết bài và bị gỡ thì focus chuyển sang "Tất cả"', async () => {
  stubApi(rows);
  show('liked=1&domain=tourism');
  render(app());
  await expectChipCount('Du lịch', '1');
  fireEvent.click(await screen.findByRole('button', { name: `Thích: ${rows[0].title}` }));
  await expectChipCount('Du lịch', '0');
  chip('Du lịch').focus();
  fireEvent.click(chip('Du lịch'));
  await waitFor(() => expect(within(domainGroup()).queryByRole('button', { name: 'Du lịch' })).toBeNull());
  expect(document.activeElement).toBe(within(domainGroup()).getByRole('button', { name: 'Tất cả' }));
});

it.each([
  { section: 'shortlisted', button: 'Danh sách rút gọn' },
  { section: 'liked', button: 'Thích' },
  { section: 'read', button: 'Đã đọc' },
])('CR-055: refreshes $section facets after successful removal', async ({ section, button }) => {
  const row = { ...rows[0], isShortlisted: true, isLiked: true, isRead: true };
  const fetchMock = stubApi([row]);
  show(`${section}=1&domain=tourism`);
  render(app());
  const pick = await screen.findByRole('button', { name: `${button}: ${row.title}` });
  await expectChipCount('Du lịch', '1');
  fireEvent.click(pick);
  await expectChipCount('Du lịch', '0');
  expect(chip('Du lịch').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(chip('Du lịch'));
  expect(within(domainGroup()).queryByRole('button', { name: 'Du lịch' })).toBeNull();
  const facetRequests = fetchMock.mock.calls.filter(([path]) => path === `/api/tags?${section}=true`);
  expect(facetRequests.length).toBeGreaterThanOrEqual(2);
});

it.each([
  { section: 'liked', overlap: rows[0] },
  { section: 'read', overlap: rows[1] },
])('CR-055: Shortlist uses its intersection with $section and remains removable at zero', async ({ section, overlap }) => {
  const fetchMock = stubApi(rows);
  show(`${section}=1`);
  render(app());
  openFilterRow();
  const choice = await screen.findByRole('button', { name: 'Chỉ mục đã chọn, 1 giải pháp' });
  fireEvent.click(choice);
  expect(window.location.search).toContain('shortlisted=1');
  const pick = await screen.findByRole('button', { name: `Danh sách rút gọn: ${overlap.title}` });
  fireEvent.click(pick);

  const selected = await screen.findByRole('button', { name: 'Chỉ mục đã chọn, 0 giải pháp', pressed: true });
  fireEvent.click(selected);
  expect(window.location.search).toBe(`?${section}=1`);
  expect(screen.queryByRole('button', { name: /^Chỉ mục đã chọn/ })).toBeNull();
  const requests = fetchMock.mock.calls.filter(([path]) => path === `/api/solutions?shortlisted=true&page=1&pageSize=1&${section}=true`);
  expect(requests.length).toBeGreaterThanOrEqual(2);
});
