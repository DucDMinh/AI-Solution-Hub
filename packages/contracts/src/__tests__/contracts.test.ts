import { describe, it, expect } from 'vitest';
import {
  SolutionSchema,
  ErrorSchema,
  ErrorEnvelopeSchema,
  PaginationQuerySchema,
  PaginationResponseSchema,
  TechTypeSchema,
  StatusSchema,
  FeasibilitySchema,
  ScaleTierSchema,
  OutboxStateSchema,
  SyncStatusSchema,
  ExportFormatSchema,
  DomainSchema,
  SolutionFilterQuerySchema,
  makeSuccessEnvelope,
  makePaginatedEnvelope,
} from '../index';

const validSolution = {
  id: 'ai-chatbot-hotel',
  title: 'AI Chatbot cho khách sạn',
  domain: 'tourism',
  techType: 'hybrid',
  status: 'new',
  addedDate: '2026-11-01',
  deployYear: '2026',
  location: 'TP. Hồ Chí Minh',
  summary: 'Chatbot tư vấn đặt phòng',
  hardware: 'Tablet tại lễ tân',
  software: 'NLP engine',
  reason: 'Giảm tải nhân viên',
  impact: 'Giảm 30% cuộc gọi',
  operationDetails: 'Kích hoạt widget chat',
  updatedAt: '2026-11-01 09:00',
  statusUpdatedAt: '2026-12-07 08:15:00',
  statusUpdatedBy: 'app',
  statusVersion: 1,
  feasibility: 'pending',
  isShortlisted: false,
  isArchived: false,
};

describe('contracts envelope', () => {
  const SuccessSchema = makeSuccessEnvelope(SolutionSchema);

  it('parse success envelope { data }', () => {
    const parsed = SuccessSchema.parse({ data: validSolution });
    expect(parsed.data.id).toBe('ai-chatbot-hotel');
    expect(parsed.data.title).toBe('AI Chatbot cho khách sạn');
  });

  it.each(['2023-2025', '  2024 - nay  ', 'Q3/2024', null])('giữ deployYear %j', (deployYear) => {
    expect(SolutionSchema.parse({ ...validSolution, deployYear }).deployYear).toBe(deployYear);
  });

  it('parse error envelope { error }', () => {
    const parsed = ErrorEnvelopeSchema.parse({
      error: { code: 'VALIDATION_ERROR', message: 'lỗi', details: { field: 'id' } },
    });
    expect(parsed.error.code).toBe('VALIDATION_ERROR');
    expect(parsed.error.details).toEqual({ field: 'id' });
  });

  it('error envelope không bắt buộc details', () => {
    const parsed = ErrorEnvelopeSchema.parse({
      error: { code: 'NOT_FOUND', message: 'không tìm thấy' },
    });
    expect(parsed.error.details).toBeUndefined();
  });

  it('từ chối envelope không có data', () => {
    expect(() => SuccessSchema.parse({})).toThrow();
  });

  it('ErrorSchema từ chối thiếu code', () => {
    expect(() => ErrorSchema.parse({ message: 'x' })).toThrow();
  });
});

