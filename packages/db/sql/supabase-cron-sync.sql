-- packages/db/sql/supabase-cron-sync.sql — CR-027 (R-44): tự động đồng bộ bằng Supabase pg_cron + pg_net.
--
-- CHẠY THỦ CÔNG bằng role `postgres` qua session mode (cổng 5432) trên Supabase staging/prod.
-- KHÔNG chạy ở local/dev; KHÔNG chạy qua pooler pgbouncer (pgbouncer không cho `cron.*`).
-- Script idempotent: chạy lại KHÔNG ghi đè lịch đã sửa tay (chỉ tạo job khi chưa có job cùng tên).
--
-- Đã kiểm chứng trên staging: pg_cron 1.6.4 + pg_net 0.20.4; role `postgres` chạy được
-- cron.schedule / cron.alter_job / cron.unschedule; cron.job đang rỗng.

-- ── 1) Extensions (miễn phí, bật một lần) ────────────────────────────────────────────
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Kiểm timezone của database: pg_cron tính lịch theo timezone này (Supabase mặc định UTC).
--   show timezone;

-- ── 2) Vault secrets — TẠO TAY MỘT LẦN (script này không đụng giá trị thật) ─────────
--   select vault.create_secret('<token ngẫu nhiên, cùng giá trị với SYNC_CRON_TOKEN của API>', 'sync_cron_token');
--   select vault.create_secret('https://<tên-render>.onrender.com', 'sync_api_base_url');
-- Đổi giá trị:  select vault.update_secret('sync_cron_token', '<token mới>');
-- Base URL không có dấu '/' cuối. Token chỉ nằm ở Vault + env API; `cron.job.command`
-- chỉ chứa `select public.cron_sync();` nên không lộ token.

-- ── 3) Function gọi API ──────────────────────────────────────────────────────────────
-- security definer: caller thường không đọc được Vault, owner (postgres) mới đọc được.
-- search_path rỗng: mọi tham chiếu đều schema-qualified, không phụ thuộc search_path.
create or replace function public.cron_sync()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  base_url text;
  token text;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'sync_api_base_url';
  select decrypted_secret into token from vault.decrypted_secrets where name = 'sync_cron_token';
  if base_url is null or token is null then
    raise exception 'thiếu vault secret: sync_api_base_url / sync_cron_token';
  end if;
  -- pg_net ASYNC: trả request_id ngay, gửi request sau khi transaction commit.
  -- timeout 120s cho cold start Render free (mặc định pg_net chỉ 2000ms).
  -- Response lưu ở net._http_response (giữ ~6h rồi tự xoá); pg_net KHÔNG retry.
  -- Lượt chạy tiếp tục trong API dù database timeout — kết quả vẫn xem ở sync_logs.
  perform net.http_post(
    url := rtrim(base_url, '/') || '/api/sync/cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-token', token),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$function$;

-- Không cho public/anon/authenticated gọi function; role postgres (owner) vẫn chạy được từ cron.
revoke all on function public.cron_sync() from public, anon, authenticated;

-- ── 4) Hai job — chỉ tạo khi chưa có, không ghi đè lịch đã sửa ───────────────────────
-- Lịch UTC = giờ Việt Nam trừ 7 giờ (không có DST):
--   sheet-sync-3x:    15 1,7,13 * * *  = 08:15 / 14:15 / 20:15 giờ VN.
--   trim-cron-history: 0 20 * * *      = 03:00 giờ VN (dọn cron.job_run_details > 7 ngày;
--                     bảng này không tự xoá; tổng 2 job, dưới ngưỡng khuyến nghị ≤ 8).
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'sheet-sync-3x') then
    perform cron.schedule('sheet-sync-3x', '15 1,7,13 * * *', 'select public.cron_sync();');
  end if;
  if not exists (select 1 from cron.job where jobname = 'trim-cron-history') then
    perform cron.schedule('trim-cron-history', '0 20 * * *',
      'delete from cron.job_run_details where start_time < now() - interval ''7 days'';');
  end if;
end;
$$;

-- ── 5) Rollback (chạy tay khi cần) ───────────────────────────────────────────────────
--   select cron.unschedule('sheet-sync-3x');
--   select cron.unschedule('trim-cron-history');

-- ── 6) Verify sau khi chạy ───────────────────────────────────────────────────────────
--   select jobname, schedule, command, active from cron.job order by jobname;
--   select jobid, status, return_message from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 3;  -- kỳ vọng 200
--   select trigger_type, status, started_at from sync_logs order by started_at desc limit 3;  -- kỳ vọng 'cron'
