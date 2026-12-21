import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AppShell } from './app-shell';

const url = vi.hoisted(() => ({ search: '', path: '/' }));
vi.mock('next/navigation', () => ({
  usePathname: () => url.path,
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.search),
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { status: 'success' } }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ),
  );
});

afterEach(() => {
  url.search = '';
  url.path = '/';
  cleanup();
  vi.unstubAllGlobals();
});

const CLOSE_NAME = 'Đóng điều hướng';
const MENU_NAME = 'Mở điều hướng';
const drawer = () => screen.getByRole('dialog', { name: 'Điều hướng' });
const menuButton = () => screen.getByRole('button', { name: MENU_NAME });
/** Hàng logo: ảnh NTA nằm trong div.min-w-0, div đó nằm trong hàng flex đầu tiên của sidebar. */
const logoRow = () => within(drawer()).getByAltText('NTA').closest('div.flex') as HTMLElement;

function openDrawer() {
  fireEvent.click(menuButton());
}

describe('MobileDrawer: nút đóng nằm cùng hàng logo', () => {
  it('nút "Đóng điều hướng" là con trực tiếp của hàng logo, không có hàng riêng phía trên', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    const close = within(drawer()).getByRole('button', { name: CLOSE_NAME });
    expect(close.parentElement).toBe(logoRow());
  });

  it('dialog chỉ có đúng một nút đóng và không có nút "Thanh điều hướng" (không trùng bản desktop)', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    const names = within(drawer())
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'));
    expect(names).toEqual([CLOSE_NAME]);
  });

  it('bấm nút đóng: dialog đóng và focus trả về nút mở', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    fireEvent.click(within(drawer()).getByRole('button', { name: CLOSE_NAME }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(menuButton());
  });

  it('Esc (sự kiện cancel) vẫn đóng drawer và trả focus về nút mở', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    fireEvent(drawer(), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(menuButton());
  });

  it('bấm link trong drawer vẫn đóng drawer', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    fireEvent.click(within(drawer()).getByRole('link', { name: /Home/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('bản desktop không có nút "Đóng điều hướng" và vẫn giữ nút "Thanh điều hướng"', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    expect(screen.getAllByRole('button', { name: CLOSE_NAME })).toHaveLength(1);
    const aside = document.getElementById('sidebar-desktop') as HTMLElement;
    expect(within(aside).queryByRole('button', { name: CLOSE_NAME })).toBeNull();
    expect(within(aside).getByRole('button', { name: 'Thanh điều hướng' })).toBeTruthy();
  });
});
