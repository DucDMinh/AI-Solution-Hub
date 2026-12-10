# docs/ — Documentation Index

> Phân loại nguồn cho AI Solutions Hub. `docs/BRD.md` là business intent canonical; các tài liệu kỹ thuật hiện là **design baseline** cho initial build và sẽ được reconcile với code/migrations sau implementation.

## Canonical theo phạm vi

| File | Phạm vi canonical | Trạng thái |
|---|---|---|
| `BRD.md` | Business requirements, scope, rules, roadmap | Baseline PO v1.1 |
| `../SPECIFICATIONS.md` | Canonical requirements R-01..R-42 (spec v1.0.2) | Canonical; design decisions reconciled |
| `specs/2026-12-07-ai-solutions-hub-design.md` | Architecture, components, data flow, error handling, testing | Architecture baseline approved; visual design pending |
| `API_SPEC.md` | API contract, endpoint semantics, errors, integration constraints | Design baseline; chưa as-built |
| `ERD.md` | Logical entities, fields, invariants, migration safety | Design baseline; chưa có migration |
| `PERMISSION.md` | Truy cập mở (không xác thực) và business guards | As-built theo CR-004 |
| `DESIGN.md` | Technical design index và visual-design gate | Chỉ canonical cho architecture/index; không dùng cho visual tokens |

**Precedence:**

1. Business intent: `BRD.md` + business rules trong `SPECIFICATIONS.md`.
2. Technical decisions đã chốt: design doc + `API_SPEC.md`/`ERD.md`/`PERMISSION.md`.
3. Project runtime values: `.context/project-config.md`.
4. Sau implementation: code/migrations là bằng chứng as-built; mâu thuẫn với intent phải ghi gap và xử lý qua workflow, không tự hạ intent cho khớp code sai.

## Non-canonical / Reference

| File/folder | Ghi chú |
|---|---|
| `PROJECT-OVERVIEW.md` | Tổng hợp trạng thái as-built và danh sách tính năng; tra cứu nhanh, không phải canonical |
| `generated/` | Generated inventory, không phải intent; không sửa tay |
| `diagrams/` | Architecture/design diagrams; phải verify với design/code trước khi tin |
| `smoke-tests/` | Template process smoke tests, không phải app test evidence |
| `SPEC_VERSIONING.md` | Quy trình version/test-scope, không phải business requirement |

## Artifact Links

- Architecture HTML: `diagrams/ai-solutions-hub-architecture.html`
- Archify source: `../.context/arch/ai-solutions-hub.architecture.json`
- Brainstorm Q&A: `../.context/brainstorm-log.md`
- Project config: `../.context/project-config.md`
- Document classification: `../.context/doc-index.json`

## Pending Visual Design

Design tokens, visual language và detailed screen specs chờ mẫu bên ngoài từ Product Owner. Khi có mẫu:

1. Design Agent tạo `skills/react-nodejs/design-tokens.md` và `.context/design-spec.md`.
2. Product Owner confirm tokens/screen specs.
3. Reconcile phần visual của `DESIGN.md` và doc-index trước Graph/UI implementation.

## Quy tắc

- Không nhúng code/schema tay vào as-built docs khi đã có generated source/pointer.
- Mọi thay đổi contract/schema/behavior phải reconcile đúng tài liệu và đi qua commit-first tracking.
- Không dùng nội dung template generic đã bị thay thế làm requirement ngầm.
