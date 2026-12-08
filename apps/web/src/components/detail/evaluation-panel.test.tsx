import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSolutions } from '@/lib/solutions-fixture';
import { EvaluationPanel } from './evaluation-panel';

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
  render(<EvaluationPanel solution={solution} onSaved={onSaved} />);
  return { fetchMock, onSaved };
}

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const typeNote = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));

describe('EvaluationPanel', () => {
  it('không autosave; not_feasible thiếu ghi chú thì không gửi', () => {
    const { fetchMock } = setup(() => json({ data: solution }));
    choose('Không khả thi');
    typeNote('   ');
    save();
    expect(screen.getByRole('alert').textContent).toContain('phải ghi lý do');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gửi feasibility + note cùng nhau, báo đã lưu', async () => {
    const saved = { ...solution, feasibility: 'not_feasible' as const, internalNote: 'Chi phí cao' };
    const { fetchMock, onSaved } = setup(() => json({ data: saved }));
    choose('Không khả thi');
    typeNote('Chi phí cao');
    expect(fetchMock).not.toHaveBeenCalled();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe(`/api/solutions/${solution.id}/evaluation`);
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ feasibility: 'not_feasible', internal_note: 'Chi phí cao' });
    expect(screen.getByRole('status').textContent).toBe('Đã lưu đánh giá.');
  });

  it('lỗi server: hiện message, giữ nội dung đang nhập', async () => {
    setup(() => json({ error: { code: 'VALIDATION_ERROR', message: 'Thiếu ghi chú.' } }, 400));
    choose('Khả thi');
    typeNote('ổn');
    save();
    expect((await screen.findByRole('alert')).textContent).toBe('Thiếu ghi chú.');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('ổn');
  });

  it('cảnh báo rời trang chỉ khi chưa lưu', () => {
    setup(() => json({ data: solution }));
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);
    typeNote('nháp');
    expect(unload()).toBe(true);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const link = document.body.appendChild(Object.assign(document.createElement('a'), { href: '/khac' }));
    expect(fireEvent.click(link)).toBe(false);
    expect(confirm).toHaveBeenCalled();
    link.remove();
  });
});
