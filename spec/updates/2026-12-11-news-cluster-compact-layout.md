# Spec Update — CR-048 Giao diện Cụm tin theo ảnh mẫu

- Spec 11.1.0 → 12.0.0 (MAJOR, sửa mô tả R-43 và bỏ hai phần hiển thị đã có trong R-48).
- Người dùng duyệt ngày 2026-12-11. Phạm vi là nội dung tab Cụm tin.
- Danh sách cụm ở trái và panel ở phải trên desktop. Panel có hai ô tóm tắt như mẫu, rồi đến hai nhóm card deal dạng hàng. Bỏ Bài tổng hợp chi tiết và link ngoài trong card cụm.
- Giữ Xem deal để mở đúng deal theo mã cụm + position. Link nguồn vẫn nằm trong tab Deal Giảm Giá Chi Tiết và tuân R-49. Giữ dữ liệu API, Sheet và schema theo R-47.
- Kiểm tra bằng fixture với hai nhóm, tên và giá dài, 375/768/1280 px và ảnh chụp desktop đối chiếu với ảnh mẫu đã lưu.
- Phát hành scope 58 với spec 12.0.0 sau khi Reviewer STRICT và Spec Validator pha 1 đều PASS.

## Xác minh

- Toàn bộ 931/931 kiểm thử trong 66 tệp và 57/57 kiểm thử Tin tức PASS. Lint, typecheck và build production đều exit 0.
- Chrome với dữ liệu giả xác nhận hai nhóm deal song song trên desktop 1650 px. Ở 375, 768 và 1280 px, chuỗi 170 ký tự liền không gây cuộn ngang. Nút **Xem deal** có vùng chạm 44 px ở 375 và 768 px.
- Kiểm tra xác nhận hai ô tóm tắt vẫn hiển thị, card cụm đã bỏ bài tổng hợp và link ngoài, **Xem deal** mở đúng deal và link nguồn vẫn hoạt động trong tab chi tiết.
