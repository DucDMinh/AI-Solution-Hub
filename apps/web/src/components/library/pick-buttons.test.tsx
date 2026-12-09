import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PickButtons } from './pick-buttons';
import { SolutionCard } from './solution-card';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPicks(node: React.ReactNode) {
  return render(
    <ToastProvider>
      <PicksProvider>{node}</PicksProvider>
    </ToastProvider>,
  );
}

// CR-017 — bỏ hoàn toàn So sánh: nút chỉ còn Shortlist + Portfolio.
describe('PickButtons sau CR-017', () => {
  it('chỉ hiện Shortlist; không có nút So sánh', async () => {
    renderPicks(<PickButtons id="s1" title="Giải pháp A" showLabel />);

    expect(await screen.findByRole('button', { name: 'Danh sách rút gọn: Giải pháp A' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'So sánh: Giải pháp A' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Hồ sơ giải pháp:/ })).toBeNull();
  });

  it('đủ điều kiện Portfolio thì thêm nút Portfolio, vẫn không có So sánh', async () => {
    renderPicks(<PickButtons id="s1" title="Giải pháp A" portfolioEligible showLabel />);

    expect(await screen.findByRole('button', { name: 'Danh sách rút gọn: Giải pháp A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hồ sơ giải pháp: Giải pháp A' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'So sánh: Giải pháp A' })).toBeNull();
  });

  it('thẻ Library không render nút So sánh', async () => {
    const solution: SolutionDTO = { ...mockSolutions[0] };
    renderPicks(
      <SolutionCard
        solution={solution}
        onSaved={() => undefined}
        view="grid"
        query={{ search: '', sort: 'newest', page: 1, pageSize: 10 }}
        domains={[]}
        tagLabels={[]}
        onToggleTag={() => undefined}
      />,
    );

    expect(await screen.findByRole('button', { name: `Danh sách rút gọn: ${solution.title}` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: `So sánh: ${solution.title}` })).toBeNull();
  });
});
