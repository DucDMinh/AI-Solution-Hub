import { SolutionSchema, type SolutionDTO } from '@aih/contracts';

type MockTag = { groupKey: string; slug: string; displayLabel: string; count: number };

function makeSolution(index: number): SolutionDTO {
  return SolutionSchema.parse({
    id: `mock-solution-${index}`,
    title: `Giải pháp AI mẫu ${index}`,
    domain: index % 2 === 0 ? 'Tourism' : 'F&B',
    techType: index % 3 === 0 ? 'hybrid' : 'software',
    status: index % 4 === 0 ? 'archive' : 'new',
    addedDate: `2026-10-${String(index).padStart(2, '0')}`,
    location: 'Việt Nam',
    summary: 'Dữ liệu mẫu cho render khi API chưa hoàn chỉnh.',
    hardware: 'Thiết bị hỗ trợ',
    software: 'Nền tảng AI',
    reason: 'Hỗ trợ đánh giá và thử nghiệm.',
    impact: 'Giảm công sức vận hành.',
    operationDetails: 'Nhập dữ liệu, chạy phân tích, xem kết quả.',
    updatedAt: `2026-11-${String(index).padStart(2, '0')} 09:00`,
    statusUpdatedAt: `2026-11-${String(index).padStart(2, '0')} 09:00`,
    statusVersion: 1,
    feasibility: index % 3 === 0 ? 'feasible' : index % 3 === 1 ? 'pending' : 'not_feasible',
    isShortlisted: index % 4 === 0,
    isArchived: false,
  });
}

export const mockSolutions: SolutionDTO[] = Array.from({ length: 8 }, (_, index) => makeSolution(index + 1));

function deriveTagCounts(solutions: SolutionDTO[]): MockTag[] {
  const domainCounts = new Map<string, number>();
  const techCounts = new Map<string, number>();

  for (const solution of solutions) {
    domainCounts.set(solution.domain, (domainCounts.get(solution.domain) ?? 0) + 1);
    techCounts.set(solution.techType, (techCounts.get(solution.techType) ?? 0) + 1);
  }

  return [
    { groupKey: 'domain', slug: 'tourism', displayLabel: 'Du lịch', count: domainCounts.get('Tourism') ?? 0 },
    { groupKey: 'domain', slug: 'fnb', displayLabel: 'F&B', count: domainCounts.get('F&B') ?? 0 },
    { groupKey: 'tech_type', slug: 'software', displayLabel: 'Phần mềm', count: techCounts.get('software') ?? 0 },
  ];
}

export const mockTags = deriveTagCounts(mockSolutions);

export function isMockAdapterEnabled(): boolean {
  // Only NEXT_PUBLIC_* is inlined into the client bundle; MOCK_API is server-only and
  // would silently be undefined in client components, so it is not part of the gate.
  return process.env.NEXT_PUBLIC_MOCK_API === 'true';
}

export const mockAdapter = {
  listSolutions: async (): Promise<{ data: SolutionDTO[] }> => ({ data: mockSolutions }),
  getSolution: async (id: string): Promise<SolutionDTO | null> => mockSolutions.find((solution) => solution.id === id) ?? null,
  getTags: async (): Promise<MockTag[]> => mockTags,
  getSession: async () => ({ authenticated: false, user: null }),
  login: async () => ({ authenticated: true, user: { username: 'admin' } }),
  logout: async () => undefined,
};
