import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { mockSolutions } from './solutions-fixture';
import { useSolutionEdits } from './use-solution-edits';

const patch = vi.hoisted(() => vi.fn());
vi.mock('./api-client', () => ({ api: { patch } }));

describe('useSolutionEdits.withEdits với trang cache cũ', () => {
  it('trang tải trước khi lưu vẫn bị đè bởi giá trị đã lưu mới hơn, dữ liệu tải sau lần lưu thì giữ nguyên', async () => {
    const unread = { ...mockSolutions[0], isRead: false };
    patch.mockResolvedValue({ ...unread, isRead: true });
    const { result } = renderHook(() => useSolutionEdits());

    // Trang cache được tải khi order còn 0; lần lưu sau đó có order lớn hơn.
    const cachedPageFetchedBefore = result.current.order.current;
    await act(async () => {
      await result.current.saveEvaluation(unread.id, { is_read: true });
    });

    expect(result.current.withEdits(unread, cachedPageFetchedBefore).isRead).toBe(true);
    expect(result.current.withEdits(unread, result.current.order.current).isRead).toBe(false);
  });
});

const unread = { ...mockSolutions[0], isRead: false, isShortlisted: false, isLiked: false, feasibility: 'pending' as const };
const shortlisted = { ...unread, isShortlisted: true, feasibility: 'feasible' as const, isRead: true };

describe('useSolutionEdits: Shortlist cũng đánh dấu Đã đọc (CR-061)', () => {
  beforeEach(() => {
    patch.mockReset();
  });

  it('bật Shortlist gửi đúng một PATCH có is_read; bỏ Shortlist chỉ gửi is_shortlisted và feasibility', async () => {
    patch.mockResolvedValueOnce({ ...shortlisted });
    const { result } = renderHook(() => useSolutionEdits());
    await act(async () => {
      await result.current.togglePick(unread, 'isShortlisted');
    });
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch.mock.calls[0]?.[1]).toEqual({ is_shortlisted: true, feasibility: 'feasible', is_read: true });

    patch.mockResolvedValueOnce({ ...unread });
    await act(async () => {
      await result.current.togglePick(shortlisted, 'isShortlisted');
    });
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch.mock.calls[1]?.[1]).toEqual({ is_shortlisted: false, feasibility: 'pending' });
    expect(patch.mock.calls[1]?.[1]).not.toHaveProperty('is_read');
  });

  it('withEdits hiện Đã đọc ngay khi Shortlist đang chờ, về giá trị cũ khi PATCH lỗi', async () => {
    let fail!: (error: Error) => void;
    patch.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    const { result } = renderHook(() => useSolutionEdits());

    act(() => {
      void result.current.togglePick(unread, 'isShortlisted').catch(() => undefined);
    });
    const pendingView = result.current.withEdits(unread, 0);
    expect(pendingView.isShortlisted).toBe(true);
    expect(pendingView.isRead).toBe(true);

    await act(async () => {
      fail(new Error('Lỗi lưu'));
    });
    const revertedView = result.current.withEdits(unread, 0);
    expect(revertedView.isShortlisted).toBe(false);
    expect(revertedView.isRead).toBe(false);
  });
});
