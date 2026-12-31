# Chuyển API từ Render sang Northflank

Chỉ API chuyển chỗ. Web vẫn ở Vercel, database vẫn ở Supabase, không cần migration.

Trạng thái (2026-12-31): **đã dừng, API vẫn ở Render**. Gói free của Northflank chỉ mở region US Central và
London, còn database Supabase ở Singapore (`ap-southeast-1`). Region Singapore cần nâng lên gói trả theo dùng.
Các bước dưới đây chỉ dùng khi chấp nhận nâng gói hoặc chấp nhận độ trễ cao hơn.

## Cần biết trước

- Gói Sandbox (free) cho 2 service, không ngủ, cần thẻ để xác minh. Tài liệu Northflank ghi gói này
  không nên dùng cho ứng dụng production (`it should not be used for production applications`).
  Nên chuyển staging trước.
- Northflank build ngay khi có commit mới. Tài liệu không nhắc tới tùy chọn chờ GitHub CI đạt như
  `autoDeployTrigger: checksPass` của Render. Với production, hãy tắt CI của service và bấm build tay
  sau khi CI trên GitHub xanh.
- Mỗi môi trường chỉ chạy **một** instance, vì cache danh sách giải pháp nằm trong bộ nhớ API.
  Không để API trên Render và Northflank cùng phục vụ một database.
- Region không đổi được sau khi tạo project.

## 1. Tạo tài khoản và project

1. Đăng ký tại northflank.com, thêm thẻ, chọn gói Sandbox.
2. Kết nối GitHub, chỉ cấp quyền cho repo này.
3. Tạo project, region **Asia - Southeast** (`asia-southeast`, Singapore, cùng nơi với database Supabase).
   Region này không có trong gói Sandbox.

## 2. Tạo service

Tạo **Combined service**, mỗi môi trường một service:

| Mục | Staging | Production |
|---|---|---|
| Tên | `aih-staging-api` | `aih-api` |
| Nhánh | `staging` | `main` |
| Tự build khi có commit | bật | tắt |

Phần giống nhau:

| Mục | Giá trị |
|---|---|
| Build type | Dockerfile |
| Build context | `/` |
| Dockerfile path | `/apps/api/Dockerfile` |
| Port | `4000`, HTTP, public |
| Instances | 1 |
| Compute plan | `nf-compute-20` (0,2 vCPU, 512 MB) nếu gói free cho chọn |
| Health check | Readiness và liveness: HTTP, port `4000`, path `/health` |
| Initial delay | 60 giây |

Thử tại máy với 0,2 CPU và 512 MB: API mất khoảng 24 giây để sẵn sàng và dùng khoảng 85 MB RAM với database trống.

## 3. Biến môi trường (runtime)

Chép giá trị từ Render: service → Environment. Không ghi giá trị vào repo.

| Biến | Ghi chú |
|---|---|
| `APP_ORIGIN` | Giữ đúng giá trị hiện tại trên Render của từng môi trường |
| `DATABASE_URL` | Staging và production dùng database khác nhau, kiểm tra kỹ khi dán |
| `DATABASE_URL_SESSION` | Pooler cổng 5432, dùng khi lưu lịch đồng bộ |
| `SYNC_CRON_TOKEN` | Phải khớp secret `sync_cron_token` trong Supabase Vault |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Dán JSON trên **một dòng**, giữ nguyên các ký tự `\n` trong `private_key` |
| `GOOGLE_SHEET_ID` | |
| `GOOGLE_NEWS_SHEET_ID` | Tùy chọn, kèm bốn biến `GOOGLE_NEWS_IMAGE_TAB`, `_CHAT_TAB`, `_CLUSTER_TAB`, `_DEAL_TAB` nếu Render đang đặt |
| `TELEGRAM_BOT_TOKEN` | Tùy chọn |
| `TELEGRAM_WEBHOOK_SECRET` | Tùy chọn |
| `WEB_BASE_URL` | Tùy chọn, cần để gửi Telegram |

`NODE_ENV` và `PORT` đã có trong Dockerfile. Biến nào khác đang có trên Render thì chép theo.

## 4. Kiểm tra API mới

Mở địa chỉ dạng `https://<...>.code.run` mà Northflank cấp:

- `/health` trả `{"data":{"status":"ok"}}`
- `/ready` trả `{"data":{"status":"ready"}}` (đã nối được database)
- `/api/solutions` trả danh sách giải pháp

Cả ba đạt mới làm tiếp.

## 5. Chuyển lưu lượng (từng môi trường, staging trước)

1. **Render:** suspend service cũ của môi trường đó.
2. **Vercel** → Environment Variables: đổi `API_BASE_URL` thành địa chỉ `code.run`, không có `/` cuối.
   Staging dùng phạm vi Preview nhánh `staging`, production dùng phạm vi Production.
   **Redeploy web**, vì biến này được đọc lúc build.
3. **Supabase** của đúng môi trường đó, SQL Editor: đổi địa chỉ cho lịch đồng bộ.

   ```sql
   select vault.update_secret(
     (select id from vault.secrets where name = 'sync_api_base_url'),
     'https://<địa-chỉ>.code.run'
   );
   ```

4. **Telegram** (nếu dùng): đặt lại webhook sang địa chỉ mới. Đổi file env theo môi trường
   (`.env.staging.local` hoặc `.env.demo.local`).

   ```powershell
   pnpm --filter @aih/api exec tsx --env-file=../../.env.staging.local src/scripts/telegram-webhook.ts set --url https://<địa-chỉ>.code.run
   ```

## 6. Kiểm tra sau khi chuyển

- Web mở được danh sách và chi tiết giải pháp.
- Bấm đồng bộ tay trên web thành công (kiểm tra cả `APP_ORIGIN` lẫn quyền đọc Google Sheet).
- Chạy `select public.cron_sync();`, chờ vài phút, rồi xem `sync_logs` có lượt `cron` mới:

  ```sql
  select trigger_type, status, started_at from sync_logs order by started_at desc limit 3;
  ```

- Nhắn `/start` cho bot Telegram và nhận được trả lời.

## Quay lại Render

Chờ hạn mức Render được reset (đầu tháng), bật lại service, rồi làm lại bước 5 với địa chỉ `onrender.com`
và dừng service Northflank.
