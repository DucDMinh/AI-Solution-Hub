import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { EvaluationPanel } from './evaluation-panel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const solution = { ...mockSolutions[0], feasibility: 'pending' as const, internalNote: undefined };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup(respond: () => Response, base: SolutionDTO = solution) {
  const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(async (_path, init) => {
    return init?.method === 'PATCH' ? respond() : json({ data: [], pagination: { total: 0 } });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PicksProvider><EvaluationPanel solution={base} /></PicksProvider>);
  const patches = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
  const bodies = () => patches().map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
  return { patches, bodies };
}

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const typeNote = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
const waitSaved = () => waitFor(() => expect(screen.getByRole('status').textContent).toBe('Đã lưu đánh giá.'));

describe('EvaluationPanel', () => {
  it('không autosave; not_feasible thiếu ghi chú thì không gửi', () => {
    const { patches } = setup(() => json({ data: solution }));
    choose('Không khả thi');
    typeNote('   ');
    save();
    expect(screen.getByRole('alert').textContent).toContain('phải ghi lý do');
    expect(patches()).toHaveLength(0);
  });

  it('gửi feasibility + note cùng nhau, báo đã lưu', async () => {
    const saved = { ...solution, feasibility: 'not_feasible' as const, internalNote: 'Chi phí cao' };
    const { patches, bodies } = setup(() => json({ data: saved }));
    choose('Không khả thi');
    typeNote('Chi phí cao');
    expect(patches()).toHaveLength(0);
    save();
    await waitSaved();
    const [path, init] = patches()[0]!;
    expect(path).toBe(`/api/solutions/${solution.id}/evaluation`);
    expect(init?.method).toBe('PATCH');
    expect(bodies()).toEqual([{ feasibility: 'not_feasible', internal_note: 'Chi phí cao', is_shortlisted: false }]);
  });

  it('chọn Khả thi gửi đúng 1 PATCH kèm is_shortlisted=true và is_read=true (CR-061)', async () => {
    const base = { ...solution, isShortlisted: false };
    const saved = { ...base, feasibility: 'feasible' as const, isShortlisted: true, isRead: true };
    const { patches, bodies } = setup(() => json({ data: saved }), base);
    choose('Khả thi');
    save();
    await waitSaved();
    expect(patches()).toHaveLength(1);
    expect(bodies()).toEqual([{ feasibility: 'feasible', is_shortlisted: true, is_read: true }]);
  });

  it.each([
    { choice: 'Cần xem xét', note: undefined, expected: { feasibility: 'pending', is_shortlisted: false } },
    {
      choice: 'Không khả thi',
      note: 'Chi phí cao',
      expected: { feasibility: 'not_feasible', internal_note: 'Chi phí cao', is_shortlisted: false },
    },
  ])('chọn $choice gửi is_shortlisted=false', async ({ choice, note, expected }) => {
    const base = { ...solution, feasibility: 'feasible' as const, isShortlisted: true };
    const { bodies } = setup(() => json({ data: base }), base);
    choose(choice);
    if (note) typeNote(note);
    save();
    await waitSaved();
    expect(bodies()).toEqual([expected]);
    expect(bodies()[0]).not.toHaveProperty('is_read');
  });

  it('chỉ sửa ghi chú của bài Khả thi chưa shortlist không gửi is_shortlisted', async () => {
    const base = { ...solution, feasibility: 'feasible' as const, isShortlisted: false, internalNote: 'cũ' };
    const { bodies } = setup(() => json({ data: { ...base, internalNote: 'mới' } }), base);
    typeNote('mới');
    save();
    await waitSaved();
    expect(bodies()).toEqual([{ internal_note: 'mới' }]);
    expect(bodies()[0]).not.toHaveProperty('is_shortlisted');
    expect(bodies()[0]).not.toHaveProperty('is_read');
  });

  it('chọn radio khác rồi chọn lại giá trị đã lưu: lần lưu sau chỉ gửi ghi chú', async () => {
    const base = { ...solution, feasibility: 'feasible' as const, isShortlisted: false, internalNote: 'cũ' };
    const { bodies } = setup(() => json({ data: { ...base, internalNote: 'mới' } }), base);
    choose('Cần xem xét');
    choose('Khả thi');
    typeNote('mới');
    save();
    await waitSaved();
    expect(bodies()).toEqual([{ internal_note: 'mới' }]);
    expect(bodies()[0]).not.toHaveProperty('is_shortlisted');
  });

  it('chọn radio chưa Lưu không gửi PATCH', () => {
    const { patches } = setup(() => json({ data: solution }), { ...solution, isShortlisted: false });
    choose('Khả thi');
    expect(patches()).toHaveLength(0);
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
