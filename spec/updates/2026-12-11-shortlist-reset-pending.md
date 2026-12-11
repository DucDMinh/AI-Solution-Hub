# CR-052 — Bỏ shortlist chuyển về Cần xem xét

Người dùng duyệt ngày 2026-12-11. Spec 13.1.0 → 14.0.0 (MAJOR), test scope 61 → 62.

- Sửa D3 của CR-044 và R-27/R-28. Nút bỏ shortlist trên Thư viện và Chi tiết lưu `{is_shortlisted:false, feasibility:"pending"}` trong cùng một PATCH, giữ ghi chú. Thêm shortlist vẫn đặt **Khả thi**.
- Cờ shortlist và khả thi cập nhật ngay, hoàn tác cả hai khi API lỗi. Khi bỏ shortlist thành công, danh sách và số đếm làm mới nền. Phản hồi cũ không ghi đè thao tác đã lưu.
- API PATCH, schema và dữ liệu cũ giữ nguyên. Giải pháp **Cần xem xét** mất điều kiện xuất hiện trong **Hồ sơ giải pháp** theo quy tắc hiện có.
- Kiểm thử checkout cách ly 123/123 PASS; kiểm thử liên quan 157/157 PASS. Lint, typecheck, Reviewer STRICT vòng 1 và kiểm định pha 1 đều PASS.
