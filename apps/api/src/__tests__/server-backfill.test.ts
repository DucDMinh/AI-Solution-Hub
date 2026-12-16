import { beforeEach, describe, expect, it, vi } from 'vitest';

// server.ts gọi startServer() ngay khi import, nên phải mock toàn bộ bề mặt của nó (env, app, db, backfill).
const fake = vi.hoisted(() => ({
  backfill: (() => Promise.resolve()) as () => Promise<void>,
  app: null as unknown,
}));

vi.mock('../env.ts', () => ({ loadEnv: () => ({ PORT: 0 }) }));
vi.mock('@aih/db', () => ({ createDb: () => ({}) }));
vi.mock('../app.ts', () => ({ buildApp: async () => fake.app }));
vi.mock('../modules/tags/colors.ts', () => ({ backfillTagColors: () => fake.backfill() }));

function fakeApp() {
  return {
    listen: async () => undefined,
    log: { error: vi.fn() },
    solutionCache: { invalidate: vi.fn() },
  };
}

type FakeApp = ReturnType<typeof fakeApp>;

async function startWith(backfill: () => Promise<void>): Promise<FakeApp> {
  fake.backfill = backfill;
  fake.app = fakeApp();
  vi.resetModules();
  await import('../server.ts');
  return fake.app as FakeApp;
}

describe('backfill màu thẻ lúc khởi động vô hiệu cache khi kết thúc', () => {
  beforeEach(() => {
    fake.app = null;
  });

  it('backfill thành công: vô hiệu cache sau khi backfill xong', async () => {
    const app = await startWith(() => Promise.resolve());
    await vi.waitFor(() => expect(app.solutionCache.invalidate).toHaveBeenCalledTimes(1));
    expect(app.log.error).not.toHaveBeenCalled();
  });

  it('backfill lỗi: vẫn ghi log lỗi và vô hiệu cache', async () => {
    const app = await startWith(() => Promise.reject(new Error('lock timeout')));
    await vi.waitFor(() => expect(app.solutionCache.invalidate).toHaveBeenCalledTimes(1));
    expect(app.log.error).toHaveBeenCalledTimes(1);
  });

  it('chưa vô hiệu khi backfill còn chạy', async () => {
    let release: () => void = () => undefined;
    const app = await startWith(() => new Promise<void>((done) => { release = done; }));
    await new Promise((done) => setTimeout(done, 10));
    expect(app.solutionCache.invalidate).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(app.solutionCache.invalidate).toHaveBeenCalledTimes(1));
  });
});
