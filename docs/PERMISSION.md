# AI Solutions Hub — Access & Permission Rules

- **Status:** As-built đến CR-060
- **Updated:** 2026-12-09
- **Requirements:** `SPECIFICATIONS.md` R-02, R-26..R-29, R-32, R-44, R-45

> Web và API nghiệp vụ mở theo CR-004. Cron và webhook Telegram xác thực qua header dành riêng cho từng route. Hệ thống không có đăng nhập, tài khoản hay phiên.

## 1. Access Model

- Ai truy cập được web hoặc API đều có toàn quyền nghiệp vụ.
- Không có chế độ chỉ xem.
- Không có:
  - đăng ký/tạo/mời/xóa người dùng;
  - roles, role-based route matrix, ownership;
  - cổng khách hàng/đối tác;
  - approval workflow cho evaluation.
- Web không gác route: mọi trang mở thẳng. `/login` và `/account` redirect tạm thời (307) về `/`.
- Bảng `app_users`, `auth_sessions` còn trong DB (gồm hash đã lưu) nhưng app không dùng. Xem `docs/ERD.md`.
- API khởi động không cần `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`.

## 2. Rủi ro đã được chấp nhận

Web Vercel và API Render công khai trên internet (`SPECIFICATIONS.md` §13 mục 14):

- Ai có link web, hoặc gọi thẳng API, đều xem được mọi giải pháp, đánh giá, ghi chú nội bộ, shortlist, trạng thái Thích, trạng thái Đã đọc và nhật ký đồng bộ (kể cả thông báo lỗi dòng Sheet).
- Ai cũng sửa/ghi đè được feasibility, ghi chú, shortlist, trạng thái Thích và trạng thái Đã đọc. Không biết ai sửa, không có lịch sử đánh giá và app không có backup/restore, nên giá trị bị ghi đè không khôi phục được từ app.
- Ai cũng chạy được đồng bộ Google Sheet, gồm cả việc lưu trữ (archive) mục không còn trong Sheet. Khóa chống chạy đồng thời và guard 30% dòng lỗi (R-14) vẫn còn.
- Không endpoint nào giới hạn tần suất gọi; có thể bị gọi lặp, tốn quota Google Sheets và tài nguyên hosting.
- Ai cũng đổi được giờ sync tự động qua `POST /api/sync/schedule` (CR-028) — hỏng lịch chỉ làm lượt chạy sai giờ, sửa lại được; sync một chiều Sheets → DB, guard chống chạy trùng và guard 30% dòng lỗi (R-14) vẫn còn nên không mất dữ liệu.
- Kiểm tra Origin **không phải** kiểm soát truy cập: request không có header `Origin` (curl, script) vẫn được chấp nhận.
- Repo không khai báo `robots.txt`/`noindex`, nên công cụ tìm kiếm có thể tìm thấy trang web.

## 3. Guard Order

1. **Request parsing + size limits**.
2. **Origin check** cho mutation `/api/*`: `Origin` lạ → `403 ORIGIN_DENIED`; không có `Origin` thì cho qua.
3. **Runtime input validation** bằng shared schemas.
4. **Business invariant guards** theo route.
5. **Domain transaction/handler**.
6. **Typed response + sanitized error/log**.

Không có session guard, role guard hay ownership guard. Chỉ có hai kiểm tra header cho cron và webhook, cùng bộ đếm trong bộ nhớ giới hạn tin trả lời của bot Telegram (`reply-limit.ts`, R-36); không route nào khác giới hạn tần suất.

## 4. Routes

| Route | Access |
|---|---|
| `GET /api/solutions`, `GET /api/solutions/:id` | Công khai |
| `PATCH /api/solutions/:id/evaluation` | Công khai + Origin check |
| `POST /api/sync` | Công khai + Origin check |
| `POST /api/sync/cron` | Bắt buộc header `x-sync-token` (CR-027) |
| `POST /api/telegram/webhook` | Bắt buộc header `X-Telegram-Bot-Api-Secret-Token` (CR-060); xác thực trước khi đọc body và truy cập DB |
| `GET /api/sync/status`, `GET /api/tags` | Công khai |
| `GET /api/sync/schedule`, `POST /api/sync/schedule` | Công khai, không token (CR-028 — đổi giờ sync không cần xác thực) |
| Tag mutations, portfolio APIs | Chưa implement; contract trong `docs/API_SPEC.md` cũng không xác thực |
| `/health`, `/ready` | Công khai, không chứa business data |
| `/api/auth/*` | Không tồn tại (`404`) |
| Worker Cron/Outbox/notification/export/backup jobs | Chưa implement; chạy nội bộ, không phải public route |

## 5. Business Invariants

Các invariant này áp dụng cho mọi caller. Mục 5.2, 5.5, 5.6 gồm phần thiết kế đang hoãn (CR-002).

