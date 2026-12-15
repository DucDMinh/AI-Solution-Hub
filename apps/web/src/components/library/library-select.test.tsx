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
  it('lựa chọn có màu thẻ hiện chấm ẩn khỏi tên, lựa chọn không màu không có chấm', () => {
    render(
      <LibrarySelect
        label="Lọc theo Thẻ"
        displayValue="Thẻ"
        options={[{ value: 'camera', label: 'Camera', color: '#3b82f6' }, { value: 'pos', label: 'POS' }]}
        selected={[]}
        onSelect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo Thẻ' }));
    const colored = screen.getByRole('option', { name: 'Camera' });
    expect(colored.querySelector<HTMLElement>('[aria-hidden="true"]')?.style.backgroundColor).toBe('rgb(59, 130, 246)');
    expect(screen.getByRole('option', { name: 'POS' }).querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('dùng menu trên trang, giữ focus ở nút và chọn bằng bàn phím', () => {
    const { trigger, onSelect } = renderSelect();
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('listbox');
    expect(trigger.getAttribute('aria-controls')).toBe(list.id);
    expect(list.classList.contains('bg-surface')).toBe(true);
    // Vùng cuộn không được nằm trong thứ tự Tab, nếu không focus rơi về body khi list đóng.
    expect(list.getAttribute('tabindex')).toBe('-1');
    // Nhấn vào vùng cuộn/thanh cuộn không được kéo focus khỏi nút.
    expect(fireEvent.mouseDown(list)).toBe(false);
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

  it('hiện số bài riêng với nhãn: kể cả 0, không đổi tên lựa chọn, typeahead vẫn theo nhãn', () => {
    render(
      <LibrarySelect
        label="Lọc theo Lĩnh vực"
        displayValue={options[0].label}
        options={[options[0], { ...options[1], count: 12 }, { ...options[2], count: 0 }]}
        selected={['']}
        onSelect={vi.fn()}
      />,
    );
    const trigger = screen.getByRole('combobox');
    fireEvent.keyDown(trigger, { key: 'd' });
    const countOf = (name: string) => {
      const id = screen.getByRole('option', { name }).getAttribute('aria-describedby');
      return id ? document.getElementById(id)?.textContent : null;
    };
    expect(trigger.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Du lịch' }).id);
    expect(countOf('Du lịch')).toBe('12');
    expect(countOf('Di sản')).toBe('0');
    expect(countOf('Lĩnh vực: tất cả')).toBeNull();
    expect(screen.getByRole('option', { name: 'Lĩnh vực: tất cả' }).textContent).toBe('Lĩnh vực: tất cả');
    expect(trigger.textContent).toBe('Lĩnh vực: tất cả');
  });

  it.each([
    { viewport: 900, top: 636, direction: 'bottom-full', limit: '288px' },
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

  it('inline trong dialog: đưa cả listbox vào vùng nhìn trước, rồi mới cuộn tới option đang active', () => {
    const scrolled: Element[] = [];
    const scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this); });
    // jsdom không có scrollIntoView; gán tạm để ghi lại phần tử được cuộn.
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      render(
        <LibrarySelect label="Nhóm" displayValue="Từ Sheet" options={options} selected={['heritage']} onSelect={vi.fn()} inline />,
      );
      fireEvent.click(screen.getByRole('combobox', { name: 'Nhóm' }));
      const list = screen.getByRole('listbox', { name: 'Nhóm' });
      const activeOption = screen.getByRole('option', { name: 'Di sản' });
      expect(scrolled).toHaveLength(2);
      expect(scrolled[0]).toBe(list);
      expect(scrolled[1]).toBe(activeOption);
      expect(scrollIntoView).toHaveBeenNthCalledWith(1, { block: 'nearest' });
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });
});
