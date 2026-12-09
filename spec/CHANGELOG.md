# Spec Changelog

> Mỗi lần đổi `SPECIFICATIONS.md` → thêm 1 dòng. Version scheme: `docs/SPEC_VERSIONING.md`.

| Version | Ngày | Loại | Thay đổi | Scope sinh |
|---|---|---|---|---|
| 1.0.0 | 2026-12-07 | initial | Spec khởi tạo từ `docs/BRD.md` v1.1 (R-01..R-42) trong chuỗi `/start` | 1 |
| 1.0.1 | 2026-12-07 | PATCH | Reconcile design baseline: session/Drizzle/Outbox `cancelled`/notification two-channel/sort/search/archived; đóng W-01..W-04 | 2 |
| 1.0.2 | 2026-12-08 | PATCH | CR-001: domain lưu slug; `GET /api/tags` gồm tag chỉ có trong dữ liệu (§13 mục 10-11; làm rõ R-17, R-21, R-37) | 3 |
| 1.0.3 | 2026-12-08 | PATCH | CR-003 (layer-1 gap closeout): R-14 thêm guard archive khi tỷ lệ dòng lỗi >30%; §13 mục 13 — cắt màn `/sources` (gộp vào `/sync`), shortlist = filter `/solutions?shortlisted=1` trong Library; contract tags shape as-built; acceptance bổ sung (domain filter, fetch-all, library pagination, detail header/lightbox) | 4 |
| 2.0.0 | 2026-12-08 | MAJOR | CR-004: bỏ hoàn toàn đăng nhập, web + API mở công khai. SỬA R-02, R-01, R-37, R-38; DEPRECATED R-04..R-07, §13 mục 3; THÊM §13 mục 14 (rủi ro đã chấp nhận). Chưa implement tại thời điểm phát hành (scope 5); đã implement và merge tại `ddabab2` (scope 6) | 5, 6 |
| 3.0.0 | 2026-12-08 | MAJOR | CR-008: lưu nguyên văn cột chữ mô tả từ Sheet; API đổi `deployYear` từ số nguyên sang chuỗi, giữ `null` cho ô trống. Sửa R-09, R-15, R-17 | 7 |
| 3.1.0 | 2026-12-09 | MINOR | CR-010: đưa lịch đồng bộ một chiều vào phạm vi bàn giao, dùng chung khóa và nhật ký với Sync Now (R-10) | 10 |
| 3.2.0 | 2026-12-09 | MINOR | CR-011: sửa ba giờ đồng bộ dùng chung phút trên màn Đồng bộ và cập nhật Cron Job Render hiện có (R-10) | 11 |
| 3.3.0 | 2026-12-09 | MINOR | CR-012: nút "Cập nhật ngay" trên Header (R-16); số bài cạnh từng lựa chọn lọc (R-21); nhớ lựa chọn Portfolio trên trình duyệt (R-23). Phần còn lại của CR-012 thực hiện requirement sẵn có (R-16, R-21, R-23, R-30, R-32, R-33) | 12 |

- 2026-12-08 — CR-002: bản rút gọn bàn giao nhanh (hoãn cron/worker, ghi ngược Sheet, tag manager, thông báo, backup, export server). Xem spec/updates/2026-12-08-mvp-scope.md.
- 2026-12-08 — CR-006: bỏ hai dòng chân sidebar; không đổi requirement, không bump version. Đã implement, nằm trong scope 6.
