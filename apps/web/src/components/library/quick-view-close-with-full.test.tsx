import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FullViewProvider } from '@/components/detail/full-view-context';
import { PicksProvider } from '@/components/layout/picks-provider';
import { SlotFullView } from '@/components/detail/full-view-panel';
import { cardOf, findPanel, json, panelFor, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

// CR-079: đóng bảng Xem đầy đủ (X, Esc, nền mờ, Back) thì đóng luôn bảng Xem nhanh phía sau (R-55).
const ctl = vi.hoisted(() => ({ close: () => undefined as void }));
const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(url.search),
  useRouter: () => ({ back: () => ctl.close(), replace: () => ctl.close(), push: vi.fn() }),
  usePathname: () => '/solutions',
}));

afterEach(() => {
  url.search = '';
  resetState();
  document.body.style.overflow = '';
});

const ROWS = [row(1), row(2)];
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Màn + slot `@full` giả: bấm "Xem đầy đủ" mở bảng thật (không điều hướng), đóng bảng gọi `router.back/replace` giả. */
function Host({ variant }: { variant: 'home' | 'library' }) {
  const [fullId, setFullId] = React.useState<string | null>(null);
  ctl.close = () => setFullId(null);
  const onClickCapture = (event: React.MouseEvent) => {
    const link = (event.target as HTMLElement).closest('a');
    if (link?.textContent?.startsWith('Xem đầy đủ')) {
      event.preventDefault();
      const label = document.querySelector('aside[data-quick-view]')?.getAttribute('aria-label') ?? '';
      setFullId(`q-${/(\d+)$/.exec(label)?.[1] ?? '1'}`);
    }
  };
  return (
    <FullViewProvider>
      <div onClickCapture={onClickCapture}>{shell(variant)}</div>
      <button type="button" onClick={() => setFullId('q-2')}>mở thẳng bài 2</button>
      <button type="button" onClick={() => setFullId('q-2')}>bài sau</button>
      {fullId ? <PicksProvider><SlotFullView key={fullId} id={fullId} query="" /></PicksProvider> : null}
    </FullViewProvider>
  );
}

function setup(variant: 'home' | 'library', wide: boolean) {
  stubWide(wide);
  const list = stubApi(ROWS);
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    const detail = /^\/api\/solutions\/(q-\d+)(\?|$)/.exec(path);
    if (detail && !init?.method) {
      const found = ROWS.find((item) => item.id === detail[1]);
      return json({ data: found, previousId: null, nextId: null });
    }
    return list(path, init);
  }));
  setLocation(variant);
  return render(<Host variant={variant} />);
}

const fullDialog = () => screen.queryAllByRole('dialog').find((dialog) => !dialog.getAttribute('aria-label')?.startsWith('Xem nhanh')) ?? null;
const quickAny = () => document.querySelector('aside[data-quick-view]');

async function openFull(title: string) {
  const link = await titleLink(title);
  fireEvent.click(link);
  const panel = await findPanel(title);
  fireEvent.click(within(panel).getByRole('link', { name: /Xem đầy đủ/ }));
  await screen.findByRole('dialog', { name: 'Chi tiết giải pháp' });
  await screen.findAllByRole('tablist');
}

const closers: Array<[string, () => void]> = [
  ['nút X', () => fireEvent.click(within(fullDialog()!).getByRole('button', { name: 'Đóng' }))],
  ['phím Esc', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ['nền mờ', () => fireEvent.click(screen.getByTestId('full-view-backdrop'))],
  ['Back của trình duyệt (bảng bị gỡ ngoài tay panel)', () => ctl.close()],
];

describe.each([['dưới xl', false], ['từ xl', true]] as const)('Thư viện %s', (_label, wide) => {
  it.each(closers)('đóng Xem đầy đủ bằng %s thì Xem nhanh cũng đóng, không còn khoá cuộn', async (_name, close) => {
    setup('library', wide);
    await openFull('Bài 1');
    expect(quickAny()).not.toBeNull();
    close();
    await waitFor(() => expect(fullDialog()).toBeNull());
    expect(quickAny()).toBeNull();
    expect(screen.queryByTestId('quick-view-backdrop')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.querySelector('[inert]')).toBeNull();
    // Focus về thẻ đã mở, không rơi vào body.
    const card = await cardOf('Bài 1');
    await waitFor(() => expect(card.contains(document.activeElement)).toBe(true));
    await settle();
    expect(quickAny()).toBeNull();
  });

  it('bài trước/sau trong Xem đầy đủ không làm Xem nhanh đóng; đóng sau đó thì đóng cả hai', async () => {
    setup('library', wide);
    await openFull('Bài 1');
    fireEvent.click(screen.getAllByRole('button', { name: 'bài sau' })[0]);
    await settle();
    expect(fullDialog()).not.toBeNull();
    expect(quickAny()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(fullDialog()).toBeNull());
    expect(quickAny()).toBeNull();
  });

  it('Xem đầy đủ mở thẳng từ danh sách (không qua Xem nhanh): đóng không làm hiện Xem nhanh nào', async () => {
    setup('library', wide);
    await titleLink('Bài 1');
    fireEvent.click(screen.getByRole('button', { name: 'mở thẳng bài 2' }));
    await screen.findByRole('dialog', { name: 'Chi tiết giải pháp' });
    expect(quickAny()).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(fullDialog()).toBeNull());
    await settle();
    expect(quickAny()).toBeNull();
  });
});

it('Home từ xl: đóng Xem đầy đủ thì cả hai bảng đóng và Home không mở lại bài đầu (CR-071)', async () => {
  setup('home', true);
  await findPanel('Bài 1');
  fireEvent.click(await titleLink('Bài 1'));
  await openFull('Bài 1');
  fireEvent.keyDown(window, { key: 'Escape' });
  await waitFor(() => expect(fullDialog()).toBeNull());
  await settle();
  expect(panelFor('Bài 1')).toBeNull();
  expect(panelFor('Bài 2')).toBeNull();
  expect(quickAny()).toBeNull();
  // Người dùng chọn bài thì mở lại bình thường.
  fireEvent.click(await titleLink('Bài 2'));
  await findPanel('Bài 2');
});
