import { afterEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { closeByX, findPanel, panelFor, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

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

it('Home từ xl đổi trang: bài đang mở không còn trên trang thì mở bài đầu trang mới, không hiện bài cũ', async () => {
  stubWide(true);
  stubApi(Array.from({ length: 12 }, (_, index) => row(index + 1)));
  const view = open('home', 'pageSize=10');
  await findPanel('Bài 1');
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await findPanel('Bài 11');
  expect(panelFor('Bài 1')).toBeNull();
  navigate(view, 'home', 'pageSize=10&page=1');
  await findPanel('Bài 1');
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