### 5.1 Đánh giá, Danh sách rút gọn, Thích và Đã đọc

- Được đổi `feasibility`, `internal_note`, `is_shortlisted`, `is_liked` và `is_read`, kể cả trên archived solution. Trạng thái Thích và Đã đọc dùng chung cho mọi người.
- Custom tags được tạo/gán theo Tag rules.
- `not_feasible` bắt buộc note nêu lý do.
- Trong biểu mẫu đánh giá, nút **Lưu đánh giá** lưu khả thi và ghi chú trong một transaction. Nếu có đổi khả thi thì lưu kèm Danh sách rút gọn: Khả thi thì bật, Cần xem xét hoặc Không khả thi thì tắt (CR-056).
- Bật **Danh sách rút gọn** lưu ngay lựa chọn và trạng thái Khả thi trong cùng một transaction, giữ ghi chú. Tắt bỏ lựa chọn và chuyển về Cần xem xét (CR-052).

### 5.2 Status changes

Được đổi `new|archive` khi:

- solution không có `is_archived=true`;
- request mang `status_version` hiện tại;
- solution + history + Outbox được ghi trong cùng transaction.

Archived đổi status → `ARCHIVED_STATUS_LOCKED`. Version mismatch → `STATUS_VERSION_CONFLICT`.

### 5.3 Sync

- Xem trạng thái + 10 logs gần nhất; xem và sửa lịch tự động (1–3 mốc `HH:mm` cùng phút, không trùng) — hai route schedule công khai, không token (CR-028); không còn nút Sync Now trên web.
- Request khi đang có đợt chạy → `SYNC_RUNNING`, không tạo đợt thứ hai.
- Guard fail-closed khi hơn 30% dòng lỗi (R-14); chi tiết tại `docs/API_SPEC.md` §6.

### 5.4 Compare [ĐÃ BỎ — CR-017]

Đã bỏ Compare/export theo CR-017 (2026-12-09); không còn chức năng, endpoint hoặc invariant này.

### 5.5 Portfolio

**Chỉ solution `feasible` và `is_archived=false` mới được đưa vào Portfolio mới.**

- Backend phải kiểm lại eligibility; UI filter không đủ.
- `include_notes` default false.
- Delete export không xóa solution gốc.
- Export cũ không thay đổi khi solution/evaluation thay đổi sau đó.

### 5.6 Tags

- Đổi label không đổi slug.
- Chỉ merge cùng `group_key`.
- Sheet tags chỉ merge với Sheet tags; custom tags chỉ merge với custom tags.
- Hide tag chỉ ẩn khỏi filter picker, không xóa dữ liệu.
- Aliases được giữ để sync sau không tái tạo duplicate.

## 6. Integration Privileges

### Google Sheets

- Service Account có quyền Editor trên Spreadsheet được chỉ định.
- App/Worker chỉ được ghi columns E (`status`), V (`statusUpdatedAt`), W (`statusUpdatedBy`). Bản sync hiện tại chỉ đọc (`docs/API_SPEC.md` §6).
- Không được ghi các content columns khác; Apps Script `onEdit` ghi V/W khi sửa E trực tiếp trên Sheet.

### Supabase

- Browser không nhận service-role key.
- API/Worker dùng server credentials qua env.
- Storage download dùng backend hoặc signed URL có thời hạn.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` phải khác nhau.
- `DATABASE_URL_SESSION` (session mode, cổng 5432, role `postgres`) chỉ dùng cho lệnh `cron.*` của schedule; thiếu env hoặc thiếu quyền `cron.*` → `503 SYNC_SCHEDULE_FORBIDDEN_DB`, không dùng `DATABASE_URL`.

### Notifications

- Token bot và webhook secret nằm trong environment của API. Chat ID nằm trong bảng đăng ký và hàng chờ Telegram của CR-060. Log và response không chứa token, secret, chat ID hay nội dung tin người dùng gửi. Lệnh bot chỉ xử lý chat riêng. API không có route liệt kê người đăng ký.
- Notification chỉ chứa thông tin solution cần thiết và deep-link `/solutions/:id`; không chứa service secrets.
- Deep-link mở thẳng nội dung.

## 7. Logging và Error Disclosure

- Không log password, Service Account JSON, DB URL, notification secrets.
- Production 5xx response không trả stack trace.
- Sync/export/provider errors được sanitize trước khi lưu/log/hiển thị.

## 8. Explicitly Forbidden

- Thêm `/auth/register`, `/users`, role checks hoặc admin/user separation.
- Thêm lại xác thực hoặc cơ chế bảo vệ thay thế mà không qua change request.
- Bỏ qua backend eligibility check vì UI đã disable action.
- Tự động xóa archived solution hoặc source khi URL check thất bại.
