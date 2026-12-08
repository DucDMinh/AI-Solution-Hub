# Spec Changelog

> Mỗi lần đổi `SPECIFICATIONS.md` → thêm 1 dòng. Version scheme: `docs/SPEC_VERSIONING.md`.

| Version | Ngày | Loại | Thay đổi | Scope sinh |
|---|---|---|---|---|
| 1.0.0 | 2026-12-07 | initial | Spec khởi tạo từ `docs/BRD.md` v1.1 (R-01..R-42) trong chuỗi `/start` | 1 |
| 1.0.1 | 2026-12-07 | PATCH | Reconcile design baseline: session/Drizzle/Outbox `cancelled`/notification two-channel/sort/search/archived; đóng W-01..W-04 | 2 |
| 1.0.2 | 2026-12-08 | PATCH | CR-001: domain lưu slug; `GET /api/tags` gồm tag chỉ có trong dữ liệu (§13 mục 10-11; làm rõ R-17, R-21, R-37) | 3 |
- 2026-12-08 — CR-002: bản rút gọn bàn giao nhanh (hoãn cron/worker, ghi ngược Sheet, tag manager, thông báo, backup, export server). Xem spec/updates/2026-12-08-mvp-scope.md.
