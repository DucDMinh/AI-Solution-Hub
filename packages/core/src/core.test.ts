import { describe, it, expect } from 'vitest';

// Smoke test cho toolchain vitest của workspace (Layer 0 chỉ là manifest, chưa có business logic).
describe('@aih/core placeholder', () => {
  it('placeholder smoke test passes', () => {
    expect(true).toBe(true);
  });
});
