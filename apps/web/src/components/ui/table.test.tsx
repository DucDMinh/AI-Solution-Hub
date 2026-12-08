import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Table } from './table';

afterEach(() => cleanup());

describe('Table — keyboard scroll region / a11y', () => {
  it('wrapper có tabIndex={0} để focus bằng bàn phím', () => {
    render(
      <Table>
        <thead><tr><th>Cột</th></tr></thead>
        <tbody><tr><td>Giá</td></tr></tbody>
      </Table>,
    );

    const wrapper = screen.getByRole('region');
    expect(wrapper.getAttribute('tabindex')).toBe('0');
  });

  it('wrapper có role="region"', () => {
    render(
      <Table>
        <thead><tr><th>Cột</th></tr></thead>
        <tbody><tr><td>Giá</td></tr></tbody>
      </Table>,
    );

    expect(screen.getByRole('region')).not.toBeNull();
  });

  it('wrapper có accessible name qua aria-label', () => {
    render(
      <Table aria-label="Danh sách giải pháp">
        <thead><tr><th>Cột</th></tr></thead>
        <tbody><tr><td>Giá</td></tr></tbody>
      </Table>,
    );

    const region = screen.getByRole('region', { name: 'Danh sách giải pháp' });
    expect(region).not.toBeNull();
  });

  it('wrapper có accessible name qua aria-labelledby', () => {
    render(
      <div>
        <h2 id="table-title">Danh sách giải pháp</h2>
        <Table aria-labelledby="table-title">
          <thead><tr><th>Cột</th></tr></thead>
          <tbody><tr><td>Giá</td></tr></tbody>
        </Table>
      </div>,
    );

    const region = screen.getByRole('region', { name: 'Danh sách giải pháp' });
    expect(region).not.toBeNull();
  });

  it('wrapper có border-radius 14px (radius-xl token)', () => {
    render(
      <Table>
        <thead><tr><th>Cột</th></tr></thead>
        <tbody><tr><td>Giá</td></tr></tbody>
      </Table>,
    );

    const wrapper = screen.getByRole('region');
    expect(wrapper.className).toContain('rounded-[var(--radius-xl)]');
  });
});
