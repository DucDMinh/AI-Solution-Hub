import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { type CountSnapshot, useOptimisticCount } from './optimistic-count';

const count = (total: number, fetchedBefore: number): CountSnapshot => ({ total, fetchedBefore });

function setup(snapshot: CountSnapshot | undefined) {
  return renderHook(({ value }: { value: CountSnapshot | undefined }) => useOptimisticCount(value), {
    initialProps: { value: snapshot },
  });
}

describe('useOptimisticCount', () => {
  it('đổi ngay khi đang lưu, rồi lưu lỗi thì về số cũ', () => {
    const { result } = setup(count(5, 0));
    act(() => result.current.start(1));
    expect(result.current.displayed).toBe(6);
    act(() => result.current.cancel(1));
    expect(result.current.displayed).toBe(5);
  });

  it('lưu xong giữ số mới tới khi số server được tải sau lần lưu đó', () => {
    const { result, rerender } = setup(count(5, 0));
    act(() => result.current.start(1));
    act(() => result.current.settle(1, 1));
    expect(result.current.displayed).toBe(6);

    rerender({ value: count(5, 0) });
    expect(result.current.displayed).toBe(6);

    rerender({ value: count(6, 1) });
    expect(result.current.displayed).toBe(6);
  });

  it('chuỗi A: hai lần lưu liên tiếp, số tải giữa chừng đã gồm lần thứ hai; số cuối vẫn đúng', () => {
    const { result, rerender } = setup(count(5, 0));
    act(() => result.current.start(1));
    act(() => result.current.start(1));
    expect(result.current.displayed).toBe(7);
    act(() => result.current.settle(1, 1));
    rerender({ value: count(7, 1) });
    act(() => result.current.settle(1, 2));
    rerender({ value: count(7, 2) });
    expect(result.current.displayed).toBe(7);
  });

  it('chuỗi B: tải nền khi PATCH còn treo rồi lưu xong; số cuối đúng', () => {
    const { result, rerender } = setup(count(5, 0));
    act(() => result.current.start(1));
    rerender({ value: count(6, 0) });
    act(() => result.current.settle(1, 1));
    rerender({ value: count(6, 1) });
    expect(result.current.displayed).toBe(6);
  });

  it('chưa có số server thì không hiện số', () => {
    const { result } = setup(undefined);
    act(() => result.current.start(1));
    expect(result.current.displayed).toBeUndefined();
  });
});
