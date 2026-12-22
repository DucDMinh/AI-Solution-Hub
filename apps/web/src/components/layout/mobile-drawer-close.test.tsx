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

describe('MobileDrawer: hàng logo + X dính trên cùng khi menu cuộn (CR-076)', () => {
  // jsdom không đo layout: kiểm class quyết định hành vi; số đo thật nằm ở task file (Repro Verification).
  it('hàng logo của drawer sticky top-0, nền bg-nav, nổi trên nav', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    const row = logoRow();
    const classes = row.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(['sticky', 'top-0', 'z-10', 'bg-nav', 'px-3', 'pt-4']));
    expect(classes).not.toContain('px-1'); // cn() không merge: tránh hai padding đè nhau theo thứ tự CSS
    expect(classes).not.toContain('pt-2');
    expect(row.contains(within(drawer()).getByRole('button', { name: CLOSE_NAME }))).toBe(true);
    // hàng dính phải đứng trước <nav> cùng cấp: nav cuộn bên dưới, không bọc hàng.
    const nav = within(drawer()).getByRole('navigation', { name: 'Điều hướng chính' });
    expect(row.parentElement).toBe(nav.parentElement);
    expect(row.nextElementSibling).toBe(nav);
  });

  it('nút X cố định vuông 44x44, không bị kéo giãn theo chiều cao hàng khi chữ phóng to', () => {
    render(<AppShell>nội dung</AppShell>);
    openDrawer();
    const close = within(drawer()).getByRole('button', { name: CLOSE_NAME });
    const classes = close.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(['size-11', 'min-h-0!', 'shrink-0', 'self-center']));
  });

  it('hàng logo của sidebar desktop KHÔNG sticky (markup desktop không đổi)', () => {
    render(<AppShell>nội dung</AppShell>);
    const aside = document.getElementById('sidebar-desktop') as HTMLElement;
    const row = within(aside).getByAltText('NTA').closest('div.flex') as HTMLElement;
    expect(row.className).toBe('flex items-center gap-1 px-1 pt-2');
  });
});
