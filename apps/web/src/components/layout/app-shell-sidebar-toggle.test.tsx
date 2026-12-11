import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AppShell } from './app-shell';

const url = vi.hoisted(() => ({ search: '', path: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => url.path, useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(url.search) }));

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

const NAV_NAME = 'Thanh điều hướng';
const shell = () => document.querySelector('[data-app-shell]') as HTMLElement;
const aside = () => document.getElementById('sidebar-desktop') as HTMLElement;
/** Topbar là `<header>` duy nhất trong shell (children test chỉ là text). */
const topbar = () => shell().querySelector('header') as HTMLElement;
/** Nút đóng — chỉ tồn tại khi sidebar mở, luôn nằm trong aside (CR-030). */
const navCloseBtn = () => within(aside()).getByRole('button', { name: NAV_NAME });
/** Nút mở — chỉ tồn tại khi sidebar đóng, luôn nằm trong topbar. */
const navOpenBtn = () => within(topbar()).getByRole('button', { name: NAV_NAME });
/** Bất biến "một nút": luôn có đúng một nút đóng/mở trong toàn bộ DOM. */
const navBtnCount = () => screen.getAllByRole('button', { name: NAV_NAME }).length;
const mobileMenu = () => screen.getByRole('button', { name: 'Mở điều hướng' });

/** Render và chờ khu đồng bộ trên topbar settle (tránh act-warning do fetch còn treo). */
async function renderShell() {
  const view = render(<AppShell>nội dung</AppShell>);
  await screen.findByText('Đã đồng bộ');
  return view;
}

