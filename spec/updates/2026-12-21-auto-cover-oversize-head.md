# Spec Update — CR-072 · Trang nguồn vượt giới hạn dung lượng vẫn lấy ảnh từ phần đầu
- **Ngày** 2026-12-21
- **Phiên bản** 23.4.0 → 23.4.1 (PATCH)
- **Test scope** 90 → 91
- **Trigger** `bug-fix`
- **Trạng thái** Đã triển khai và qua Reviewer STRICT PASS (vòng 1).
Nguồn yêu cầu: user xác nhận "mọi bài viết mất ảnh đều phải có thể tự lấy ảnh từ link nguồn" sau khi kiểm CR-070. Mốc kiểm scope: `origin/staging` (scope 85), local 90, nên cấp 91.
## Requirements
- **R-16 (LÀM RÕ, đoạn CR-069 "Lấy ảnh bìa từ nguồn")** — thêm một câu: trang nguồn vượt giới hạn dung lượng thì chỉ đọc phần đầu tới giới hạn rồi tìm ảnh trong phần đã đọc, không coi là lỗi. Ngưỡng 256 KiB sau giải nén không đổi.
## Ảnh hưởng
- Trước: khi HTML sau giải nén vượt 256 KiB, bộ tải ném `too_large` và bỏ cả nguồn, dù `og:image`/`twitter:image` nằm trong `<head>`. Sau: đọc đúng 256 KiB đầu, hủy kết nối ngay, rồi trích ảnh.
- Đo trên DB local (33 giải pháp chưa có ảnh Sheet, chỉ đọc, GET nguồn công khai): 15/33 → 20/33 có ảnh. 13 bài còn lại: HTTP 403 (5 bài), không có metadata ảnh (6), HTTP 429 (1), hết thời gian (1) — ngoài phạm vi.
- Giữ: giới hạn bộ nhớ sau giải nén (chống gzip/deflate/br bomb), timeout mỗi nguồn gồm mọi hop, deadline, tối đa 2 chuyển hướng, kiểm IP công khai, không credentials, `User-Agent: AI-Solution-Hub/1.0`, ngân sách/đồng thời/nghỉ 24 giờ, thứ tự nguồn.
- Mã lỗi `too_large` bị bỏ khỏi kiểu `AutoCoverFailure` vì không còn nơi nào ném.
