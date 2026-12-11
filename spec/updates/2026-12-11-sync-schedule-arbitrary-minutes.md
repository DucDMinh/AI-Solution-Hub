# Spec Update — CR-043 Lịch đồng bộ cho phép giờ tuỳ ý, không bắt buộc cùng số phút

- Ngày 2026-12-11
- Spec version 10.0.0 → 10.1.0 (MINOR — mở rộng tập giá trị hợp lệ, lịch cũ cùng phút vẫn hợp lệ và đọc được; không bỏ requirement nào)
- Trigger `feature-update`
- Phân loại **MODIFY** (đổi hành vi R-44/R-45)

## Yêu cầu

- Khối "Lịch tự động" (R-45) cho phép 1–3 mốc giờ Việt Nam, mỗi mốc tự chọn cả **giờ và phút độc lập** (ví dụ `08:00`, `14:30`, `20:15`). Bỏ yêu cầu "cùng một phút" của CR-028.
- Giữ nguyên mọi ràng buộc còn lại: đúng dạng `HH:mm` (00:00–23:59), 1–3 mốc, không trùng mốc (so theo tổng phút trong ngày), sắp tăng nghiêm ngặt theo giờ:phút. Sai → `400 VALIDATION_ERROR` nêu lý do, không ghi DB.
- Lịch cũ dùng chung một phút (gồm mặc định `08:15/14:15/20:15`) vẫn đọc và sửa được sau nâng cấp, không mất lịch.

## Phân tích cơ chế (pg_cron không biểu diễn được nhiều cặp giờ:phút trong 1 job)

Biểu thức cron 5 trường `M H1,H2,H3 * * *` chỉ có **một** trường phút dùng chung; ghép các phút khác nhau (vd `0,30 1,7,13 * * *`) sẽ tạo lượt chạy thừa ở tổ hợp giờ×phút không mong muốn.

### Phương án A — Nhiều job pg_cron, mỗi mốc một job (ĐỀ XUẤT)

- Cụm job theo vị trí mốc đã sắp xếp: mốc 1 = `sheet-sync-3x` (**giữ nguyên tên job cũ**), mốc 2 = `sheet-sync-2`, mốc 3 = `sheet-sync-3`; mỗi job biểu thức `M H * * *` UTC riêng, cùng gọi `POST /api/sync/cron` qua function `public.cron_sync()` như hiện tại.
- API đọc/sửa theo cụm: `GET` đọc toàn cụm từ `cron.job`; `POST` (pool session `DATABASE_URL_SESSION`) `alter_job` mốc 1, `cron.schedule` tạo mốc 2/3 khi cần, `cron.unschedule` job thừa khi giảm số mốc, rồi đọc lại toàn cụm xác nhận.
- Chuyển đổi dữ liệu (migration): ở DB cũ chỉ có `sheet-sync-3x` dạng `M H1,H2,H3 * * *` — `GET` vẫn parse được như CR-028 (chế độ cũ); **lần lưu đầu tiên** sau nâng cấp chuyển cụm sang mỗi mốc một job. Script setup sửa để chỉ tạo cụm mặc định khi cài mới (chưa có job nào trong cụm, mặc định 08:15/14:15/20:15 mỗi mốc một biểu thức) — chạy lại không ghi đè và không tạo thêm job ở DB cũ lẫn DB đã chuyển cụm (kể cả khi người dùng đã giảm xuống 1 mốc).
- Trường `cron` trong response giữ kiểu chuỗi: chế độ cũ là biểu thức duy nhất; chế độ cụm thì nối các biểu thức bằng `; ` theo thứ tự mốc.
- **Tradeoff:** không thêm bảng/schema nghiệp vụ (không cần Drizzle migration mới); tổng tối đa 4 job (3 đồng bộ + 1 dọn lịch sử) ≤ giới hạn khuyến nghị 8 của Supabase free. Phức tạp tập trung ở API: ghi nhiều lệnh `cron.*` không atomic — hỏng giữa chừng có thể để lại cụm dở dang, nhưng `GET` phản ánh đúng trạng thái thật trong DB và lưu lại lần nữa là sửa được; `500 SYNC_SCHEDULE_VERIFY_MISMATCH` giữ vai trò không báo thành công giả. Rollback về code cũ sau khi đã chuyển cụm có phút khác nhau phải xoá tay job mốc 2/3 và chọn lại một phút chung cho mốc 1 (README ghi bước rollback).
- Khả năng test local: logic dựng/parse biểu thức từng mốc và validate ở `@aih/core` test bằng vitest như hiện tại; API test bằng mock pool (đã có mẫu ở CR-028). Chạy thật pg_cron chỉ kiểm chứng được thủ công trên Supabase staging (như CR-027/CR-028, local không có pg_cron).

