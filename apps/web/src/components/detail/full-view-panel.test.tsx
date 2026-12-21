import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { DirectFullView, SlotFullView } from './full-view-panel';
import { FullViewProvider } from './full-view-context';

const routerMock = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  usePathname: () => '/solutions/s1',
  useSearchParams: () => new URLSearchParams(),
}));

// Nền Thư viện được kiểm riêng trong library-screen.test; ở đây chỉ cần một khối để chứng minh nó có mặt.
vi.mock('@/components/library/library-screen', () => ({
  LibraryScreen: () => <p>nền thư viện</p>,
}));

beforeAll(() => {
  // jsdom không có showModal/close: lightbox và hộp sửa thẻ dùng <dialog> nên cần bản thay thế.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); },
    writable: true,
    configurable: true,
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    value: function (this: HTMLDialogElement) { this.removeAttribute('open'); },
    writable: true,
    configurable: true,
  });
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function stubDetail(response: () => Response) {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path.includes('/api/tags')) return json({ data: [] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    return response();
  }));
}

function renderSlot(query = '') {
  return render(
    <PicksProvider>
      <FullViewProvider>
        <SlotFullView id="s1" query={query} />
      </FullViewProvider>
    </PicksProvider>,
  );
}

function renderDirect(query = '?sort=oldest') {
  return render(
    <PicksProvider>
      <FullViewProvider>
        <DirectFullView id="s1" query={query} />
      </FullViewProvider>
    </PicksProvider>,
  );
}

const solution = mockSolutions[0];

beforeEach(() => {
  stubDetail(() => json({ data: solution, previousId: 's0', nextId: 's2' }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('bảng xem đầy đủ: một dialog và đóng theo nơi bắt đầu (D1, Q7)', () => {
  it('mở từ trong app (A): đóng bằng X quay lại màn trước, không replace', async () => {
    renderSlot();
    await screen.findByRole('heading', { name: solution.title });
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(routerMock.back).toHaveBeenCalledTimes(1);
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it('mở thẳng (B): đóng bằng X replace về Thư viện đúng query, không back', async () => {
    renderDirect('?sort=oldest');
    expect(await screen.findByText('nền thư viện')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Đóng' }));
    expect(routerMock.replace).toHaveBeenCalledWith('/solutions?sort=oldest');
    expect(routerMock.back).not.toHaveBeenCalled();
  });

  it('B rồi slot @full cùng mount: chỉ còn một role="dialog" trong DOM', async () => {
    render(
      <PicksProvider>
        <FullViewProvider>
          <DirectFullView id="s1" query="" />
          <SlotFullView id="s2" query="" />
        </FullViewProvider>
      </PicksProvider>,
    );
    await screen.findAllByRole('dialog');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('nền mờ đóng bảng theo chế độ mở', async () => {
    renderSlot();
    fireEvent.click(await screen.findByTestId('full-view-backdrop'));
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it('Esc đóng bảng khi không có hộp con đang mở', async () => {
    renderSlot();
    await screen.findByRole('dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it('Esc không đóng bảng khi lightbox hoặc hộp sửa thẻ (dialog con) đang mở', async () => {
    renderSlot();
    await screen.findByRole('dialog');
    const child = document.createElement('dialog');
    child.setAttribute('open', '');
    document.body.appendChild(child);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(routerMock.back).not.toHaveBeenCalled();
  });

  it('đánh giá chưa lưu: hủy xác nhận thì không đóng bằng X', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    renderSlot();
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'nháp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(routerMock.back).not.toHaveBeenCalled();
  });

  it('404 hiện thông báo trong bảng; "Về Thư viện" đóng theo chế độ', async () => {
    stubDetail(() => json({ error: 'not found' }, 404));
    renderDirect('');
    fireEvent.click(await screen.findByRole('button', { name: 'Về Thư viện' }));
    expect(routerMock.replace).toHaveBeenCalledWith('/solutions');
    expect(screen.getByText('Không tìm thấy giải pháp')).toBeTruthy();
  });

  it('bảng chặn cuộn nền khi mở và trả lại khi đóng', async () => {
    const { unmount } = renderSlot();
    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'));
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('bài trước/sau (B): hai bảng mount lệch nhau nhưng đóng xong thì trả lại cuộn nền', async () => {
    const tree = (direct: boolean, slot: boolean) => (
      <PicksProvider>
        <FullViewProvider>
          {direct ? <DirectFullView id="s1" query="" /> : null}
          {slot ? <SlotFullView id="s2" query="" /> : null}
        </FullViewProvider>
      </PicksProvider>
    );
    const { rerender, unmount } = render(tree(true, false));
    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'));
    rerender(tree(true, true));
    rerender(tree(false, true));
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('bảng xem đầy đủ: trượt chỉ khi mở từ trong app (CR-074)', () => {
  // Module giữ thời điểm bảng vừa đóng: chỉ đổi giờ Date, còn timer thật để waitFor chạy bình thường.
  let base = 0;
  beforeEach(() => {
    base = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(base + 1000);
  });
  afterEach(() => {
    // Đưa giờ về mốc thật trước khi unmount, để thời điểm đóng không nằm trong tương lai của các test sau.
    vi.setSystemTime(base);
    cleanup();
    vi.useRealTimers();
  });

  it('mở từ trong app: section và nền mờ có hiệu ứng, section có motion-reduce:animate-none', async () => {
    renderSlot();
    const dialog = await screen.findByRole('dialog');
    expect(dialog.className).toContain('animate-panel-in');
    expect(dialog.className).toContain('motion-reduce:animate-none');
    expect(screen.getByTestId('full-view-backdrop').className).toContain('animate-scrim-in');
  });

  it('mở thẳng hoặc tải lại /solutions/[id]: không trượt', async () => {
    renderDirect('');
    await screen.findByRole('dialog');
    expect(screen.getByRole('dialog').className).not.toContain('animate-panel-in');
    expect(screen.getByTestId('full-view-backdrop').className).not.toContain('animate-scrim-in');
  });

  it('bài trước/sau: bảng cũ còn sống khi bảng mới render thì bảng mới không trượt lại', async () => {
    const tree = (slot: boolean) => (
      <PicksProvider>
        <FullViewProvider>
          <DirectFullView id="s1" query="" />
          {slot ? <SlotFullView id="s2" query="" /> : null}
        </FullViewProvider>
      </PicksProvider>
    );
    const { rerender } = render(tree(false));
    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'));
    rerender(tree(true));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    expect(screen.getByRole('dialog').className).not.toContain('animate-panel-in');
  });

  it('mở lại ngay sau khi bảng vừa đóng (chưa quá 300 ms) không trượt; sau đó mới trượt', async () => {
    const first = renderSlot();
    await screen.findByRole('dialog');
    first.unmount();
    renderSlot();
    await screen.findByRole('dialog');
    expect(screen.getByRole('dialog').className).not.toContain('animate-panel-in');
    cleanup();

    vi.setSystemTime(base + 2000);
    renderSlot();
    expect((await screen.findByRole('dialog')).className).toContain('animate-panel-in');
  });
});
