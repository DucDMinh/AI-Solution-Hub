# AI Solutions Hub — Authentication & Permission Rules

- **Status:** Design baseline for initial build
- **Updated:** 2026-12-07
- **Requirements:** `SPECIFICATIONS.md` R-02, R-04..R-07, R-26..R-29, R-32

> **CR-004 (2026-12-08): đã duyệt, CHƯA implement.** Spec 2.0.0 bỏ hoàn toàn đăng nhập; các mục xác thực/phiên/route bảo vệ bên dưới (kể cả mục 8 cấm API nghiệp vụ không xác thực) không còn là yêu cầu, nhưng vẫn mô tả code hiện tại cho tới khi task close-out reconcile.
>
> **Sau khi implement:** không có kiểm soát truy cập. Ai có link web hoặc gọi thẳng API đều xem được mọi giải pháp kèm ghi chú nội bộ, sửa/ghi đè đánh giá, và chạy đồng bộ Google Sheet (có thể archive mục không còn trong Sheet). Kiểm tra Origin không chặn được lời gọi trực tiếp. Chi tiết: `SPECIFICATIONS.md` §13 mục 14.

> Hệ thống có **một tài khoản cố định**, không RBAC. File này là auth/permission baseline được chốt trong Brainstorm; khi có code phải reconcile với session middleware và route guards thật.

## 1. Account Model

- Chỉ một `app_users` record được bootstrap từ environment.
- Account có toàn quyền business sau khi đăng nhập.
- Không có:
  - đăng ký/tạo/mời/xóa người dùng;
  - roles `USER`/`ADMIN`;
  - role-based route matrix;
  - ownership self-or-admin;
  - public customer/partner portal;
  - approval workflow cho evaluation.

## 2. Session Rules

- Username + password → Argon2id verification.
- Session là opaque random token trong HttpOnly + Secure + SameSite=Lax cookie.
- DB chỉ lưu token hash trong `auth_sessions`.
- Session hết hạn sau 7 ngày hoặc khi bị revoke.
- Logout revoke phiên hiện tại.
- Đổi password yêu cầu password hiện tại, cập nhật Argon2id hash và revoke mọi phiên.
- IP throttle login được phép; **không khóa tài khoản** sau nhiều lần nhập sai.
- Vercel rewrite `/api/*` tới Render giữ cookie same-origin; không chuyển sang Bearer JWT/localStorage.

## 3. Guard Order

### Browser mutation/request

1. **Request parsing + size limits**.
2. **Origin/CSRF check** cho mutation.
3. **Login IP throttle** chỉ áp dụng cho login, trước credential verification.
4. **Session guard** cho protected endpoints: token tồn tại, hash lookup, chưa hết hạn, chưa revoke.
5. **Runtime input validation** bằng shared schemas.
6. **Business invariant guards** theo route.
7. **Domain transaction/handler**.
8. **Typed response + sanitized error/log**.

Không có role guard hoặc ownership guard.

## 4. Public vs Protected Routes

| Route | Access |
|---|---|
| `POST /api/auth/login` | Public + IP throttle + Origin check |
| `GET /api/auth/session` | Public probe; trả `authenticated:false` khi không có session |
| Health/readiness endpoint nội bộ (khi được DevOps thêm) | Không chứa business data; giới hạn thông tin |
| `POST /api/auth/logout` | Valid session |
| `POST /api/auth/change-password` | Valid session + current password |
| Solutions/sync/tags/compare/portfolio APIs | Valid session |
| Worker Cron/Outbox/notification/export/backup jobs | Service-internal execution, không public session route |

Mọi protected request chưa xác thực trả `401`, không cho phép read/write business data.

## 5. Business Permission Rules

### 5.1 Evaluation và shortlist

Sau login, account được:

- đổi `feasibility`, `internal_note`, `is_shortlisted` trên solution;
- tạo/gán custom tags theo Tag rules;
- thực hiện trên cả archived solution.

Điều kiện:

- `not_feasible` bắt buộc note nêu lý do.
- Feasibility + note lưu cùng một transaction qua nút **Lưu đánh giá**; không autosave.

### 5.2 Status changes

Sau login, account được đổi `new|archive` khi:

- solution không có `is_archived=true`;
- request mang `status_version` hiện tại;
- solution + history + Outbox được ghi trong cùng transaction.

Archived đổi status → `ARCHIVED_STATUS_LOCKED`. Version mismatch → `STATUS_VERSION_CONFLICT`.

### 5.3 Sync

Sau login, account được:

- bấm Sync Now;
- xem trạng thái và 10 logs gần nhất.

Cron và manual sync chia cùng PostgreSQL advisory lock. Request khi đang chạy → `SYNC_RUNNING`, không tạo process thứ hai.

### 5.4 Compare

Sau login, account được Compare/export 2–3 solutions, kể cả archived. Không lưu Compare history.

### 5.5 Portfolio

Sau login, account được tạo/export/history/download/delete Portfolio, nhưng **chỉ solution `feasible` và `is_archived=false` mới được đưa vào Portfolio mới**.

- Backend phải kiểm lại eligibility; UI filter không đủ.
- `include_notes` default false.
- Delete export không xóa solution gốc.
- Export cũ không thay đổi khi solution/evaluation thay đổi sau đó.

### 5.6 Tags

Sau login, account được create/edit/hide/show/merge tags.

- Đổi label không đổi slug.
- Chỉ merge cùng `group_key`.
- Sheet tags chỉ merge với Sheet tags; custom tags chỉ merge với custom tags.
- Hide tag chỉ ẩn khỏi filter picker, không xóa dữ liệu.
- Aliases được giữ để sync sau không tái tạo duplicate.

## 6. Integration Privileges

### Google Sheets

- Service Account có quyền Editor trên Spreadsheet được chỉ định.
- App/Worker chỉ được ghi columns E (`status`), V (`statusUpdatedAt`), W (`statusUpdatedBy`).
- Không được ghi các content columns khác; Apps Script `onEdit` ghi V/W khi sửa E trực tiếp trên Sheet.

### Supabase

- Browser không nhận service-role key.
- API/Worker dùng server credentials qua env.
- Storage download dùng authorized backend hoặc signed URL có thời hạn.
- `DATABASE_URL_STAGING` và `DATABASE_URL_PROD` phải khác nhau.

### Notifications

- Telegram/Email secrets chỉ ở Worker environment.
- Notification chỉ chứa thông tin solution cần thiết và deep-link `/solutions/:id`; không chứa session/service secrets.
- Deep-link vẫn yêu cầu login trước khi xem nội dung.

## 7. Logging và Error Disclosure

- Không log password, raw session token, token hash, Service Account JSON, DB URL, notification secrets.
- Login failure dùng message chung, không tiết lộ username tồn tại hay không.
- Production 5xx response không trả stack trace.
- Sync/export/provider errors được sanitize trước khi lưu/log/hiển thị.

## 8. Explicitly Forbidden

- Thêm `/auth/register`, `/users`, role checks hoặc admin/user separation.
- Lưu plaintext password/session token.
- Cho phép unauthenticated business API “chỉ đọc” ngoài contract đã duyệt.
- Bỏ qua backend eligibility check vì UI đã disable action.
- Tự động xóa archived solution hoặc source khi URL check thất bại.
