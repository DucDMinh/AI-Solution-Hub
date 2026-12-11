import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSolutions } from '@/lib/solutions-fixture';
import { refreshResources } from '@/lib/use-resource';
import { PicksProvider, usePicks } from './picks-provider';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const first = { ...mockSolutions[0], isLiked: false };
const second = { ...mockSolutions[1], isLiked: false };

function LikeProbe() {
  const picks = usePicks();
  return (
    <>
      <span data-testid="liked">{picks.likedCount ?? 'chưa có'}</span>
      <button type="button" onClick={() => picks.toggleLike(first)}>Thích A</button>
      <button type="button" onClick={() => picks.toggleLike(second)}>Thích B</button>
    </>
  );
}

/** Mỗi PATCH và mỗi GET đếm Đã thích được giữ lại để test quyết định thứ tự trả về. */
function stubApi() {
  const saves = new Map<string, Deferred<Response>>();
  const gets: Deferred<Response>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      const save = deferred<Response>();
      saves.set(path.split('/')[3] ?? '', save);
      return save.promise;
    }
    if (path.startsWith('/api/solutions?liked=true')) {
      const get = deferred<Response>();
      gets.push(get);
      return get.promise;
    }
    if (path.includes('shortlisted=true')) return json({ data: [] });
    return json({ data: [], pagination: { total: 0 } });
  }));
  return { saves, gets };
}

const count = (total: number) => json({ data: [], pagination: { total } });
const ok = (solution: typeof first) => json({ data: { ...solution, isLiked: true } });
const liked = () => screen.getByTestId('liked').textContent;

async function mount(gets: Deferred<Response>[]) {
  render(<PicksProvider><LikeProbe /></PicksProvider>);
  await waitFor(() => expect(gets).toHaveLength(1));
  await act(async () => gets[0]?.resolve(count(5)));
  await screen.findByText('5');
}

async function answer(saves: Map<string, Deferred<Response>>, id: string, response: Response) {
  await waitFor(() => expect(saves.has(id)).toBe(true));
  await act(async () => saves.get(id)?.resolve(response));
}

describe('PicksProvider: số Đã thích đổi ngay khi lưu', () => {
  it('+1 ngay khi đang lưu, lưu xong giữ số mới trong lúc tải lại', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    await answer(saves, first.id, ok(first));
    expect(liked()).toBe('6');

    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(6)));
    expect(liked()).toBe('6');
  });

  it('lưu lỗi thì số về số cũ', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    await answer(saves, first.id, json({ error: { message: 'x' } }, 500));
    await waitFor(() => expect(liked()).toBe('5'));
  });

  it('chuỗi A: hai lần lưu liên tiếp, GET tải lại đã gồm lần B trước khi PATCH B về; số cuối đúng', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thích B' }));
    expect(liked()).toBe('7');

    await answer(saves, first.id, ok(first));
    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(7)));

    await answer(saves, second.id, ok(second));
    await waitFor(() => expect(gets).toHaveLength(3));
    await act(async () => gets[2]?.resolve(count(7)));
    await waitFor(() => expect(liked()).toBe('7'));
    expect(liked()).toBe('7');
  });

  it('chuỗi B: tải nền (refreshResources) khi PATCH còn treo rồi lưu xong; số cuối đúng', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    act(() => refreshResources());
    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(6)));

    await answer(saves, first.id, ok(first));
    await waitFor(() => expect(gets).toHaveLength(3));
    await act(async () => gets[2]?.resolve(count(6)));
    await waitFor(() => expect(liked()).toBe('6'));
    expect(liked()).toBe('6');
  });
});
