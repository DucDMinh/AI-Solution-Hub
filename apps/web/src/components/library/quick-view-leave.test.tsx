import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { findPanel, panelFor, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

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

it('Thích trong bảng làm bài rời ?liked=1: bảng đóng, focus không rơi về body', async () => {
  stubWide(false);
  stubApi([row(1, { isLiked: true }), row(2, { isLiked: true })]);
  open('library', 'liked=1');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  fireEvent.click(within(panel).getByRole('button', { name: 'Thích: Bài 1' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  expect(document.activeElement).not.toBe(document.body);
  expect(await titleLink('Bài 2')).toBeTruthy();
});

it('Rút gọn trong bảng làm bài rời ?shortlisted=1; API lỗi thì thẻ hiện lại nhưng bảng vẫn đóng', async () => {
  stubWide(false);
  stubApi([row(1, { isShortlisted: true })], { failPatch: true });
  open('library', 'shortlisted=1');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  fireEvent.click(within(panel).getByRole('button', { name: 'Đã trong danh sách' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  expect(await titleLink('Bài 1')).toBeTruthy();
  expect(panelFor('Bài 1')).toBeNull();
});

it('lọc Khả thi: bấm Đã trong danh sách trong bảng làm bài rời khỏi Khả thi, bảng đóng và focus không rơi về body', async () => {
  stubWide(false);
  stubApi([row(1, { isShortlisted: true, feasibility: 'feasible' }), row(2, { feasibility: 'feasible' })]);
  open('library', 'feasibility=feasible');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  fireEvent.click(within(panel).getByRole('button', { name: 'Đã trong danh sách' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  expect(document.activeElement).not.toBe(document.body);
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bài 1' })).toBeNull());
  expect(await titleLink('Bài 2')).toBeTruthy();
});

it('Đã đọc làm bài rời trên Home: không tự mở bài khác khi Home từ xl', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('home');
  await findPanel('Bài 1');
  const card = (await titleLink('Bài 1')).closest('li')!;
  fireEvent.click(within(card).getByRole('button', { name: 'Đã đọc: Bài 1' }));
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  expect(panelFor('Bài 2')).toBeNull();
});

it('lưu lỗi khi bỏ Thích trong bảng làm bài rời ?liked=1: bài hiện lại và focus quay về đúng nút cùng nhãn trong thẻ (CR-057)', async () => {
  stubWide(false);
  stubApi([row(1, { isLiked: true }), row(2, { isLiked: true })], { failPatch: true });
  open('library', 'liked=1');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  const like = within(panel).getByRole('button', { name: 'Thích: Bài 1' });
  like.focus();
  fireEvent.click(like);
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  // Mutation check: nếu `inFocusZone` chỉ còn `resultsRef.contains`, focus trong bảng không được nhớ và test phải đỏ.
  const restored = await screen.findByRole('button', { name: 'Thích: Bài 1' });
  await waitFor(() => expect(document.activeElement).toBe(restored));
});

it('Thích trong bảng đồng bộ với thẻ: nút Thích của thẻ đổi theo', async () => {
  stubWide(false);
  stubApi([row(1)]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  fireEvent.click(within(panel).getByRole('button', { name: 'Thích: Bài 1' }));
  await waitFor(() => {
    const pressed = screen.getAllByRole('button', { name: 'Thích: Bài 1' }).map((button) => button.getAttribute('aria-pressed'));
    expect(pressed.every((value) => value === 'true')).toBe(true);
  });
});
