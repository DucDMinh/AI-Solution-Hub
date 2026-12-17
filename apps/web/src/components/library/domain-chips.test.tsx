import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { DomainChips } from './domain-chips';

afterEach(cleanup);

const all = { value: '', label: 'Tất cả' };
const travel = { value: 'tourism', label: 'Du lịch', count: 1 };
const chips = (options: (typeof all)[]) => <DomainChips options={options} selected={[]} onChange={() => {}} />;

describe('DomainChips: khôi phục focus khi chip hết bài', () => {
  it('chip đang focus bị gỡ thì focus sang "Tất cả"', () => {
    const view = render(chips([all, travel]));
    screen.getByRole('button', { name: 'Du lịch' }).focus();
    view.rerender(chips([all]));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tất cả' }));
  });

  it('đã rời chip (bấm ra nền) thì gỡ chip không kéo focus về nhóm', async () => {
    const view = render(chips([all, travel]));
    const chip = screen.getByRole('button', { name: 'Du lịch' });
    chip.focus();
    await act(async () => { chip.blur(); });
    view.rerender(chips([all]));
    expect(document.activeElement).toBe(document.body);
  });
});
