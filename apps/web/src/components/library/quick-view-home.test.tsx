import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { cardOf, closeByX, findPanel, panelFor, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';
import { refreshResources } from '@/lib/use-resource';
import { FullViewProvider, useFullView } from '@/components/detail/full-view-context';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));

afterEach(() => {
  url.search = '';
  resetState();
});

function open(variant: 'home' | 'library', search = '') {
  url.search = search;
  setLocation(variant, search);
  return render(shell(variant));
}

/** Đổi URL (bộ lọc, trang) rồi render lại màn, như Back hoặc đổi bộ lọc trên thanh lọc. */
function navigate(view: ReturnType<typeof render>, variant: 'home' | 'library', search: string) {
  url.search = search;
  setLocation(variant, search);
  view.rerender(shell(variant));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

it('Home từ xl mở sẵn bài đầu và không cướp focus', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('home');
  await findPanel('Bài 1');
  expect(panelFor('Bài 2')).toBeNull();
  expect(document.activeElement).not.toBe(panelFor('Bài 1'));
});

it('người dùng đóng thì Home không tự mở lại khi đổi bộ lọc (đổi truy vấn thật)', async () => {
  stubWide(true);
  stubApi([row(1), row(2, { feasibility: 'feasible' })]);
  const view = open('home');
  await findPanel('Bài 1');
  closeByX();
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  navigate(view, 'home', 'feasibility=feasible');
  await titleLink('Bài 2');
  await settle();
  expect(panelFor('Bài 1')).toBeNull();
  expect(panelFor('Bài 2')).toBeNull();
});

it('Home từ xl đổi trang: bài đang mở rời trang thì bảng đóng và không mở bài đầu trang mới (CR-071)', async () => {
  stubWide(true);
  stubApi(Array.from({ length: 12 }, (_, index) => row(index + 1)));
  const view = open('home', 'pageSize=10');
  await findPanel('Bài 1');
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await titleLink('Bài 11');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
  navigate(view, 'home', 'pageSize=10&page=1');
  await titleLink('Bài 1');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
});

it('Home từ xl đổi trang nhiều lần liên tiếp: không tự mở bài nào (CR-071)', async () => {
  stubWide(true);
  stubApi(Array.from({ length: 25 }, (_, index) => row(index + 1)));
  open('home', 'pageSize=10');
  await findPanel('Bài 1');
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await titleLink('Bài 11');
  await settle();
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await titleLink('Bài 21');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
});

it('Home từ xl sau khi bảng đóng do đổi trang: bấm một bài thì bảng mở bình thường (CR-071)', async () => {
  stubWide(true);
  stubApi(Array.from({ length: 12 }, (_, index) => row(index + 1)));
  open('home', 'pageSize=10');
  await findPanel('Bài 1');
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await titleLink('Bài 11');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
  fireEvent.click(await titleLink('Bài 11'));
  await findPanel('Bài 11');
});

it('Home từ xl đổi bộ lọc khi bảng mở bằng bấm: bài rời danh sách thì bảng đóng, không mở bài đầu mới (CR-071)', async () => {
  stubWide(true);
  stubApi([row(1), row(2, { feasibility: 'feasible' })]);
  const view = open('home');
  await findPanel('Bài 1');
  fireEvent.click(await titleLink('Bài 2'));
  await findPanel('Bài 2');
  navigate(view, 'home', 'feasibility=pending');
  await titleLink('Bài 1');
  await settle();
  expect(panelFor('Bài 2')).toBeNull();
  expect(panelFor('Bài 1')).toBeNull();
});

