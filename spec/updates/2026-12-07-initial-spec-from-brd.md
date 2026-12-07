# 2026-12-07 — Initial spec from BRD (spec-init trong chuỗi /start)

- **Loại:** initial (spec_version 1.0.0)
- **Nguồn:** `docs/BRD.md` v1.1 (07/12/2026, baseline đã xác nhận) — trích `R-01`..`R-42`.
- **Lý do không reverse-engineer từ code:** repo chưa có app code (`node scripts/detect-profile.mjs` → `has_app=false`, không `package.json`, `source_roots=[]`) và chưa phải git repo. Spec dựng từ docs canonical thay vì hành vi code.
- **Không dùng làm nguồn:** `docs/DESIGN.md`, `docs/API_SPEC.md`, `docs/ERD.md`, `docs/PERMISSION.md` còn là template placeholder generic (register/RBAC/entity mẫu) — xung đột BRD, đã ghi ở `SPECIFICATIONS.md` §0 và §13.
- **Làm rõ sau review:** R-03 loại trừ Portfolio V2/V3; R-09 có required/formats; R-13 kiểm tra `status_version`; R-37 có tag count; R-41 có trigger/giới hạn URL-check. R-14 giữ `cancelled` canonical và đánh dấu `[cần xác nhận]` `skipped` là alias hay enum riêng vì BRD dùng hai cách diễn đạt.
- **Điểm `[cần xác nhận]` khác:** ORM/migration tool; Worker runtime + PDF render; cơ chế phiên + tài khoản cố định cấu hình ở đâu; email/Telegram provider + secrets; response contract API; UI library/tokens; git/branch/verify/deploy (chốt ở Brainstorm/Design của `/start`).
- **Bàn giao test:** `spec/test-scope/current.json` scopeVersion 1, risk `high` (chưa có code/test).