describe('contracts enums', () => {
  it('TechTypeSchema chấp nhận hybrid/software, từ chối sai', () => {
    expect(TechTypeSchema.parse('hybrid')).toBe('hybrid');
    expect(TechTypeSchema.parse('software')).toBe('software');
    expect(() => TechTypeSchema.parse('web')).toThrow();
  });

  it('StatusSchema chấp nhận new/archive, từ chối sai', () => {
    expect(StatusSchema.parse('new')).toBe('new');
    expect(StatusSchema.parse('archive')).toBe('archive');
    expect(() => StatusSchema.parse('draft')).toThrow();
  });

  it('FeasibilitySchema chấp nhận pending/feasible/not_feasible', () => {
    expect(FeasibilitySchema.parse('pending')).toBe('pending');
    expect(FeasibilitySchema.parse('feasible')).toBe('feasible');
    expect(FeasibilitySchema.parse('not_feasible')).toBe('not_feasible');
    expect(() => FeasibilitySchema.parse('unknown')).toThrow();
  });

  it('ScaleTierSchema chấp nhận small/medium/large', () => {
    expect(ScaleTierSchema.parse('small')).toBe('small');
    expect(ScaleTierSchema.parse('medium')).toBe('medium');
    expect(ScaleTierSchema.parse('large')).toBe('large');
    expect(() => ScaleTierSchema.parse('xl')).toThrow();
  });

  it('OutboxStateSchema chấp nhận pending/completed/failed/cancelled', () => {
    expect(OutboxStateSchema.parse('pending')).toBe('pending');
    expect(OutboxStateSchema.parse('completed')).toBe('completed');
    expect(OutboxStateSchema.parse('failed')).toBe('failed');
    expect(OutboxStateSchema.parse('cancelled')).toBe('cancelled');
    // 'skipped' là alias mô tả, không phải enum riêng (SPEC §13)
    expect(() => OutboxStateSchema.parse('skipped')).toThrow();
  });

  it('SyncStatusSchema chấp nhận idle/running/success/failed', () => {
    expect(SyncStatusSchema.parse('idle')).toBe('idle');
    expect(SyncStatusSchema.parse('running')).toBe('running');
    expect(SyncStatusSchema.parse('success')).toBe('success');
    expect(SyncStatusSchema.parse('failed')).toBe('failed');
  });

  it('ExportFormatSchema chấp nhận pdf/html/md/excel', () => {
    expect(ExportFormatSchema.parse('pdf')).toBe('pdf');
    expect(ExportFormatSchema.parse('html')).toBe('html');
    expect(ExportFormatSchema.parse('md')).toBe('md');
    expect(ExportFormatSchema.parse('excel')).toBe('excel');
  });

  it('DomainSchema chấp nhận chuỗi không rỗng (giá trị động)', () => {
    expect(DomainSchema.parse('tourism')).toBe('tourism');
    expect(DomainSchema.parse('fnb')).toBe('fnb');
    expect(DomainSchema.parse('heritage')).toBe('heritage');
    expect(() => DomainSchema.parse('')).toThrow();
  });
});

