// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

// Kiểm Tailwind v4 thật: token --animate-* trong globals.css phải sinh utility và @keyframes (CR-074).
const HERE = dirname(fileURLToPath(import.meta.url));
const GLOBALS_CSS = resolve(HERE, 'globals.css');
const TAILWIND_CSS = resolve(dirname(createRequire(import.meta.url).resolve('tailwindcss')), '..', 'index.css');

// Chỉ `@import 'tailwindcss'` cần nội dung thật. Mọi @import khác trả về rỗng để test không phụ thuộc
// các file CSS phụ mà globals.css có thể thêm sau; token animate được khai báo ngay trong globals.css.
async function loadStylesheet(id: string, base: string) {
  if (id !== 'tailwindcss') return { path: resolve(base, id), base, content: '' };
  return { path: TAILWIND_CSS, base: dirname(TAILWIND_CSS), content: readFileSync(TAILWIND_CSS, 'utf8') };
}

async function buildCss(candidates: string[]): Promise<string> {
  const compiler = await compile(readFileSync(GLOBALS_CSS, 'utf8'), { base: HERE, from: GLOBALS_CSS, loadStylesheet });
  return compiler.build(candidates);
}

describe('hiệu ứng trượt của bảng xem nhanh và xem đầy đủ (CR-074)', () => {
  it('animate-panel-in được sinh từ --animate-panel-in kèm @keyframes panel-in', async () => {
    const css = await buildCss(['animate-panel-in']);
    expect(css).toContain('.animate-panel-in');
    expect(css).toContain('@keyframes panel-in');
    expect(css).toContain('translateX(100%)');
  });

  it('animate-scrim-in được sinh từ --animate-scrim-in kèm @keyframes scrim-in', async () => {
    const css = await buildCss(['animate-scrim-in']);
    expect(css).toContain('.animate-scrim-in');
    expect(css).toContain('@keyframes scrim-in');
  });

  it('motion-reduce:animate-none nằm trong media prefers-reduced-motion', async () => {
    const css = await buildCss(['motion-reduce:animate-none']);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(css).toContain('animation: none');
  });
});
