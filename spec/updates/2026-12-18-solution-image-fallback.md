# Spec Update — CR-069 · Ảnh bìa giải pháp

- **Ngày** 2026-12-18
- **Phiên bản** 23.2.0 → 23.3.0 (MINOR)
- **Test scope** 85 → 86 (kế hoạch) → 87 (Phase 1, `partial`) → 88 (Phase 2, `complete`)
- **Trigger** `feature-update` (MODIFY)
- **Trạng thái** Hai giai đoạn đã triển khai và qua review. Phase 2 thực hiện các yêu cầu đã phát hành trong 23.3.0.

Nguồn yêu cầu là change request CR-069. Mốc kiểm phiên bản là `origin/staging` tại `9de196a1417e644fa570e63dae1929beeded3bec` (scope 85).

## Phase 1 · Placeholder trên giao diện

- **R-20, R-24, R-55** — Thẻ lưới và hàng danh sách ở Home/Thư viện, Xem nhanh, đầu Chi tiết và gallery dùng placeholder 16:9 khi thiếu ảnh hoặc ảnh tải lỗi. Mẫu dùng màu theo lĩnh vực/công nghệ, chữ viết tắt hoặc tên ngắn, và nhãn truy cập bắt đầu bằng “Chưa có ảnh”. Nút đóng Xem nhanh có vùng riêng trên ảnh hoặc placeholder. Người xem vẫn có thể chọn ảnh còn dùng được trong gallery.
- **R-33** — Khi bật ảnh trong Hồ sơ, bản xem trước và bản in A4 cùng dùng placeholder nếu ảnh Sheet thiếu hoặc lỗi. Nút in giữ giới hạn chờ ảnh hiện tại. Khi tắt ảnh, bỏ dải ảnh.
- **Nghiệm thu** — Lightbox chỉ mở sau khi ảnh chính tải thành công. Khi ảnh phóng to tải lỗi, dialog đóng và trả focus về nút phóng to. Build, lint và typecheck PASS. `pnpm run test --exclude '**/.tmp/**' --maxWorkers=3` có 1.528 test PASS và 29 skip theo điều kiện. Chrome chạy bản build production cục bộ đạt 38/38 ca ở 375, 1024, 1280 và 1536 px. Đã kiểm hai PDF A4 khi bật và tắt Ảnh. Reviewer vòng 2 STRICT PASS và spec-validator COMPLETE/PASS.

## Phase 2 · Ảnh bìa từ metadata trang nguồn

Scope 88 bàn giao Phase 2 cùng các kiểm tra hồi quy của Phase 1.

- **R-10, R-16** — Sau khi đồng bộ Solutions thành công, tác vụ nền xét giải pháp hiện diện trong Sheet, thiếu ảnh cột Q và có nguồn. Duyệt link theo thứ tự trong `sources_json`, lấy `og:image` hoặc `twitter:image` hợp lệ đầu tiên. Chỉ kết nối HTTP(S) tới IP công khai đã kiểm tra, kể cả qua chuyển hướng. Giới hạn số trang, đồng thời, chuyển hướng, thời gian và kích thước phản hồi. Lưu thời điểm thử và áp dụng khoảng nghỉ. Lỗi được ghi tổng hợp nội bộ trong `sync_logs`. Phản hồi đồng bộ và trạng thái chính độc lập với tác vụ này.
- **R-20, R-24, R-33, R-55** — API trả `autoCoverUrl` tùy chọn và giữ `imageUrl` là ảnh Sheet. Giao diện dùng ảnh Sheet trước, ảnh tự lấy kế tiếp khi Sheet thiếu, rồi placeholder nếu ảnh thiếu hoặc tải lỗi. Xem nhanh và Chi tiết hiện nhãn “Ảnh từ nguồn” sau khi ảnh tự lấy tải thành công. Bản xem trước và bản in Hồ sơ dùng ảnh Sheet hoặc placeholder.
- **R-52** — Lưu URL gốc trong `auto_cover_url`. Truy vấn phục vụ giải pháp chỉ lấy cột này khi đọc dữ liệu đầy đủ. Giữ cột ngoài chỉ mục nhẹ. Đồng bộ giữ quyền ghi ngược Sheet ở cột E, lưu ảnh tự lấy độc lập với `images_json`.

Mỗi đợt thử tối đa 8 trang nguồn, 2 kết nối đồng thời và kéo dài tối đa 8 giây. Mỗi nguồn có tối đa 3 giây tính cả DNS và chuyển hướng, tối đa 2 chuyển hướng và 256 KiB HTML sau giải nén. Thử lại mỗi giải pháp sớm nhất sau 24 giờ.

Migration `0012_auto_cover_source_image.sql` đã qua 6 ca trên Postgres 16 cục bộ. Trước khi push bản phát hành staging, đặt `DATABASE_URL` từ `DATABASE_URL_STAGING` đã xác minh trỏ đúng DB staging độc lập với production, rồi chạy `pnpm run db:migrate`. Sau khi staging chạy bản mới, smoke test lịch đồng bộ qua `pg_cron` và thời gian phản hồi `pg_net`. Production dùng cùng migration khi promote.
