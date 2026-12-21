import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { ToastProvider } from '@/components/common/toast-provider';
import { parseLibraryQuery } from '@/lib/library-query';
import { QuickView } from './quick-view';
import type { OpenQuickView } from './use-quick-view';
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('Xem nhanh · mở và đóng', () => {
  it('bấm thường tiêu đề mở bảng và chặn chuyển trang; href giữ nguyên', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    const link = await titleLink('Bài 1');
    const href = link.getAttribute('href');
    expect(fireEvent.click(link)).toBe(false);
    const panel = await findPanel('Bài 1');
    expect(within(panel).getByRole('link', { name: 'Xem đầy đủ' }).getAttribute('href')).toBe(href);
    expect(link.getAttribute('href')).toBe(href);
  });

  it('Ctrl, Cmd, Shift, Alt và giữa chuột không chặn: trình duyệt xử lý, không mở bảng', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    const link = await titleLink('Bài 1');
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(fireEvent.click(link, { shiftKey: true })).toBe(true);
    expect(fireEvent.click(link, { altKey: true })).toBe(true);
    expect(fireEvent.click(link, { button: 1 })).toBe(true);
    expect(panelFor('Bài 1')).toBeNull();
  });

  it('đóng bằng X, Esc và nền mờ; focus trả về nút đã mở bảng', async () => {
    stubWide(false);
    stubApi([row(1), row(2)]);
    open('library');
    const link = await titleLink('Bài 1');

    fireEvent.click(link);
    closeByX();
    await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
    expect(document.activeElement).toBe(link);

    fireEvent.click(link);
    fireEvent.keyDown(await findPanel('Bài 1'), { key: 'Escape' });
    await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
    expect(document.activeElement).toBe(link);

    fireEvent.click(link);
    fireEvent.click(await screen.findByTestId('quick-view-backdrop'));
    await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
    expect(document.activeElement).toBe(link);
  });

  it('Esc đã được thành phần khác (popover) xử lý thì bảng không đóng', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    const panel = await findPanel('Bài 1');
    const popover = (event: KeyboardEvent) => {
      if (event.key === 'Escape') event.preventDefault();
    };
    window.addEventListener('keydown', popover);
    fireEvent.keyDown(panel, { key: 'Escape' });
    await settle();
    window.removeEventListener('keydown', popover);
    expect(panelFor('Bài 1')).not.toBeNull();

    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  });

  it('Ctrl+K dưới xl đóng bảng rồi đưa focus vào ô tìm kiếm, không kéo focus về nút đã mở', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    fireEvent.keyDown(await findPanel('Bài 1'), { key: 'k', ctrlKey: true });
    expect(panelFor('Bài 1')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('hộp thoại đang đóng không chặn Ctrl+K và /, hộp thoại đang mở thì chặn', () => {
    stubWide(true);
    stubApi([row(1)]);
    open('library');
    const search = screen.getByRole('searchbox');
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('aria-modal', 'true');
    for (const keys of [{ key: 'k', ctrlKey: true }, { key: '/' }]) {
      search.blur();
      fireEvent.keyDown(document.body, keys);
      expect(document.activeElement).toBe(search);
    }
    search.blur();
    dialog.setAttribute('open', '');
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(document.activeElement).not.toBe(search);
    dialog.remove();
  });

  it('mở xem nhanh không gọi thêm request', async () => {
    stubWide(false);
    const fetchMock = stubApi([row(1)]);
    open('library');
    const link = await titleLink('Bài 1');
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const before = fetchMock.mock.calls.length;
    fireEvent.click(link);
    await findPanel('Bài 1');
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it('dưới xl có nền mờ và Tab không lọt ra ngoài bảng', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    const panel = await findPanel('Bài 1');
    const close = within(panel).getByRole('button', { name: 'Đóng xem nhanh' });
    const last = within(panel).getByRole('button', { name: 'Thêm vào danh sách' });
    last.focus();
    fireEvent.keyDown(panel, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
  });
});

describe('Xem nhanh · trượt khi mở (CR-074)', () => {
  it.each([false, true])('bấm thẻ để mở thì bảng có hiệu ứng trượt, tắt khi người dùng bật giảm chuyển động (wide=%s)', async (wide) => {
    stubWide(wide);
    stubApi([row(1)]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    const panel = await findPanel('Bài 1');
    expect(panel.className).toContain('animate-panel-in');
    expect(panel.className).toContain('motion-reduce:animate-none');
  });

  it('dưới xl nền mờ có hiệu ứng riêng', async () => {
    stubWide(false);
    stubApi([row(1)]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    await findPanel('Bài 1');
    expect(screen.getByTestId('quick-view-backdrop').className).toContain('animate-scrim-in');
  });

  it('Home tự mở sẵn bài đầu không trượt', async () => {
    stubWide(true);
    stubApi([row(1), row(2)]);
    open('home');
    const panel = await findPanel('Bài 1');
    expect(panel.className).not.toContain('animate-panel-in');
  });

  it('đang tải truy vấn (holdSession) làm bảng tạm unmount thì bài trở lại không trượt; đóng thật rồi bấm lại thì trượt', () => {
    stubApi([row(1)]);
    const solution = row(1);
    const query = parseLibraryQuery({});
    const tree = (open: OpenQuickView | null, holdSession = false) => (
      <ToastProvider>
        <PicksProvider>
          <QuickView
            open={open} wide={false} view="grid" query={query} domains={[]} tagLabels={[]}
            onToggleTag={() => undefined} onClose={() => undefined} holdSession={holdSession}
          />
        </PicksProvider>
      </ToastProvider>
    );
    const panelOf = () => document.querySelector<HTMLElement>('[data-quick-view]');
    const view = render(tree({ solution, manual: true }));
    expect(panelOf()?.className).toContain('animate-panel-in');

    view.rerender(tree(null, true));
    expect(panelOf()).toBeNull();
    view.rerender(tree({ solution, manual: true }, true));
    expect(panelOf()?.className).not.toContain('animate-panel-in');

    view.rerender(tree(null, false));
    expect(panelOf()).toBeNull();
    view.rerender(tree({ solution, manual: true }, false));
    expect(panelOf()?.className).toContain('animate-panel-in');
  });

  it('Home tự mở rồi bấm thẻ khác khi bảng đang mở: không trượt', async () => {
    stubWide(true);
    stubApi([row(1), row(2)]);
    open('home');
    await findPanel('Bài 1');
    fireEvent.click(await titleLink('Bài 2'));
    const panel = await findPanel('Bài 2');
    expect(panel.className).not.toContain('animate-panel-in');
  });

  it('Home đóng rồi người dùng bấm thẻ: bảng mở lại có trượt', async () => {
    stubWide(true);
    stubApi([row(1), row(2)]);
    open('home');
    await findPanel('Bài 1');
    closeByX();
    await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
    fireEvent.click(await titleLink('Bài 2'));
    expect((await findPanel('Bài 2')).className).toContain('animate-panel-in');
  });
});

describe('Xem nhanh · nút trong bảng', () => {
  it('nút đóng nằm trên khung ảnh hoặc placeholder, kể cả sau khi ảnh lỗi', async () => {
    stubWide(false);
    stubApi([row(1), row(2, { imageUrl: 'https://example.com/a.jpg' })]);
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    const firstPanel = within(await findPanel('Bài 1'));
    expect(firstPanel.getByRole('img', { name: 'Chưa có ảnh: Bài 1' })).toBeTruthy();
    expect(firstPanel.getByRole('button', { name: 'Đóng xem nhanh' }).className).toContain('absolute');
    fireEvent.click(await titleLink('Bài 2'));
    const secondPanel = within(await findPanel('Bài 2'));
    expect(secondPanel.getByRole('button', { name: 'Đóng xem nhanh' }).className).toContain('absolute');
    fireEvent.error(secondPanel.getByRole('img', { name: 'Bài 2' }));
    expect(secondPanel.getByRole('img', { name: 'Chưa có ảnh: Bài 2' })).toBeTruthy();
  });

  it('Thích trong bảng khi đang lưu: nút không disabled và giữ focus trong bảng', async () => {
    stubWide(false);
    stubApi([row(1)], { holdPatch: true });
    open('library');
    fireEvent.click(await titleLink('Bài 1'));
    const panel = await findPanel('Bài 1');
    const like = within(panel).getByRole('button', { name: 'Thích: Bài 1' });
    like.focus();
    fireEvent.click(like);
    await waitFor(() => expect(like.getAttribute('aria-disabled')).toBe('true'));
    expect(like.hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(like);
  });
});
