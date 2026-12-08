import { afterEach, describe, expect, it } from 'vitest';
import { isMockAdapterEnabled, mockSolutions, mockAdapter, mockTags } from './mock-adapter';

const originalMock = process.env.NEXT_PUBLIC_MOCK_API;

afterEach(() => {
  process.env.NEXT_PUBLIC_MOCK_API = originalMock;
});

describe('mock-adapter', () => {
  it('provides 8 valid samples + tags + session when API not ready', async () => {
    expect(mockSolutions).toHaveLength(8);
    expect(await mockAdapter.listSolutions()).toEqual({ data: mockSolutions });
    expect((await mockAdapter.getTags()).length).toBeGreaterThan(0);
    expect(await mockAdapter.getSession()).toEqual({ authenticated: false, user: null });
  });

  it('enabled by env', () => {
    process.env.NEXT_PUBLIC_MOCK_API = 'true';
    expect(isMockAdapterEnabled()).toBe(true);
    process.env.NEXT_PUBLIC_MOCK_API = 'false';
    expect(isMockAdapterEnabled()).toBe(false);
  });

  it('tag counts derived từ 8 mock solutions (không hardcode)', () => {
    const expectedDomain: Record<string, number> = {};
    const expectedTech: Record<string, number> = {};
    for (const solution of mockSolutions) {
      expectedDomain[solution.domain] = (expectedDomain[solution.domain] ?? 0) + 1;
      expectedTech[solution.techType] = (expectedTech[solution.techType] ?? 0) + 1;
    }

    const tourismTag = mockTags.find((t) => t.slug === 'tourism');
    const fnbTag = mockTags.find((t) => t.slug === 'fnb');
    const softwareTag = mockTags.find((t) => t.slug === 'software');

    expect(tourismTag?.count).toBe(expectedDomain['Tourism'] ?? 0);
    expect(fnbTag?.count).toBe(expectedDomain['F&B'] ?? 0);
    expect(softwareTag?.count).toBe(expectedTech['software'] ?? 0);

    // Mỗi domain tag + software tag đúng số solution thuộc nhóm đó
    const tourismCount = tourismTag?.count ?? 0;
    const fnbCount = fnbTag?.count ?? 0;
    const softwareCount = softwareTag?.count ?? 0;
    expect(tourismCount + fnbCount).toBe(mockSolutions.length);
    expect(softwareCount).toBeGreaterThan(0);
  });
});
