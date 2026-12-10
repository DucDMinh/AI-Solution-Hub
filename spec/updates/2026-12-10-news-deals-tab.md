# Spec Update — CR-036 Tách tab Deal Giam Gia Chi Tiet

- Ngày 2026-12-10. User đã duyệt mẫu HTML và kế hoạch. Phase 1 hoàn tất kiểm tra.
- Spec version 8.0.0 → 9.0.0 (MAJOR). Theo `docs/SPEC_VERSIONING.md`, việc thay đổi nghĩa của R-48 (danh sách deal và lọc chuyển sang tab riêng) cần tăng MAJOR.
- Trigger `feature-update`. Phân loại MODIFY, tiếp nối CR-035.

## Thay đổi yêu cầu

- R-43 có bốn tab theo thứ tự **Cụm tin**, **Deal Giam Gia Chi Tiet**, **Model Ảnh**, **Chat & Sub**. Cụm tin vẫn mở mặc định.
- R-48 đặt nội dung từ `Bai Tong Hop Chi Tiet` trong thẻ cụm để xem nhanh thay đổi trong ngày. Hiển thị nguyên xuống dòng và link an toàn theo R-49. Dùng nút **Xem deal chi tiết** để mở tab deal và chọn sẵn `Ma Cum Tin`.
- R-48 chuyển danh sách deal sang tab riêng, cho phép xem tất cả hoặc lọc theo mã cụm hay nhóm. Lọc chạy trên toàn bộ dữ liệu đã đồng bộ, kể cả deal thuộc các cụm ở ngoài trang Cụm tin đang xem. Bỏ mã đang chọn để lọc nhóm trên tất cả các cụm.
- R-43 và R-37 bổ sung API đọc công khai `GET /api/news/deals`. Phản hồi phân trang gồm mã cụm mỗi deal, dữ liệu deal, thông tin phân trang và mốc đồng bộ. Lọc phía máy chủ trước khi phân trang. Duy trì cấu trúc `GET /api/news/clusters` và `GET /api/news`.
- §13 mục 15 cập nhật vị trí bộ lọc nhóm. Mục 29 ghi phạm vi CR-036.

## Ảnh hưởng

- Web `/news`: bộ điều hướng tab, thẻ cụm, hiển thị bài tổng hợp, bộ lọc và danh sách deal.
- API và contracts Tin tức: thêm đường đọc và kiểu phản hồi phân trang cho danh sách deal. Dùng dữ liệu sẵn có từ `news_clusters` và `news_deals`.
- Đồng bộ Sheets tiếp tục đọc bốn tab theo R-43 và R-47. Thay đổi này dùng schema và migration hiện tại.

## Handoff kiểm thử

Scope 42 ghi nhận triển khai, gồm chuyển tab từ mã cụm, lọc nhóm qua nhiều cụm, hiển thị bài tổng hợp và hồi quy các API, liên kết và bảng giá của CR-035. Scope 41 lưu bản trước triển khai.