describe('AppShell: nút đóng/mở sidebar (CR-030 — nút trong sidebar)', () => {
  it('mặc định mở: đúng một nút, nằm trong aside cùng hàng logo; topbar không có nút; aria đúng', async () => {
    await renderShell();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(aside().classList.contains('invisible')).toBe(false);
    // aside phải là con trực tiếp để CSS in `[data-app-shell] > aside` còn hiệu lực.
    expect(shell().querySelector(':scope > aside#sidebar-desktop')).toBe(aside());

    expect(navBtnCount()).toBe(1);
    expect(within(topbar()).queryByRole('button', { name: NAV_NAME })).toBeNull();

    const closeBtn = navCloseBtn();
    // Cùng hàng logo đầu sidebar (nút cuối hàng, ml-auto).
    expect(closeBtn.parentElement?.textContent).toContain('AI Solutions Hub');
    expect(closeBtn.classList.contains('ml-auto')).toBe(true);
    expect(closeBtn.classList.contains('shrink-0')).toBe(true);
    expect(closeBtn.getAttribute('aria-expanded')).toBe('true');
    expect(closeBtn.getAttribute('aria-controls')).toBe('sidebar-desktop');
    expect(closeBtn.getAttribute('title')).toBe('Ẩn thanh điều hướng');
  });

  it('bấm đóng trong sidebar: inert + data-sidebar=closed; bấm mở ở topbar: khôi phục như cũ', async () => {
    await renderShell();
    // Cơ chế cột về 0 (F-02): mở thì không có inline --shell-nav, grid-cols dùng biến CSS.
    expect(shell().classList.contains('lg:grid-cols-[var(--shell-nav)_minmax(0,1fr)]')).toBe(true);
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('');
    expect(aside().classList.contains('border-r')).toBe(true);

    fireEvent.click(navCloseBtn());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    expect(aside().hasAttribute('inert')).toBe(true);
    expect(aside().classList.contains('invisible')).toBe(true);
    // Inline style thắng media query ≥1440: cột sidebar = 0px thật; bỏ viền 1px khi đóng.
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('0px');
    expect(aside().classList.contains('border-r-0')).toBe(true);

    // Đúng một nút: nút đóng biến mất khỏi aside, nút mở xuất hiện ở topbar.
    expect(navBtnCount()).toBe(1);
    expect(within(aside()).queryByRole('button', { name: NAV_NAME })).toBeNull();
    const openBtn = navOpenBtn();
    expect(openBtn.getAttribute('aria-expanded')).toBe('false');
    expect(openBtn.getAttribute('aria-controls')).toBe('sidebar-desktop');
    expect(openBtn.getAttribute('title')).toBe('Hiện thanh điều hướng');

    fireEvent.click(openBtn);
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(aside().classList.contains('invisible')).toBe(false);
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('');
    expect(aside().classList.contains('border-r-0')).toBe(false);
    expect(aside().classList.contains('border-r')).toBe(true);
    expect(navBtnCount()).toBe(1);
    expect(navCloseBtn().getAttribute('title')).toBe('Ẩn thanh điều hướng');
    expect(within(topbar()).queryByRole('button', { name: NAV_NAME })).toBeNull();
  });

  it('đóng khi focus ở link trong aside → focus chuyển về nút mở topbar, không rơi về body', async () => {
    await renderShell();
    const link = within(aside()).getByRole('link', { name: 'Thư viện giải pháp' });
    link.focus();
    expect(document.activeElement).toBe(link);

    fireEvent.click(navCloseBtn());
    expect(document.activeElement).toBe(navOpenBtn());
    expect(document.activeElement).not.toBe(document.body);
    expect(aside().hasAttribute('inert')).toBe(true);
  });

  it('đóng khi focus ở chính nút đóng → focus chuyển về nút mở topbar', async () => {
    await renderShell();
    navCloseBtn().focus();
    expect(document.activeElement).toBe(navCloseBtn());

    fireEvent.click(navCloseBtn());
    expect(document.activeElement).toBe(navOpenBtn());
    expect(aside().hasAttribute('inert')).toBe(true);
  });

  it('mở từ topbar (focus nút mở) → focus chuyển sang nút đóng trong sidebar', async () => {
    await renderShell();
    fireEvent.click(navCloseBtn()); // đóng khi focus chưa ở nút → không dồn focus (không cướp)
    expect(shell().getAttribute('data-sidebar')).toBe('closed');

    const openBtn = navOpenBtn();
    openBtn.focus();
    fireEvent.click(openBtn);
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(document.activeElement).toBe(navCloseBtn());
  });

  it('đóng khi focus ngoài aside (main) → không cướp focus', async () => {
    await renderShell();
    const main = document.getElementById('main') as HTMLElement;
    main.focus();
    expect(document.activeElement).toBe(main);

    fireEvent.click(navCloseBtn());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    expect(document.activeElement).toBe(main);
  });

  it('đổi route khi đang đóng → vẫn đóng, nút mở vẫn ở topbar', async () => {
    const { rerender } = await renderShell();
    fireEvent.click(navCloseBtn());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');

    url.path = '/news';
    rerender(<AppShell>nội dung</AppShell>);
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    expect(navBtnCount()).toBe(1);
    expect(navOpenBtn().getAttribute('aria-expanded')).toBe('false');
    expect(aside().hasAttribute('inert')).toBe(true);
  });

  it('không lưu trạng thái: unmount rồi render lại thì mở, storage/cookie/URL không đổi', async () => {
    const { unmount } = await renderShell();
    const localKeys = Object.keys(window.localStorage);
    const sessionKeys = Object.keys(window.sessionStorage);
    const cookie = document.cookie;
    const href = window.location.href;

    fireEvent.click(navCloseBtn());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    // Bật/tắt không ghi vào URL (không pushState, không đổi hash/search).
    expect(window.location.href).toBe(href);
    expect(url.path).toBe('/');
    expect(url.search).toBe('');
    unmount();

    await renderShell();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(navBtnCount()).toBe(1);
    expect(navCloseBtn().getAttribute('aria-expanded')).toBe('true');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(Object.keys(window.localStorage)).toEqual(localKeys);
    expect(Object.keys(window.sessionStorage)).toEqual(sessionKeys);
    expect(document.cookie).toBe(cookie);
    expect(window.location.href).toBe(href);
  });

  it('mobile giữ nguyên drawer: dialog không có nút mới, drawer hoạt động, không đổi trạng thái desktop', async () => {
    await renderShell();
    const menu = mobileMenu();
    expect(menu.classList.contains('lg:hidden')).toBe(true);
    expect(menu.getAttribute('aria-controls')).toBe('sidebar');

    // Bấm nút đóng trong sidebar không mở dialog drawer.
    fireEvent.click(navCloseBtn());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(shell().getAttribute('data-sidebar')).toBe('closed');

    // Nút mở ở topbar (khi đóng) giữ class breakpoint chỉ ≥1024px.
    const openBtn = navOpenBtn();
    expect(openBtn.classList.contains('max-lg:hidden')).toBe(true);
    expect(openBtn.classList.contains('lg:inline-flex')).toBe(true);
    fireEvent.click(openBtn); // mở lại cho bằng trạng thái đầu
    expect(shell().getAttribute('data-sidebar')).toBe('open');

    // Mở drawer mobile không đổi trạng thái desktop; trong dialog không có nút "Thanh điều hướng".
    fireEvent.click(menu);
    const dialog = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(within(dialog).queryByRole('button', { name: NAV_NAME })).toBeNull();
    expect(navBtnCount()).toBe(1);
    expect(navCloseBtn().getAttribute('aria-expanded')).toBe('true');

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
  });

  it('phần tử chuyển động có class transition ≤200ms và tôn trọng motion-reduce', async () => {
    await renderShell();
    expect(shell().classList.contains('transition-[grid-template-columns]')).toBe(true);
    expect(shell().classList.contains('duration-200')).toBe(true);
    expect(shell().classList.contains('motion-reduce:transition-none')).toBe(true);
    // Mở rộng/đóng lưới ≤200ms; visibility mở flip ngay (focus nút đóng phải ăn liền — Chrome giữ
    // `hidden` suốt transition visibility), chỉ đóng mới trễ 200ms cho nội dung không biến mất sớm.
    expect(aside().classList.contains('transition-[visibility]')).toBe(false);
    fireEvent.click(navCloseBtn());
    expect(aside().classList.contains('invisible')).toBe(true);
    expect(aside().classList.contains('transition-[visibility]')).toBe(true);
    expect(aside().classList.contains('delay-200')).toBe(true);
    // Wrapper cuộn có chiều rộng cố định: cột co về 0 thì nav không xuống dòng.
    const scroller = aside().querySelector('div') as HTMLElement;
    expect(scroller.classList.contains('w-[232px]')).toBe(true);
    expect(scroller.classList.contains('min-[1440px]:w-[244px]')).toBe(true);
  });
});
