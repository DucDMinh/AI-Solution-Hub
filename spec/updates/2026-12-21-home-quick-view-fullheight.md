# Spec Update — CR-073 · Xem nhanh nổi bật hơn, chạy suốt chiều cao trang (không nằm dưới banner)

- **Ngày** 2026-12-21
- **Phiên bản** 23.4.1 → 23.5.0 (MINOR)
- **Test scope** 91 → 92
- **Trigger** `feature-update` (MODIFY UI, sửa R-55)
- **Trạng thái** Spec đã cập nhật và phát hành; triển khai chờ build (change doc `spec/changes/2026-12-21-home-quick-view-fullheight.md` còn `pending`).

Nguồn yêu cầu: user báo qua `/change`: làm nổi bật hơn phần Xem nhanh bên cạnh, và cho phần Xem nhanh chạy từ đầu trang tới cuối trang, không để dưới banner. Mockup: `spec/changes/assets/2026-12-21-home-quick-view-fullheight.webp`. Mốc kiểm scope: `origin/staging` (scope 91), nên cấp 92.

Quyết định đã chốt với user (checkpoint duyệt plan):
- Áp dụng cho cả Home và Thư viện (cùng dùng component `LibraryScreen`).
- Đầu bảng nằm ngay dưới thanh trên cùng (ô tìm kiếm, trạng thái đồng bộ), ngang mép trên banner.
- Mức "nổi bật hơn": vừa, theo mockup.

## Requirements

- **R-55 (SỬA)** — Mục "Xem nhanh" đổi bố cục từ 1280px: bảng neo mép phải cửa sổ, đầu bảng ngay dưới topbar và chạy tới đáy cửa sổ, không còn nằm dưới banner và bộ lọc. Nội dung màn (banner, số liệu, bộ lọc, danh sách, phân trang) co lại nằm bên trái bảng. Bảng có nền trắng, viền và bóng đổ sang trái để tách khỏi nội dung theo token NTA (R-53, R-54); bài đang mở được đánh dấu bằng viền nhấn trên thẻ bên trái. Hành vi CR-071 (không tự mở lại khi đổi trang/lọc/tìm kiếm) và kiểu phủ lên màn dưới 1280px không đổi.

## Ảnh hưởng

- Home và Thư viện từ 1280px khi bảng Xem nhanh mở. Khi bảng đóng, màn trở về bố cục đầy chiều rộng như cũ.
- Dưới 1280px: giữ kiểu phủ lên màn kèm nền mờ như R-55 trước đó.
- Không đổi contract API, dữ liệu (`SolutionDTO`), hành vi Xem đầy đủ, Thích, Rút gọn, Đã đọc, focus, Esc/X.
- Cuộn danh sách không làm bảng Xem nhanh cuộn theo.
- Tài liệu as-built (`docs/DESIGN.md`) chưa cập nhật ở bước này; cập nhật sau khi build (reconcile).