### Phương án B — 1 job "tick" mỗi phút + bảng cấu hình giờ trong DB (KHÔNG chọn)

- Job `* * * * *` gọi function kiểm tra giờ hiện tại (VN) với bảng cấu hình mới (vd `sync_schedule_config`) rồi mới `net.http_post` khi khớp mốc. Cần Drizzle migration thêm bảng, đổi nguồn đọc lịch từ `cron.job` sang bảng cấu hình, sửa script setup (seed mặc định một lần từ job cũ, không ghi đè khi chạy lại), và trường `cron` mất ý nghĩa hiển thị.
- **Tradeoff:** chỉ 1 job đồng bộ, mở rộng số mốc sau này dễ hơn (nhưng yêu cầu chốt cứng 1–3 mốc nên không cần); đổi lại logic khớp giờ nằm trong SQL khó test bằng vitest, `cron.job_run_details` phình với 1.440 lần tick/ngày (job dọn lịch sử phải chạy dày hơn), thêm bảng + migration + câu hỏi seed/rollback hai chiều. Độ phức tạp và rủi ro vận hành cao hơn A mà không có lợi ích tương xứng với giới hạn 1–3 mốc.

### Phương án bị loại khác

- Một job cho mỗi **nhóm cùng phút** (vd `08:00`+`14:00` chung một job, `20:15` một job): số job ít hơn A nhưng tên job không ổn định theo phút, cụm job thay đổi cấu trúc mỗi lần sửa lịch — khó đọc/kiểm chứng hơn A.

## Ảnh hưởng

- **Req:** SỬA R-44 (một job duy nhất → cụm mỗi mốc một job, giữ tên `sheet-sync-3x` cho mốc 1), R-45 (bỏ "cùng một phút", quy tắc áp dụng theo cụm, tương thích lịch cũ, rollback); thêm §13 mục 30. Không đổi R-02 (route schedule vẫn công khai không token), R-10 (mặc định 08:15/14:15/20:15 giờ giữ nguyên khi cài mới), R-16 (không còn nút thủ công, giữ nguyên), §13 mục 20/21 chỉ bị thay phần cơ chế job và ràng buộc cùng phút.
- **API:** `GET/POST /api/sync/schedule` giữ nguyên đường dẫn, body `{times:["HH:mm",…]}` và tập mã lỗi 400/409/503/500; ngữ nghĩa `cron` mở rộng (nối bằng `; ` ở chế độ cụm) và `POST` được tạo/xoá job mốc 2/3 trong cụm. `POST /api/sync/cron` không đổi.
- **DB/vận hành:** không đổi schema nghiệp vụ (không migration Drizzle); sửa script versioned `packages/db/sql/supabase-cron-sync.sql` (chỉ tạo cụm khi cài mới) — DB staging/prod hiện tại **không cần chạy SQL chuyển đổi bắt buộc** vì chuyển cụm xảy ra ở lần lưu đầu qua API; chạy lại script mới trên DB cũ/đã chuyển cụm là no-op. Vẫn cần kiểm chứng thủ công trên staging sau deploy (xem task).
- **UI:** khối "Lịch tự động" giữ cấu trúc (input `type=time` đã cho chọn phút độc lập); chỉ bỏ mọi chữ nhắc "cùng một phút" (nếu có) và test lưu mốc khác phút.

## Trạng thái phát hành

- Chưa implement tại thời điểm phát hành (đang chờ user duyệt plan). `spec/test-scope/current.json` **chưa sinh** ở bước lập kế hoạch — sinh sau khi task PASS theo `.agent/spec-publish.md` (dự kiến `scopeVersion` 52, số chốt tại thời điểm sinh).