describe('contracts Solution DTO', () => {
  it('parse payload mẫu hợp lệ (R-09 + R-17)', () => {
    const parsed = SolutionSchema.parse(validSolution);
    expect(parsed.id).toBe(validSolution.id);
    expect(parsed.feasibility).toBe('pending');
    expect(parsed.isArchived).toBe(false);
    expect(parsed.statusVersion).toBe(1);
  });

  it('từ chối thiếu trường required (id)', () => {
    const rest: Partial<typeof validSolution> = { ...validSolution };
    delete rest.id;
    expect(() => SolutionSchema.parse(rest)).toThrow();
  });

  it('từ chối techType sai enum', () => {
    const bad = { ...validSolution } as Record<string, unknown>;
    bad.techType = 'web';
    const result = SolutionSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it('hardware bắt buộc khi techType là hybrid', () => {
    const bad = { ...validSolution, techType: 'hybrid', hardware: '' } as Record<
      string,
      unknown
    >;
    const result = SolutionSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it('hardware được bỏ trống khi techType là software', () => {
    const parsed = SolutionSchema.parse({
      ...validSolution,
      techType: 'software',
      hardware: undefined,
    });
    expect(parsed.techType).toBe('software');
  });

  it('áp dụng default feasibility=pending và isArchived=false', () => {
    const rest: Partial<typeof validSolution> = { ...validSolution };
    delete rest.feasibility;
    delete rest.isArchived;
    const parsed = SolutionSchema.parse(rest);
    expect(parsed.feasibility).toBe('pending');
    expect(parsed.isArchived).toBe(false);
  });
});

describe('contracts pagination', () => {
  it('mặc định page=1, pageSize=20', () => {
    const parsed = PaginationQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(20);
  });

  it('coerce query string thành số', () => {
    const parsed = PaginationQuerySchema.parse({ page: '3', pageSize: '50' });
    expect(parsed.page).toBe(3);
    expect(parsed.pageSize).toBe(50);
  });

  it('từ chối page < 1', () => {
    expect(() => PaginationQuerySchema.parse({ page: 0 })).toThrow();
    expect(() => PaginationQuerySchema.parse({ page: -1 })).toThrow();
  });

  it('từ chối pageSize > 100', () => {
    expect(() => PaginationQuerySchema.parse({ pageSize: 101 })).toThrow();
  });

  it('PaginationResponseSchema shape đúng', () => {
    const parsed = PaginationResponseSchema.parse({
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    });
    expect(parsed.totalPages).toBe(0);
  });
});

describe('contracts filters', () => {
  it('shortlisted query nhận true/false, không coerce chuỗi false thành true', () => {
    expect(SolutionFilterQuerySchema.parse({ shortlisted: 'true' }).shortlisted).toBe(true);
    expect(SolutionFilterQuerySchema.parse({ shortlisted: 'false' }).shortlisted).toBe(false);
    expect(SolutionFilterQuerySchema.parse({ shortlisted: true }).shortlisted).toBe(true);
    expect(SolutionFilterQuerySchema.parse({ shortlisted: false }).shortlisted).toBe(false);
    expect(SolutionFilterQuerySchema.parse({}).shortlisted).toBeUndefined();
  });

  it('shortlisted query từ chối giá trị không phải true/false', () => {
    expect(SolutionFilterQuerySchema.safeParse({ shortlisted: 'yes' }).success).toBe(false);
    expect(SolutionFilterQuerySchema.safeParse({ shortlisted: '1' }).success).toBe(false);
  });

  it.each([
    ['techType', 'hybrid', 'software', 'web'],
    ['status', 'new', 'archive', 'draft'],
    ['feasibility', 'pending', 'not_feasible', 'unknown'],
    ['scaleTier', 'small', 'large', 'xl'],
  ])('%s nhận một hoặc nhiều giá trị, từ chối giá trị lạ và rỗng', (key, first, second, bad) => {
    const parse = (value: unknown) => SolutionFilterQuerySchema.safeParse({ [key]: value });
    expect(parse(first).data).toMatchObject({ [key]: [first] });
    expect(parse(`${first},${second}`).data).toMatchObject({ [key]: [first, second] });
    for (const invalid of [bad, `${first},${bad}`, '', `${first},`, [first, second]]) {
      expect(parse(invalid).success).toBe(false);
    }
  });
});

describe('updatedFrom/updatedTo (CR-016)', () => {
  it('nhận ngày YYYY-MM-DD hợp lệ, thiếu trường là undefined', () => {
    expect(SolutionFilterQuerySchema.parse({ updatedFrom: '2026-12-01' }).updatedFrom).toBe('2026-12-01');
    expect(SolutionFilterQuerySchema.parse({ updatedTo: '2026-12-31' }).updatedTo).toBe('2026-12-31');
    expect(SolutionFilterQuerySchema.parse({}).updatedFrom).toBeUndefined();
    expect(SolutionFilterQuerySchema.parse({}).updatedTo).toBeUndefined();
  });

  it('chuỗi rỗng coi như không truyền', () => {
    const parsed = SolutionFilterQuerySchema.parse({ updatedFrom: '', updatedTo: '' });
    expect(parsed.updatedFrom).toBeUndefined();
    expect(parsed.updatedTo).toBeUndefined();
  });

  it.each([
    '2026-02-31',
    '2026-02-29',
    '2026-13-01',
    '2026-00-01',
    '2026-12-00',
    'abc',
    '2026-1-01',
    '2026/12/01',
    '2026-12-01T00:00:00Z',
    '2026-12-01 extra',
    '20261201',
  ])('từ chối ngày không hợp lệ %s ở cả hai tham số', (value) => {
    expect(SolutionFilterQuerySchema.safeParse({ updatedFrom: value }).success).toBe(false);
    expect(SolutionFilterQuerySchema.safeParse({ updatedTo: value }).success).toBe(false);
  });

  it('từ chối ngày nhuận không tồn tại, chấp nhận ngày nhuận thật', () => {
    expect(SolutionFilterQuerySchema.safeParse({ updatedFrom: '2028-02-29' }).success).toBe(true);
    expect(SolutionFilterQuerySchema.safeParse({ updatedFrom: '2026-02-29' }).success).toBe(false);
  });

  it('từ chối giá trị không phải chuỗi và tham số lặp', () => {
    expect(SolutionFilterQuerySchema.safeParse({ updatedFrom: 20261201 }).success).toBe(false);
    expect(SolutionFilterQuerySchema.safeParse({ updatedTo: ['2026-12-01', '2026-12-02'] }).success).toBe(false);
  });
});

describe('contracts envelope factories', () => {
  it('makePaginatedEnvelope tạo schema phân trang', () => {
    const PaginatedSolution = makePaginatedEnvelope(SolutionSchema);
    const parsed = PaginatedSolution.parse({
      data: [validSolution],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    expect(parsed.data).toHaveLength(1);
    expect(parsed.pagination.total).toBe(1);
  });
});
