import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockSolutions } from '@/lib/solutions-fixture';
import { EvaluationDialog } from './evaluation-dialog';

// jsdom không triển khai HTMLDialogElement.showModal() / close() (giống ui/dialog.test.tsx).
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
    writable: true,
    configurable: true,
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const solution = { ...mockSolutions[0], feasibility: 'pending' as const, internalNote: undefined };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup(respond: () => Response) {
  const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(async () => respond());
  vi.stubGlobal('fetch', fetchMock);
  const onSaved = vi.fn();
  render(<EvaluationDialog solution={solution} onSaved={onSaved} />);
  return { fetchMock, onSaved };
}

// <dialog> đóng vẫn nằm trong DOM (ẩn) nên queryByRole không thấy; truy cập trực tiếp để đọc `.open`.
const dialog = () => document.querySelector('dialog') as HTMLDialogElement;
const trigger = () => screen.getByRole('button', { name: `Đánh giá: ${solution.title}` });
const open = () => fireEvent.click(trigger());
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const typeNote = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

describe('EvaluationDialog', () => {
  it('nút Đánh giá mở dialog tại chỗ; Huỷ và Esc đóng lại', () => {
    setup(() => json({ data: solution }));
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    expect(dialog().open).toBe(true);
    const title = screen.getByRole('heading', { name: `Đánh giá: ${solution.title}` });
    expect(title.getAttribute('id')).toBe(dialog().getAttribute('aria-labelledby'));
    expect(document.activeElement).toBe(title);

    // Real browser: Esc bắn `cancel` trên <dialog>; dialog đóng qua state.
    fireEvent.keyDown(dialog(), { key: 'Escape' });
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(dialog().open).toBe(false);

    open();
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(dialog().open).toBe(false);
  });

  it('mở bằng bàn phím: Tab tới nút Đánh giá rồi Enter', async () => {
    setup(() => json({ data: solution }));
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(trigger());
    await user.keyboard('{Enter}');
    expect(dialog().open).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: `Đánh giá: ${solution.title}` }));
  });

  it('Esc/Huỷ đóng: focus trả về nút Đánh giá và bỏ bản nháp', () => {
    setup(() => json({ data: solution }));
    open();
    typeNote('nháp đang soạn');
    fireEvent.keyDown(dialog(), { key: 'Escape' });
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(trigger());

    open();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByRole('radio', { name: 'Cần xem xét' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(document.activeElement).toBe(trigger());
  });

  it('prefill trạng thái + ghi chú hiện tại; lưu giá trị cũ không cần bước xác nhận', async () => {
    const existing = { ...mockSolutions[0], feasibility: 'not_feasible' as const, internalNote: 'Chi phí còn cao' };
    const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(
      async () => json({ data: existing }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onSaved = vi.fn();
    render(<EvaluationDialog solution={existing} onSaved={onSaved} />);

    fireEvent.click(screen.getByRole('button', { name: `Đánh giá: ${existing.title}` }));
    expect((screen.getByRole('radio', { name: 'Không khả thi' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Chi phí còn cao');

    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(existing));
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe(`/api/solutions/${existing.id}/evaluation`);
    expect(JSON.parse(String(init?.body))).toEqual({ feasibility: 'not_feasible', internal_note: 'Chi phí còn cao' });
  });

  it('not_feasible thiếu ghi chú → chặn, hiện lỗi, không gọi API', () => {
    const { fetchMock } = setup(() => json({ data: solution }));
    open();
    choose('Không khả thi');
    typeNote('   ');
    save();
    expect(screen.getByRole('alert').textContent).toContain('phải ghi lý do');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dialog().open).toBe(true);
  });

  it('không autosave; bấm Lưu gửi đúng PATCH + payload, gọi onSaved rồi đóng', async () => {
    const saved = { ...solution, feasibility: 'not_feasible' as const, internalNote: 'Chi phí cao' };
    const { fetchMock, onSaved } = setup(() => json({ data: saved }));
    open();
    choose('Không khả thi');
    typeNote('Chi phí cao');
    expect(fetchMock).not.toHaveBeenCalled();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe(`/api/solutions/${solution.id}/evaluation`);
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ feasibility: 'not_feasible', internal_note: 'Chi phí cao' });
    await waitFor(() => expect(dialog().open).toBe(false));
    expect(document.activeElement).toBe(trigger());
  });

  it('lỗi API: hiện message, giữ nguyên dữ liệu đang nhập, dialog vẫn mở, không hỏi xác nhận', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    setup(() => json({ error: { code: 'VALIDATION_ERROR', message: 'Thiếu ghi chú.' } }, 400));
    open();
    choose('Khả thi');
    typeNote('ổn');
    save();
    expect((await screen.findByRole('alert')).textContent).toBe('Thiếu ghi chú.');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('ổn');
    expect(dialog().open).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('đang lưu: chặn mọi đường đóng (Huỷ disabled + Esc); PATCH lỗi sau đó giữ nguyên dữ liệu', async () => {
    let rejectPatch!: (error: unknown) => void;
    const pending = new Promise<Response>((_, reject) => {
      rejectPatch = reject;
    });
    const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(async (_path, init) =>
      init?.method === 'PATCH' ? pending : json({ data: solution }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onSaved = vi.fn();
    render(<EvaluationDialog solution={solution} onSaved={onSaved} />);
    open();
    choose('Khả thi');
    typeNote('đang lưu dở');
    save(); // PATCH treo → saving = true, dialog phải khóa mọi đường đóng

    const cancel = screen.getByRole('button', { name: 'Huỷ' }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
    fireEvent.click(cancel);
    expect(dialog().open).toBe(true);

    fireEvent.keyDown(dialog(), { key: 'Escape' });
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(dialog().open).toBe(true);

    rejectPatch(new Error('mất mạng'));
    expect((await screen.findByRole('alert')).textContent).toContain('Không lưu được đánh giá');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('đang lưu dở');
    expect((screen.getByRole('radio', { name: 'Khả thi' }) as HTMLInputElement).checked).toBe(true);
    expect(dialog().open).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('thẻ archived vẫn đánh giá được', async () => {
    const archived = { ...mockSolutions[3], feasibility: 'pending' as const, internalNote: undefined };
    expect(archived.status).toBe('archive');
    const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(
      async () => json({ data: { ...archived, feasibility: 'feasible' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onSaved = vi.fn();
    render(<EvaluationDialog solution={archived} onSaved={onSaved} />);

    fireEvent.click(screen.getByRole('button', { name: `Đánh giá: ${archived.title}` }));
    fireEvent.click(screen.getByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ feasibility: 'feasible', internal_note: '' });
  });
});
