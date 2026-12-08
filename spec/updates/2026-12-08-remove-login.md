# Spec Delta — Bỏ hoàn toàn đăng nhập (CR-004)

- **Ngày:** 2026-12-08 · **Loại:** REMOVE · **spec_version:** 1.0.3 → 2.0.0 (MAJOR) · **scopeVersion:** 4 → 5
- **Trigger:** feature-update
- **Nguồn:** `spec/changes/2026-12-08-remove-login.md`
- **Trạng thái:** spec đã đổi, **code chưa đổi**.
- **Quyết định user đã chốt:** "Bỏ hết, mở hoàn toàn". Không có cơ chế bảo vệ thay thế, không có chế độ chỉ xem.

## Requirements

| Mục | Thay đổi |
|---|---|
| R-02 | SỬA: từ "một tài khoản cố định, đăng nhập bắt buộc" thành truy cập mở, không tài khoản |
| R-04 | DEPRECATED: đăng nhập, đăng xuất, đổi mật khẩu |
| R-05 | DEPRECATED: bảo vệ trang và API |
| R-06 | DEPRECATED: lưu mật khẩu, không khóa tài khoản |
| R-07 | DEPRECATED: session/Argon2id/bootstrap tài khoản |
| R-01 | Làm rõ: "nội bộ" không phải giới hạn truy cập |
| R-37 | SỬA: không còn `/api/auth/*`; endpoint nghiệp vụ không cần xác thực |
| R-38 | SỬA: Phase 1 không còn auth + đổi mật khẩu |
| §13 mục 3 | DEPRECATED |
| §13 mục 12 | Ghi chú phần đăng nhập đã bỏ |
| §13 mục 14 | THÊM: quyết định CR-004 và rủi ro đã chấp nhận |

Không đổi: R-12 (bảo toàn dữ liệu nội bộ khi sync), R-14 (archive + guard 30%), R-28 (đánh giá lưu tường minh).

## Giữ nguyên theo mặc định đề xuất (duyệt cùng plan)

- Bảng `app_users`, `auth_sessions` và schema Drizzle tương ứng; không viết migration. Hash mật khẩu và hash token cũ vẫn nằm trong DB.
- Kiểm tra Origin cho mutation (`403 ORIGIN_DENIED`). Đây không phải kiểm soát truy cập.

## Rủi ro

Xem `SPECIFICATIONS.md` §13 mục 14.

## Quan hệ với intent docs

`docs/BRD.md` (FR-AUTH-001..006, BR-022 và roadmap Phase 1) vẫn ghi bắt buộc đăng nhập; chưa sửa, chờ user quyết định. Khi lệch nhau, `SPECIFICATIONS.md` 2.0.0 phản ánh quyết định mới nhất.

## Ảnh hưởng

- Module: auth (xoá), solutions, sync, tags, web shell, contracts, cấu hình deploy.
- Test: bỏ test đăng nhập/phiên; các test 401 đổi thành test truy cập không cần phiên.
- Docs as-built (`API_SPEC`, `PERMISSION`, `DESIGN`, `ERD`) reconcile ở task close-out; hiện chỉ có ghi chú "đã duyệt, chưa implement" trong `API_SPEC` và `PERMISSION`.
- Kế hoạch: `tasks/feature-remove-login/` (phase 1: API, web chạy song song; phase 2: docs close-out).