it('Home từ xl đổi bộ lọc: bài đang mở còn trong danh sách mới thì bảng giữ nguyên (CR-071)', async () => {
  stubWide(true);
  stubApi([row(1), row(2, { feasibility: 'feasible' }), row(3, { feasibility: 'feasible' })]);
  const view = open('home');
  await findPanel('Bài 1');
  fireEvent.click(await titleLink('Bài 3'));
  await findPanel('Bài 3');
  const before = panelFor('Bài 3');
  navigate(view, 'home', 'feasibility=feasible');
  await titleLink('Bài 2');
  await settle();
  // Bài 3 không phải bài đầu của danh sách mới: bảng giữ nguyên chứ không phải đóng rồi mở lại bài đầu.
  expect(panelFor('Bài 3')).toBeTruthy();
  expect(panelFor('Bài 2')).toBeNull();
  // CR-074: nếu bảng bị gỡ rồi dựng lại trong lúc tải truy vấn mới thì không trượt vào lần nữa.
  const after = panelFor('Bài 3');
  if (after !== before) expect(after?.className).not.toContain('animate-panel-in');
});

it('Home từ xl tìm kiếm khi bảng đang mở: bài rời kết quả thì bảng đóng và không mở bài đầu kết quả mới (CR-071)', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  const view = open('home');
  await findPanel('Bài 1');
  navigate(view, 'home', `search=${encodeURIComponent('Bài 2')}`);
  await titleLink('Bài 2');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
  fireEvent.click(await titleLink('Bài 2'));
  await findPanel('Bài 2');
});

it('Thư viện từ xl không mở sẵn bài nào', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('library');
  await titleLink('Bài 1');
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
});

it('kéo cửa sổ xuống dưới 1280px: bảng Home mở sẵn đóng hẳn (không thành hộp thoại), kéo lên lại thì mở lại', async () => {
  const media = stubWide(true);
  stubApi([row(1), row(2)]);
  open('home');
  await findPanel('Bài 1');
  act(() => media.setWide(false));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByTestId('quick-view-backdrop')).toBeNull();
  act(() => media.setWide(true));
  await findPanel('Bài 1');
});

