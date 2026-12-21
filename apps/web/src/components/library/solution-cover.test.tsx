import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SolutionDTO } from '@aih/contracts';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PicksProvider } from '@/components/layout/picks-provider';
import { parseLibraryQuery } from '@/lib/library-query';
import { SolutionCard } from './solution-card';
import { SolutionRow } from './solution-row';

afterEach(cleanup);

const base = mockSolutions[0];
const sheet = 'https://sheet.example/anh.jpg';
const auto = 'https://source.example/og.jpg';
const query = parseLibraryQuery({});
const noop = () => {};

/** Cùng dữ liệu render qua thẻ lưới và hàng danh sách để kiểm chọn ảnh (CR-069). */
const surfaces: Array<[string, (solution: SolutionDTO) => React.JSX.Element]> = [
  ['thẻ lưới', (solution) => (
    <SolutionCard solution={solution} query={query} domains={[]} tagLabels={[]} onToggleTag={noop} onOpen={noop} />
  )],
  ['hàng danh sách', (solution) => (
    <SolutionRow solution={solution} query={query} domains={[]} tagLabels={[]} onToggleTag={noop} onOpen={noop} />
  )],
];

describe.each(surfaces)('bìa %s (CR-069)', (_name, view) => {
  it('Sheet thắng ảnh tự lấy; thiếu Sheet mới dùng ảnh tự lấy; cả hai thiếu thì placeholder', () => {
    const { rerender } = render(<PicksProvider>{view({ ...base, imageUrl: sheet, autoCoverUrl: auto })}</PicksProvider>);
    const image = () => screen.getByRole('img', { name: base.title });
    expect(image().getAttribute('src')).toBe(sheet);

    rerender(<PicksProvider>{view({ ...base, imageUrl: undefined, autoCoverUrl: auto })}</PicksProvider>);
    expect(image().getAttribute('src')).toBe(auto);

    rerender(<PicksProvider>{view({ ...base, imageUrl: 'javascript:alert(1)', autoCoverUrl: auto })}</PicksProvider>);
    expect(image().getAttribute('src')).toBe(auto);

    rerender(<PicksProvider>{view({ ...base, imageUrl: undefined, autoCoverUrl: undefined })}</PicksProvider>);
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${base.title}` })).toBeTruthy();
  });
});
