# Spec Delta — Lưu nguyên văn cột chữ mô tả từ Sheet (CR-008)

- **Ngày** 2026-12-08 · **Loại** MODIFY · **spec_version** 2.0.0 → 3.0.0 (MAJOR)
- **Trigger** feature-update
- **Nguồn** `spec/changes/2026-12-08-deploy-year-range.md`
- **Trạng thái** Đã triển khai và phát hành test scope 7.

## Requirements

| Mục | Thay đổi |
|---|---|
| R-09 | Lưu nguyên văn giá trị hiển thị của 10 cột mô tả từ Sheet. Giữ kiểm tra có nội dung đối với ô bắt buộc. `deployYear` là chuỗi hoặc `null` trong API. Hợp đồng API của `metrics` vẫn là chuỗi tùy chọn phân tách bằng `|`. |
| R-15 | Bỏ lỗi định dạng và giới hạn độ dài cũ của cột mô tả. Dòng thiếu dữ liệu bắt buộc hoặc sai quy tắc các cột còn lại tiếp tục được xử lý theo cơ chế partial sync hiện tại. |
| R-17 | Lưu nguyên văn ô `metrics` bên cạnh danh sách đã tách. Giữ dữ liệu cũ và khả năng đọc danh sách từ `metrics_json`. |

## Tác động và xác minh

- Parser dùng giá trị hiển thị do Sheets API trả về. Kiểm tra khoảng trắng riêng khi xác định ô bắt buộc bị thiếu. Giá trị lưu giữ khoảng trắng đầu và cuối. PostgreSQL không lưu được ký tự NUL; giữ cách loại ký tự này hiện có.
- Migration đổi ba cột giới hạn độ dài sang `text` và thêm cột `text` nullable cho ô `metrics` nguyên văn. Bản ghi cũ vẫn đọc được từ `metrics_json`. Kiểm tra lần sync tiếp theo cập nhật cả hai biểu diễn và xóa mục cũ khi ô `metrics` trở thành rỗng.
- Cập nhật hợp đồng dùng chung, serializer và các nơi hiển thị năm triển khai. API trả chuỗi cả khi Sheet chỉ ghi một năm. Kiểm tra năm đơn, giai đoạn, chữ tự do, ô trống, văn bản dài và khoảng trắng. Kiểm tra danh sách, chi tiết, dữ liệu cũ và bảo toàn dữ liệu nội bộ R-12.
- Kiểm tra hồi quy ID, liên kết, cột lọc/sắp xếp, ô bắt buộc và partial sync theo R-15. Chạy typecheck, lint, test và build đã cấu hình.
- Cập nhật tài liệu as-built của API, ERD và luồng sync sau khi đối chiếu implementation. Thay đổi kiểu dữ liệu API và migration cần review STRICT.
