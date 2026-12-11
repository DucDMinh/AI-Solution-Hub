# Spec Update — CR-049 Tìm kiếm và lọc đồng thời trong tab Deal

- Spec **12.0.0 → 12.1.0 (MINOR)**. Trigger `feature-update`. Người dùng duyệt HTML v2 ngày 2026-12-11.
- **R-48.** Thanh lọc có ô tìm kiếm và hai dropdown Cụm tin, Nhóm theo mẫu. Cụm tin hiển thị mã và tiêu đề. Hai menu hỗ trợ chuột, cảm ứng và bàn phím ở desktop, tablet và mobile. Đổi một trong ba điều kiện giữ hai điều kiện còn lại và về trang đầu. Xóa lọc đặt lại cả ba.
- **R-43.** `GET /api/news/deals` nhận `q` tối đa 200 ký tự sau khi trim. Mỗi từ phải khớp trên tên, nhà cung cấp, cách nhận hoặc điều kiện. So khớp không phân biệt hoa thường và dấu tiếng Việt. Ký tự đặc biệt được so theo nghĩa đen. Từ khóa, mã cụm và nhóm kết hợp AND trước khi đếm và phân trang.
- **Metadata cụm.** `GET /api/news/cluster-options` cung cấp mã, tiêu đề và ngày theo thứ tự mới nhất trước. Web lấy các trang metadata để chọn được cả cụm cũ. Danh sách thay đổi trong lúc menu mở vẫn giữ mục đang trỏ theo mã. Nếu cụm đã chọn biến mất, web giữ mã hiện tại và cho chọn lại hoặc xóa lọc.
- **Chi tiết deal.** Xem deal vẫn định danh bằng mã cụm và `position`. Xác nhận lại cùng một lựa chọn giữ chế độ xem đúng một deal. Đổi một tiêu chí thoát chế độ này. Link nguồn trong tab chi tiết giữ nguyên. Không đổi Sheet, schema hoặc quy trình đồng bộ.
- **Bàn giao.** Scope **59** nối tiếp scope 58. Reviewer STRICT vòng 2 và kiểm định pha 1 PASS. Toàn bộ 940 kiểm thử trong 66 tệp PASS, cùng 68 kiểm thử tập trung, lint, typecheck, build cách ly, Chrome và kiểm tra đọc PostgreSQL.