it('bảng người dùng tự mở giữ nguyên khi kéo cửa sổ xuống dưới 1280px (thành hộp thoại)', async () => {
  const media = stubWide(true);
  stubApi([row(1)]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  await findPanel('Bài 1');
  act(() => media.setWide(false));
  expect(screen.getByRole('dialog', { name: 'Xem nhanh: Bài 1' })).toBeTruthy();
  expect(screen.getByTestId('quick-view-backdrop')).toBeTruthy();
});

it('bài đang mở rời danh sách sau khi đổi sang bộ lọc đã cache: không tự mở bài khác (R-55)', async () => {
  stubWide(true);
  stubApi([row(1, { feasibility: 'feasible' }), row(2), row(3, { feasibility: 'feasible' })]);
  const view = open('home', 'feasibility=feasible');
  await titleLink('Bài 3');
  navigate(view, 'home', '');
  await findPanel('Bài 1');
  navigate(view, 'home', 'feasibility=feasible');
  const card = (await titleLink('Bài 1')).closest('li')!;
  await findPanel('Bài 1');
  fireEvent.click(within(card).getByRole('button', { name: 'Đã đọc: Bài 1' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  await settle();
  expect(panelFor('Bài 3')).toBeNull();
});

it('Thư viện đổi bộ lọc: bài đang mở không còn trong danh sách thì đóng, không hiện dữ liệu cũ', async () => {
  stubWide(false);
  stubApi([row(1), row(2, { feasibility: 'feasible' })]);
  const view = open('library');
  fireEvent.click(await titleLink('Bài 1'));
  await findPanel('Bài 1');
  navigate(view, 'library', 'feasibility=feasible');
  await titleLink('Bài 2');
  expect(panelFor('Bài 1')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bài 1' })).toBeNull();
});

it('tải nền làm mất bài đang mở: Home đóng bảng, không mở bài khác cho tới khi người dùng đổi bộ lọc (R-55)', async () => {
  stubWide(true);
  const rows = [row(1), row(2), row(3, { feasibility: 'feasible' })];
  stubApi(rows);
  const view = open('home');
  await findPanel('Bài 1');
  rows.splice(0, 1);
  act(() => refreshResources());
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bài 1' })).toBeNull());
  await settle();
  expect(panelFor('Bài 1')).toBeNull();
  expect(panelFor('Bài 2')).toBeNull();
  navigate(view, 'home', 'feasibility=feasible');
  await titleLink('Bài 3');
  await settle();
  expect(screen.queryByRole('complementary', { name: /^Xem nhanh:/ })).toBeNull();
});

/** Tải nền bỏ bài đầu tiên của `rows` khớp `id`, rồi chờ màn ổn định. */
async function dropInBackground(rows: ReturnType<typeof row>[], id: number) {
  rows.splice(rows.findIndex((item) => item.id === `q-${id}`), 1);
  act(() => refreshResources());
  await waitFor(() => expect(screen.queryByRole('link', { name: `Xem chi tiết: Bài ${id}` })).toBeNull());
}

it('tải nền làm trang cuối rỗng, màn tự lùi trang: Home vẫn không mở bài khác', async () => {
  stubWide(true);
  const rows = Array.from({ length: 11 }, (_, index) => row(index + 1));
  stubApi(rows);
  open('home', 'pageSize=10');
  await findPanel('Bài 1');
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await titleLink('Bài 11');
  await settle();
  await dropInBackground(rows, 11);
  await titleLink('Bài 1');
  await settle();
  expect(panelFor('Bài 1')).toBeNull();
});

it('tải nền làm tab Mới hết bài, màn tự sang Lưu trữ: Home vẫn không mở bài khác', async () => {
  stubWide(true);
  const rows = [row(1), row(2, { status: 'archive' })];
  stubApi(rows);
  open('home');
  await findPanel('Bài 1');
  await dropInBackground(rows, 1);
  await titleLink('Bài 2');
  await settle();
  expect(panelFor('Bài 2')).toBeNull();
});

function DismissButton() {
  return <button type="button" onClick={useFullView().dismissQuickView}>nền mờ</button>;
}

it('bấm ra ngoài bảng xem đầy đủ (dismissQuickView) đóng xem nhanh và Home không tự mở lại', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  url.search = '';
  setLocation('home', '');
  const view = render(<FullViewProvider><DismissButton />{shell('home')}</FullViewProvider>);
  await findPanel('Bài 1');
  fireEvent.click(screen.getByRole('button', { name: 'nền mờ' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  await settle();
  expect(panelFor('Bài 1')).toBeNull();
  expect(panelFor('Bài 2')).toBeNull();
  view.unmount();
});

/** Khung thẻ (Card) của bài: phần tử đầu tiên bên trong `li` (mang ring). `aria-current` nằm trên link tiêu đề. */
const cardRootOf = async (title: string) => (await cardOf(title)).firstElementChild as HTMLElement;
const currentOf = async (title: string) => (await cardOf(title)).querySelector('h3 a')!.getAttribute('aria-current');

it('CR-073: bài đang mở được đánh dấu (ring + aria-current) ở lưới và danh sách, bài khác không; đóng bảng thì mất', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('home');
  await findPanel('Bài 1');
  const first = await cardRootOf('Bài 1');
  const second = await cardRootOf('Bài 2');
  expect(await currentOf('Bài 1')).toBe('true');
  expect(first.classList.contains('ring-2') && first.classList.contains('ring-brand')).toBe(true);
  expect(await currentOf('Bài 2')).toBeNull();
  expect(second.classList.contains('ring-brand')).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
  const listed = await cardRootOf('Bài 1');
  expect(await currentOf('Bài 1')).toBe('true');
  expect(listed.classList.contains('ring-brand')).toBe(true);
  expect(await currentOf('Bài 2')).toBeNull();

  closeByX();
  await waitFor(async () => expect(await currentOf('Bài 1')).toBeNull());
  expect(listed.classList.contains('ring-brand')).toBe(false);
});

it('CR-073: bấm bài khác thì dấu đánh dấu chuyển sang bài mới', async () => {
  stubWide(false);
  stubApi([row(1), row(2)]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  await findPanel('Bài 1');
  expect(await currentOf('Bài 1')).toBe('true');
  fireEvent.click(await titleLink('Bài 2'));
  await findPanel('Bài 2');
  expect(await currentOf('Bài 1')).toBeNull();
  expect(await currentOf('Bài 2')).toBe('true');
});
