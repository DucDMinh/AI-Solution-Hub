import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from './safe-url';

describe('safeHttpUrl', () => {
  it.each([
    'https://example.com/pricing',
    'http://example.com',
    'HTTPS://EXAMPLE.COM/a?b=1',
    '  https://example.com/trim  ',
  ])('nhận URL http(s) hợp lệ: %s', (raw) => {
    expect(safeHttpUrl(raw)).toBe(raw.trim());
  });

  it.each([
    ['javascript:alert(1)'],
    ['JavaScript:alert(1)'],
    ['data:text/html,<script>alert(1)</script>'],
    ['//evil.example.com/x'],
    ['ftp://example.com/file'],
    ['mailto:a@example.com'],
    ['https:noi-bo'],
    ['https:/x'],
    ['https:\\\\x'],
    ['https:\\\\example.com'],
    ['https://'],
    ['https:///x'],
    ['https://a b.com'],
    ['https://a.com/\u0001'],
    ['https://a.com/\nfoo'],
    ['https://[::1'],
    ['example.com/pricing'],
    [''],
    ['   '],
  ])('từ chối %j', (raw) => {
    expect(safeHttpUrl(raw)).toBeNull();
  });
});
