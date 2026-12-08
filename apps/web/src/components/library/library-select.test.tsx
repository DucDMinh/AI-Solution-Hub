import * as React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibrarySelect } from './library-select';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const options = [
  { value: '', label: 'Lĩnh vực: tất cả' },
  { value: 'tourism', label: 'Du lịch' },
  { value: 'heritage', label: 'Di sản' },
];

function renderSelect(multiple = false) {
  const onSelect = vi.fn();
  render(
    <>
      <LibrarySelect
        label="Lọc theo Lĩnh vực"
        displayValue={multiple ? options[0].label : options[1].label}
        options={options}
        selected={multiple ? ['tourism', 'heritage'] : ['tourism']}
        onSelect={onSelect}
        multiple={multiple}
      />
      <button type="button">Sau bộ lọc</button>
    </>,
  );
  return { trigger: screen.getByRole('combobox', { name: 'Lọc theo Lĩnh vực' }), onSelect };
}

describe('LibrarySelect', () => {
  it('dùng menu trên trang, giữ focus ở nút và chọn bằng bàn phím', () => {
    const { trigger, onSelect } = renderSelect();
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('listbox');
    expect(trigger.getAttribute('aria-controls')).toBe(list.id);
    expect(list.classList.contains('bg-surface')).toBe(true);
    expect(trigger.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Du lịch', selected: true }).id);

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Di sản' }).id);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('heritage');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('hiện các lựa chọn đã áp dụng, đóng bằng Escape, blur hoặc nhấn ra ngoài', () => {
    const { trigger, onSelect } = renderSelect(true);
    const outside = screen.getByRole('button', { name: 'Sau bộ lọc' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true');
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(2);

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.pointerDown(outside);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(trigger);
    act(() => outside.focus());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each([
    { viewport: 900, top: 636, direction: 'bottom-full', limit: '256px' },
    { viewport: 400, top: 176, direction: 'top-full', limit: '176px' },
  ])('giữ menu trong viewport $viewport px với giới hạn $limit', ({ viewport, top, direction, limit }) => {
    vi.stubGlobal('innerHeight', viewport);
    const { trigger } = renderSelect();
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 120, 44));
    fireEvent.click(trigger);
    const popup = screen.getByRole('listbox');
    expect(popup.classList.contains(direction)).toBe(true);
    expect(popup.style.maxHeight).toBe(limit);
  });
});
