# Spec Update — 2026-12-09 supabase-pg-cron-sync

**spec_version:** 6.2.0 → 6.3.0 (MINOR)
**Trigger:** feature-update
**Requirements:** SỬA R-10 (lịch sync), SỬA R-02 (ngoại lệ token), làm rõ R-37/R-38; THÊM **R-44** (tự động đồng bộ bằng Supabase pg_cron); THÊM §13 mục 20.
**Change request:** CR-027 (thay CR-010/CR-011 đã huỷ vì chi phí Render Cron Job).

## Thay đổi

- Lịch tự động chạy **trong database Supabase** bằng `pg_cron` + `pg_net` (miễn phí), không dùng Render Cron Job/worker trả phí.
- Một cron job duy nhất `15 1,7,13 * * *` UTC = **08:15 / 14:15 / 20:15 giờ Việt Nam** (VN không DST).
- Thêm `POST /api/sync/cron` yêu cầu header `x-sync-token` khớp env `SYNC_CRON_TOKEN`:
  - thiếu header → `401 SYNC_CRON_UNAUTHORIZED`, sai token → `403 SYNC_CRON_FORBIDDEN`, API chưa cấu hình token → `503 SYNC_CRON_NOT_CONFIGURED` (fail-closed).
  - so sánh token thời gian hằng, không log token, không đưa token vào bundle web.
- Lượt tự động dùng chung `runSync`: chung advisory lock, chung dòng `sync_logs` với `trigger_type='cron'`, chung `409 SYNC_RUNNING`, chung guard 30% dòng lỗi (R-14), chung kết quả Solutions + Tin tức (R-43). Không có retry tự động.
- `POST /api/sync` (gọi tay) giữ nguyên: không token, contract không đổi — đường dự phòng curl/script.
- `trigger_type` là `varchar(16)` đã hỗ trợ `cron` → **không migration**.
- Lịch nằm trong **script SQL versioned** trong repo; tạo job chỉ khi chưa có (`where not exists (select 1 from cron.job where jobname = …)`) nên deploy lại không ghi đè lịch user đã sửa. Không cài cron ở DB local/dev.
- Token/URL API lưu ở **Supabase Vault**, không hardcode, **không nằm trong `cron.job.command`** (command lưu plaintext): dùng function `security definer` (`public.cron_sync()`, `set search_path=''`, `revoke all … from public, anon, authenticated`), cron command chỉ `select public.cron_sync();`.
- `pg_net` là **async**, timeout mặc định 2000ms → đặt `timeout_milliseconds := 120000` cho cold start Render free; response ở `net._http_response`, giữ ~6 giờ rồi tự xoá, không retry.
- `cron.job_run_details` không tự xoá → thêm job cleanup thứ 2 (`0 20 * * *` UTC = 03:00 VN, xoá bản ghi > 7 ngày) trong cùng script; tổng 2 job.
- Kiểm chứng vận hành: `cron.job`, `cron.job_run_details`, `net._http_response`, `sync_logs`/màn Đồng bộ; README ghi lệnh kiểm tra và cách đổi giờ.
- **Pinger ngoài miễn phí (chống Supabase pause):** dùng dịch vụ free (cron-job.org/UptimeRobot) gọi `GET /health` của API **1 lần/ngày** để project Supabase không bị pause sau ~7 ngày ít hoạt động. Đây là bước vận hành, không phải cron trong DB và không tốn phí. Nếu không có pinger thì rủi ro pause vẫn còn: project bị pause, cron không chạy và không chạy bù (README ghi rõ).

## Ảnh hưởng

- `apps/api/src/modules/sync/routes.ts` (route cron), `service.ts` (`trigger_type` tham số hoá), module xác thực token mới; `apps/api/src/app.ts` (inject token cho test).
- `packages/db/sql/supabase-cron-sync.sql` (mới) + README hướng dẫn.
- Docs: `docs/API_SPEC.md` §6, `docs/DESIGN.md` (luồng tự động), `README.md` (setup/verify/đổi giờ/giới hạn).
- Test: `apps/api/src/__tests__/api-sync-cron.test.ts` (thiếu/sai/đúng token, 409 khi đang chạy, `trigger_type='cron'`), giữ `api-sync.test.ts`.
- Không đổi schema DB, không đổi hành vi đọc Sheet A–U, không đổi API contract của `POST /api/sync`/`GET /api/sync/status`.
