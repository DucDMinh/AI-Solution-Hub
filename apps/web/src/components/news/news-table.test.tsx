import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { NewsRowDTO } from '@aih/contracts';
import { NewsTableRows } from './news-table';

afterEach(cleanup);

function row(extra: Partial<NewsRowDTO> = {}): NewsRowDTO {
  return {
    position: 1,
    updatedOn: '2026-12-09',
    provider: 'Acme',
    model: 'M1',
    kind: 'API',
    priceMain: '0.0011',
    priceSecondary: null,
    costEstimate: 'N/A',
    offer: '',
    note: 'Ghi chú',
    source: 'acme.com/pricing',
    ...extra,
  };
}

function renderGroup(group: 'image' | 'chat', rows: NewsRowDTO[]) {
  return render(
    <table>
      <NewsTableRows group={group} rows={rows} />
    </table>,
  );
}

function sourceCell(rowIndex: number, group: 'image' | 'chat' = 'image'): HTMLElement {
  const bodyRows = screen.getAllByRole('row').slice(1);
  const cells = within(bodyRows[rowIndex]).getAllByRole('cell');
  return cells[group === 'image' ? 8 : 9];
}

describe('NewsTableRows: cột Nguồn', () => {
  it('sourceUrl https: nhãn Nguồn là link mở tab mới, rel an toàn', () => {
    renderGroup('image', [row({ sourceUrl: 'https://acme.com/pricing' })]);
    const link = within(sourceCell(0)).getByRole('link', { name: /acme\.com\/pricing.*\(mở tab mới\)/ });
    expect(link.getAttribute('href')).toBe('https://acme.com/pricing');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('link Nguồn đạt vùng chạm 44px dưới lg (min-h-11, min-w-11), giữ gạch chân mặc định', () => {
    renderGroup('image', [row({ sourceUrl: 'https://acme.com/pricing' })]);
    const link = within(sourceCell(0)).getByRole('link');
    expect(link.className).toContain('max-lg:inline-flex');
    expect(link.className).toContain('max-lg:min-h-11');
    expect(link.className).toContain('max-lg:min-w-11');
    expect(link.className).toContain('max-lg:items-center');
    expect(link.className).toContain('underline');
  });

  it('nhóm Chat & Sub cũng là link khi sourceUrl an toàn', () => {
    renderGroup('chat', [row({ sourceUrl: 'https://acme.com/chat' })]);
    expect(within(sourceCell(0, 'chat')).getByRole('link', { name: /acme\.com\/pricing.*\(mở tab mới\)/ })).toBeTruthy();
  });

  it('source trống và sourceUrl không an toàn: hiện —, không hiện URL thô', () => {
    renderGroup('image', [row({ source: '', sourceUrl: 'javascript:alert(1)' })]);
    expect(sourceCell(0).textContent).toBe('—');
    expect(sourceCell(0).querySelector('a')).toBeNull();
    expect(sourceCell(0).textContent).not.toContain('javascript');
  });

  it('sourceUrl = null: Nguồn là chữ thường, không có link', () => {
    renderGroup('image', [row({ sourceUrl: null })]);
    expect(sourceCell(0).querySelector('a')).toBeNull();
    expect(sourceCell(0).textContent).toBe('acme.com/pricing');
  });

  it('sourceUrl không an toàn (javascript:, https:noi-bo): không có link', () => {
    renderGroup('image', [row({ sourceUrl: 'javascript:alert(1)' })]);
    expect(sourceCell(0).querySelector('a')).toBeNull();
    expect(sourceCell(0).textContent).toBe('acme.com/pricing');
  });

  it('https:noi-bo không thành link', () => {
    renderGroup('image', [row({ sourceUrl: 'https:noi-bo' })]);
    expect(sourceCell(0).querySelector('a')).toBeNull();
  });

  it('source trống và không có sourceUrl: hiện —', () => {
    renderGroup('image', [row({ source: '', sourceUrl: null })]);
    expect(sourceCell(0).textContent).toBe('—');
    expect(sourceCell(0).querySelector('a')).toBeNull();
  });

  it('source trống nhưng sourceUrl an toàn: nhãn là chính URL, không phải —', () => {
    renderGroup('image', [row({ source: '', sourceUrl: 'https://acme.com/pricing' })]);
    const link = within(sourceCell(0)).getByRole('link', { name: /https:\/\/acme\.com\/pricing.*\(mở tab mới\)/ });
    expect(link.getAttribute('href')).toBe('https://acme.com/pricing');
  });

  it('các cột khác không bị biến thành link', () => {
    renderGroup('image', [row({ provider: 'Acme', note: 'https://acme.com/note', sourceUrl: 'https://acme.com/pricing' })]);
    const bodyRow = screen.getAllByRole('row')[1];
    const links = within(bodyRow).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://acme.com/pricing');
  });
});
