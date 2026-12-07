# 2026-12-07 — Reconcile docs baseline (spec_version 1.0.0 → 1.0.1, PATCH)

- **Trigger:** `initial-build` (chuẩn bị commit design baseline trước khi chia layer).
- **Loại:** PATCH — làm rõ/nhất quán spec, không thêm hoặc bỏ requirement nghiệp vụ.

## Thay đổi

1. **§0:** bỏ mô tả `DESIGN/API_SPEC/ERD/PERMISSION` là template placeholder; xác nhận chúng là design baseline đã reconcile, chưa as-built. Chỉ còn `OPEN-01` và `PENDING-UI-01` là mục mở.
2. **R-07 (session):** thay `[cần xác nhận]` bằng quyết định đã chốt — opaque database session cookie, Argon2id, 7 ngày, đổi mật khẩu thu hồi mọi phiên, tài khoản bootstrap từ environment.
3. **R-17 (data model):** thay `[cần xác nhận]` ORM bằng PostgreSQL/Supabase + Drizzle + versioned migrations; dẫn chiếu `docs/ERD.md`.
4. **R-14 (Outbox):** chốt `cancelled` là enum kết thúc duy nhất; `skipped` trong `docs/BRD.md` BR-SYNC-005 chỉ là alias mô tả, không phải enum riêng (giải W-01).
5. **R-36 (notification):** ghi rõ delivery row theo từng channel, retry chỉ channel `failed|pending`, `notified_at` chỉ set khi Telegram + Email đều `sent` (giải W-04; khớp `docs/ERD.md §11`).
6. **§13:** chuyển từ danh sách “quyết định còn mở” sang “quyết định đã chốt + mục còn mở”; các mục ORM, Worker/PDF, session, API contract, sort/tag search, Outbox/LWW, archived, docs/config đã có giá trị chốt (giải W-02).
7. **Archived:** chốt danh sách luôn loại `is_archived=true`; không có `includeArchived` và không có chế độ quản trị riêng — archived chỉ truy cập qua detail deep-link/Compare (giải W-03; đồng bộ `docs/API_SPEC.md`).

## Không đổi

- Không sửa `docs/BRD.md` (business intent canonical).
- Không thêm/bớt R-01..R-42; không đổi phạm vi Phase 4.
- `OPEN-01` Email provider và `PENDING-UI-01` visual reference vẫn là hard gate.

## Ảnh hưởng test

- `spec/test-scope/current.json` scopeVersion 2, risk `high` (chưa có app code).
- Test cần đối chiếu: session/auth, list archived default, Outbox `cancelled`, notification two-channel `notified_at`, sort/search contract.
