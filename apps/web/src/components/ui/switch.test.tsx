import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Switch } from './switch';

afterEach(() => cleanup());

describe('Switch — controlled / uncontrolled', () => {
  it('controlled: checked=true renders input checked', () => {
    render(<Switch checked={true} />);
    const input = screen.getByRole('switch') as HTMLInputElement;
    expect(input.checked).toBe(true);
  });

  it('controlled: checked=false renders input unchecked', () => {
    render(<Switch checked={false} />);
    const input = screen.getByRole('switch') as HTMLInputElement;
    expect(input.checked).toBe(false);
  });

  it('controlled true→false: rerender with checked=false unchecks input', () => {
    const { rerender } = render(<Switch checked={true} />);
    let input = screen.getByRole('switch') as HTMLInputElement;
    expect(input.checked).toBe(true);

    rerender(<Switch checked={false} />);
    input = screen.getByRole('switch') as HTMLInputElement;
    expect(input.checked).toBe(false);
  });

  it('controlled true→false: onCheckedChange nhận false khi click', () => {
    const changeCalls: boolean[] = [];
    render(<Switch checked={true} onCheckedChange={(v) => changeCalls.push(v)} />);
    const input = screen.getByRole('switch') as HTMLInputElement;

    fireEvent.click(input);
    expect(changeCalls).toEqual([false]);
  });

  it('controlled: onCheckedChange receives new value on toggle', () => {
    const changeCalls: boolean[] = [];
    render(<Switch checked={false} onCheckedChange={(v) => changeCalls.push(v)} />);
    const input = screen.getByRole('switch') as HTMLInputElement;

    fireEvent.click(input);
    expect(changeCalls).toEqual([true]);
  });

  it('uncontrolled: defaultChecked toggles hai chiều qua onCheckedChange', () => {
    const changeCalls: boolean[] = [];
    render(<Switch defaultChecked={true} onCheckedChange={(v) => changeCalls.push(v)} />);
    const input = screen.getByRole('switch') as HTMLInputElement;

    expect(input.checked).toBe(true);

    fireEvent.click(input);
    expect(input.checked).toBe(false);
    expect(changeCalls).toEqual([false]);

    fireEvent.click(input);
    expect(input.checked).toBe(true);
    expect(changeCalls).toEqual([false, true]);
  });

  it('uncontrolled: giá trị từ event.currentTarget.checked, không hardcode true', () => {
    const changeCalls: boolean[] = [];
    render(<Switch defaultChecked={false} onCheckedChange={(v) => changeCalls.push(v)} />);
    const input = screen.getByRole('switch') as HTMLInputElement;

    expect(input.checked).toBe(false);

    fireEvent.click(input);
    expect(input.checked).toBe(true);
    expect(changeCalls).toEqual([true]);
  });

  it('touch target: label wrapper hit area tối thiểu 44×44px', () => {
    render(<Switch />);
    const input = screen.getByRole('switch') as HTMLInputElement;
    const label = input.closest('label');
    expect(label).not.toBeNull();
    expect(label?.className).toContain('min-h-[44px]');
    expect(label?.className).toContain('min-w-[44px]');
  });

  it('visual track giữ size-5 (20×20px) bất kể hit area', () => {
    render(<Switch />);
    const input = screen.getByRole('switch') as HTMLInputElement;
    expect(input.className).toContain('size-5');
  });
});
