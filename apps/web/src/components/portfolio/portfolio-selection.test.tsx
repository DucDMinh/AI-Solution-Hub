import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PortfolioSelection } from './portfolio-selection';

afterEach(cleanup);

const make = (id: string, title: string, domain: string, scaleTier?: SolutionDTO['scaleTier']): SolutionDTO => ({
  ...mockSolutions[0]!,
  id,
  title,
  domain,
  scaleTier,
});

const eligible = [
  make('t1', 'Hướng dẫn ảo', 'tourism', 'small'),
  make('f1', 'Bếp thông minh', 'fnb', 'medium'),
  make('h1', 'Bảo tàng số', 'heritage', 'large'),
  make('t2', 'Lễ tân AI', 'tourism'),
];
const domains = [{ slug: 'tourism', displayLabel: 'Du lịch' }];

function Harness({ initial, items, onChange }: { initial: string[]; items: SolutionDTO[]; onChange: (ids: string[]) => void }) {
  const [ids, setIds] = React.useState(initial);
  return (
    <PortfolioSelection
      eligible={items}
      domains={domains}
      selectedIds={ids}
      onChange={(next) => {
        onChange(next);
        setIds(next);
      }}
    />
  );
}

function setup(initial: string[] = [], items: SolutionDTO[] = eligible) {
  const onChange = vi.fn<(ids: string[]) => void>();
  render(<Harness initial={initial} items={items} onChange={onChange} />);
  return onChange;
}

const checkbox = (title: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(title) });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const isPressed = (name: string) => button(name).getAttribute('aria-pressed') === 'true';
/** Mỗi dòng đọc ra "số.tên"; nút lên/xuống chỉ có icon nên không góp chữ. */
const orderedRows = () =>
  within(screen.getByRole('list', { name: 'Thứ tự in' }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent);

describe('PortfolioSelection preset', () => {
  it('hiện đủ 6 preset, mặc định Tùy chỉnh', () => {
    setup();
    const group = screen.getByRole('group', { name: 'Preset' });
    const controls = within(group).getAllByRole<HTMLButtonElement>('button');
    // Nút thường: Enter/Space kích hoạt theo mặc định trình duyệt, mũi tên không làm gì.
    expect(controls.every((control) => control.type === 'button')).toBe(true);
    expect(controls.map((control) => control.textContent)).toEqual([
      'Tất cả lĩnh vực',
      'Tourism & Hospitality',
      'F&B',
      'Museums / Heritage / Temples',
      'Theo quy mô',
      'Tùy chỉnh',
    ]);
    expect(isPressed('Tùy chỉnh')).toBe(true);
  });

  it.each([
    ['Tất cả lĩnh vực', ['t1', 'f1', 'h1', 't2']],
    ['Tourism & Hospitality', ['t1', 't2']],
    ['F&B', ['f1']],
    ['Museums / Heritage / Temples', ['h1']],
  ])('%s thay toàn bộ lựa chọn', (name, expected) => {
    const onChange = setup(name === 'F&B' ? ['h1'] : ['f1']);
    fireEvent.click(button(name));
    expect(onChange).toHaveBeenLastCalledWith(expected);
    expect(isPressed(name)).toBe(true);
  });

  it('Theo quy mô chỉ thay lựa chọn sau khi chọn quy mô', () => {
    const onChange = setup(['f1']);
    expect(screen.queryByRole('group', { name: 'Quy mô' })).toBeNull();
    fireEvent.click(button('Theo quy mô'));
    expect(onChange).not.toHaveBeenCalled();
    for (const [label, expected] of [['Nhỏ', ['t1']], ['Vừa', ['f1']], ['Lớn', ['h1']]] as const) {
      fireEvent.click(button(label));
      expect(onChange).toHaveBeenLastCalledWith(expected);
      expect(isPressed(label)).toBe(true);
      expect(isPressed('Theo quy mô')).toBe(true);
    }
  });

  it('Tùy chỉnh giữ nguyên lựa chọn', () => {
    const onChange = setup();
    fireEvent.click(button('F&B'));
    onChange.mockClear();
    fireEvent.click(button('Tùy chỉnh'));
    expect(onChange).not.toHaveBeenCalled();
    expect(orderedRows()).toEqual(['1.Bếp thông minh']);
  });

  it('preset không khớp bài nào thì bỏ chọn và báo rõ', () => {
    const onChange = setup(['t1'], [eligible[0]!]);
    fireEvent.click(button('F&B'));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByText('Không có giải pháp đủ điều kiện khớp preset này.')).toBeTruthy();
    expect(screen.getByText('Đã chọn 0/1')).toBeTruthy();
  });

  it('đánh dấu hoặc bỏ dấu thủ công chuyển sang Tùy chỉnh', () => {
    const onChange = setup();
    fireEvent.click(button('Tourism & Hospitality'));
    fireEvent.click(checkbox('Bếp thông minh'));
    expect(onChange).toHaveBeenLastCalledWith(['t1', 't2', 'f1']);
    expect(isPressed('Tùy chỉnh')).toBe(true);
    fireEvent.click(button('Tourism & Hospitality'));
    fireEvent.click(checkbox('Hướng dẫn ảo'));
    expect(onChange).toHaveBeenLastCalledWith(['t2']);
    expect(isPressed('Tùy chỉnh')).toBe(true);
  });
});

