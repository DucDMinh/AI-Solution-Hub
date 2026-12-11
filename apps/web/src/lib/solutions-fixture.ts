import { SolutionSchema, type SolutionDTO } from '@aih/contracts';

/**
 * Fixture solution cho test component (dùng bởi các `*.test.tsx`).
 * Tách từ adapter mock cũ khi CR-001 bỏ lớp mock API (T01 gap closeout):
 * chỉ giữ generator dữ liệu test; `mockAdapter`/`mockTags`/`isMockAdapterEnabled`
 * bị xoá vì không còn nơi nào dùng (dead code).
 */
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
    isLiked: false,
    isRead: false,
    isArchived: false,
  });
}

export const mockSolutions: SolutionDTO[] = Array.from({ length: 8 }, (_, index) => makeSolution(index + 1));