/**
 * jsdom không tự làm hành vi mặc định của bàn phím. Mô phỏng đúng phần gây lỗi của trình duyệt:
 * mũi tên trên radio chuyển sang radio kế cùng nhóm và chọn nó. Nút thường không có hành vi này.
 */
function pressArrow(target: HTMLElement, key: 'ArrowDown' | 'ArrowRight' | 'ArrowUp' | 'ArrowLeft') {
  if (!fireEvent.keyDown(target, { key })) return;
  if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
  const group = [...document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${target.name}"]`)];
  const step = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1;
  const next = group[(group.indexOf(target) + step + group.length) % group.length]!;
  next.focus();
  fireEvent.click(next);
}

/** Chấp nhận cả radio lẫn nút để test bàn phím bắt được lỗi hành vi, không chỉ khác markup. */
const presetControl = (name: string) => screen.queryByRole('radio', { name }) ?? screen.getByRole('button', { name });

describe('PortfolioSelection bàn phím và đồng bộ preset', () => {
  it('mũi tên trên nhóm preset và quy mô không áp preset', () => {
    const onChange = setup(['h1', 'f1']);
    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'] as const) {
      pressArrow(presetControl('Tùy chỉnh'), key);
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(orderedRows()).toEqual(['1.Bảo tàng số', '2.Bếp thông minh']);
    fireEvent.click(presetControl('Theo quy mô'));
    pressArrow(presetControl('Nhỏ'), 'ArrowRight');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('bấm lại preset đang bật thì áp lại theo thứ tự eligible', () => {
    const onChange = setup();
    fireEvent.click(button('Tourism & Hospitality'));
    fireEvent.click(button('Chuyển "Hướng dẫn ảo" xuống'));
    onChange.mockClear();
    fireEvent.click(button('Tourism & Hospitality'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['t1', 't2']);
  });

  it('sắp lại thứ tự không chuyển sang Tùy chỉnh', () => {
    setup();
    fireEvent.click(button('Tourism & Hospitality'));
    fireEvent.click(button('Chuyển "Hướng dẫn ảo" xuống'));
    expect(orderedRows()).toEqual(['1.Lễ tân AI', '2.Hướng dẫn ảo']);
    expect(isPressed('Tourism & Hospitality')).toBe(true);
    expect(isPressed('Tùy chỉnh')).toBe(false);
  });

  it('cha đổi lựa chọn từ bên ngoài thì hiện Tùy chỉnh, bấm preset vẫn áp được', () => {
    const onChange = vi.fn<(ids: string[]) => void>();
    const view = (ids: string[]) => (
      <PortfolioSelection eligible={eligible} domains={domains} selectedIds={ids} onChange={onChange} />
    );
    const { rerender } = render(view([]));
    fireEvent.click(button('Tourism & Hospitality'));
    rerender(view(['t2', 't1', 'gone']));
    expect(isPressed('Tourism & Hospitality')).toBe(true);
    rerender(view(['t1']));
    expect(isPressed('Tourism & Hospitality')).toBe(false);
    expect(isPressed('Tùy chỉnh')).toBe(true);
    onChange.mockClear();
    fireEvent.click(button('Tourism & Hospitality'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['t1', 't2']);
  });

  it('cha đổi lựa chọn khi đang lọc theo quy mô thì ẩn nhóm quy mô', () => {
    const view = (ids: string[]) => (
      <PortfolioSelection eligible={eligible} domains={domains} selectedIds={ids} onChange={() => {}} />
    );
    const { rerender } = render(view([]));
    fireEvent.click(button('Theo quy mô'));
    fireEvent.click(button('Nhỏ'));
    rerender(view(['t1']));
    expect(isPressed('Nhỏ')).toBe(true);
    rerender(view(['t1', 'f1']));
    expect(screen.queryByRole('group', { name: 'Quy mô' })).toBeNull();
    expect(isPressed('Tùy chỉnh')).toBe(true);
  });

  it('eligible rỗng thì khoá preset và Chọn tất cả, không xoá lựa chọn của cha', () => {
    const onChange = setup(['t1'], []);
    const group = screen.getByRole('group', { name: 'Preset' });
    const controls = within(group).getAllByRole<HTMLButtonElement>('button');
    expect(controls.every((control) => control.disabled)).toBe(true);
    expect(button('Chọn tất cả').disabled).toBe(true);
    fireEvent.click(button('Tất cả lĩnh vực'));
    fireEvent.click(button('Chọn tất cả'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('PortfolioSelection chọn hàng loạt', () => {
  it('Chọn tất cả giữ thứ tự đã sắp, Bỏ chọn tất cả xoá hết', () => {
    const onChange = setup(['h1', 'f1']);
    fireEvent.click(button('Chọn tất cả'));
    expect(onChange).toHaveBeenLastCalledWith(['h1', 'f1', 't1', 't2']);
    expect(screen.getByText('Đã chọn 4/4')).toBeTruthy();
    fireEvent.click(button('Bỏ chọn tất cả'));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(button('Bỏ chọn tất cả').disabled).toBe(true);
    expect(isPressed('Tùy chỉnh')).toBe(true);
  });

  it('bỏ qua id không còn đủ điều kiện khi đếm, hiển thị và onChange', () => {
    const onChange = setup(['gone', 'f1', 't1']);
    expect(screen.getByText('Đã chọn 2/4')).toBeTruthy();
    expect(orderedRows()).toEqual(['1.Bếp thông minh', '2.Hướng dẫn ảo']);
    fireEvent.click(button('Chuyển "Hướng dẫn ảo" lên'));
    expect(onChange).toHaveBeenLastCalledWith(['t1', 'f1']);
  });

  it('hiện lĩnh vực theo nhãn tag và địa điểm', () => {
    setup();
    expect(checkbox('Hướng dẫn ảo').closest('label')?.textContent).toContain('Du lịch · Việt Nam');
  });
});

describe('PortfolioSelection sắp thứ tự', () => {
  it('lên/xuống đổi thứ tự, onChange khớp thứ tự hiển thị và có thông báo', () => {
    const onChange = setup(['t1', 'f1', 'h1']);
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.click(button('Chuyển "Bảo tàng số" lên'));
    expect(onChange).toHaveBeenLastCalledWith(['t1', 'h1', 'f1']);
    expect(orderedRows()).toEqual(['1.Hướng dẫn ảo', '2.Bảo tàng số', '3.Bếp thông minh']);
    expect(screen.getByRole('status').textContent).toBe('Đã chuyển Bảo tàng số lên vị trí 2');
    fireEvent.click(button('Chuyển "Hướng dẫn ảo" xuống'));
    expect(onChange).toHaveBeenLastCalledWith(['h1', 't1', 'f1']);
    expect(screen.getByRole('status').textContent).toBe('Đã chuyển Hướng dẫn ảo xuống vị trí 2');
  });

  it('disabled ở hai đầu', () => {
    setup(['t1', 'f1']);
    expect(button('Chuyển "Hướng dẫn ảo" lên').disabled).toBe(true);
    expect(button('Chuyển "Hướng dẫn ảo" xuống').disabled).toBe(false);
    expect(button('Chuyển "Bếp thông minh" lên').disabled).toBe(false);
    expect(button('Chuyển "Bếp thông minh" xuống').disabled).toBe(true);
  });

  it('giữ focus trên bài vừa chuyển, kể cả khi tới đầu hoặc cuối', () => {
    setup(['t1', 'f1', 'h1']);
    const move = (name: string) => {
      button(name).focus();
      fireEvent.click(button(name));
    };
    move('Chuyển "Bảo tàng số" lên');
    expect(document.activeElement).toBe(button('Chuyển "Bảo tàng số" lên'));
    move('Chuyển "Bảo tàng số" lên');
    expect(document.activeElement).toBe(button('Chuyển "Bảo tàng số" xuống'));
    move('Chuyển "Bảo tàng số" xuống');
    move('Chuyển "Bảo tàng số" xuống');
    expect(document.activeElement).toBe(button('Chuyển "Bảo tàng số" lên'));
  });
});
