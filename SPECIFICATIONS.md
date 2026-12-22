---
spec_version: 23.7.0
updated_at: 2026-12-21
---

# SPECIFICATIONS — AI Solutions Hub

## 0. Nguồn và nguyên tắc diễn giải

- **Nguồn canonical:** `docs/BRD.md` v1.1 (07/12/2026), baseline nghiệp vụ đã được Product Owner xác nhận.
- Repo chưa có application code (`has_app=false`; source roots mục tiêu `apps`/`packages` chưa có file), vì vậy bản spec này trích yêu cầu từ BRD thay vì reverse-engineer hành vi code.
- `BRIEF.md` đang trống. `docs/DESIGN.md`, `docs/API_SPEC.md`, `docs/ERD.md`, `docs/PERMISSION.md` đã được reconcile thành **design baseline** từ BRD + quyết định Brainstorm/Design; các file này bổ sung chi tiết kỹ thuật đã chốt, không thay đổi business intent và chưa phải as-built.
- Chỉ các mục còn mở được ghi rõ là `OPEN-01` (Email provider trước Phase 3); `PENDING-UI-01` (visual reference) đã đóng bởi CR-068; không tự biến đề xuất triển khai thành KPI, SLA hoặc điều kiện nghiệm thu.
- Mỗi requirement dưới đây được trích từ BRD; citation là vị trí nguồn tại thời điểm tạo spec v1.0.0.
- **CR-004 (2026-12-08, user chốt):** bỏ hoàn toàn đăng nhập. Spec này thay thế các yêu cầu xác thực của BRD (FR-AUTH-001..006, BR-022 phần "đăng nhập"); `docs/BRD.md` chưa được sửa. Xem §13 mục 14.

## 1. Tổng quan và phạm vi

### R-01 — Kho giải pháp AI tập trung
Hệ thống web nội bộ tập hợp các giải pháp AI đã triển khai thực tế trong Tourism & Hospitality, F&B và Museums/Heritage/Temples; gồm phần cứng, phần mềm hoặc hybrid. Dữ liệu từ Google Sheet được đồng bộ vào PostgreSQL để tra cứu, lọc, xem chi tiết, đánh giá khả năng áp dụng tại Việt Nam và tạo Portfolio.  
Truy cập mở theo R-02: từ "nội bộ" chỉ mục đích sử dụng, không phải giới hạn truy cập (CR-004).  
**Nguồn:** `docs/BRD.md:45-57,66-93,161-190`.

### R-02 — Truy cập mở, không tài khoản (sửa bởi CR-004)
Không có đăng nhập, tài khoản hay phiên. Mọi trang và API nghiệp vụ dùng được ngay, kể cả trên bản deploy; ai truy cập được web hoặc API đều có toàn quyền nghiệp vụ (đọc, sửa đánh giá, chạy đồng bộ). Không có chế độ chỉ xem và không có cơ chế bảo vệ thay thế. Không có đăng ký tài khoản, quản lý người dùng, RBAC, cổng khách/đối tác hoặc phê duyệt đánh giá nhiều cấp. **CR-060:** đăng ký nhận thông báo với bot Telegram (R-36) không phải tài khoản: không đăng nhập và không cấp thêm quyền gì trên web hay API. Không còn UI đăng nhập/đăng xuất/đổi mật khẩu/tài khoản, không còn endpoint `/api/auth/*`, API khởi động không cần `ADMIN_USERNAME`/`ADMIN_PASSWORD`/`SESSION_SECRET`. Rủi ro đã được chấp nhận: §13 mục 14. **Hai ngoại lệ vận hành, không phải API nghiệp vụ cho người dùng:** `POST /api/sync/cron` yêu cầu header `x-sync-token` khớp `SYNC_CRON_TOKEN` (CR-027); `POST /api/telegram/webhook` yêu cầu header `X-Telegram-Bot-Api-Secret-Token` khớp `TELEGRAM_WEBHOOK_SECRET`, chỉ để Telegram gọi (CR-060, R-36). Các API còn lại vẫn công khai như trên, gồm `POST /api/sync` (gọi tay) và **`GET`/`POST /api/sync/schedule` đổi giờ sync (CR-028 — công khai, rủi ro đã chấp nhận: ai biết URL cũng đổi được giờ)**.  
**Nguồn:** `spec/changes/2026-12-08-remove-login.md` (CR-004); ngoại lệ theo `spec/changes/2026-12-09-supabase-pg-cron-sync.md` (CR-027) và `spec/changes/2026-12-09-pg-cron-schedule-ui.md` (CR-028); thay cho `docs/BRD.md:113-123,203-219,232-241`.

### R-03 — Nguyên tắc phạm vi và nghiệm thu
Hoàn thiện chức năng lõi trước add-on; không mở rộng thành đa người dùng; không quản lý các version V2/V3 cho cùng một Portfolio. Người đăng ký nhận thông báo qua bot Telegram (R-36) chỉ là người nhận tin, không phải người dùng của hệ thống; điểm này thay câu tương ứng ở mục ngoài phạm vi của BRD (CR-060). Không tự đặt KPI định lượng hoặc SLA ngoài các chỉ tiêu đã được Product Owner xác nhận; nghiệm thu dựa trên hành vi và phạm vi nghiệp vụ.  
**Nguồn:** `docs/BRD.md:29-37,95-111,203-228`.

## 2. Xác thực và tài khoản (đã bỏ — CR-004)

### R-04 — [DEPRECATED — CR-004] Đăng nhập, đăng xuất và đổi mật khẩu
> Không còn hiệu lực từ spec 2.0.0; hành vi thay thế ở R-02. Nội dung cũ giữ để truy vết.

Cung cấp đăng nhập bằng username/password của tài khoản cố định; thông tin sai không được truy cập. Đăng xuất phải vô hiệu hóa phiên hiện tại. Người dùng đổi được mật khẩu ngay từ Phase 1. Không có chức năng tự đăng ký.  
**Nguồn:** `docs/BRD.md:243-271`.

### R-05 — [DEPRECATED — CR-004] Bảo vệ trang và API
> Không còn hiệu lực từ spec 2.0.0: trang và API nghiệp vụ **không** từ chối truy cập chưa xác thực (R-02). Nội dung cũ giữ để truy vết.

Các trang và API nghiệp vụ được bảo vệ phải từ chối truy cập chưa xác thực. Người dùng đã đăng nhập có toàn quyền nghiệp vụ; không xây role guard/RBAC.  
**Nguồn:** `docs/BRD.md:240-241,254-262`.

### R-06 — [DEPRECATED — CR-004] Lưu mật khẩu và không khóa tài khoản
> Không còn hiệu lực từ spec 2.0.0: app không đọc/ghi mật khẩu. Hash đã lưu trong `app_users` vẫn còn trong DB (§13 mục 14).

Mật khẩu phải được hash an toàn, không lưu plaintext. Không triển khai khóa tài khoản tự động sau nhiều lần nhập sai theo quyết định Product Owner.  
**Nguồn:** `docs/BRD.md:272-279`.

### R-07 — [DEPRECATED — CR-004] Khả năng mở rộng tài khoản tương lai
> Không còn hiệu lực từ spec 2.0.0: không còn opaque session, Argon2id hay bootstrap tài khoản từ env. Bảng `app_users`/`auth_sessions` được giữ nhưng không dùng. Thêm lại xác thực phải qua change request mới.

Supabase Auth chỉ là hướng xem xét khi cần nhiều tài khoản/phân quyền, không thuộc phạm vi hiện tại. Phiên hiện tại dùng opaque database session cookie, Argon2id và PostgreSQL theo `docs/API_SPEC.md` + `docs/PERMISSION.md`; tài khoản cố định được bootstrap từ env một lần.  
**Nguồn:** `docs/BRD.md:121-123,281-285`.

## 3. Google Sheets và đồng bộ

### R-08 — Kết nối Sheet và giới hạn quyền ghi
Nguồn là spreadsheet `AI Solutions Hub - Database`, tab `Solutions`, range `A:U` (21 cột). Kết nối bằng Google Sheets API + Service Account có quyền Editor; không dùng CSV công khai làm phương thức chính. App/Worker chỉ được ghi cột E (`status`), V (`statusUpdatedAt`), W (`statusUpdatedBy`). Apps Script `onEdit` phải cập nhật V và ghi W=`sheet` khi E bị sửa trực tiếp. Cột V và W nằm ngoài range nên không được đọc, không được validate và không ảnh hưởng khi Sheet còn dữ liệu cũ ở hai cột này.  
CR-023 thêm nguồn thứ hai cho mục Tin tức (R-43): spreadsheet riêng, cùng service account, scope chỉ đọc `spreadsheets.readonly`. Nguồn Solutions không đổi. CR-035: nguồn Tin tức gồm bốn tab (R-43); vẫn chỉ đọc.  
**Nguồn:** `docs/BRD.md:291-305`; range `A:U` theo CR-013; nguồn Tin tức theo `spec/changes/2026-12-09-news-tab.md` (CR-023).

### R-09 — Schema nguồn 21 trường A–U
Mapping và validation bắt buộc gồm: A `id` (slug không dấu, required), B `title` (required), C `domain` (required), D `techType`=`hybrid|software` (required), E `status`=`new|archive` (required), F `addedDate`=`YYYY-MM-DD` (required), G `deployYear` (optional), H `location` (required), I `summary` (required), J `hardware` (required chỉ với `hybrid`, được rỗng với `software`), K `software` (required), L `reason` (required), M `impact` (required), N `metrics` (optional, phân tách `|`), O `sources` (optional, `Tên::URL || Tên 2::URL2`), P `operationDetails` (required), Q `imageUrl` (optional, nhiều URL phân tách `|`), R `videoUrl` (optional, nhiều URL phân tách `|`), S `tags` (optional, nhiều tag phân tách `|`), T `scaleTier`=`small|medium|large` (optional), U `updatedAt`=`YYYY-MM-DD HH:mm` (required).  

CR-008 lưu nguyên văn giá trị hiển thị từ Sheet, kể cả khoảng trắng đầu và cuối, cho `title`, `deployYear`, `location`, `summary`, `hardware`, `software`, `reason`, `impact`, `operationDetails` và `metrics`. Ô chỉ có khoảng trắng vẫn được tính là thiếu đối với trường bắt buộc. `deployYear` chấp nhận mọi chuỗi, gồm `2025`, `2023-2025`, `2024 - nay` và `Q3/2024`. API trả `deployYear` dưới dạng chuỗi nguyên văn hoặc `null` khi ô trống. Web hiển thị giá trị đó ở nơi có năm triển khai. API tiếp tục trả `metrics` dưới dạng chuỗi tùy chọn phân tách bằng `|`, cắt khoảng trắng của từng mục và bỏ mục rỗng như trước. Web tiếp tục hiển thị danh sách chỉ số.

CR-013 (2026-12-09) bỏ V và W khỏi schema nguồn đồng bộ: hai cột này chỉ còn là thiết kế hoãn của R-13 (CR-002), không được đọc, không validate và không ảnh hưởng khi Sheet còn dữ liệu cũ ở V/W. UPSERT không ghi `status_updated_at` và `status_updated_by`: bản ghi mới để hai cột `NULL`; bản ghi đã có (kể cả bản ghi khôi phục từ archive) giữ nguyên giá trị hiện tại. Hai cột vẫn tồn tại theo R-17 và trường `statusUpdatedAt`/`statusUpdatedBy` của API không đổi.

**Nguồn:** `docs/BRD.md:307-363,446-454`.
**Điều chỉnh CR-008:** `spec/changes/2026-12-08-deploy-year-range.md`.
**Điều chỉnh CR-013:** `spec/changes/2026-12-09-sync-columns-a-u.md`.

### R-10 — Lịch sync và khóa đồng thời
Lịch tự động chạy lúc 08:15, 14:15, 20:15 theo `Asia/Ho_Chi_Minh` (UTC `01:15, 07:15, 13:15`; Việt Nam không có DST) bằng **Supabase `pg_cron` + `pg_net`** (CR-027, miễn phí): cron job nằm trong database và gọi `POST /api/sync/cron` kèm token. Không dùng Render Cron Job, worker hay dịch vụ lập lịch trả phí. Cron và lượt gọi tay không được chạy đồng thời: yêu cầu mới bị từ chối `409 SYNC_RUNNING`. Lượt tự động và lượt gọi tay dùng chung `runSync`, chung advisory lock, chung dòng `sync_logs` (`trigger_type=cron|manual`) và chung guard tỷ lệ dòng lỗi 30% (R-14). CR-023: một lượt chạy cả Solutions lẫn Tin tức (R-43, nếu đã cấu hình), dùng chung một khóa và một dòng `sync_logs`. Website **không còn nút đồng bộ thủ công** (CR-028 — xem R-45); `POST /api/sync` giữ nguyên làm đường dự phòng gọi bằng curl/script, không cần token. Trạng thái, lần gần nhất, số mới và lỗi vẫn hiển thị ở Header và màn Đồng bộ theo R-16.

**Nguồn:** `docs/BRD.md:365-380,456-481`.
**Điều chỉnh CR-027:** `spec/changes/2026-12-09-supabase-pg-cron-sync.md`.

**CR-069 (Phase 2):** Tác vụ nền lấy ảnh nguồn theo R-16 có ngân sách riêng. Phản hồi của API đồng bộ và khóa chống đồng thời của lượt chính không chờ tác vụ lấy ảnh.
**Điều chỉnh CR-028:** `spec/changes/2026-12-09-pg-cron-schedule-ui.md`.

### R-11 — UPSERT theo `id`
`id` là khóa định danh duy nhất. Bản ghi mới được thêm và đếm `new_added`; bản ghi đang hoạt động được cập nhật các trường nguồn và đếm `updated_rows`; không tạo duplicate theo cùng `id`.  
**Nguồn:** `docs/BRD.md:382-394`.

### R-12 — Bảo toàn dữ liệu nội bộ
Đồng bộ tuyệt đối không ghi đè `feasibility`, `internal_note`, `is_shortlisted`, `custom_tags`, `is_liked`, `is_read` (CR-044) và `read_at` (CR-061).  
**Nguồn:** `docs/BRD.md:396-405`.

### R-13 — Đồng bộ `status` hai chiều
Sửa trên App phải kiểm tra/tăng `status_version` theo Optimistic Locking, lưu `status`, `status_updated_at`, `status_updated_by='app'` và tạo Outbox trong cùng transaction. Worker đẩy E/V/W lên Sheet ngay; lỗi API vẫn giữ thay đổi trong DB và retry từ Outbox. Sửa trên Sheet được kéo về ở lần sync tiếp theo. LWW theo `statusUpdatedAt`/`status_updated_at`; Cron không được ghi đè ngược giá trị mới hơn đang có Outbox chờ. Chỉ đẩy Outbox khi nguồn là `app`. Mọi thay đổi status từ App/Sheet phải lưu old/new/time/source vào `status_history` từ Phase 1.  
**Nguồn:** `docs/BRD.md:407-428,1013-1017`.

### R-14 — Mất khỏi Sheet và khôi phục
Bản ghi có trong DB nhưng mất khỏi tập Sheet hợp lệ phải đặt `is_archived=TRUE`, ẩn khỏi danh sách chính, không xóa vật lý hoặc xóa đánh giá; khóa đổi status trên App. Outbox chờ retry khi không tìm thấy `id` được chuyển sang `cancelled`; `skipped` trong BRD chỉ là mô tả/alias, không phải enum riêng. Nếu xuất hiện lại: đặt `is_archived=FALSE`, khôi phục dữ liệu nguồn mới nhất, bảo toàn dữ liệu nội bộ, đếm `restored_rows`, không tính `new_added` và không thông báo. Guard CR-003 (2026-12-08, user chốt): nếu tỷ lệ dòng lỗi của đợt sync vượt 30% tổng dòng đọc được thì chặn archive toàn đợt, ghi `sync_logs.status='failed'`, giữ nguyên dữ liệu nguồn và nội bộ (chi tiết `spec/updates/2026-12-08-layer-1-gap-closeout.md`).  
**Nguồn:** `docs/BRD.md:430-444,650-658`.

### R-15 — Bản ghi lỗi và partial sync
Bản ghi thiếu required hoặc sai format/enum theo R-09 không được đưa vào dữ liệu hoạt động nhưng phải được ghi nhận để kiểm tra. Các bản ghi hợp lệ khác vẫn sync; một row lỗi không làm hỏng toàn bộ đợt.  

CR-008 bỏ kiểm định định dạng cho các cột chữ mô tả. `title`, `location` và `deployYear` dùng cột `text` để độ dài vượt giới hạn cũ vẫn đồng bộ được. Các quy tắc required, kiểm tra ID, liên kết, cột lọc/sắp xếp và guard archive theo R-14 tiếp tục áp dụng.

**Nguồn:** `docs/BRD.md:446-454`.

### R-16 — Trạng thái sync
Header hiển thị thời điểm sync gần nhất `DD/MM/YYYY HH:mm`, số `new_added` của lần sync và trạng thái `running|success|failed`. Không còn popup lịch sử đồng bộ. Màn Đồng bộ (giữ tên "Nhật ký đồng bộ" và route `/sync`) hiển thị lần chạy gần nhất: trạng thái, thời điểm, số mới và **nguyên văn lỗi của lần gần nhất** (Solutions và Tin tức) đọc từ `logs[0]`; không còn bảng log. `sync_logs` vẫn được ghi/đọc nội bộ cho khóa chống chạy song song, trạng thái và lỗi. Lỗi chi tiết của các lần cũ hơn không còn hiển thị.  

**CR-012 (đã bị CR-028 thay thế) — nút "Cập nhật ngay" trên Header:** không còn hiệu lực từ spec 7.0.0. Header và màn Đồng bộ **không còn bất kỳ nút/kích hoạt đồng bộ thủ công nào** ("Cập nhật ngay", "Đồng bộ ngay"); không còn chỗ nào ở web gọi `POST /api/sync`. Giữ nguyên phần hiển thị: Header tóm tắt trạng thái, giờ Việt Nam, số mới của lượt gần nhất; màn Đồng bộ hiển thị lượt gần nhất và lỗi nguyên văn; cả hai vẫn hỏi lại mỗi 5 giây khi đang chạy và tải lại dữ liệu đang hiển thị khi lượt kết thúc. Đồng bộ chỉ chạy theo lịch tự động (R-10/R-44); khi cần chạy tay dùng `POST /api/sync` bằng curl/script (README ghi cách dùng).

**CR-069 — Lấy ảnh bìa từ nguồn (Phase 2):** Sau bước đồng bộ Solutions thành công, có thể xử lý nền các giải pháp hiện diện trong Sheet, thiếu ảnh ở cột Q và có link nguồn. Duyệt nguồn theo thứ tự `sources_json`. Chọn ảnh hợp lệ từ `og:image`, hoặc `twitter:image` nếu trang không có `og:image` hợp lệ. Lưu URL vào `auto_cover_url` và ghi thời điểm thử riêng. Giữ nguyên `images_json` và phạm vi ghi ngược Sheet ở cột E. Có giới hạn số trang, đồng thời, thời gian, dung lượng, số chuyển hướng và khoảng nghỉ giữa các lần thử. Trang nguồn vượt giới hạn dung lượng thì chỉ đọc phần đầu tới giới hạn rồi tìm ảnh trong phần đã đọc, không coi là lỗi (CR-072). Chỉ truy cập HTTP(S) trên IP công khai đã kiểm tra tại lúc kết nối, kể cả khi chuyển hướng. Lỗi lấy ảnh ghi cảnh báo tổng hợp nội bộ trong `sync_logs`, độc lập với trạng thái, lỗi và thời gian chờ của lượt đồng bộ. Lượt thất bại, trang chặn bot hoặc trang thiếu ảnh vẫn dùng placeholder khi chưa có ảnh khác.

**CR-023 — Kết quả phần Tin tức:** thông báo kết quả và Header phản ánh cả kết quả Tin tức (trạng thái, số dòng nhập, lỗi). `status` của lượt vẫn là kết quả Solutions; Tin tức hiển thị riêng. Khi Tin tức không được cấu hình, giao diện và thông báo không đổi. Lịch sử/bảng nhật ký đồng bộ đã bỏ theo CR-019.

**Nguồn:** `docs/BRD.md:461-481,677-684`.  
**Điều chỉnh CR-012:** `spec/changes/2026-12-09-ui-gap-closeout.md`.

### R-43 — Tin tức: cụm tin, deal và bảng giá API (CR-023, CR-035, CR-036)
Sidebar nhóm "Khám phá" có mục **Tin tức** (`/news`). Trang có bốn tab theo thứ tự **Cụm tin** (mặc định), **Deal Giam Gia Chi Tiet**, **Model Ảnh**, **Chat & Sub**. Cụm tin hiển thị hai tóm tắt và các deal của cụm đang chọn. Tab Deal Giam Gia Chi Tiet hiển thị danh sách deal chi tiết (R-47, R-48). Hai tab bảng giá giữ các cột theo nguồn.

- **Nguồn:** spreadsheet riêng, ID đọc từ `GOOGLE_NEWS_SHEET_ID`, dùng chung `GOOGLE_SERVICE_ACCOUNT_JSON` (scope `spreadsheets.readonly`; service account phải được share vào spreadsheet này). Hai tab mặc định `Model Anh (API)` (cột A–I) và `Model Chat & Sub` (cột A–J); tên tab đổi được bằng `GOOGLE_NEWS_IMAGE_TAB` / `GOOGLE_NEWS_CHAT_TAB`. CR-035 thêm hai tab `Cum Tin Tong Hop` (A–G) và `Deal Giam Gia Chi Tiet` (A–K); tên đổi được bằng `GOOGLE_NEWS_CLUSTER_TAB` / `GOOGLE_NEWS_DEAL_TAB`.
- **Cột Model Ảnh:** Ngày cập nhật · Nhà cung cấp / Nền tảng · Model · Loại · Đơn giá (USD/ảnh) · Chi phí dự tính 100 ảnh (USD) · Ưu đãi / Giảm giá · Điều kiện & Lưu ý · Nguồn.
- **Cột Chat & Sub:** Ngày cập nhật · Nhà cung cấp / Gói · Model / Phạm vi · Loại · Giá Input (/1M) hoặc Tháng (USD) · Giá Output (/1M, USD) · Chi phí dự tính (1M In + 1M Out hoặc /Tháng) · Ưu đãi / Giảm giá · Lưu ý & Rủi ro · Nguồn.
- **Quy tắc đọc:** dòng 1 là header; vị trí cột cố định; header kiểm không phân biệt hoa thường và dấu, theo từ khóa neo của từng cột. Dòng trống và dòng `Tổng cộng` (cột A, bất kể vị trí) bị bỏ qua, không tính vào tổng dòng. Bắt buộc: ngày cập nhật, nhà cung cấp, model, loại, giá chính. Ngày là số serial hoặc chuỗi `YYYY-MM-DD` / `D/M/YYYY`. Giá và ô chữ lưu nguyên văn; `N/A` giữ nguyên. Dòng sai bị bỏ và báo trong thông báo kết quả đồng bộ (tối đa 20 dòng mỗi phần, kèm tên nhóm; áp dụng cả cho cụm tin và deal), đồng thời nằm trong lỗi của lần chạy gần nhất trên màn Đồng bộ. Thông báo lỗi Tin tức lưu tối đa 1.000 ký tự.
- **Hiển thị:** ngày `DD/MM/YYYY`; giá dạng số hiển thị USD (tối đa 6 chữ số thập phân, vd `$0.0011`, `$1,000.00`); giá không phải số (`N/A`) giữ nguyên chuỗi. Nhãn cột tiếng Việt có dấu như trên. Cột `Nguồn` bấm được theo R-49.
- **Nhật ký và Header:** thông báo kết quả và Header đều phản ánh kết quả Tin tức; Header báo riêng khi lượt gần nhất có Tin tức lỗi. Bảng nhật ký đồng bộ đã bỏ theo CR-019. Kết quả Tin tức là `failed` nếu bất kỳ phần nào lỗi; thông báo lỗi ghi rõ phần nào.
- **Không có ID:** mỗi phần thay thế toàn bộ dữ liệu của mình trong một transaction, giữ thứ tự Sheet. Không archive, không UPSERT.
- **Guard fail-closed (như R-14):** Tin tức có **hai phần độc lập**, (a) cụm tin + deal và (b) hai tab bảng giá. Header sai, một tab bắt buộc không có dòng hợp lệ (kể cả tab chỉ còn header), hoặc hơn 30% dòng lỗi ở một tab → chỉ phần đó `failed` và giữ dữ liệu cũ; phần kia vẫn cập nhật.
- **Cô lập với Solutions:** thiếu `GOOGLE_NEWS_SHEET_ID` → bỏ qua Tin tức, Solutions đồng bộ bình thường. Lỗi Tin tức không rollback hay archive Solutions và ngược lại; hai phần có transaction riêng, chung một lượt đồng bộ. `POST /api/sync` vẫn trả `503 SYNC_NOT_CONFIGURED` chỉ khi thiếu cấu hình Solutions.
- **API:** `GET /api/news` (công khai như các API đọc khác, §13 mục 14) trả cả hai nhóm và thời điểm đồng bộ gần nhất; CR-035 thêm `sourceUrl` cho mỗi dòng. `GET /api/news/clusters?page&pageSize` (CR-035, công khai, mặc định 5, tối đa 100, mới nhất trước) vẫn trả `deals` theo cụm. `GET /api/news/deals` (CR-036, công khai) trả danh sách deal chi tiết phân trang, có mã cụm của mỗi deal, kết hợp mã cụm, nhóm và từ khóa trước khi đếm và phân trang (R-48). CR-047 thêm tham số tùy chọn `position` (số nguyên ≥1 và ≤2147483647 — trần int4; vị trí dòng của deal trên tab Sheet — duy nhất toàn bảng deal, xem R-48): kết hợp được với `clusterCode` (AND), không kết hợp với `group` (→ `400 VALIDATION_ERROR`); sai định dạng hoặc vượt trần → 400. CR-049 thêm `q` tùy chọn (tối đa 200 ký tự sau khi trim, rỗng tương đương không lọc) và `GET /api/news/cluster-options?page&pageSize` (metadata mã, tiêu đề, ngày; phân trang, mới nhất trước).

**Nguồn:** `spec/changes/2026-12-09-news-tab.md` (CR-023); `spec/changes/2026-12-10-news-digest-clusters.md` (CR-035); `spec/updates/2026-12-10-news-deals-tab.md` (CR-036).

### R-44 — Tự động đồng bộ bằng Supabase pg_cron (CR-027, sửa bởi CR-043)
Lịch tự động chạy **trong database Supabase** bằng `pg_cron` + `pg_net` (không phát sinh chi phí), không dùng Render Cron Job, worker trả phí hay dịch vụ lập lịch khác. **Mỗi mốc giờ là một cron job riêng** (CR-043 — biểu thức cron 5 trường của một job không biểu diễn được nhiều cặp giờ:phút khác phút): cụm job theo vị trí mốc đã sắp xếp trong ngày — mốc 1 là `sheet-sync-3x` (tên job cũ giữ nguyên để không phải đổi tên job đang chạy), mốc 2 là `sheet-sync-2`, mốc 3 là `sheet-sync-3`; mỗi job một biểu thức `M H * * *` UTC và gọi `POST /api/sync/cron` bằng `net.http_post` kèm header `x-sync-token`. Cài mới mặc định 08:15 / 14:15 / 20:15 giờ Việt Nam (`15 1 * * *`, `15 7 * * *`, `15 13 * * *`; Việt Nam không DST). Tổng tối đa 3 job đồng bộ + 1 job dọn lịch sử = 4 job, dưới ngưỡng khuyến nghị ≤ 8 của Supabase free.

- **Token:** token chỉ nằm trong Supabase Vault và biến môi trường API `SYNC_CRON_TOKEN`; không hardcode, không đưa vào bundle web. Thiếu header → `401 SYNC_CRON_UNAUTHORIZED`; sai token → `403 SYNC_CRON_FORBIDDEN`; API chưa cấu hình token → `503 SYNC_CRON_NOT_CONFIGURED` (fail-closed, không chạy sync). So sánh token theo thời gian hằng; không log giá trị token.
- **Dùng chung luồng:** lượt tự động gọi đúng `runSync` như lượt gọi tay — chung advisory lock, chung dòng `sync_logs` với `trigger_type='cron'`, chung `409 SYNC_RUNNING`, chung guard 30% dòng lỗi (R-14) và chung kết quả Solutions + Tin tức (R-43). Không có retry tự động: lượt hỏng chờ mốc sau hoặc chạy tay; guard chống chạy trùng và guard dữ liệu không đổi.
- **`POST /api/sync` gọi tay giữ nguyên:** không cần token, hành vi và contract không đổi (đường dự phòng).
- **Lịch nằm trong script SQL versioned** trong repo: bật `pg_cron` + `pg_net`, đọc URL API và token từ Vault, tạo **cụm job mặc định chỉ khi cài mới** (chưa có bất kỳ job nào trong cụm `sheet-sync-3x`/`sheet-sync-2`/`sheet-sync-3`), nên chạy lại khi deploy không ghi đè lịch đã sửa và không tạo thêm job cho DB cũ — DB cũ chỉ có `sheet-sync-3x` dạng `M H1,H2,H3 * * *` của CR-028 được giữ nguyên tại chỗ, chuyển sang mỗi mốc một job ở lần lưu lịch đầu tiên qua API sau nâng cấp (xem R-45). Không cài cron ở DB local/dev; README ghi cách chạy script.
- **Timeout:** lời gọi HTTP đặt timeout đủ dài cho cold start của Render free (khuyến nghị 120 giây). Nếu phía database timeout, lượt đã chạy trong API vẫn tiếp tục và kết quả vẫn xem được ở `sync_logs`, nên không mất dữ liệu.
- **Kiểm chứng vận hành:** `cron.job` (cụm lịch hiện tại theo từng job), `cron.job_run_details` (lịch sử chạy), `net._http_response` (mã HTTP/phản hồi) và `sync_logs`/màn Đồng bộ. README ghi lệnh kiểm tra và cách đổi giờ.
- **Pinger ngoài miễn phí (chống Supabase pause):** dùng một dịch vụ free (cron-job.org hoặc UptimeRobot) gọi `GET /health` của API **1 lần/ngày** để project Supabase không bị pause sau ~7 ngày ít hoạt động. Đây là **bước vận hành, không phải cron trong DB**, không code app và **không tốn phí**; nếu chưa cấu hình pinger thì rủi ro pause + cron không chạy/không chạy bù vẫn còn (ghi trong README).
- **Quyền:** chỉ role `postgres` trên Supabase tạo/sửa được job; script và README ghi rõ yêu cầu này. `trigger_type` là `varchar(16)` đã hỗ trợ `cron` — không cần migration.

**Nguồn:** `spec/changes/2026-12-09-supabase-pg-cron-sync.md` (CR-027); thay cơ chế worker cron ở R-38 và §13 mục 2; thay CR-010/CR-011 đã huỷ vì chi phí.

### R-45 — Xem và sửa lịch tự động trên màn Đồng bộ (CR-028, sửa bởi CR-043)
Màn Đồng bộ có khối "Lịch tự động" đọc lịch **từ DB** (cụm `cron.job` theo R-44) qua API, không dùng giá trị hardcode ở web: hiển thị 1–3 mốc giờ Việt Nam — **mỗi mốc có cả giờ và phút độc lập, không còn yêu cầu dùng chung một phút** — các biểu thức cron UTC tương ứng và trạng thái (có/không có job, không đọc được, lịch dạng không hỗ trợ).

- **API:** `GET /api/sync/schedule` (công khai) trả lịch hiện tại kèm cờ `jobExists`, `readable`, `editable`; trường `cron` giữ kiểu chuỗi: ở chế độ cũ (chưa chuyển cụm, xem dưới) là biểu thức duy nhất nguyên văn, ở chế độ mỗi mốc một job là các biểu thức của cụm nối bằng `; ` theo thứ tự mốc tăng dần. `POST /api/sync/schedule` (**công khai, không token** — như CR-004/CR-011) với body `{times:["HH:mm", …]}` cập nhật lịch. **Rủi ro đã chấp nhận:** ai biết URL cũng đổi được giờ sync; sync một chiều Sheets → DB và có guard chống chạy trùng + guard 30% dòng lỗi nên không mất dữ liệu, hỏng lịch chỉ làm lượt chạy sai giờ (sửa lại được).
- **Quy tắc sửa:** 1–3 mốc `HH:mm` (0–23 giờ, 0–59 phút), mỗi mốc chọn giờ và phút độc lập — yêu cầu "cùng một phút" của CR-028 bị CR-043 thay thế — không trùng mốc (so theo tổng số phút trong ngày), **sắp tăng nghiêm ngặt** theo giờ:phút; sai → `400 VALIDATION_ERROR` nêu lý do, không ghi DB. Hợp lệ → mỗi mốc dựng một biểu thức `M H * * *` UTC (VN = UTC+7, không DST) và áp dụng theo cụm theo vị trí mốc đã sắp xếp: `cron.alter_job` job mốc 1 (`sheet-sync-3x`), tạo mới bằng `cron.schedule` job mốc 2/3 khi chưa có, `cron.unschedule` job thừa khi giảm số mốc, rồi đọc lại toàn cụm `cron.job` xác nhận đúng tập biểu thức vừa áp; đọc lại lệch → `500 SYNC_SCHEDULE_VERIFY_MISMATCH`, không báo thành công.
- **Điều kiện biên:** chưa có job mốc 1 → `409 SYNC_SCHEDULE_MISSING` (không tự tạo cụm từ đầu — chạy script setup theo README); thiếu quyền DB → `503 SYNC_SCHEDULE_FORBIDDEN_DB` kèm hướng dẫn; cụm hiện tại không đúng dạng do app sinh ở **bất kỳ** job nào (biểu thức lạ trong cụm, hoặc hai job cho cùng một mốc giờ) → chỉ đọc (`editable=false`, `times` rỗng), UI cảnh báo và hướng dẫn sửa bằng SQL. Route này không yêu cầu token nên không trả lỗi xác thực; mã lỗi còn lại là 400/409/503/500 như trên.
- **Tương thích lịch cũ:** DB chưa chuyển cụm chỉ có job `sheet-sync-3x` dạng `M H1,H2,H3 * * *` do CR-028 sinh (kể cả lịch mặc định 08:15/14:15/20:15 và lịch cùng phút người dùng đã sửa tay) vẫn đọc và sửa được như trước; lần lưu đầu tiên sau nâng cấp chuyển cụm sang mỗi mốc một job theo đúng các mốc vừa lưu, không mất mốc nào. Lịch đã chuyển cụm có phút khác nhau không biểu diễn lại được bằng một biểu thức chung — quay lui (rollback) về code CR-028 khi đó phải xoá job mốc 2/3 và chọn lại một phút chung cho job mốc 1 bằng SQL (README ghi bước này).
- **Bỏ nút đồng bộ thủ công trên web:** không còn "Đồng bộ ngay" (màn Đồng bộ) và "Cập nhật ngay" (Header); dọn hook/thông báo/test chỉ phục vụ bấm tay, không còn chỗ nào ở client gọi `POST /api/sync`. Trạng thái, lần gần nhất, số mới và lỗi vẫn hiển thị, vẫn poll 5 giây khi đang chạy và tải lại dữ liệu khi lượt kết thúc (R-16).
- **Giới hạn:** không thêm/xoá mốc tuỳ ý ngoài 1–3 mốc, không đổi nguồn Sheet, không đổi cơ chế chống chạy trùng/`sync_logs`. `POST /api/sync` vẫn tồn tại làm đường dự phòng bằng curl/script (README ghi cách dùng).

**Nguồn:** `spec/changes/2026-12-09-pg-cron-schedule-ui.md` (CR-028); `spec/changes/2026-12-11-sync-schedule-arbitrary-minutes.md` (CR-043); nối tiếp R-44 và R-10.

### R-46 — Đóng/mở thanh điều hướng trên desktop (CR-026, sửa bởi CR-030)
Từ 1024px trở lên, người dùng **ẩn hoàn toàn** hoặc hiện lại thanh điều hướng bên trái bằng **đúng một nút tại mỗi thời điểm** (vị trí nút theo trạng thái — CR-030): khi thanh đang mở, nút đóng nằm **trong thanh điều hướng, cùng hàng logo ở đầu thanh điều hướng** và thanh trên cùng không có nút đóng/mở sidebar; khi thanh đang đóng, nút mở nằm ở **thanh trên cùng**. Khi ẩn, thanh điều hướng biến mất, vùng nội dung chiếm toàn bộ chiều ngang và thanh điều hướng không còn nhận focus bàn phím hay được trình đọc màn hình đọc.

- **Vị trí nút theo trạng thái:** mở → nút đóng trong sidebar (hàng logo đầu sidebar), topbar không có nút đóng/mở sidebar; đóng → nút mở ở topbar. Không bao giờ hiện đồng thời hai nút đóng/mở sidebar.
- **Nút và trạng thái:** nút (ở bất kỳ vị trí nào trong hai trạng thái trên) có nhãn truy cập tiếng Việt có dấu và báo trạng thái mở/đóng cho công nghệ hỗ trợ (`aria-expanded`, `aria-controls="sidebar-desktop"` trỏ đúng vùng điều hướng đang dùng); nút trong sidebar có `title` "Ẩn thanh điều hướng", nút mở ở topbar có `title` "Hiện thanh điều hướng".
- **Focus:** khi đóng mà focus đang nằm trong sidebar (kể cả đang ở nút đóng) thì focus chuyển về nút mở ở topbar, không rơi về `body`; khi mở từ nút ở topbar thì focus chuyển vào nút đóng trong sidebar. Khi đóng, Tab không vào được sidebar.
- **Không nhớ trạng thái:** mỗi lần tải trang thanh điều hướng luôn mở; trạng thái không lưu ở trình duyệt hay URL. Đổi màn trong app (không tải lại trang) giữ nguyên trạng thái đang chọn.
- **Dưới 1024px:** giữ nguyên hành vi ngăn kéo (drawer) hiện có; nút đóng trong sidebar chỉ thuộc bản desktop — drawer mobile (dùng chung nội dung sidebar) không có nút này mà chỉ giữ nút menu mở drawer và nút đóng (X) sẵn có. Ở mỗi độ rộng màn hình chỉ có một nút điều hướng hiển thị theo ngữ cảnh, không có hai nút trùng chức năng.
- **Chuyển động:** ngắn (≤ 200 ms) và tắt khi người dùng bật giảm chuyển động (`prefers-reduced-motion`); đóng/mở không gây nhảy bố cục.
- **In (Ctrl+P) không đổi:** sidebar vẫn **ẩn** như hiện tại (`globals.css` `@media print` → `[data-app-shell] > aside { display: none }`), chỉ in vùng nội dung; trạng thái đóng/mở không làm đổi bản in.

**Nguồn:** `spec/changes/2026-12-09-sidebar-toggle.md` (CR-026); sửa vị trí nút bởi `spec/changes/2026-12-09-sidebar-toggle-inside.md` (CR-030).

**CR-068:** topbar không còn tiêu đề màn; ô tìm kiếm và trạng thái đồng bộ nằm ở topbar (R-22, R-53). Quy tắc đóng/mở thanh điều hướng giữ nguyên.

### R-47 — Đồng bộ cụm tin và deal (CR-035)
- Một dòng tab cụm là một cụm (mã, ngày, tiêu đề, tóm tắt Ảnh, tóm tắt Chat & Sub, bài tổng hợp). Một dòng tab deal là một deal, nối theo `Ma Cum Tin` (không phân biệt hoa thường, dấu, khoảng trắng thừa).
- Bắt buộc — cụm: mã, ngày, tiêu đề. Deal: mã cụm, ngày, nhóm (`Anh (API)` hoặc `Chat & Sub`), nhà cung cấp, tên deal.
- Dòng trống và dòng `Tổng cộng` bị bỏ.
- Deal có mã cụm không tồn tại: bỏ dòng và báo trong kết quả đồng bộ; không tính vào ngưỡng 30%.
- Trùng mã cụm: giữ dòng đầu, báo dòng sau; dòng trùng tính là dòng lỗi.
- Ngưỡng 30% tính theo từng tab; mẫu số là số dòng dữ liệu (không trống, không `Tổng cộng`, không tính deal mồ côi).
- Giá và % tiết kiệm lưu đúng chữ hiển thị trên Sheet.

**Nguồn:** `spec/changes/2026-12-10-news-digest-clusters.md` (CR-035).

### R-48 — Giao diện Cụm tin và Deal Giam Gia Chi Tiet (CR-035, CR-036, CR-047, CR-048, CR-049)
- Cụm mới nhất ở đầu: ngày giảm dần; cùng ngày thì cụm ở dòng dưới trên Sheet là mới hơn. Xem được cụm cũ qua phân trang.
- Trạng thái rỗng chỉ khi chưa từng đồng bộ được dữ liệu cụm (hoặc chưa cấu hình); lượt đồng bộ lỗi giữ nguyên dữ liệu cũ.
- **CR-047 — Bố cục hai cột:** Tab Cụm tin có hai cột từ 1101px (CR-068): cột trái "Danh sách cụm tin" kèm tổng số cụm (từ `pagination.total` của `GET /api/news/clusters`); cột phải là panel của cụm đang chọn. Từ 1100px trở xuống xếp dọc (danh sách rồi panel chi tiết), không cuộn ngang ở 375px. Phân trang giữ nguyên 5 cụm/trang với Mới hơn/Cũ hơn. Cụm đầu tiên của trang hiện tại được chọn sẵn khi tải trang và khi đổi trang; tải lại dữ liệu cùng trang giữ cụm đang chọn theo mã nếu cụm đó còn trong trang, không còn thì về cụm đầu trang.
- **Card cụm (cột trái):** mỗi cụm một card dạng nút bấm (vùng chạm tối thiểu 44px) hiển thị mã cụm · ngày `DD/MM/YYYY`, tiêu đề, badge số deal từng nhóm (**Ảnh (API)** / **Chat & Sub**, đếm từ các deal của cụm) và badge **Mới** cho cụm mới nhất toàn cục — cụm đầu tiên theo thứ tự mới nhất trước, chỉ xuất hiện ở trang đầu. Card đang chọn nổi bật (viền/nền khác biệt) và đọc được trạng thái chọn cho công nghệ hỗ trợ (`aria-pressed` hoặc tương đương); chọn card nào thì panel đổi đúng cụm đó, không tải lại trang, không cướp focus.
- **Panel cụm đang chọn (CR-048):** header gồm mã cụm · ngày · tiêu đề và badge tổng deal. Hai ô tóm tắt **Ảnh (API)** và **Chat & Sub** hiển thị nội dung dạng chữ kèm số deal. Danh sách deal nằm ngay dưới hai ô. Tab Cụm tin bỏ phần Bài tổng hợp chi tiết.
- Deal của cụm chia thành hai nhóm có tiêu đề và số deal: **Mô hình ảnh (API)** và **Mô hình Chat & gói thuê bao**. Hai nhóm đặt cạnh nhau khi panel đủ rộng, xếp dọc khi hẹp. Card dạng hàng gọn với tên, nhà cung cấp, mức giảm, giá gốc → giá sau giảm, mức tiết kiệm, cách nhận, điều kiện và hạn dùng nếu có dữ liệu. Card cụm chỉ có nút **Xem deal** và bỏ link ngoài. Tab Deal Giam Gia Chi Tiet vẫn hiển thị link an toàn theo R-49.
- Nút **Xem deal** trên từng deal mở tab **Deal Giam Gia Chi Tiet** và chỉ hiển thị đúng deal vừa bấm. Deal không có mã riêng; định danh là mã cụm + `position` — `position` (vị trí dòng trên tab Sheet) là duy nhất toàn bộ bảng deal (`news_deals_position_unique`) nên lọc theo `position` (R-43) đã xác định đúng một deal. Khi đang xem một deal theo cách này, tab Deal có đường bỏ lọc ("Xem tất cả deal") để xem lại toàn bộ danh sách; đổi từ khóa, cụm hoặc nhóm cũng bỏ chế độ xem đơn lẻ. Khi đang xem một deal, chọn tab Deal bằng tay bỏ lọc theo vị trí và giữ mã cụm. Khi đã thoát chế độ xem một deal, chọn lại tab Deal giữ bộ lọc hiện tại.
- Tab **Deal Giam Gia Chi Tiet** hiển thị các deal đồng bộ từ sheet cùng tên theo thứ tự dòng trên Sheet, gồm mã cụm, ngày, nhóm, nhà cung cấp, tên deal, giá gốc, giá sau giảm, % tiết kiệm, cách nhận, điều kiện & hạn dùng và link.
- **CR-049:** Tìm theo tên deal, nhà cung cấp, cách nhận và điều kiện. So khớp mọi từ trong truy vấn, không phân biệt hoa thường và dấu tiếng Việt. Từ khóa, một mã cụm và một nhóm có thể áp dụng đồng thời theo AND. Cụm tin và Nhóm dùng dropdown trong trang có dấu chọn và bàn phím. Danh sách cụm hiện mã và tiêu đề, có Tất cả cụm tin và tiếp cận được các cụm ngoài trang đầu. Đổi điều kiện lọc giữ các điều kiện còn lại và về trang đầu. Xóa lọc đặt lại cả ba. Nếu không khớp deal, hiển thị trạng thái rỗng theo bộ lọc.

**Nguồn:** `spec/changes/2026-12-10-news-digest-clusters.md` (CR-035); `spec/updates/2026-12-10-news-deals-tab.md` (CR-036); `spec/updates/2026-12-11-news-cluster-compact-layout.md` (CR-048).

### R-49 — Link ngoài an toàn (CR-035)
- Áp dụng cho `Link Deal`, `Nguon` và URL trong bài tổng hợp.
- `Link Deal` và `Nguon`: URL được lấy từ công thức `HYPERLINK`, link của ô (kể cả rich-text) hoặc URL viết thẳng.
- Bài tổng hợp: chỉ URL `http`/`https` viết thẳng trong chữ thành link.
- Chỉ `http`/`https` thành link, mở tab mới với `rel="noopener noreferrer"`. Nội dung từ Sheet hiển thị dạng chữ, không diễn giải HTML.
- URL không hợp lệ: vẫn hiển thị dòng, không có link.

**Nguồn:** `spec/changes/2026-12-10-news-digest-clusters.md` (CR-035).

## 4. Mô hình dữ liệu nghiệp vụ

### R-17 — Bảng `ai_solutions`
Lưu các trường nguồn và nội bộ: `id`, `title`, `domain`, `tech_type`, `status`, `status_updated_at`, `status_updated_by`, `status_version` (default 1), `added_date`, `deploy_year`, `location`, `summary`, `hardware`, `software`, `reason`, `impact`, `metrics_json`, `sources_json`, `operation_details`, `images_json`, `videos_json`, `tags_json`, `scale_tier`, `sheet_updated_at`, `feasibility`=`pending|feasible|not_feasible`, `internal_note`, `is_shortlisted` (default false), `is_liked` (default false), `is_read` (default false), `custom_tags`, `evaluated_at`, `synced_at`, `notified_at`, `is_archived` (default false). Mô hình triển khai dùng PostgreSQL/Supabase + Drizzle, versioned migrations; logical schema chi tiết tại `docs/ERD.md`. `domain` lưu mã slug (§13 mục 10).  

CR-008 lưu thêm ô `metrics` nguyên văn bên cạnh danh sách đã tách trong `metrics_json`. Các bản ghi cũ chỉ có `metrics_json` vẫn trả danh sách chỉ số như trước.

**Nguồn:** `docs/BRD.md:485-575`.

### R-18 — Tag, metadata và alias
`tags_json` và `custom_tags` là mảng slug, quản lý độc lập và cùng tham gia lọc/tìm kiếm. `tag_definitions` gồm `id`, `group_key`, `slug`, `display_label`, `color_hex`, `sort_order`, `is_active`, `aliases`; unique (`group_key`,`slug`). Đổi label không đổi slug; chỉ gộp tag cùng nhóm và lưu alias để các lần sync sau ánh xạ về slug chuẩn; ẩn tag chỉ ẩn khỏi UI chọn lọc, không xóa dữ liệu. **CR-060:** gộp thẻ nhóm `domain` chuyển lựa chọn lĩnh vực của người đăng ký bot từ slug nguồn sang slug đích trong cùng giao dịch (R-36). Bảng đăng ký chưa tồn tại (chưa áp migration) thì gộp thẻ vẫn chạy như trước và bỏ qua bước này.  
**CR-058 (màu thẻ):** mỗi dòng `tag_definitions`, mọi nhóm, có một `color_hex` riêng, so trùng không phân biệt hoa thường. Thẻ tạo ở Quản lý thẻ, tạo từ Chi tiết hoặc đến từ đồng bộ Google Sheets mà chưa có màu được tự gán một màu chưa dùng. Giá trị chỉ có trong `tags_json`/`custom_tags` (bài chưa archive) được tạo definition: `slug` = `display_label` = giá trị đang lưu, mỗi tên một definition (ưu tiên nhóm `device_tag`); giá trị dài quá 120 ký tự (vượt cột `slug`; không đường ghi nào của app hay đồng bộ tạo ra được, chỉ có thể do ghi thẳng database) bị bỏ qua, không có màu. Việc gán chạy khi API khởi động, trong giao dịch đồng bộ Solutions và sau mỗi lần tạo, sửa hoặc gộp thẻ. Màu đã có và không trùng được giữ; khi trùng, thẻ `id` nhỏ nhất giữ màu. Lượt gán lúc khởi động chạy sau khi API đã nhận kết nối; lỗi chỉ ghi log, lượt đồng bộ hoặc lần ghi thẻ kế tiếp gán bù. `GET /api/tags` không ghi dữ liệu. Chỉ bảo đảm mã màu khác nhau, không bảo đảm mắt thường phân biệt được khi số thẻ lớn.  
**Nguồn:** `docs/BRD.md:577-604`.

### R-19 — Bảng sync, status và Portfolio
`sync_logs` gồm `id`, `trigger_type=cron|manual`, `started_at`, `finished_at`, `status=running|success|failed`, `total_rows`, `new_added`, `updated_rows`, `restored_rows`, `error_message`. `status_outbox` gồm `solution_id`, `new_status`, `status_updated_at`, `status_version`, `retry_count`, `state=pending|completed|failed|cancelled`. `status_history` gồm `solution_id`, `old_status`, `new_status`, `changed_at`, `source=app|sheet`. `portfolio_exports` gồm `id`, `portfolio_title`, `creator_info`, `introduction`, `solution_ids`, `format=pdf|html|md`, `include_images`, `include_summary_table`, `include_notes` (default false), `storage_path`, `created_at`.  
**Nguồn:** `docs/BRD.md:606-658`.

## 5. Danh sách, tìm kiếm và chi tiết

### R-20 — List/Grid và solution card
Hỗ trợ List/Grid. Mặc định chỉ hiển thị `is_archived=FALSE`; trang chủ chia hai tab **Mới** (`status=new`) và **Lưu trữ** (`status=archive`) theo CR-050 bên dưới, thay hai nhóm xếp chồng; sort Mới nhất/Cũ nhất/Khả thi trước. Card gồm thumbnail 16:9 hoặc placeholder, badge domain/techType/status/feasibility, biểu tượng shortlist, tên, địa điểm, summary và tối đa 3 metrics.  
**Nguồn:** `docs/BRD.md:675-688,741-757`.

**CR-069 — Ảnh bìa (Phase 1–2):** Lưới/danh sách, Xem nhanh (R-55), đầu Chi tiết và thư viện ảnh (R-24) dùng ảnh Sheet trước, sau đó dùng ảnh nguồn tự lấy nếu Sheet thiếu ảnh. Với ảnh thiếu hoặc ảnh được chọn tải lỗi, hiển thị placeholder 16:9 tương phản theo thiết kế NTA, phân biệt bằng màu lĩnh vực/công nghệ và chữ viết tắt hoặc tên ngắn của giải pháp. Placeholder có dấu hiệu trực quan "Chưa có ảnh" và tên truy cập mở đầu bằng "Chưa có ảnh". Thư viện ảnh giữ danh sách ảnh Sheet và chỉ mở lightbox khi có ảnh dùng được. Hồ sơ áp dụng R-33. Xem [spec update CR-069](spec/updates/2026-12-18-solution-image-fallback.md).

**[DEPRECATED — CR-067] CR-064 — Lưu trữ khi lướt qua:** Chỉ tại tab Mới, khi cuộn xuống, thẻ từng xuất hiện trong vùng nhìn và đi hẳn qua mép trên được ghi nhận đã lướt qua. Thẻ chưa qua hết mép trên vẫn ở Mới. Không cần bộ đếm thời gian hay mở Chi tiết. Danh sách đang cuộn giữ vị trí thẻ. Khi đổi tab hoặc quay lại Trang chủ, bài đã lướt qua thuộc Lưu trữ nếu còn khớp điều kiện lọc. Trạng thái lưu trong DB, dùng chung giữa người truy cập, tồn tại sau tải lại và đồng bộ Sheet. Bài thuộc Lưu trữ khi trạng thái nguồn là `archive` hoặc đã lướt qua. Đồng bộ tiếp tục cập nhật trạng thái nguồn, giữ dấu đã lướt qua và quy tắc ẩn bản ghi mất khỏi Sheet (R-14). Dấu đã lướt qua độc lập với Đã đọc (R-51) và không ghi ngược lên Sheet.

**[DEPRECATED — CR-067] CR-065 — Ngoại lệ khi cuộn tới đáy:** Khi người dùng cuộn xuống tới đáy trang danh sách ở tab Mới, ghi nhận các thẻ đang hiện trọn trong vùng nhìn thấy, kể cả cả hai thẻ ở hàng cuối. Giữ nguyên điều kiện đi hết qua mép trên với những thẻ đã lướt qua. Thẻ chỉ hiện một phần ở đáy không được ghi nhận theo ngoại lệ. Áp dụng cho Grid và List, không dùng bộ đếm thời gian, giữ vị trí thẻ khi cuộn. Trạng thái dùng chung và thời điểm cập nhật danh sách tiếp tục theo CR-064.

**CR-067 — Phân tab Mới / Lưu trữ đúng theo Google Sheet (thay CR-064 và CR-065):** Trên Trang chủ, tab của một bài chỉ do `status` của Google Sheet quyết định: `new` ở **Mới**, `archive` ở **Lưu trữ**. Cuộn trang (Grid và List, kể cả tới đáy) không ghi nhận gì và không đổi tab của bài nào; không còn API ghi dấu đã lướt qua. Bài trước đây bị chuyển sang Lưu trữ do cuộn quay lại đúng tab theo Sheet. Số bài trên tab, số tổng trên thanh lọc, số đếm thẻ (`GET /api/tags`), danh sách, Bài trước/Bài tiếp và nhãn Mới/Lưu trữ dùng cùng quy tắc này; tham số `home=1` không làm đổi phân loại. Dấu `scrolled_at` đã ghi được giữ nguyên trong DB và bị bỏ qua: không xoá cột, không thêm migration, không sửa dữ liệu. Quy tắc ẩn bài đã đọc khỏi Trang chủ (R-51), ẩn bản ghi mất khỏi Sheet (R-14) và tự mở Lưu trữ khi Mới hết bài (CR-066) giữ nguyên.

**CR-037 — Mở Chi tiết từ thẻ giải pháp:** Trong lưới và danh sách Library, liên kết **Chi tiết** trên thẻ mở đúng trang Chi tiết với cùng ngữ cảnh bộ lọc; liên kết dùng được bằng bàn phím. **CR-045:** thân thẻ (ảnh hoặc ảnh thay thế, tiêu đề, mô tả, khoảng trống, badge, chỉ số, địa điểm) không còn là vùng bấm mở Chi tiết; chỉ liên kết **Chi tiết** mở Chi tiết. Các nút Danh sách rút gọn, Hồ sơ giải pháp, Đánh giá và các thẻ lọc tiếp tục thực hiện thao tác riêng. **CR-061:** riêng tiêu đề nay là liên kết mở Chi tiết (đoạn CR-061 ngay dưới).

**CR-044 — Ba nút thao tác trên thẻ:** Trong lưới và danh sách Library, mỗi thẻ có đúng ba nút thao tác: **Thích** (R-50), **Danh sách rút gọn** (R-27) và **Đã đọc** (R-51). Trang chủ không hiện bài đã đọc (R-51); phân loại Mới/Lưu trữ theo `status` không đổi, cách trình bày theo CR-050. Liên kết **Chi tiết** (CR-045) và các thẻ lọc (CR-022) giữ nguyên. Thẻ không còn nút **Đánh giá** (CR-020) và nút **Hồ sơ giải pháp** (R-23); đoạn này thay câu liệt kê nút ở cuối đoạn CR-037/CR-045 phía trên ("Các nút Danh sách rút gọn, Hồ sơ giải pháp, Đánh giá và các thẻ lọc…").

**CR-061 — Tiêu đề thẻ là liên kết:** Trong lưới và danh sách Library, **tiêu đề** của thẻ là liên kết mở trang Chi tiết, cùng đích và cùng ngữ cảnh bộ lọc với liên kết **Chi tiết** (CR-037); dùng được bằng bàn phím. Liên kết **Chi tiết** giữ nguyên. Phần còn lại của thân thẻ (ảnh, mô tả, khoảng trống, badge, chỉ số, địa điểm) vẫn không bấm được. Đoạn này đảo CR-045 chỉ cho riêng tiêu đề.

**CR-022 — Thẻ được gắn cho giải pháp:** Trong lưới và danh sách Library, thẻ giải pháp hiển thị đầy đủ thẻ thiết bị và thẻ tùy chỉnh (`tags` và `customTags`). Gộp theo mã để mỗi thẻ chỉ xuất hiện một lần. Dùng tên như ở Chi tiết và dùng mã gốc khi thiếu tên hiển thị. Từng thẻ này có thể bấm để lọc theo R-21, kể cả trên thiết bị di động. Bốn badge Lĩnh vực, Công nghệ, Trạng thái và Khả thi hiển thị thông tin giải pháp. CR-022 thay yêu cầu tương tác trên thẻ của CR-018. (Sửa bởi CR-068, xem R-20: thẻ không còn badge Công nghệ; yêu cầu về `tags` và `customTags` giữ nguyên.)

**CR-068 — Thẻ tag trên thẻ giải pháp và xem nhanh (23.2.0):** hover thẻ tag chỉ đổi nền của pill, không vẽ thêm khung; các thẻ tag đặt sát nhau hơn. Vùng bấm tối thiểu 44 px là lớp trong suốt phủ quanh pill, không làm pill to ra. Thẻ tag vẫn bấm được để lọc (R-21).

**CR-021 — Phân trang Library:** Library tải theo trang bằng `page` và `pageSize` của `GET /api/solutions`; mặc định **10 bài/trang**, người dùng chọn một trong **5, 10, 15, 20, 25, 30** (CR-042). `pageSize` giữ trên URL và trong `localStorage` của trình duyệt; giá trị trên URL thắng giá trị đã nhớ. API mặc định 20 giữ nguyên. Chỉ tải trang đang xem, không gọi lặp để tải toàn bộ danh sách — kể cả bộ đếm cạnh bộ lọc: đếm bằng các truy vấn `pageSize=1` đọc `pagination.total`, không tải toàn bộ dữ liệu. Nghĩa này áp cho phía trình duyệt và API (không kéo toàn bộ cột của mọi bài về); ở tầng DB, truy vấn đếm đọc chỉ mục nhẹ và tối đa một dòng đầy đủ theo R-52 (CR-062), không đọc lại cả bảng cho mỗi request. Có nút Trước/Sau, dòng "Trang X/Y" (không liệt kê từng số trang) và điều khiển chọn số bài/trang; (23.2.0, CR-068: không còn hiển thị tổng số giải pháp trên thanh lọc, số tổng chỉ nằm trong vùng aria-live ẩn, xem R-21); nút bị vô hiệu đúng ở trang đầu/cuối; ẩn toàn bộ điều khiển khi tổng bằng 0. `?page=N&pageSize=M` giữ trên URL khi tải lại và back/forward; chuyển trang dùng cùng cơ chế thay URL của bộ lọc, không tạo thêm history entry cho từng trang. Giá trị `page` không hợp lệ → 1; `pageSize` ngoài danh sách lựa chọn → giá trị đã nhớ hoặc mặc định 10; `page` lớn hơn tổng số trang khi có dữ liệu → đưa về trang cuối. Đổi search, sort, bất kỳ bộ lọc nào hoặc số bài/trang đều đưa về trang 1. **CR-050:** đổi tab ở trang chủ cũng đưa về trang 1; thay việc tách hai nhóm trong phạm vi một trang, trang chủ phân trang riêng cho từng tab, còn Đã đọc, Đã thích và Danh sách rút gọn phân trang một danh sách gộp. Tổng số và số trang lấy từ `pagination` của API. Thẻ thống kê đầu trang giữ số tổng toàn bộ, không phụ thuộc trang (bị thay thế bởi CR-032). `page`/`pageSize` không truyền sang liên kết Chi tiết/bài trước/bài tiếp; quay lại từ Chi tiết về trang 1 với nguyên bộ lọc.

**CR-032 — thay thế thẻ thống kê:** 4 thẻ thống kê đầu trang bị bỏ; tổng số giải pháp lấy `pagination.total` theo bộ lọc hiện tại (không còn "tổng toàn bộ" tách khỏi bộ lọc). **Đảo một phần bởi CR-068 (23.2.0, user chốt trong chat 2026-12-18):** không còn pill hiển thị trên thanh lọc; số tổng chỉ nằm trong vùng aria-live ẩn (`data-testid=library-total`) cho trình đọc màn hình.

**CR-050 — Tab Mới / Lưu trữ ở trang chủ, danh sách gộp ở ba màn còn lại:**
- **Trang chủ** là màn Thư viện khi không chọn Đã đọc (`read=1`), Đã thích (`liked=1`) hay Danh sách rút gọn (`shortlisted=1`). Trang chủ có hai tab **Mới** và **Lưu trữ** theo `status` của giải pháp; mở mặc định tab Mới. Mỗi tab phân trang riêng phía server (R-20/CR-021).
- Tìm kiếm, bộ lọc, khoảng ngày, sắp xếp và số bài/trang áp dụng cho cả hai tab và giữ nguyên khi đổi tab. Đổi tab đưa về trang 1.
- **CR-054:** Hai tab dùng chung bộ lọc đã nhớ của Trang chủ theo R-22. Sắp xếp, số bài/trang, kiểu hiển thị và phân trang tiếp tục theo quy tắc hiện có.
- **URL:** tham số `status` là tab đang mở, không thêm tham số mới. Thiếu `status`, `status=new,archive` hoặc giá trị lạ → tab Mới, và URL chuẩn của tab Mới không ghi `status`. `status=archive` → tab Lưu trữ. Request danh sách ở trang chủ luôn gửi `status=new` hoặc `status=archive`.
- **Chi tiết:** liên kết Chi tiết từ trang chủ ghi rõ `status=new|archive` theo tab (kể cả `new`) để Bài trước/Bài tiếp nằm trong tab và nút quay lại về đúng tab (R-25). Truy cập Chi tiết trực tiếp không có `status` vẫn gồm cả hai trạng thái.
- **Số bài trên tab:** mỗi tab có số bài khớp tìm kiếm, bộ lọc và khoảng ngày hiện tại; tab không mở đếm bằng truy vấn `pageSize=1` (CR-021). Số tổng trên thanh lọc đếm kết quả khớp tìm kiếm, bộ lọc và khoảng ngày của cả hai tab (CR-053; từ 23.2.0 không còn hiển thị pill, xem CR-068 ở R-21).
- **Xóa lọc** (và nút xóa bộ lọc/tìm kiếm ở trạng thái rỗng) giữ tab đang mở.
- **Trạng thái rỗng:** tab đang mở rỗng nhưng tab kia còn kết quả thì nói rõ và cho chuyển sang tab kia. Chỉ báo "Không còn giải pháp chưa đọc" khi cả hai tab đều không còn bài; khi cả hai tab rỗng vì điều kiện lọc thì báo không có kết quả như trước.
- **CR-066 — Tự mở Lưu trữ:** Khi Trang chủ đang mở Mới, danh sách vừa tải thành công xác nhận tổng số bài khớp điều kiện bằng 0 và số đếm mới của Lưu trữ theo cùng điều kiện lớn hơn 0, tự mở Lưu trữ ở trang 1. Giữ tìm kiếm, bộ lọc, khoảng ngày, sắp xếp, số bài mỗi trang và kiểu hiển thị. Khi cả hai tab rỗng, tiếp tục hiển thị trạng thái rỗng hiện có. Không chuyển theo dữ liệu cache cũ, lỗi tải hay thẻ tạm ẩn trong khi lưu. Nếu người dùng chủ động trở lại Mới sau khi tự chuyển, giữ lựa chọn đó trong lượt truy cập Trang chủ với cùng bộ lọc; khi đổi bộ lọc hoặc vào lại Trang chủ, xét lại điều kiện. Không tự chuyển ngược từ Lưu trữ.
- **Bàn phím và tiếp cận:** tab dùng `role="tablist"`, `tab`, `tabpanel` với `aria-selected`; phím mũi tên trái/phải đổi tab; vùng chạm tối thiểu 44 px; dùng design token sẵn có và responsive.
- **Đã đọc, Đã thích, Danh sách rút gọn:** không có tab và không có heading nhóm; một danh sách gộp cả hai trạng thái, sắp xếp chỉ theo lựa chọn sắp xếp đang chọn. Ba màn này bỏ qua `status` và bỏ tham số đó khỏi URL, để ngữ cảnh Chi tiết không lọc theo trạng thái. Chuyển từ trang chủ sang một trong ba màn rồi quay lại (bỏ điều kiện) thì trang chủ mở tab Mới.
- Liên kết "Trạng thái" ở màn Phân tích (`/?status=new|archive`) mở đúng tab tương ứng.
- Bộ lọc **Trạng thái** và chip của nó bị bỏ ở mọi màn (R-21). Nhãn **Mới/Lưu trữ** trên thẻ và trang Chi tiết giữ nguyên.

**CR-051 — Dữ liệu đã xem hiện lại ngay trong Thư viện:**
- Áp dụng cho dữ liệu của màn Thư viện: danh sách của từng trang, số đếm cạnh bộ lọc (gồm Lĩnh vực và Thẻ), danh mục thẻ và số bài của tab kia (giữ tối đa 50 kết quả gần nhất). Dữ liệu được giữ trong bộ nhớ của phiên trang theo đúng điều kiện đã tải (tab, tìm kiếm, bộ lọc, khoảng ngày, sắp xếp, trang, số bài/trang, phạm vi màn); không lưu vào trình duyệt, tải lại trang thì mất.
- Quay lại tab, bộ lọc hoặc trang đã xem: hiện ngay dữ liệu cũ, không skeleton, tải lại nền đúng một lần rồi thay bằng dữ liệu mới. Không bao giờ hiện dữ liệu của điều kiện khác; điều kiện chưa từng xem tải như trước.
- Tải nền lỗi thì giữ dữ liệu đang hiện. Nút **Thử lại** bỏ qua dữ liệu đã giữ. Nếu cả trang vừa bị ẩn do Đã đọc mà lượt tải nền lỗi thì hiện thông báo lỗi kèm **Thử lại**.
- Dữ liệu hiện lại không được đảo ngược thao tác Thích, Danh sách rút gọn hay Đã đọc đã làm trong phiên: nút giữ trạng thái mới và bài không còn thuộc phạm vi đã đọc/chưa đọc của màn thì không hiện lại. **CR-057:** câu cũ "Bỏ Thích ở mục Đã thích vẫn theo R-50" bị thay: thẻ rời danh sách ngay theo đoạn CR-057 ngay dưới.
- Ngoài phạm vi: biểu mẫu Lưu đánh giá ở Chi tiết, Quản lý thẻ và các màn khác.

**CR-057 — Thẻ rời danh sách ngay khi không còn khớp mục hoặc bộ lọc đang chọn:**
- Thẻ chỉ còn hiện khi trạng thái hiệu lực của bài (gồm thay đổi đang chờ lưu và đã lưu trong phiên) vẫn khớp mọi điều kiện mà thao tác có thể đổi: phạm vi đã đọc/chưa đọc, Đã thích (`liked`), Danh sách rút gọn (`shortlisted`) và bộ lọc Khả thi (`feasibility`, khớp một trong các giá trị đang chọn). Các điều kiện AND với nhau, kể cả bộ lọc Danh sách rút gọn bật trong mục Đã thích hoặc Đã đọc và liên kết cũ kết hợp nhiều cờ.
- Không còn khớp thì thẻ rời danh sách **ngay, trước khi API trả về**. API lỗi thì bài hiện lại, nút, badge Khả thi và số ở sidebar về như cũ, kèm thông báo.
- Lưu thành công thì danh sách, tổng số, phân trang và số đếm bộ lọc của màn đang xem tải lại nền, không cần tải lại trang. Tổng số không trừ tạm trước khi tải lại. Cả trang vừa bị ẩn thì giữ skeleton tới khi tải lại xong và đưa về trang cuối nếu vượt tổng; tải nền lỗi thì báo lỗi kèm **Thử lại**.
- Áp dụng cả với dữ liệu đã giữ khi quay lại Thư viện (CR-051), gồm thay đổi đã lưu ở Chi tiết (CR-056).
- Không đổi API/DB/contract.

**CR-068 — Home và Thư viện tách hai màn; thẻ theo mẫu NTA (MODIFY, 2026-12-17):** "Trang chủ" tách thành **Home** (`/`, R-54) và **Thư viện giải pháp** (`/solutions`, R-54), dùng cùng bộ lọc, tab Mới/Lưu trữ và danh sách. Thẻ giải pháp: ảnh bìa (`imageUrl` của Sheet) sát mép trên và hai bên thẻ; nhãn **Mới/Lưu trữ** theo `status` của bài; nút **Thích** (biểu tượng tim) nằm trên ảnh; các dòng Lĩnh vực, Khả thi, địa điểm, ngày cập nhật; chân thẻ có **Danh sách rút gọn** và **Đã đọc**. Bỏ badge Công nghệ, bỏ tối đa 3 chỉ số và dòng phần cứng khỏi thẻ (chuyển sang xem nhanh, R-55); đoạn CR-022 "Bốn badge Lĩnh vực, Công nghệ, Trạng thái và Khả thi" nay còn ba badge Lĩnh vực, Trạng thái và Khả thi. Home có lại bốn số liệu, đảo CR-032 (R-54); pill tổng giữ đến 23.1.1, bị bỏ ở 23.2.0 (xem CR-068 ở R-21). Tiêu đề thẻ và liên kết **Xem chi tiết** mở xem nhanh (R-55) thay vì mở trang Chi tiết; liên kết vẫn là URL thật `/solutions/[id]` (Ctrl/giữa chuột mở trang đầy đủ). Thân thẻ vẫn không bấm được (CR-045). Thẻ thiết bị và thẻ tùy chỉnh (CR-022) vẫn bấm được để lọc. Liên kết Phân tích (CR-050) trỏ `/solutions?status=new|archive`, thay `/?status=…` ở đoạn trên, vẫn mở đúng tab. Không đổi API/DB/contract.

### R-21 — Filter AND/OR cố định
Lọc theo domain động (mặc định tourism/fnb/heritage), techType, tag động từ dữ liệu, status ([DEPRECATED — CR-050] không còn là bộ lọc người dùng chọn, xem cuối đoạn), feasibility, scaleTier và shortlist. AND giữa các nhóm và OR trong từng nhóm trừ Thẻ; nhóm Thẻ yêu cầu đủ tất cả giá trị đã chọn; không có toggle AND/OR toàn cục và không dùng tham số `tagMode`. Giá trị lọc domain là slug (§13 mục 10); tag chỉ có trong dữ liệu cũng thuộc "tag động từ dữ liệu" (§13 mục 11). CR-044 thêm điều kiện **Đã thích** (URL `liked=1`, R-50), AND với các nhóm khác, và điều kiện **Đã đọc** (URL `read=1`, R-51); trang chủ loại bài đã đọc. Số đếm cạnh lựa chọn lọc tính theo phạm vi của mục đang xem (CR-055). **CR-050:** bỏ bộ lọc và chip **Trạng thái** ở mọi màn; ở trang chủ `status` là tab Mới/Lưu trữ (R-20), ở Đã đọc, Đã thích và Danh sách rút gọn thì web bỏ qua `status`. Tham số `status` của API không đổi.

**CR-055 — Lựa chọn lọc và số đếm theo mục:** Tính trên toàn bộ tập giải pháp của mục trước phân trang, chỉ gồm giải pháp có `is_archived=FALSE`. Trang chủ tính gộp giải pháp chưa đọc ở cả hai tab Mới và Lưu trữ (CR-053). Danh sách rút gọn chỉ tính giải pháp đã shortlist, Đã thích chỉ tính giải pháp đã thích, Đã đọc chỉ tính giải pháp đã đọc. Ba mục này gồm cả hai trạng thái Mới và Lưu trữ. Số đếm không đổi theo từ khóa, khoảng ngày hay các nhóm lọc tùy chọn (CR-012). Ở ba mục chuyên biệt, ẩn các giá trị không có kết quả trong tập của mục. Giá trị đang chọn vẫn hiển thị để người dùng bỏ điều kiện. Khi trạng thái Danh sách rút gọn, Đã thích hoặc Đã đọc thay đổi, làm mới số đếm của mục bị ảnh hưởng.

**CR-022 — Trạng thái lọc khi bấm thẻ:** Bấm thẻ được gắn cho giải pháp để thêm hoặc bỏ đúng mã trong bộ lọc Thẻ (`tags`). Từ CR-024, dùng AND cho nhiều mã thẻ và AND với các nhóm lọc khác. Thao tác trên thẻ giải pháp và bộ lọc Thẻ dùng chung trạng thái. URL giữ các lựa chọn khi tải lại cùng với từ khóa, sắp xếp và các điều kiện lọc khác. Chi tiết tại `spec/updates/2026-12-09-library-solution-tags.md`.

**CR-024 — Lọc đủ mọi thẻ:** Một giải pháp khớp khi hợp của thẻ thiết bị và thẻ tùy chỉnh bao phủ tất cả giá trị trong tham số `tags`, theo cách so khớp mã, tên và alias hiện có. Có thể có thêm thẻ. Khi bỏ lựa chọn cuối, bỏ tham số `tags` và tiếp tục áp dụng các điều kiện khác. Hành vi này áp dụng cho URL đã lưu, kết quả danh sách và ngữ cảnh Bài trước/Bài tiếp. Chi tiết tại `spec/updates/2026-12-09-library-tag-match-all.md`.

**CR-016 — Lọc theo ngày cập nhật:** Thêm khoảng `Từ ngày`–`Đến ngày` dùng `<input type="date">`, lọc trên ngày cập nhật (`sheetUpdatedAt` của DTO, cột `sheet_updated_at`). Khoảng tính theo ngày lịch giờ Việt Nam và bao gồm cả hai đầu. Chỉ một đầu được nhập thì lọc từ/đến ngày đó. Giải pháp không có ngày cập nhật bị loại khi bật lọc, kể cả khi `updatedAt` hiển thị có giá trị dự phòng. Điều kiện này AND với search và các nhóm lọc khác; URL giữ `updatedFrom`/`updatedTo` dạng `YYYY-MM-DD` khi tải lại. Không nhập gì thì danh sách như cũ. Khoảng ngược (`updatedFrom` sau `updatedTo`) trả danh sách rỗng, không báo lỗi. Ngày sai định dạng hoặc không phải ngày lịch thật → API trả 400 `VALIDATION_ERROR`; chuỗi rỗng coi như không có; web bỏ giá trị không hợp lệ trước khi gửi API. Khoảng ngày là một điều kiện đã chọn: có chip hiển thị khoảng, bỏ được, bị xoá bởi "Xoá hết"/reset, được tính là đang lọc ở empty-state và được giữ khi mở Chi tiết. **CR-033:** trên web, popover khoảng ngày chặn ngày không hợp lệ bằng `min`/`max` của ô `<input type="date">`: `Từ ngày` ≤ hôm nay; `Đến ngày` ≥ `Từ ngày` (khi đã nhập `Từ ngày`) và ≤ hôm nay, với "hôm nay" là ngày lịch `Asia/Ho_Chi_Minh`. Bấm "Áp dụng" khi khoảng sai không ghi URL (không tự đổi giá trị nhập, không thêm thông báo lỗi riêng, không disable nút). Deep link/URL có ngày ở tương lai hoặc khoảng ngược được chuẩn hoá trước khi dùng/gửi API: bỏ đầu ngày ở tương lai và bỏ `updatedTo` khi `updatedFrom` sau `updatedTo`. API giữ nguyên hành vi: khoảng ngược trả danh sách rỗng (200), ngày sai định dạng trả 400.

**Nguồn:** `docs/BRD.md:690-729`.  
**Điều chỉnh CR-012:** `spec/changes/2026-12-09-ui-gap-closeout.md`.

**CR-068 — Chip Lĩnh vực:** Lĩnh vực chọn bằng chip (vẫn chọn nhiều; "Tất cả" bỏ chọn; giữ số đếm CR-055). Các bộ lọc còn lại nằm sau nút phễu (popover CR-032). Logic AND/OR không đổi.

**CR-068 — Thanh lọc một hàng, bỏ pill tổng (23.2.0, đảo một phần CR-032 và CR-053 về phần hiển thị):** thanh lọc Thư viện nằm trên một hàng: Sắp xếp ở đầu, chip Lĩnh vực, nút phễu, rồi nút chọn dạng lưới/danh sách đứng cuối. Không còn chip nhìn thấy "N giải pháp". Số tổng vẫn tính theo bộ lọc hiện tại nhưng chỉ nằm trong vùng aria-live ẩn `data-testid=library-total` để trình đọc màn hình đọc được.

### R-22 — Full-text search và selected filters
Tìm toàn văn trên tên giải pháp, địa điểm, hardware, software, hiệu quả và ghi chú nội bộ. Hiển thị các điều kiện đã chọn, cho bỏ từng điều kiện và reset toàn bộ. Cách tag tham gia tìm kiếm (filter/tag query hay full-text) cần được làm rõ ở Brainstorm/Design mà không mở rộng scope ngoài R-18. **CR-050:** ở trang chủ, reset toàn bộ giữ tab đang mở.  
**CR-044:** tìm kiếm ở trang chủ không trả bài đã đọc (R-51).  
**CR-054 — Nhớ bộ lọc theo mục:** Trang chủ, Danh sách rút gọn, Đã thích và Đã đọc lưu riêng từ khóa, bộ lọc tùy chọn và khoảng ngày cập nhật trong phiên của tab trình duyệt. Chọn một mục từ sidebar khôi phục bộ lọc lần trước của mục đó, kể cả sau khi tải lại. Khi chưa có lựa chọn đã nhớ hoặc dữ liệu lưu không dùng được, mở mục với bộ lọc mặc định. Xóa lọc trên thanh lọc hoặc tại trạng thái rỗng chỉ xóa điều kiện của mục đang mở, giữ phạm vi danh sách và tab Trang chủ hiện tại. Liên kết trực tiếp, Back/Forward và Quay lại từ Chi tiết áp dụng ngữ cảnh từ URL. Liên kết cũ có cờ phạm vi dạng `1` hoặc `true`, kể cả liên kết kết hợp nhiều cờ, tiếp tục áp dụng các điều kiện hợp lệ.

**Nguồn:** `docs/BRD.md:577-584,731-739`.

**CR-068 — Ô tìm kiếm trên topbar:** ô tìm kiếm ở topbar; phím `/` và Ctrl+K đưa con trỏ vào ô. Ở Home và Thư viện, gõ là lọc tại chỗ như trước; ở màn khác, Enter mở Thư viện với `?search=`. **CR-054 (sửa theo CR-068):** Home và Thư viện không cờ dùng chung một bộ nhớ lọc; nút "Đã chọn" ở Home mở `/solutions?shortlisted=1`, tắt ở đó thì về `/solutions` với nhãn "Về Thư viện".

### R-23 — Chọn nhanh Portfolio
Cho phép chọn giải pháp từ danh sách để đưa vào Portfolio. Portfolio mới chỉ chấp nhận `feasibility=feasible` và `is_archived=FALSE`.  
**CR-044 — Nơi chọn:** thẻ Library không còn nút **Hồ sơ giải pháp**; việc chọn giải pháp vào Portfolio chỉ thực hiện trong Portfolio Builder (`/portfolio`), thay câu "chọn giải pháp từ danh sách" ở trên. Lựa chọn đã nhớ trên trình duyệt (CR-012) giữ nguyên.  

**CR-017 — Bỏ Compare:** lựa chọn Compare (2–3 giải pháp), nút so sánh trên thẻ/Chi tiết, thanh so sánh và route `/compare` bị bỏ hoàn toàn. Giữ nguyên lựa chọn Shortlist và Portfolio.

**CR-012 (user chốt):** lựa chọn Portfolio được nhớ trên trình duyệt đang dùng, còn sau khi tải lại trang, và không lưu vào DB. Giải pháp đã chọn nhưng không còn đủ điều kiện không được vào bản xuất.

**Nguồn:** `docs/BRD.md:759-763,838-862`.  
**Điều chỉnh CR-012:** `spec/changes/2026-12-09-ui-gap-closeout.md`.

### R-24 — URL chi tiết, header và media
Trang chi tiết có URL riêng `/solutions/:id`, không chỉ là modal, hỗ trợ deep-link từ Telegram/Email và reload. Đầu trang gồm tiêu đề, địa điểm, năm triển khai, ngày cập nhật và tag. Có gallery nhiều ảnh, lightbox và nhúng video YouTube. **CR-061:** nút Shortlist không còn nằm ở đầu trang mà nằm trong thanh nút dính cùng Thích và Đã đọc (đoạn CR-061 ngay dưới).  

**CR-069:** Đầu Chi tiết và gallery dùng lựa chọn ảnh và placeholder theo R-20. Khi ảnh chính của gallery thiếu hoặc tải lỗi, placeholder không mở lightbox. Các ảnh còn dùng được vẫn chọn được.

**[THAY MỘT PHẦN — CR-068] CR-061 — Thanh nút dính ở Chi tiết:** Trang Chi tiết có một thanh nút **dính** (sticky) ở **góc phải** với đúng ba nút theo thứ tự **Thích** (R-50), **Danh sách rút gọn** (R-27) và **Đã đọc** (R-51). Thanh vẫn thấy khi cuộn trang, không còn nút Shortlist riêng ở đầu trang. Ba nút dùng cùng hành vi, trạng thái và thông báo lỗi như trên thẻ Library: bấm là đổi ngay, API chạy ngầm, lỗi thì hoàn lại; trạng thái và số ở sidebar đồng bộ với thẻ Library mà không cần tải lại trang. Từ `md` trở lên nút có nhãn chữ, dưới `md` chỉ hiện biểu tượng (có `aria-label`); trạng thái đọc được bằng trình đọc màn hình (`aria-pressed`), vùng chạm tối thiểu 44 px. Thanh dính ngay dưới thanh trên cùng (topbar) của ứng dụng, kể cả khi topbar xuống dòng ở màn hẹp, và nằm trong vùng nội dung của trang Chi tiết. Khi Shortlist của bài đang chờ lưu, nút Đã đọc của bài đó tạm vô hiệu để hai thao tác không ghi chéo nhau. **Không che nội dung:** từ `md` trở lên thanh nằm trong cột riêng bên phải của vùng nội dung (cột nội dung chừa chỗ cho thanh), nên khi cuộn thanh không bao giờ chồng lên tiêu đề, ảnh, nội dung hay form đánh giá; dưới `md` thanh nằm ở một dòng riêng ngay dưới topbar, nền đặc, chỉ biểu tượng, nút căn phải, và nội dung nằm bên dưới dòng đó chứ không bị nó đè khi chưa cuộn. Mở Chi tiết vẫn không tự đánh dấu đã đọc.
**Nguồn:** `docs/BRD.md:765-780`.

**CR-068 — Xem đầy đủ thay bố cục Chi tiết (R-55):** trang `/solutions/[id]` trình bày dạng bảng xem đầy đủ, giữ URL, mở trực tiếp và tải lại được. Khi mở từ danh sách, "Về Thư viện" thành đóng bảng. Thanh nút dính (CR-061) được thay: ở đầu bảng, nút tim (Thích) và Đã đọc nằm cạnh tiêu đề, Danh sách rút gọn ở cụm nút bên phải; khi cuộn qua tiêu đề, một thanh gọn dính ở đỉnh bảng có đủ Thích, Danh sách rút gọn và Đã đọc (đã chốt Q5); từ 23.2.0 (CR-068) thanh gọn chỉ còn ba nút nổi, không có nền hay dải trắng. Trạng thái, số đếm, thông báo lỗi và quy tắc hoàn lại của ba nút giữ như CR-051, CR-057 và CR-061. Mở Chi tiết vẫn không tự đánh dấu đã đọc.

### R-25 — Nội dung, nguồn và previous/next
Hiển thị summary, hardware, software/AI, lý do áp dụng, hiệu quả/metrics, `operationDetails` và nguồn chính thức. Mỗi nguồn có tên + URL mở tab mới. Bài trước/Bài tiếp đi theo thứ tự danh sách với filter và sort hiện tại.  

**CR-044:** ở ngữ cảnh trang chủ, Bài trước/Bài tiếp bỏ qua bài đã đọc; mở một bài đã đọc theo ngữ cảnh đó thì hai nút bị vô hiệu (R-51).

**CR-050:** ở ngữ cảnh trang chủ, Bài trước/Bài tiếp chỉ đi trong tab đã mở (`status=new|archive`) theo sort đang chọn. Ở ngữ cảnh Đã đọc, Đã thích, Danh sách rút gọn và khi mở Chi tiết trực tiếp không có `status`, thứ tự là một sort chung cho cả hai trạng thái; bài `new` không còn tự đứng trước bài `archive`.

**CR-038 — Trình bày văn bản ở Chi tiết giải pháp:** Trong mục **Giải pháp**, mỗi bước nhận diện được trong `operationDetails` bắt đầu trên một dòng riêng với khoảng cách đều. Giữ nguyên nhãn và số bước từ nguồn, kể cả khi số không liên tiếp. Nhận diện `Bước 1:`, `1)` và `1.` ở đầu dòng hoặc khi các dấu bước tạo thành chuỗi rõ ràng trong cùng một dòng. Dòng xuống hàng của một bước thẳng với đầu phần nội dung của bước. Giữ đoạn văn, ngắt dòng gốc và các chuỗi số không đủ rõ để coi là dấu bước. Chỉ định dạng khi hiển thị Chi tiết. Dữ liệu từ Sheet tiếp tục tuân theo R-15.

Trên toàn trang **Chi tiết giải pháp**, văn bản căn đầu dòng và xuống hàng theo cột nội dung của từng khối, với giãn dòng và khoảng cách nhất quán cho nội dung cùng vai trò. Áp dụng cho tiêu đề dài, tóm tắt, thông tin đầu trang, các mục nội dung, nhãn và ghi chú đánh giá. Dòng tiếp theo của mục danh sách thẳng với nội dung mục. Giữ cấp bậc tiêu đề, kiểu trình bày có chủ đích của biểu mẫu và số liệu, cùng bố cục hiện có. Trên màn hình hẹp, văn bản dài ngắt dòng tự nhiên và không làm tràn ngang.

**Nguồn:** `docs/BRD.md:782-795`.

**CR-068 — Nội dung và khối phụ trong bảng xem đầy đủ:** nội dung, nguồn, previous/next và các khối phụ (Nguồn, Công nghệ, Quy mô, Cập nhật, Danh mục) hiển thị trong bảng xem đầy đủ (R-55); khối không có dữ liệu thì ẩn. Nhãn "Thiếu khỏi Sheet" và sửa thẻ giữ nguyên. Bài trước/Bài tiếp giữ ngữ cảnh và quy tắc CR-044 và CR-067.

### R-26 — Đổi status từ chi tiết
Cho phép chuyển `new|archive` và đồng bộ hai chiều theo R-13; khóa thao tác khi `is_archived=TRUE`.  
**Nguồn:** `docs/BRD.md:792-797`.

## 6. Đánh giá và shortlist

### R-27 — Feasibility và shortlist
`feasibility` gồm `pending|feasible|not_feasible`. `is_shortlisted` mặc định false, bật/tắt được trên danh sách và chi tiết.  
**Nguồn:** `docs/BRD.md:801-803,833-836`.

**CR-044 — Shortlist đánh dấu "Khả thi":** Bật Shortlist trên thẻ Library lưu cùng lúc `is_shortlisted=true` và `feasibility=feasible` trong một request. Nút Shortlist ở Chi tiết (nay nằm trong thanh nút dính, CR-061) cùng hành vi này. Áp dụng cả khi giải pháp đang `not_feasible`; `internal_note` giữ nguyên. **CR-052:** Bỏ Shortlist lưu `is_shortlisted=false` và `feasibility=pending` cùng lúc, giữ ghi chú. Không đổi dữ liệu của bài đã shortlist trước CR-044. Badge Khả thi đổi ngay; lỗi thì hoàn lại cả shortlist lẫn khả thi và hiện thông báo. Bài chưa archived được bật Shortlist vì vậy đủ điều kiện Portfolio (R-23).

**CR-056 — Lưu đánh giá ở Chi tiết đồng bộ Shortlist:** Khi lần bấm **Lưu đánh giá** ở Chi tiết có đổi khả thi, cùng một request lưu `feasibility`, ghi chú (nếu đã sửa) và `is_shortlisted`: `feasible` đặt `true`; `pending` hoặc `not_feasible` đặt `false`. "Có đổi khả thi" nghĩa là form đang giữ một lựa chọn khả thi do người dùng tự chọn, khác giá trị đang hiển thị tại lúc chọn (gồm cả giá trị tạm của Shortlist đang chờ lưu); chọn lại giá trị đang hiển thị thì bỏ lựa chọn đó. Lần lưu chỉ sửa ghi chú không gửi `is_shortlisted`, kể cả với bài đang Khả thi mà chưa shortlist. Chọn radio mà chưa bấm Lưu thì không đổi gì. Nếu đã tự chọn khả thi trong form rồi bấm nút Shortlist trước khi Lưu, form vẫn giữ lựa chọn đó và lần Lưu sau áp dụng nó cho cả khả thi lẫn Shortlist (lựa chọn tự chọn trong form được giữ tới khi Lưu và thắng nút Shortlist bấm trước đó). Lưu lỗi thì đánh giá và Shortlist đã lưu giữ nguyên, form giữ bản nháp và hiện thông báo lỗi. Lưu thành công thì nút Shortlist trong thanh nút dính ở Chi tiết (CR-061), số ở sidebar, danh sách Danh sách rút gọn và số đếm bộ lọc phản ánh giá trị mới mà không cần tải lại trang. Đây là quy tắc của form trên web: `PATCH /api/solutions/:id/evaluation` giữ nguyên ngữ nghĩa từng trường (gọi API trực tiếp không tự suy ra `is_shortlisted`). Không đổi DB/contract, không backfill dữ liệu đã có. Hành vi nút Shortlist của CR-044/052 không đổi.

**CR-061 — Bật Shortlist cũng đánh dấu Đã đọc:** Bật Shortlist (trên thẻ Library hoặc ở thanh nút Chi tiết) lưu cùng lúc `is_shortlisted=true`, `feasibility=feasible` và `is_read=true` trong một request. Bài đã đọc sẵn giữ nguyên `read_at` (R-51). Bỏ Shortlist chỉ lưu `is_shortlisted=false` và `feasibility=pending` như CR-052, **không** bỏ Đã đọc. Hệ quả: bật Shortlist ở Trang chủ làm bài rời Trang chủ ngay (R-51); ở Đã thích, Đã đọc và Danh sách rút gọn bài vẫn hiện. Số Đã đọc ở sidebar tăng 1 ngay khi bài đang chưa đọc, hoàn lại cùng shortlist nếu lỗi. Nút **Lưu đánh giá** ở Chi tiết (CR-056): khi lần lưu đổi sang **Khả thi** (tự thêm Shortlist) thì request lưu thêm `is_read=true` theo cùng quy tắc `read_at` (bài đã đọc sẵn giữ nguyên `read_at`). Khi lần lưu đổi sang **Cần xem xét** hoặc **Không khả thi** (tự bỏ Shortlist) thì **không** bỏ Đã đọc và không gửi `is_read`; lần lưu chỉ sửa ghi chú cũng không gửi `is_read`. Số Đã đọc ở sidebar phản ánh giá trị mới sau khi lưu thành công mà không cần tải lại trang. Lưu lỗi thì không đổi gì (một request, cùng thành công hoặc cùng không đổi). Đây là quy tắc của web; `PATCH /api/solutions/:id/evaluation` giữ nguyên ngữ nghĩa từng trường (không tự suy ra `is_read`).

**CR-057 — Thẻ rời ngay khi bật/bỏ Shortlist:** Ở Thư viện, bật hoặc bỏ Shortlist làm bài không còn thuộc mục Danh sách rút gọn hoặc không còn khớp bộ lọc Khả thi đang chọn thì thẻ rời danh sách ngay, trước khi API trả về; lỗi thì bài hiện lại cùng shortlist và khả thi cũ (R-20, đoạn CR-057).

### R-28 — Lưu đánh giá tường minh
Khi chọn `not_feasible`, bắt buộc `internal_note` không rỗng và thể hiện lý do; note cũ chỉ là nhận xét/ước tính chi phí phải được xác nhận hoặc chỉnh sửa. Không autosave: nút **Lưu đánh giá** phải cập nhật feasibility và note thành công cùng nhau. Đánh giá áp dụng trực tiếp, không có phê duyệt nhiều cấp.  
**Nguồn:** `docs/BRD.md:805-826`.

**CR-044/052/056 — Nút Lưu và Shortlist:** bật Shortlist đặt `feasible`, bỏ Shortlist đặt `pending` ngay mà không qua nút **Lưu đánh giá** (R-27). Nếu form đánh giá ở Chi tiết đang có thay đổi chưa lưu nhưng người dùng chưa tự đổi lựa chọn khả thi, form lấy giá trị mới và lần Lưu sau không đưa khả thi về giá trị cũ. Chiều ngược lại (CR-056): khi lần Lưu có đổi khả thi, nút **Lưu đánh giá** lưu `feasibility`, ghi chú đã sửa và `is_shortlisted` tương ứng trong cùng một request, tất cả cùng thành công hoặc cùng không đổi (R-27). `not_feasible` vẫn bắt buộc ghi chú. Chỉ sửa ghi chú thì không gửi `is_shortlisted`. **CR-061:** lần Lưu đổi sang Khả thi gửi thêm `is_read=true` trong cùng request (R-27).

**[DEPRECATED — CR-044] CR-020 — Đánh giá nhanh trên thẻ Library:** Mỗi thẻ giải pháp trong lưới và danh sách có nút "Đánh giá" mở dialog tại chỗ (dùng component `Dialog` sẵn có) gồm ba trạng thái Khả thi / Cần xem xét / Không khả thi và ô ghi chú nội bộ, prefill trạng thái + ghi chú hiện tại. Dùng đúng `PATCH /api/solutions/:id/evaluation` và quy tắc của R-28: `not_feasible` bắt buộc ghi chú, không autosave, bấm Lưu cập nhật cả hai. Ghi chú cũ không rỗng thì dùng lại được, không thêm bước xác nhận riêng; thẻ archived vẫn đánh giá được. Lưu thành công thì đóng dialog, badge Khả thi trên thẻ cập nhật ngay tại chỗ, giữ nguyên vị trí cuộn và trang hiện tại (không tải lại danh sách). Nếu đang bật lọc Khả thi và giá trị mới không còn khớp, thẻ vẫn hiển thị tới lần tải lại kế tiếp; bộ đếm cạnh bộ lọc có thể cập nhật nền. Huỷ/Esc đóng và bỏ bản nháp; focus trả về nút "Đánh giá". Lỗi API hiển thị thông báo và giữ dữ liệu đang nhập. Áp dụng cho cả grid và list, kể cả trên thiết bị di động.

### R-29 — Một note và bảo toàn đánh giá
Mỗi giải pháp có một `internal_note` duy nhất trong phạm vi lõi. Feasibility, note và shortlist phải được bảo toàn khi sync theo R-12. `is_liked` và `is_read` cũng được bảo toàn khi sync (CR-044); `read_at` cũng vậy (CR-061).  
**Nguồn:** `docs/BRD.md:814-816,828-836`.

### R-50 — Thích giải pháp và danh sách "Đã thích" (CR-044)
Đã chốt: thẻ có nút **Thích** và có danh sách các bài đã thích (chi tiết D1–D15 ở spec update CR-044).
- `is_liked` (boolean, mặc định `false`) lưu trong DB, dùng chung cho mọi người như Shortlist (R-02), bật/tắt được; không đếm số lượt, không ghi người hay thời điểm thích. Đồng bộ không ghi đè (R-12).
- Thẻ Library (lưới và danh sách) có nút **Thích**, trạng thái đọc được bằng trình đọc màn hình; lỗi lưu thì hoàn lại và hiện thông báo. Thích không đổi `feasibility`, `internal_note`, `is_shortlisted` hay `evaluated_at`. **CR-051:** số ở sidebar đổi ngay (±1) khi bấm, không chờ API; lỗi thì nút và số cùng về như cũ; lưu thành công thì số không nháy ngược về giá trị cũ.
- Sidebar nhóm "Khám phá" có mục **Đã thích** kèm số lượng, mở Library lọc `/?liked=1`. Điều kiện này AND với search và các bộ lọc khác, hiện thành điều kiện đang lọc bỏ được, giữ trên URL và trong ngữ cảnh Chi tiết/Bài trước/Bài tiếp. Danh sách và số đếm không gồm bài archived (R-20).
- Danh sách "Đã thích" gồm cả bài đã đọc (R-51).
- **CR-057:** bỏ Thích khi đang xem `/?liked=1`: nút đổi trạng thái và thẻ rời danh sách **ngay, trước khi API trả về**; API lỗi thì bài hiện lại, nút và số về như cũ kèm thông báo; lưu thành công thì danh sách, tổng số và phân trang tải lại nền (R-20). Thay quy tắc CR-044 "rời ở lần tải kế tiếp".
- Trang Chi tiết có nút Thích trong thanh nút dính (CR-061, R-24); hành vi như trên thẻ. Đoạn này thay câu "Trang Chi tiết không có nút Thích" của CR-044.

**Nguồn:** `spec/changes/2026-12-11-like-and-shortlist-feasible.md` (CR-044).

**CR-068:** đường dẫn Đã thích thành `/solutions?liked=1` (Thư viện, R-54); link cũ `/?liked=1` (nêu ở đoạn CR-044 trên) chuyển sang đường dẫn này và giữ query. Mục sidebar "Đã thích" mở Thư viện.

### R-51 — Đánh dấu đã đọc, ẩn khỏi trang chủ (CR-044)
Đã chốt: thẻ có nút **Đã đọc**; bài đã đọc ẩn khỏi trang chủ và xem ở mục sidebar "Đã đọc".
- `is_read` (boolean, mặc định `false`) lưu trong DB, dùng chung cho mọi người; đồng bộ không ghi đè (R-12). **CR-061:** thêm `read_at` (timestamptz, cho phép rỗng): thời điểm bài chuyển từ chưa đọc sang đã đọc. Bấm Đã đọc hoặc bật Shortlist (R-27) lúc bài chưa đọc thì đặt `read_at` = lúc đó; bài đã đọc sẵn giữ nguyên; bỏ Đã đọc thì xoá `read_at`. Bài đã đọc từ trước CR-061 có `read_at` rỗng, không backfill. Đồng bộ không ghi đè `read_at`. Không trả `read_at` trong DTO. Không dùng `status` (nguồn từ Sheet) và không dùng `is_archived` (nghĩa là thiếu khỏi Sheet).
- Thẻ Library có nút **Đã đọc**; bấm lại thì bỏ đánh dấu. Lỗi lưu thì hoàn lại và hiện thông báo. Không đổi `status`, `feasibility`, `internal_note`, `is_shortlisted`, `is_liked`, `evaluated_at`. Phân loại Mới/Lưu trữ theo `status` không đổi; cách trình bày theo CR-050 (R-20).
- Trang chủ Library không hiện bài đã đọc. Tìm kiếm, bộ lọc, tổng số, phân trang và Bài trước/Bài tiếp của trang chủ đều bỏ bài đã đọc; số đếm cạnh bộ lọc cũng vậy.
- Bài đã đọc xem ở mục sidebar "Đã đọc", chỉ gồm bài đã đọc. Mục này nằm trong nhóm "Khám phá", kèm số lượng, đường dẫn `/?read=1`.
- **CR-051:** bấm Đã đọc hoặc bỏ dấu, bài không còn thuộc phạm vi màn đang xem rời đi **ngay, trước khi API trả về** (**CR-057:** nút Thích và Danh sách rút gọn cũng làm bài rời ngay, xem R-20), và số Đã đọc ở sidebar đổi ngay (±1). API lỗi thì bài hiện lại, nút và số về như cũ, kèm thông báo. Lưu thành công thì danh sách và số đếm tải lại nền, số ở sidebar không nháy ngược về giá trị cũ.
- Danh sách **Đã thích** và **Danh sách rút gọn** vẫn hiện bài đã đọc. Portfolio và Phân tích không đổi (vẫn gồm bài đã đọc).
- API: `read=true|false` là tham số tùy chọn; không truyền thì không lọc, nên bên gọi không biết tham số này giữ hành vi cũ.
- Mở Chi tiết một bài đã đọc theo ngữ cảnh trang chủ (deep-link): xem được, Bài trước/Bài tiếp bị vô hiệu.
- Không tự đánh dấu đã đọc khi mở Chi tiết. **CR-061:** trang Chi tiết có nút **Đã đọc** trong thanh nút dính (R-24), thay câu "trang Chi tiết không có nút này" của CR-044 D9. Lần Lưu đánh giá ở Chi tiết đổi sang Khả thi cũng đánh dấu đã đọc theo R-27.
- **CR-061 — Sắp xếp mục Đã đọc theo thời điểm đọc:** khi `read=true` (mục Đã đọc, kể cả kết hợp với cờ khác), **Mới nhất** xếp bài có `read_at` mới nhất lên đầu, **Cũ nhất** xếp `read_at` cũ nhất lên đầu, **Khả thi trước** giữ thứ tự khả thi rồi `read_at` mới nhất. Bài `read_at` rỗng luôn nằm sau bài có `read_at`, giữa chúng theo thứ tự cũ (`sheet_updated_at`, `added_date`, id). Không thêm giá trị `sort` mới và không đổi URL; nhãn hai lựa chọn thời gian ở mục này đổi thành **Đọc gần nhất** / **Đọc cũ nhất**. Ngoài mục Đã đọc, sắp xếp không đổi. Bài trước/Bài tiếp ở Chi tiết trong ngữ cảnh Đã đọc theo cùng thứ tự.

**Nguồn:** `spec/changes/2026-12-11-like-and-shortlist-feasible.md` (CR-044, bổ sung của user; user chốt D8 "Ẩn, xem mục riêng").

**CR-068:** đường dẫn Đã đọc thành `/solutions?read=1` (Thư viện, R-54); link cũ `/?read=1` (nêu ở đoạn CR-044 trên) chuyển sang đường dẫn này. Quy tắc ẩn bài đã đọc khỏi "Trang chủ" áp dụng cho cả Home và Thư viện không có cờ.

### R-52 — Giới hạn dữ liệu đọc từ DB (CR-062, phi chức năng)

Yêu cầu phi chức năng: không đổi contract hay hành vi người dùng thấy. Danh sách, đếm, điều hướng Chi tiết và số đếm thẻ không đọc lại toàn bộ bảng `ai_solutions` cho mỗi request.
- **Pha 1 (chỉ mục nhẹ):** truy vấn danh sách, đếm và điều hướng chỉ đọc các cột cần để tìm kiếm, lọc, sắp xếp, phân loại Mới/Lưu trữ và đếm; không đọc `summary`, `reason`, `operation_details`, `metrics_json`, `metrics_raw`, `sources_json`, `images_json`, `videos_json`. Lọc, sắp xếp, đếm và phân trang chạy trên tập chỉ mục đó.
- **Pha 2 (trang hiện tại):** chỉ đọc đầy đủ các bài của trang đang xem, theo `id`. Request đếm `pageSize=1` được phép đọc tối đa một dòng đầy đủ ở pha này.
- **CR-069:** `auto_cover_url` chỉ đọc trong truy vấn dữ liệu đầy đủ khi phục vụ giải pháp. Các cột hỗ trợ lấy ảnh nằm ngoài chỉ mục nhẹ.
- **Chi tiết:** dòng giải pháp đọc tươi từ DB theo `id`; `previousId`/`nextId` tính từ chỉ mục nhẹ, không đọc lại cả bảng.
- **Ảnh chụp trong bộ nhớ:** chỉ mục nhẹ và danh mục thẻ giữ trong bộ nhớ của instance API (mỗi môi trường một instance). TTL mặc định 300 000 ms, cấu hình bằng `SOLUTION_INDEX_TTL_MS`; `0` tắt cache. `GET /api/tags` đếm từ cùng ảnh chụp.
- **Vô hiệu ảnh chụp:** sau `PATCH /api/solutions/:id/evaluation` (kể cả khi lỗi); sau `POST /api/solutions/scrolled` khi có bài được ghi ([DEPRECATED — CR-067] endpoint bị bỏ nên không còn điểm vô hiệu này); sau lượt đồng bộ đã bắt đầu chạy và ghi dữ liệu bài, và khi lượt đó kết thúc (kể cả khi lỗi); lượt bị từ chối vì đang chạy không vô hiệu; sau mọi ghi thẻ qua API (`POST /api/tags`, `PATCH /api/tags/:id`, `POST /api/tags/merge`); sau bước gán màu thẻ lúc khởi động.
- **Giới hạn chấp nhận:** thay đổi ghi trực tiếp vào DB ngoài API (SQL tay) hoặc từ instance khác chỉ hiện sau tối đa TTL.
- **Triển khai:** cột `read_at` (migration 0010, CR-061) nằm trong chỉ mục nhẹ, nên môi trường phải đã áp migration này. CR-062 không thêm migration. **CR-067:** cột `scrolled_at` (migration 0011, CR-064) được giữ lại trong DB nhưng không còn được đọc hay ghi.
- Công cụ đo egress và gate Postgres thật là công cụ kiểm thử, không phải yêu cầu sản phẩm.

**Nguồn:** `spec/changes/2026-12-16-solutions-list-sql-pushdown.md` (CR-062); phương án và giới hạn: `tasks/feature-solutions-list-sql-pushdown/README.md`.

### R-53 — Ngôn ngữ thị giác NTA và khung ứng dụng (CR-068)
- **Token và font:** token màu lấy từ khối `:root` của `docs/design-preview/2026-12-17-redesign-nta-v2.html` (lịch sử: file đã xoá khỏi repo ở commit e1f8d17, giá trị hiện hành nằm ở `skills/react-nodejs/design-tokens.md`; nền lavender nhạt, sidebar navy, màu chính tím xanh); font Be Vietnam Pro; chỉ giao diện sáng.
- **Tài nguyên:** logo NTA, banner và các hình sóng trích từ bản xem trước (đã chốt Q2).
- **Sidebar:** logo NTA chữ trắng, không khẩu hiệu; dòng "AI Solutions Hub" (bỏ "Không gian nội bộ"); thêm mục **Home**; giữ số đếm và nút đóng/mở (R-46, CR-030).
- **Topbar:** ô tìm kiếm (phím `/` và Ctrl+K, R-22), trạng thái đồng bộ bên phải; không còn tiêu đề màn.
- **Không thêm:** lượt xem, đánh giá sao, "Đề xuất", phiên bản, phần trăm tăng trưởng, nhà cung cấp, website, "Sử dụng ngay", "Cần hỗ trợ?", "Tìm hiểu thêm", chuông, trợ giúp, avatar, thẻ quảng cáo (giữ CR-004, CR-006). Khối không có dữ liệu thật thì ẩn.
- **Nội dung mẫu không chép sang code:** đoạn "Giới thiệu", ba ô tính năng, danh sách gạch đầu dòng và ảnh video trong bản xem trước chỉ là nội dung mẫu, kể cả ở chế độ dữ liệu thật. Thay bằng trường thật của `SolutionDTO` (`summary`, `reason`, `operationDetails`, `impact`, `metrics`, `hardware`, `software`, `sources`, `videoUrl`).
- **Không đổi:** API, DB, contract; bản in A4 của Hồ sơ giải pháp (R-33, CR-031).

### R-54 — Home và Thư viện là hai màn (CR-068)
- **Home** là `/`: banner với một nút "Khám phá thư viện", bốn số liệu, chip Lĩnh vực, bộ lọc, tab Mới/Lưu trữ, danh sách và phân trang.
- **Thư viện giải pháp** là `/solutions` (đã chốt Q1): breadcrumb, tiêu đề, cùng bộ lọc và danh sách; không có banner và số liệu. Bỏ redirect `/solutions` → `/`.
- **Bốn số liệu:** Giải pháp AI (mọi bài `is_archived=FALSE`, gồm cả đã đọc, không đổi theo bộ lọc), Danh sách rút gọn, Đã thích, Đã đọc (cùng số với sidebar). Bấm một số liệu mở danh sách tương ứng trong Thư viện.
- **Danh sách rút gọn, Đã thích, Đã đọc** chỉ mở trong Thư viện: `/solutions?shortlisted=1`, `/solutions?liked=1`, `/solutions?read=1`.
- **Link cũ** `/?shortlisted=…`, `/?liked=…`, `/?read=…` (giá trị `1` hoặc `true`, kể cả kết hợp nhiều cờ) chuyển sang `/solutions` và giữ toàn bộ query.
- **Tab Mới/Lưu trữ** (CR-050), tự mở Lưu trữ (CR-066) và phân tab theo Sheet (CR-067) áp dụng ở cả Home và Thư viện không có cờ. Hai màn dùng chung bộ lọc đã nhớ (CR-054), số bài/trang và kiểu hiển thị.
- Liên kết ở màn Phân tích mở Thư viện (`/solutions?status=…`, CR-050).

### R-55 — Xem nhanh và xem đầy đủ (CR-068)
- **CR-069 — Ảnh Xem nhanh:** Hiện khung placeholder khi thiếu ảnh hoặc ảnh tải lỗi theo R-20. Nút đóng nằm trên khung ảnh hoặc placeholder, chừa vùng riêng để không đè lên chữ.
- **Xem nhanh:** bảng bên phải; từ 1280px nằm cạnh toàn bộ nội dung màn (banner, số liệu, bộ lọc, danh sách và phân trang ở Home; tiêu đề, bộ lọc, danh sách và phân trang ở Thư viện), dưới mức đó phủ lên màn. Từ 1280px bảng neo mép phải cửa sổ, đầu bảng ngay dưới topbar và chạy tới đáy cửa sổ, không nằm dưới banner (23.5.0, CR-073; thay quy tắc cũ chỉ đặt bảng cạnh danh sách, dưới banner và bộ lọc). Bảng có nền trắng, viền và bóng đổ sang trái tách khỏi nội dung; thẻ bài đang mở trong bảng có viền nhấn (`aria-current`). Trên màn rộng quá 1936px khung nội dung (tối đa 1728px) căn giữa nên bảng sát mép khung đó, không sát mép cửa sổ. R-53 vẫn cấm thêm chuông, trợ giúp, avatar, lượt xem, "Đề xuất", phiên bản, "Sử dụng ngay" như trong mockup. Bảng đóng thì màn trở về đầy chiều rộng; cuộn danh sách không cuộn bảng. Ảnh sát mép trên và hai bên; nút đóng nền tròn tối đè lên ảnh; Esc đóng xem nhanh khi không có bảng xem đầy đủ mở. Home từ 1280px mở sẵn bài đầu danh sách; Thư viện chỉ mở khi người dùng chọn. Dạng danh sách dùng kiểu bảng của mẫu 3 (ảnh mockup ngoài repo). Dữ liệu lấy từ `SolutionDTO` của trang đang xem, không thêm request. Bài đang mở trong bảng mà rời danh sách (Thích, Danh sách rút gọn, Đã đọc hoặc không còn khớp bộ lọc) thì bảng đóng, không tự mở bài khác; lưu lỗi thì thẻ hiện lại nhưng bảng vẫn đóng. Quy tắc này gồm cả khi dữ liệu tự tải lại làm mất bài (đồng bộ Sheet, người khác sửa). Người dùng đổi trang, bộ lọc hoặc tìm kiếm khiến bài đang mở rời danh sách thì bảng đóng và Home không mở bài đầu của danh sách mới (23.4.0, CR-071; thay quy tắc cũ); bảng chỉ mở lại khi người dùng chọn một bài. Home chỉ mở sẵn bài đầu khi vừa tải, không mở lại sau khi bảng đã đóng vì bài rời danh sách.
- **CR-074 — Hiệu ứng mở:** khi người dùng bấm mở, bảng Xem nhanh và bảng Xem đầy đủ trượt vào từ mép phải (khoảng 220 ms; nền mờ hiện dần khoảng 180 ms) và tôn trọng `prefers-reduced-motion` (hiện ngay). Không có hiệu ứng khi bảng tự mở (Home mở sẵn bài đầu khi tải), khi mở thẳng hoặc tải lại `/solutions/[id]` (R-24), khi đổi sang bài khác trong lúc bảng đang mở hay bài trước/sau, và không có hiệu ứng khi đóng.
- **Điểm vào:** tiêu đề thẻ và "Xem chi tiết" mở xem nhanh (R-20; đã chốt Q4); vẫn là liên kết thật tới `/solutions/[id]`, Ctrl/giữa chuột mở trang đầy đủ.
- **Xem đầy đủ:** bảng neo mép phải, rộng **860px** tối đa 100% chiều rộng cửa sổ (23.2.0; trước đó 775px), bo góc trên trái, nền `surface-soft`; mép trên cách mép cửa sổ 14px (dưới 700px `top` 0 và phủ kín), URL `/solutions/[id]`, mở được trực tiếp và tải lại (R-24). Khi mở từ trong app, nền phía sau giữ màn đang mở (đã chốt Q7). **X, Esc, bấm nền mờ ngoài bảng và Back đều đóng bảng xem đầy đủ và đóng cả xem nhanh phía sau**, về màn đó với hai bảng đã đóng (23.7.0, CR-079; thay quy tắc 23.2.0 chỉ đóng cả hai khi bấm nền mờ). Xem đầy đủ mở thẳng từ danh sách (không qua xem nhanh) thì đóng không làm hiện xem nhanh nào; Home không mở lại bài đầu sau khi đóng (giữ CR-071); không có hiệu ứng đóng (CR-074); focus trả về thẻ đã mở. Dưới 1280px xem nhanh vẫn ẩn trong lúc xem đầy đủ mở (CR-078). Có đánh giá chưa lưu thì hỏi trước khi đóng bằng X, Esc, nền mờ; nếu người dùng chọn không bỏ thì không đóng gì, kể cả xem nhanh.
- **Bốn tab:** Tổng quan (`summary`, `reason`, `impact`, `metrics`, thư viện ảnh và lightbox); Tính năng (`operationDetails`, `hardware`, `software`); Nguồn & video (`sources`, `videoUrl`); Đánh giá (khả thi, ghi chú, Lưu; đổi tab không mất nội dung đang nhập). Khối phụ: Nguồn, Công nghệ, Quy mô, Cập nhật, Danh mục. Giữ sửa thẻ, Đã đọc cạnh tim, bài trước/sau, nhãn "Thiếu khỏi Sheet".
- **Mở trực tiếp hoặc tải lại (đã chốt D1):** khi `/solutions/[id]` không được mở từ một màn trong app, nền là Thư viện `/solutions${query}` (`query` là ngữ cảnh đang có trên URL), bảng xem đầy đủ nằm trên. Nút X, Esc, nền mờ đóng bảng và chuyển tường minh sang `/solutions${query}` (không dùng lịch sử trình duyệt), kể cả sau khi dùng bài trước/sau. Back của trình duyệt trong trường hợp này rời app.

## 7. Compare Mode [DEPRECATED — CR-017]

### R-30 — [DEPRECATED — CR-017] So sánh 2–3 giải pháp
Hiển thị cạnh nhau tên, domain, hardware, software, địa điểm, hiệu quả, scaleTier và feasibility. Không lưu lịch sử Compare Mode.  
**Nguồn:** `docs/BRD.md:838-855`.

### R-31 — [DEPRECATED — CR-017] Xuất Compare
Xuất bảng so sánh thành PDF và Excel.  
**Nguồn:** `docs/BRD.md:849-851`.

## 8. Portfolio Builder

### R-32 — Điều kiện chọn, preset và thứ tự
Backend phải kiểm tra chỉ giải pháp `feasible` và không archived mới vào Portfolio mới. Hỗ trợ chọn từ Builder (CR-044 bỏ chọn trên thẻ Library), chọn tất cả/bỏ chọn, không giới hạn số lượng. Có 6 preset: tất cả lĩnh vực, Tourism, F&B, Heritage, theo scale tier, tùy chỉnh. Sắp xếp bằng kéo-thả hoặc nút lên/xuống.  
**Nguồn:** `docs/BRD.md:857-877`.

### R-33 — Cấu hình và bố cục Portfolio
Nhập tên Portfolio, đơn vị/người lập, lời mở đầu. Tùy chọn ảnh, bảng tổng hợp và ghi chú nội bộ; `include_notes` mặc định false ở DB/API/UI. Bố cục gồm bìa (tên, người lập, lời mở đầu, ngày xuất, tổng số, phân bổ domain), mục lục/bảng tổng hợp và chi tiết từng giải pháp gồm ảnh nếu bật, hardware, software, lý do, `operationDetails` theo bước, hiệu quả, note nếu bật và link nguồn. Thiết kế trung tính, rõ ràng cho nội bộ (**bản in A4 theo CR-031**).

**Bản in A4 (CR-031 — theo mẫu đã chốt `docs/design-preview/codex-portfolio-print.html`; file đã xoá khỏi repo ở commit e1f8d17, chỉ còn là lịch sử):**
- **Preview trên màn:** giả lập tờ A4 — nền canvas xanh xám, mỗi tờ giấy trắng `210×297 mm` có bóng, xếp dọc và cách nhau; nội dung xem trước đúng bằng bản in.
- **Khi in:** `@page { size: A4; margin: 0 }`; mỗi tờ giữ `210×297 mm`, padding trong `14mm 15mm 13mm` (bìa full-bleed), `break-after: page` (tờ cuối `auto`), `print-color-adjust: exact` để giữ nền màu. Tờ chi tiết dài hơn một trang được phép trải trang nhưng không cắt tiêu đề mục khỏi nội dung (`break-after: avoid`).
- **Bìa:** khối hero nền xanh đậm full-bleed (brand AI Solutions Hub + tên hồ sơ + lời mở đầu); bên dưới là 3 ô thông tin (đơn vị/người lập, ngày xuất, tổng số giải pháp) và khối "Phân bổ theo lĩnh vực" (thanh tỉ lệ theo số giải pháp, kèm số lượng).
- **Mục lục:** giữ đúng **thứ tự chọn**, STT 2 chữ số, tên giải pháp + lĩnh vực. **Bảng tổng hợp** 7 cột (STT, Tên giải pháp, Lĩnh vực, Địa điểm, Công nghệ, Quy mô, Hiệu quả), header nền đậm, kẻ ngang nhẹ, `thead` lặp khi trải trang, không cắt dòng/cột.
- **Trang chi tiết (mỗi giải pháp một tờ):** masthead "AI Solutions Hub · Chi tiết giải pháp", số thứ tự lớn trên nền xanh chanh, tiêu đề, dòng "Tóm tắt", dải 5 ô thông tin (lĩnh vực, công nghệ, quy mô, địa điểm, năm triển khai), khối "Hiệu quả" + chỉ số trên nền xanh đậm, dải ảnh (nếu bật; chỉ ảnh HTTP(S) từ Sheet; thiếu hoặc tải lỗi dùng placeholder theo CR-069), cặp Phần cứng/Phần mềm, Lý do, Quy trình vận hành, Ghi chú nội bộ (nếu bật), Nguồn; footer tên hồ sơ + ngày xuất.
- **Đầu/chân trang:** mỗi tờ có masthead + footer riêng (không dùng `position: fixed` lặp mọi trang).
- **Bảng màu bản in:** xanh đậm `#10283f`, xanh `#174f9a`, nền rửa `#edf4fa`, xanh chanh `#dcf58d`, giấy trắng; font **Be Vietnam Pro** của sản phẩm.
- **Không đổi:** dữ liệu/API/`portfolio_exports`/luồng xuất; toggle Ảnh · Bảng tổng hợp · Ghi chú nội bộ giữ nguyên; `In / Lưu PDF` vẫn chờ ảnh tải xong (tối đa 8s), không in chrome ứng dụng, `beforeprint` cập nhật ngày xuất.

**Nguồn:** `docs/BRD.md:879-898,915-917`.

### R-34 — Export, storage và tính bất biến
Xuất PDF, HTML độc lập và Markdown. Lưu file trên Supabase Storage và metadata vào `portfolio_exports`; hỗ trợ lịch sử, tải lại và xóa bản xuất mà không xóa giải pháp gốc. Nội dung Portfolio đã xuất phải bất biến khi dữ liệu nguồn/đánh giá thay đổi sau đó; đây không phải chức năng quản lý version V2/V3.  
**Nguồn:** `docs/BRD.md:900-913`.

## 9. Tag Manager và thông báo

### R-35 — Tag Manager
Quản lý tag động qua `tag_definitions`; tạo tag ở trang quản trị hoặc ngay trang chi tiết; sửa label không đổi slug; đổi màu, ẩn/hiện. **CR-058:** chọn màu đang thuộc thẻ khác bị từ chối (409 `TAG_COLOR_CONFLICT`, thông báo nêu tên thẻ đó); không còn lựa chọn "Không màu": bỏ trống hoặc `color_hex: null` nghĩa là gán màu tự động. Màu thẻ hiện bằng chấm màu cạnh tên ở thẻ giải pháp (thẻ và badge Lĩnh vực), lựa chọn và chip lọc Lĩnh vực/Thẻ, Chi tiết giải pháp (thẻ và Lĩnh vực) và Quản lý thẻ; biểu đồ Phân tích và bản in Hồ sơ giải pháp không đổi. Tên thẻ chỉ phải khác nhau trong cùng nhóm; khi một tên có definition ở cả `device_tag` và `custom_tag`, thẻ giải pháp, bộ lọc và Chi tiết dùng màu của `device_tag`, còn Quản lý thẻ hiện màu riêng của từng definition. Giao diện quản lý thẻ không hiển thị hay cho sửa "thứ tự" của thẻ (mỗi thẻ một dòng: chấm màu, tên hiển thị, slug và nút thao tác); cột `sort_order` trong DB/API giữ nguyên cho việc sắp xếp. Gộp tag chỉ trong cùng nhóm (Sheet với Sheet, custom với custom), lưu alias để tránh tạo trùng lại ở các lần sync sau.  
**Nguồn:** `docs/BRD.md:919-929`.

### R-36 — Thông báo giải pháp mới qua Telegram
**CR-059** thay quy tắc "chỉ sau Cron 08:15, dồn bài, gửi Telegram + Email". **CR-060** thay "mỗi môi trường một chat nhận tin" bằng đăng ký trực tiếp với bot.

**Đăng ký và lệnh**
- Ai nhắn riêng với bot đều đăng ký được; không cần duyệt, không giới hạn số người. Chỉ chat riêng: mọi thao tác từ nhóm, supergroup hoặc channel bị bỏ qua (không lưu, không trả lời).
- `/start`: đăng ký (mặc định nhận mọi lĩnh vực) và trả lời một tin chào (có thể lặp khi Telegram gửi lại cập nhật, xem Nhận lệnh) nêu: bot sẽ gửi gì, cách chọn lĩnh vực (`/linhvuc`), cách dừng (`/stop`). Không gửi bài cũ; chỉ nhận bài mới từ lúc đăng ký. `/start` lặp lại không đổi lựa chọn; `/start` kèm tham số xử lý như `/start`.
- `/linhvuc`: hiện nút bấm gồm "Tất cả lĩnh vực" và từng lĩnh vực đang hiện (`tag_definitions` nhóm `domain`, `is_active`, theo `sort_order`), đánh dấu lựa chọn hiện tại. Người chưa đăng ký được nhắc gõ `/start`, không tự đăng ký. Chưa có lĩnh vực nào đang hiện thì chỉ có nút "Tất cả lĩnh vực".
- `/stop`: huỷ đăng ký (xem Dữ liệu cá nhân). Người chưa đăng ký được trả lời là chưa đăng ký.
- `/help` và mọi tin khác trong chat riêng: trả lời hướng dẫn ngắn, không lưu gì.
- **Chống spam:** giới hạn chỉ áp cho tin nhắn bot gửi để trả lời: mỗi chat tối đa 10 tin trong 60 giây, riêng tin không phải lệnh tối đa một hướng dẫn mỗi 60 giây; toàn bot tối đa 5 tin mỗi giây, để phần còn lại của hạn mức Telegram dành cho tin thông báo. Quá mức thì lệnh vẫn được thực hiện nhưng bot không gửi tin trả lời. Thao tác nút bấm không bị giới hạn này và không tính vào giới hạn: bàn phím và xác nhận nút luôn được cập nhật. Bộ đếm nằm trong bộ nhớ của API, về không khi API khởi động lại.

**Lựa chọn lĩnh vực**
- Người chưa chọn gì nhận mọi lĩnh vực, kể cả lĩnh vực xuất hiện sau này (lưu bằng cờ "tất cả", không lưu danh sách).
- Tắt một lĩnh vực khi đang "tất cả": chuyển sang chọn riêng, gồm các lĩnh vực đang hiện trừ lĩnh vực vừa tắt; lĩnh vực xuất hiện sau đó không tự được thêm.
- "Tất cả lĩnh vực": bấm khi đang chọn riêng thì bật lại "tất cả"; bấm khi đang bật thì tắt hết, người đó không nhận bài nào và bot nói rõ điều đó. Chọn đủ mọi lĩnh vực bằng tay không tự bật "tất cả".
- Mỗi nút mang trạng thái đích (bật hoặc tắt) nên Telegram gửi lại cùng một thao tác không đảo lựa chọn. Nút của lĩnh vực không còn tồn tại hoặc đã ẩn: nhắc gõ lại `/linhvuc`, không đổi gì.
- Bỏ một lĩnh vực thì phần đang chờ gửi của người đó thuộc lĩnh vực ấy bị huỷ. Bật thêm lĩnh vực không gửi bù.
- Đổi tên hiển thị lĩnh vực không đổi lựa chọn (lưu theo slug). Gộp lĩnh vực: lựa chọn chuyển sang slug đích (R-18). Ẩn lĩnh vực: không hiện trên nút bấm; người đã chọn nó hoặc đang "tất cả" vẫn nhận.

**Gửi**
- **Thời điểm:** ngay sau mỗi đợt đồng bộ, cả tự động (`cron`) lẫn gọi tay (`POST /api/sync`), khi dữ liệu đã commit và kết quả đợt đã ghi vào `sync_logs`; ghi `sync_logs` lỗi thì không gửi ở đợt đó, phần chờ để đợt sau. Không dồn bài tới mốc giờ cố định. Việc gửi nằm ngoài khóa đồng bộ (R-10 chỉ áp cho phần đồng bộ), nên đợt kế tiếp có thể bắt đầu khi đang gửi; hai lượt gửi không được nhận cùng một phần chờ.
- **Giải pháp mới:** `id` chưa từng có trong `ai_solutions` (được đếm vào `new_added`, R-11). Không thông báo cho bản ghi khôi phục, thay đổi bài cũ, lỗi đồng bộ hay dữ liệu Tin tức. Đợt đồng bộ vào DB chưa có giải pháp nào (nạp lần đầu) không tạo thông báo.
- **Người nhận:** khi đợt đồng bộ ghi dữ liệu, mỗi người đăng ký có lĩnh vực khớp nhận một phần chờ cho từng bài mới; người đăng ký sau thời điểm đó không nhận bài ấy. Không có người phù hợp thì không tạo phần chờ.
- **Nội dung:** mỗi người một tin tổng hợp mỗi lượt gửi, chỉ gồm bài thuộc phần chờ của họ (gồm phần tồn). Mỗi giải pháp gồm tên, lĩnh vực (tên hiển thị, thiếu thì slug) và link `/solutions/:id`. Văn bản thuần; bài xếp theo thứ tự được đưa vào hàng chờ. Vượt giới hạn độ dài tin Telegram thì tách nhiều tin, không cắt một giải pháp thành hai tin; riêng một giải pháp dài hơn một tin thì cắt bớt tên, giữ nguyên link. Không có gì cần gửi thì không gửi.
- **Cấu hình theo môi trường:** mỗi môi trường một bot riêng (một bot chỉ có một địa chỉ nhận lệnh). Gửi cần token bot và URL web (`WEB_BASE_URL`, production: `https://aihub.ntasolution.vn`); thiếu một trong hai thì không gửi, không xếp hàng chờ, không gửi bù, và đồng bộ chạy như cũ. Nhận lệnh cần token bot và `TELEGRAM_WEBHOOK_SECRET`; khi nhận lệnh được mà chưa gửi được (thiếu `WEB_BASE_URL`), người dùng vẫn đăng ký được và chỉ nhận bài mới từ khi cấu hình đủ. `TELEGRAM_CHAT_ID` không còn được dùng.

**Giới hạn và lỗi**
- Thời gian chờ 10 giây mỗi lời gọi Telegram, tổng cộng tối đa 30 giây mỗi lượt gửi, nên `POST /api/sync` có thể trả lời chậm thêm tới khoảng 30 giây. Mỗi lượt gửi tối đa 25 tin mỗi giây, tối đa 5 chat cùng lúc; các tin cho cùng một chat gửi lần lượt, cách nhau ít nhất 1 giây. Phần chưa kịp gửi chờ đợt sau; phần ít lỗi và cũ hơn được gửi trước.
- Telegram báo giới hạn tần suất (HTTP 429): chờ đúng thời gian Telegram yêu cầu nếu còn nằm trong ngân sách của lượt, không thì dừng lượt; phần chưa gửi chờ đợt sau và không tính là một lần lỗi.
- Người đã chặn bot hoặc tài khoản không còn (HTTP 403, hoặc 400 "chat not found"), hay Telegram báo bot bị chặn (`my_chat_member`): huỷ đăng ký như `/stop`.
- Lỗi của một người không chặn việc gửi cho người khác. Telegram lỗi hoặc quá thời gian chờ không làm đợt đồng bộ thất bại và không đổi kết quả trong `sync_logs`. Ghi hàng chờ lỗi (ví dụ chưa áp migration) cũng không làm đợt thất bại: dữ liệu đồng bộ vẫn được ghi, giải pháp mới của đợt đó không được thông báo và không gửi bù, lỗi được ghi log.
- **Gửi lại có hạn:** phần chưa gửi được thử lại ở cuối các đợt đồng bộ kế tiếp (kể cả đợt không có bài mới hoặc Solutions thất bại), tối đa 7 ngày kể từ khi tạo; quá hạn thì huỷ. Không có bộ hẹn giờ retry riêng; câu "không retry" ở R-44 nói về lời gọi cron, không áp cho việc này. Dòng đã gửi hoặc đã huỷ được xoá sau 30 ngày.
- Phần đã gửi không gửi lại. Khi không biết Telegram đã nhận hay chưa (quá thời gian chờ, tiến trình dừng giữa chừng) thì gửi lại, nên tin có thể trùng. Giải pháp bị archive trước khi gửi được thì huỷ. Tin đang được gửi đúng lúc người nhận `/stop` vẫn có thể tới.
- Token bot và webhook secret không xuất hiện trong log, `last_error` hay response; chat id và nội dung tin người dùng gửi không ghi log.
- **`notified_at`:** được set khi giải pháp có ít nhất một phần đã gửi và không còn phần nào đang chờ, đang gửi hoặc lỗi chờ gửi lại. Không có người nhận hoặc mọi phần bị huỷ thì để trống. Việc xét dựa trên các dòng còn lại lúc lượt gửi kết thúc: người huỷ đăng ký trước lúc đó thì phần của họ không còn được tính.

**Nhận lệnh:** `POST /api/telegram/webhook`, xác thực bằng header `X-Telegram-Bot-Api-Secret-Token`, so sánh thời gian hằng. Chưa cấu hình: 503, không đọc hay ghi database; thiếu header: 401; sai: 403. Đúng secret: trả 200, kể cả với loại cập nhật không hỗ trợ; lỗi database trả 5xx để Telegram gửi lại; gửi tin trả lời lỗi không làm request lỗi. Body tối đa 64 KiB. Xử lý lặp lại cùng một lệnh cho cùng trạng thái đăng ký; bot không khử trùng theo mã cập nhật, nên khi Telegram gửi lại một cập nhật, người dùng có thể nhận lại cùng câu trả lời (kể cả tin chào của `/start`). Địa chỉ nhận lệnh và danh sách lệnh được đăng ký với Telegram bằng script chạy tay một lần cho mỗi môi trường; chỉ nhận ba loại cập nhật: tin nhắn, bấm nút và thay đổi trạng thái của bot trong chat (`my_chat_member`). API trên gói miễn phí có thể đang ngủ nên câu trả lời đầu tiên có thể chậm khoảng một phút.

**Dữ liệu cá nhân:** chỉ lưu chat id, cờ "tất cả", slug lĩnh vực đã chọn, thời điểm tạo và sửa, cùng trạng thái gửi. Không lưu tên, username, số điện thoại hay nội dung tin. `/stop` xoá vĩnh viễn đăng ký, lựa chọn và mọi dòng trạng thái gửi của người đó; đăng ký lại là người mới. Không API hay màn hình nào trả danh sách người đăng ký.

**Email: hoãn**, chờ OPEN-01. Khi làm, Email là một kênh thêm với trạng thái gửi riêng; lỗi ở kênh này không gửi lại kênh kia, và quy tắc `notified_at` được chốt lại lúc đó.

**Dữ liệu CR-059:** bảng `notification_deliveries` không còn được đọc hay ghi và được giữ nguyên; phần còn chờ trong đó không được gửi.

**Trạng thái quyết định (CR-060):** user đã chốt đăng ký bằng `/start`, dừng bằng `/stop`, chọn theo lĩnh vực, `/start` chỉ chào và không gửi bài cũ, chỉ chat riêng, bỏ `TELEGRAM_CHAT_ID`. User duyệt plan ngày 2026-12-15 cùng toàn bộ mặc định D1–D13; D13: giới hạn trả lời không áp cho nút bấm.

**Nguồn:** `docs/BRD.md:962-983,1095-1098`. CR-059 thay FR-NOTI-001, BR-023, phần kênh Email bắt buộc ngay và dòng "không gửi ở đợt 14:15, 20:15 và Sync Now" ở mục ngoài phạm vi của BRD, cùng mọi câu khác trong BRD nói thông báo gửi lúc 08:15 (kể cả mục 14 của phạm vi và mô tả `notifiedAt`); giờ đồng bộ không thuộc phần bị thay. CR-060 thay câu ngoài phạm vi về đa người dùng cho riêng người nhận thông báo. FR-NOTI-002 và FR-NOTI-003 giữ nguyên. `docs/BRD.md` chưa được sửa; spec này thay thế các phần đó. Chi tiết: `spec/updates/2026-12-15-telegram-new-solution-notify.md`, `spec/updates/2026-12-15-telegram-subscriptions.md`.

## 10. API nghiệp vụ dự kiến

### R-37 — Nhóm API dự kiến
BRD định hướng: `GET /api/solutions`; `GET /api/solutions/:id`; `PATCH /api/solutions/:id/evaluation`; `GET /api/tags` (danh sách tag động và số lượng theo nhóm); `POST /api/tags`; `PATCH /api/tags` hoặc endpoint theo ID; `POST /api/sync`; `GET /api/sync/status`; `POST /api/portfolio/export`. `POST /api/compare` và `POST /api/compare/export` đã bỏ theo CR-017. Không có API auth: `/api/auth/*` đã bỏ (CR-004) và mọi endpoint nghiệp vụ gọi được không cần xác thực (R-02). Portfolio history/download/delete đã được đặc tả tại `docs/API_SPEC.md`; response envelope `{data}` / `{error:{code,message,details?}}`, pagination `page=1`/`pageSize=20`/max 100 và PATCH tag theo ID là contract canonical của design baseline. Không lấy endpoint register/users/RBAC từ template. `GET /api/tags` gồm cả tag chỉ xuất hiện trong dữ liệu (§13 mục 11). CR-023 thêm `GET /api/news` (R-43); `POST /api/sync` và `GET /api/sync/status` thêm trường `news` tùy chọn. CR-035 thêm `GET /api/news/clusters` (R-43). CR-016 thêm tham số `updatedFrom`/`updatedTo` (`YYYY-MM-DD`, bao gồm hai đầu, lọc `sheet_updated_at`, sai định dạng → 400) vào `GET /api/solutions`; CR-021 chỉ dùng `page`/`pageSize` sẵn có, không đổi contract. CR-027 thêm `POST /api/sync/cron` (yêu cầu `x-sync-token`); CR-028 thêm `GET /api/sync/schedule` (chỉ đọc) và `POST /api/sync/schedule` (đổi lịch) — **cả hai công khai, không token**.  

CR-060 thêm `POST /api/telegram/webhook`: chỉ Telegram gọi, xác thực bằng header secret (R-02, R-36); không phải API nghiệp vụ.

CR-036 thêm API đọc công khai `GET /api/news/deals` (R-43). CR-047 thêm tham số tùy chọn `position` (số nguyên ≥1 và ≤2147483647) cho `GET /api/news/deals`; kết hợp được với `clusterCode`, xung đột với `group` → `400 VALIDATION_ERROR`, không truyền giữ hành vi cũ (R-43, R-48). CR-044 thêm tham số `liked=true|false` cho `GET /api/solutions` (và ngữ cảnh Bài trước/Bài tiếp), trường `isLiked`, `isRead` trong DTO và `is_liked`, `is_read` trong body `PATCH /api/solutions/:id/evaluation`; thêm `read=true|false` cho `GET /api/solutions` và `GET /api/tags` (với `/api/tags` chỉ đổi `count`). Không truyền `read` = gồm cả đã đọc và chưa đọc. Phần API này đi cùng các quyết định D1, D7, D12 (spec update CR-044). CR-050 thêm tham số tùy chọn `status` (`new`, `archive`, phân tách dấu phẩy) cho `GET /api/tags`, chỉ đổi `count`; `GET /api/solutions` và Bài trước/Bài tiếp sắp xếp chỉ theo `sort`, bỏ quy tắc `new` luôn đứng trước `archive`.

CR-055 thêm `shortlisted=true|false` và `liked=true|false` tùy chọn cho `GET /api/tags`. Các cờ này kết hợp theo AND với `read` và `status` khi cùng xuất hiện và chỉ thay phạm vi tính `count`. Khi không truyền cờ mới, endpoint giữ cách đếm trước đó.

**Nguồn:** `docs/BRD.md:1074-1114`; `spec/updates/2026-12-10-news-deals-tab.md` (CR-036).

## 11. Roadmap

### R-38 — Phase 1: Core/MVP
Gồm Google Sheets Service Account, UPSERT + Outbox hai chiều status + status history, 3 Cron (Supabase `pg_cron` — CR-027, thay worker cron), List/Grid, filter/search, trang chi tiết + media + previous/next, đánh giá bằng nút Lưu, note và shortlist. Đồng bộ chỉ chạy theo lịch tự động; không còn nút Sync Now trên web (CR-028), `POST /api/sync` giữ làm đường dự phòng.  
**Nguồn:** `docs/BRD.md:1118-1126`.

### R-39 — Phase 2: Portfolio
Gồm Portfolio Builder + 6 preset, PDF/HTML/MD với `operationDetails` và `include_notes=false`, Supabase Storage + metadata. Compare 2–3 và export PDF/Excel đã bỏ theo CR-017.  
**Nguồn:** `docs/BRD.md:1127-1130`.

### R-40 — Phase 3: Tag & Notification
Gồm Tag Manager đầy đủ và thông báo giải pháp mới (R-36): Telegram sau mỗi đợt đồng bộ (CR-059) tới người đăng ký bot, chọn theo lĩnh vực (CR-060); Email hoãn chờ OPEN-01.  
**Nguồn:** `docs/BRD.md:1131-1133`.

### R-41 — Phase 4: Add-ons
Gồm lịch sử đánh giá, log sync chi tiết theo dòng, kiểm tra URL nguồn sau sync hoặc thủ công nhưng chỉ cảnh báo/không xóa/không chặn sync, export danh sách Excel theo filter, Dashboard (active, status archive trong active, missing Sheet, phân bố domain/tech/scale/feasibility, shortlist và số Portfolio), backup/restore hằng ngày toàn DB + Storage với retention tối thiểu 30 ngày, và Gemini search tùy chọn khi có API key + được xác nhận.  
**Nguồn:** `docs/BRD.md:953-972,1134-1137`.

## 12. Hạ tầng dự kiến

### R-42 — Nền tảng triển khai dự kiến
Next.js Web App trên Vercel; Supabase PostgreSQL + Storage; Worker/Background Service riêng cho Cron, Sync, Outbox, PDF render (Playwright hoặc tương đương), Backup/Restore. Phát triển localhost trước, triển khai hạ tầng mục tiêu ở giai đoạn deploy. Đây là định hướng dự kiến, không thay thế các quyết định config tại Brainstorm.  
**Nguồn:** `docs/BRD.md:23-26,192-201`.

## 13. Quyết định đã chốt và các điểm còn mở

Các quyết định ảnh hưởng phạm vi/contract/schema đã được chốt tại Brainstorm/Design và ghi trong `docs/specs/2026-12-07-ai-solutions-hub-design.md`, `docs/API_SPEC.md`, `docs/ERD.md`, `docs/PERMISSION.md` và `.context/project-config.md`:

1. **ORM/migration:** PostgreSQL/Supabase + Drizzle, versioned migrations; migration gate có hiệu lực qua `pnpm run db:migrate`.
2. **Worker/PDF:** Node.js Worker trên Render; PDF render bằng Playwright. Cron 08:15/14:15/20:15 `Asia/Ho_Chi_Minh` dùng advisory lock; **phần cron + catch-up tối đa một slot bị lỡ trong 24h bị CR-027 thay thế** (mục 20): lịch chạy bằng Supabase `pg_cron`/`pg_net`, **không catch-up** khi lỡ mốc.
3. **[DEPRECATED — CR-004] Phiên và tài khoản cố định:** opaque database session cookie, Argon2id, hết hạn sau 7 ngày; đổi mật khẩu thu hồi mọi phiên; một tài khoản bootstrap từ environment. Thay bằng mục 14; vẫn không có register/multi-user/RBAC.
4. **API contract:** envelope `{data}` / `{error:{code,message,details?}}`; pagination `page=1`, `pageSize=20`, max 100; Portfolio export bất đồng bộ trả `202`; chi tiết tại `docs/API_SPEC.md`.
5. **Sort và tag search:** sort mặc định `sheet_updated_at` → `added_date` → `id`; full-text 6 trường OR tag predicate `slug`/`display_label`; filter AND giữa các nhóm và giữa các giá trị nhóm Thẻ, OR trong các nhóm còn lại.
6. **Outbox/LWW:** enum kết thúc duy nhất là `cancelled`; `skipped` trong BRD chỉ là alias mô tả, không phải enum riêng. Timestamp không offset được hiểu là `Asia/Ho_Chi_Minh` rồi chuyển UTC; hai timestamp bằng nhau thì giữ giá trị trong DB.
7. **Archived:** ẩn khỏi danh sách chính; vẫn xem/evaluate/shortlist/tag; khóa đổi status; không vào Portfolio mới. Không có tham số `includeArchived` và không có chế độ quản trị riêng.
8. **Thông báo (sửa bởi CR-059):** Telegram gửi ngay sau mỗi đợt đồng bộ; Email hoãn, provider/người nhận/secrets chốt trước khi làm (OPEN-01). **CR-060:** người nhận là người đăng ký bot; mỗi người nhận và giải pháp có delivery row riêng; chỉ gửi lại phần lỗi, tối đa 7 ngày; `notified_at` set khi giải pháp có phần đã gửi và không còn phần chờ.
9. **Docs/config:** BRD là canonical cho business intent; API_SPEC/ERD/PERMISSION/DESIGN là design baseline và phải reconcile với code/migrations sau implementation; `.context/project-config.md` chứa giá trị runtime (pnpm, branch `staging`, Vercel/Render, model mapping). Ngoại lệ CR-004: về đăng nhập/tài khoản, spec này thay thế BRD.
10. **Domain (CR-001, 2026-12-08):** `ai_solutions.domain` lưu mã slug (`tourism`, `fnb`, `heritage`…); tên hiển thị lấy từ `tag_definitions` nhóm `domain`. Giá trị cột C của Sheet viết theo slug, `display_label` hoặc alias đều được ánh xạ về slug; tham số lọc `domain` nhận slug (R-17, R-18, R-21).
11. **Tag ngoài danh mục (CR-001, 2026-12-08):** `GET /api/tags` trả cả tag có trong `tags_json`/`custom_tags` nhưng chưa có definition, kèm số lượng (R-21, R-37; `docs/BRD.md` FR-FILTER-003). **CR-058:** khi gán màu, các giá trị này được tạo definition (R-18).

12. **Bản rút gọn (CR-002, 2026-12-08, user duyệt):** đợt bàn giao này chỉ gồm đăng nhập (đã bỏ bởi CR-004, mục 14), thư viện + lọc/tìm kiếm, chi tiết, đánh giá + ghi chú (nút Lưu), shortlist, đồng bộ một chiều từ Google Sheets khi bấm nút + nhật ký, so sánh 2-3 (đã bỏ bởi CR-017), Portfolio in từ trình duyệt, phân tích đơn giản. **Hoãn:** cron/worker, ghi ngược status về Sheet + outbox + status history + đổi status trên App, Tag Manager, thông báo Telegram/Email, backup/restore, kiểm URL nguồn, Excel, PDF phía server + lịch sử export, e2e Playwright. Chi tiết: `spec/updates/2026-12-08-mvp-scope.md`.
13. **CR-003 (2026-12-08, user duyệt):** cắt màn `/sources` (task 1.07) — "kiểm tra nguồn" gộp vào `/sync` (trạng thái kết nối + log gần nhất); shortlist không có màn riêng, dùng filter `/solutions?shortlisted=1` trong Library. Chi tiết: `spec/updates/2026-12-08-layer-1-gap-closeout.md`.
14. **CR-004 (2026-12-08, user chốt "Bỏ hết, mở hoàn toàn"):** bỏ đăng nhập ở web và API, kể cả bản deploy. Giữ nguyên bảng `app_users`, `auth_sessions` (không migration). Giữ kiểm tra Origin cho mutation. Chi tiết: `spec/updates/2026-12-08-remove-login.md`.

    **Rủi ro đã được chấp nhận** (web Vercel và API Render công khai trên internet):
    - Ai có link web, hoặc gọi thẳng API, đều xem được mọi giải pháp, đánh giá, ghi chú nội bộ, shortlist và lỗi của lần đồng bộ gần nhất (kể cả thông báo lỗi dòng Sheet).
    - Ai cũng sửa/ghi đè được feasibility, ghi chú, shortlist. Không biết ai sửa, không có lịch sử đánh giá và app không có backup/restore, nên giá trị bị ghi đè không khôi phục được từ app.
    - Ai cũng chạy được đồng bộ Google Sheet, gồm cả việc lưu trữ (archive) mục không còn trong Sheet. Khóa chống chạy đồng thời và guard 30% dòng lỗi (R-14) vẫn còn.
    - Không endpoint nào giới hạn tần suất gọi; có thể bị gọi lặp, tốn quota Google Sheets và tài nguyên hosting.
    - Kiểm tra Origin **không phải** kiểm soát truy cập: request không có header `Origin` (curl, script) vẫn được chấp nhận.
    - Repo không khai báo `robots.txt`/`noindex`, nên công cụ tìm kiếm có thể tìm thấy trang web.

15. **CR-023 (2026-12-09, user duyệt):** mục Tin tức lấy từ spreadsheet riêng, chung nút Đồng bộ (R-43). Lưu bằng thay thế toàn bộ, tất cả-hoặc-không trong từng phần (xem mục CR-035). Kết quả Tin tức lưu ở bảng riêng `news_sync_results`, không thêm cột vào `sync_logs`. **Ngoài phạm vi:** sắp xếp, tìm kiếm, lọc ở hai tab bảng giá; sửa/ghi ngược Sheet; thông báo Telegram/Email cho deal mới. Lọc theo nhóm ở tab Deal Giam Gia Chi Tiet thuộc phạm vi (CR-036). Chi tiết: `spec/updates/2026-12-09-news-tab.md`.
16. **CR-016 + CR-021 (2026-12-09, user duyệt):** Library lọc theo khoảng ngày cập nhật và phân trang phía server; mặc định 10 bài/trang, người dùng chọn 5/10/15/20/25/30 (CR-029, CR-042). Không đổi DB schema; API thêm `updatedFrom`/`updatedTo`, dùng `page`/`pageSize` sẵn có. Chi tiết: `spec/updates/2026-12-09-library-date-filter-pagination.md`, `spec/updates/2026-12-09-library-page-size.md`.
17. **CR-020 (2026-12-09, user duyệt):** đánh giá nhanh (feasibility + ghi chú) ngay trên thẻ Library bằng dialog, dùng lại API và quy tắc R-28; badge đổi ngay sau khi lưu, giữ vị trí trang. Không đổi DB/contract. Chi tiết: `spec/updates/2026-12-09-quick-evaluation.md`. Đánh giá nhanh trên thẻ bị CR-044 bỏ (mục 31).
18. **CR-017 (2026-12-09, user duyệt):** bỏ hoàn toàn Compare (UI, route `/compare`, thanh so sánh, lựa chọn so sánh, API `POST /api/compare`, `POST /api/compare/export`, tài liệu liên quan). Giữ Shortlist và Portfolio. Chi tiết: `spec/updates/2026-12-09-remove-compare.md`.
19. **CR-019 (2026-12-09, user duyệt):** bỏ popup Lịch sử đồng bộ trên Header và bảng log ở màn Đồng bộ; bỏ mục placeholder Sao lưu & khôi phục khỏi nav. Giữ `sync_logs` nội bộ cho khóa/ trạng thái/ lỗi, không migration. Không đụng `status_history` (R-13 vẫn hoãn). Chi tiết: `spec/updates/2026-12-09-remove-history.md`.
20. **CR-027 (2026-12-09, user duyệt):** tự động đồng bộ bằng **Supabase `pg_cron` + `pg_net`** (miễn phí), 1 job `15 1,7,13 * * *` UTC (08:15/14:15/20:15 VN) gọi `POST /api/sync/cron` với token Vault; token **không** nằm trong `cron.job.command` (dùng function `security definer`); `pg_net` async + timeout 120s cho cold start; thêm job cleanup `cron.job_run_details` > 7 ngày; chung `runSync`/guard/`sync_logs` (`trigger_type='cron'`). Không dùng Render Cron Job; thay CR-010/CR-011 đã huỷ vì chi phí. **Vận hành:** thêm **pinger ngoài miễn phí** (cron-job.org/UptimeRobot) gọi `GET /health` **1 lần/ngày** để giữ Supabase không bị pause sau 7 ngày — không phải cron trong DB, không tốn phí. **Rủi ro đã ghi:** không có pinger → project pause, cron không chạy và không chạy bù; pg_cron không retry. Chi tiết: `spec/updates/2026-12-09-supabase-pg-cron-sync.md`.
21. **CR-028 (2026-12-09, user duyệt; phụ thuộc CR-027):** màn Đồng bộ đọc/sửa lịch từ `cron.job` qua `GET`/`POST /api/sync/schedule`; **cả hai route công khai, không token** (mô hình mở CR-004/CR-011 — rủi ro đã chấp nhận: ai biết URL cũng đổi được giờ sync; sync một chiều + guard nên không mất dữ liệu); lệnh `cron.*` dùng kết nối session/direct qua env riêng `DATABASE_URL_SESSION` (pooler 6543 không được tài liệu hoá; thiếu → 503, không tự dùng `DATABASE_URL` production); `cron.alter_job` khi job đang chạy chỉ đổi metadata, áp dụng lần kế tiếp. Bỏ toàn bộ nút đồng bộ thủ công trên web; `POST /api/sync` giữ làm dự phòng curl. Chi tiết: `spec/updates/2026-12-09-pg-cron-schedule-ui.md`.
22. **CR-026 (2026-12-09, user duyệt):** thêm nút đóng/mở thanh điều hướng trên desktop từ 1024px (R-46): ẩn hoàn toàn, nội dung chiếm toàn bộ chiều ngang; **không lưu trạng thái** (mỗi lần tải trang luôn mở, đổi route giữ nguyên trạng thái đang chọn); dưới 1024px giữ drawer hiện có; chuyển động ≤ 200 ms, tôn trọng `prefers-reduced-motion`. Không đổi DB/API/contract. **Chưa implement tại thời điểm phát hành (scope 28).** Chi tiết: `spec/updates/2026-12-09-sidebar-toggle.md`.
23. **CR-030 (2026-12-09, user duyệt):** sửa R-46/CR-026 — khi sidebar đang mở, nút đóng nằm trong sidebar cùng hàng logo ở đầu sidebar và topbar không còn nút đóng/mở; khi đang đóng, nút mở nằm ở topbar; mỗi thời điểm chỉ một nút hiển thị. Giữ nguyên: không lưu trạng thái (reload luôn mở, đổi route giữ trạng thái), drawer mobile dưới 1024px không đổi (nút trong sidebar chỉ ở bản desktop, drawer không có thêm nút), chuyển động ≤ 200 ms + `prefers-reduced-motion`, in vẫn ẩn sidebar. Không đổi DB/API/contract. **Đã implement (commit `46278e6`, scope 29).** Chi tiết: `spec/updates/2026-12-09-sidebar-toggle-inside.md`.
24. **CR-031 (2026-12-09, user duyệt mẫu Codex):** thiết kế lại bản in A4 của Hồ sơ giải pháp theo `docs/design-preview/codex-portfolio-print.html` (lịch sử, file đã xoá khỏi repo ở e1f8d17): `@page` A4 lề 0 + tờ tự padding, bìa hero full-bleed, mục lục giữ thứ tự chọn, bảng tổng hợp 7 cột, mỗi giải pháp một tờ với masthead/footer riêng, bảng màu xanh đậm/xanh chanh, `print-color-adjust: exact`. Chỉ đổi trình bày bản in + preview trên màn; không đổi DB/API/contract/luồng export. **Chưa implement tại thời điểm phát hành (scope 30).** Chi tiết: `spec/updates/2026-12-09-portfolio-print-redesign.md`.

25. **CR-032 (2026-12-10, user duyệt preview):** thiết kế lại phần đầu Library và khu vực tìm kiếm/lọc: bỏ PageHead title/description và 4 thẻ thống kê; tổng số giải pháp thành pill trong toolbar theo bộ lọc; filter dạng pill + popover (badge số đã chọn, số đếm từng lựa chọn, "Tất cả" reset nhóm, khoảng ngày trong popover); chip điều kiện + "Xóa lọc"; heading nhóm "Mới"/"Lưu trữ" kèm số đếm trong trang; topbar bỏ tiền tố "Không gian làm việc". Không đổi API/DB/contract; giữ URL sync, phân trang, tag AND, shortlist, a11y và responsive. Chi tiết: `spec/updates/2026-12-10-library-header-filters.md`. CR-050 (mục 32) thay heading nhóm bằng tab và bỏ pill Trạng thái.

26. **CR-033 (2026-12-10, user duyệt):** popover khoảng ngày của Library chặn ngày không hợp lệ bằng `min`/`max`: `Từ ngày` ≤ hôm nay; `Đến ngày` ≥ `Từ ngày` và ≤ hôm nay (hôm nay = ngày lịch `Asia/Ho_Chi_Minh`). Áp dụng khoảng sai không ghi URL; không thêm message lỗi, không disable nút. Deep link/URL có ngày tương lai hoặc khoảng ngược được chuẩn hoá (bỏ đầu ngày tương lai; bỏ `updatedTo` khi `updatedFrom` sau `updatedTo`). API/DB/contract không đổi: khoảng ngược vẫn rỗng (200). Chi tiết: `spec/updates/2026-12-10-library-date-range-validation.md`.

27. **CR-034 (2026-12-10, user duyệt):** đưa Quản lý thẻ (R-35) vào phạm vi bàn giao sau CR-002, từ mục tương ứng trên sidebar. Cho phép tạo thẻ tại màn quản lý và tạo rồi gắn thẻ tùy chỉnh ngay ở chi tiết giải pháp. Sửa nhãn hiển thị, màu, thứ tự và ẩn/hiện. Đổi nhãn giữ nguyên slug; ẩn thẻ khỏi bộ chọn giữ nguyên dữ liệu đã gắn. Chỉ gộp trong cùng nhóm, cập nhật tham chiếu sang thẻ đích và giữ alias để đồng bộ Google Sheets nhận diện tên cũ. Áp dụng quy tắc lưu trữ và lọc ở R-18. Chi tiết: `spec/updates/2026-12-10-tag-manager.md`.

28. **CR-035 (2026-12-10, user duyệt):** tab Cụm tin đứng đầu và mở mặc định ở `/news`; hai phần Tin tức (cụm tin + deal; bảng giá Model Ảnh và Chat & Sub) đồng bộ độc lập, phần lỗi giữ dữ liệu cũ; deal có mã cụm không tồn tại bị bỏ và báo trong kết quả đồng bộ; thu thập deal và gửi thông báo thuộc bot ngoài repo. Chưa implement tại thời điểm phát hành (scope 39). Chi tiết: `spec/updates/2026-12-10-news-digest-clusters.md`.

29. **CR-036 (2026-12-10, user duyệt mẫu HTML và kế hoạch):** tách danh sách deal khỏi Cụm tin sang tab Deal Giam Gia Chi Tiet. Tab Cụm tin hiển thị Bài Tổng Hợp Chi Tiết trong từng cụm và có thao tác mở tab deal với mã cụm đó đã chọn. Tab deal hỗ trợ lọc theo mã cụm hoặc nhóm. Chi tiết: `spec/updates/2026-12-10-news-deals-tab.md`.
30. **CR-043 (2026-12-11, chờ user duyệt plan tại thời điểm phát hành):** lịch đồng bộ cho phép mỗi mốc có giờ **và phút độc lập** (thay yêu cầu "cùng một phút" của CR-028); cơ chế từ một job `15 1,7,13 * * *` chuyển sang cụm job mỗi mốc một biểu thức `M H * * *` (mốc 1 giữ tên `sheet-sync-3x`, thêm `sheet-sync-2`/`sheet-sync-3` khi cần), lịch cũ cùng phút vẫn đọc/sửa được và chuyển cụm ở lần lưu đầu tiên. Không đổi schema nghiệp vụ, nguồn Sheet, guard chống chạy trùng hay `sync_logs`. Chi tiết: `spec/updates/2026-12-11-sync-schedule-arbitrary-minutes.md`.
31. **CR-044 (2026-12-11, đã duyệt plan):** đã chốt — thẻ Library có đúng ba nút Thích, Danh sách rút gọn, Đã đọc cùng liên kết **Chi tiết**; có danh sách bài đã thích; bài đã đọc ẩn khỏi trang chủ, xem ở mục sidebar "Đã đọc"; bật Shortlist đặt luôn `feasible`; bỏ đánh giá nhanh trên thẻ (CR-020) và nút Hồ sơ giải pháp trên thẻ. Cột `ai_solutions.is_liked`, `is_read`, mục sidebar "Đã thích", số lượng, đường dẫn `/?liked=1` và `/?read=1`, cùng các mặc định khác. Chi tiết: `spec/updates/2026-12-11-like-and-shortlist-feasible.md`.
32. **CR-050 (2026-12-11, user duyệt kế hoạch):** trang chủ Library chia hai tab Mới/Lưu trữ theo `status` thay hai nhóm xếp chồng, mỗi tab phân trang riêng; tìm kiếm, bộ lọc, khoảng ngày, sắp xếp và số bài/trang dùng chung. Đã đọc, Đã thích và Danh sách rút gọn gộp một danh sách, không tab, không heading nhóm. Bỏ bộ lọc Trạng thái ở mọi màn; số đếm cạnh bộ lọc ở trang chủ tính theo tab. API sắp xếp chỉ theo `sort`; `GET /api/tags` thêm `status`. Không đổi DB/schema/migration. `docs/BRD.md` (mô tả hai nhóm) chưa được sửa; spec này thay thế phần đó. **. Implement ở commit `3a64ae8` (scope 60).** Chi tiết: `spec/updates/2026-12-11-library-status-tabs.md`.
33. **CR-051 (2026-12-11, user chốt phương án):** Thư viện giữ dữ liệu đã tải trong bộ nhớ theo đúng điều kiện request, hiện lại ngay rồi tải nền một lần; không thêm thư viện. Thích và Đã đọc đổi số ở sidebar ngay, Đã đọc đưa bài ra khỏi danh sách trước khi API trả về, lỗi thì hoàn lại; Danh sách rút gọn giữ hành vi hiện tại; R-50 không đổi về thời điểm thẻ rời mục Đã thích (hai điểm cuối về Danh sách rút gọn và R-50 đã được CR-057 thay, mục 34). Không đổi API/DB/contract. Chi tiết: `spec/updates/2026-12-11-library-tab-cache.md`.
34. **CR-057 (2026-12-14, user yêu cầu):** mọi thay đổi bằng nút trên thẻ Thư viện hiện ngay trên giao diện, API chạy ngầm, lỗi thì hoàn lại. Bài không còn khớp mục Đã thích, Danh sách rút gọn, Đã đọc hoặc bộ lọc Khả thi đang chọn thì rời danh sách ngay; lưu xong thì danh sách, tổng số, phân trang và số đếm tải lại nền. Không đổi API/DB/contract. Chi tiết: `spec/updates/2026-12-14-library-unlike-not-removed.md`.
35. **CR-058 (2026-12-14, user yêu cầu và duyệt plan):** mỗi thẻ một màu riêng, thẻ mới tự được gán màu. Đổi hai quy tắc cũ: thẻ chỉ có trong dữ liệu nay được tạo definition (không còn nhãn "Chưa cấu hình" sau khi gán, trừ giá trị trên 120 ký tự nêu ở R-18); bỏ lựa chọn "Không màu". Áp dụng R-18, R-35. Chi tiết: `spec/updates/2026-12-14-tag-unique-colors.md`.
36. **CR-059 (2026-12-15, user chốt 4 điểm và duyệt plan):** (1) gửi ngay sau mỗi đợt đồng bộ, bỏ mốc 08:15 và dồn bài; (2) Telegram trước, Email hoãn nhưng chừa chỗ thêm kênh; (3) mỗi môi trường một chat riêng, không cấu hình thì không gửi; (4) một tin tổng hợp mỗi đợt, quá dài thì tách. Giải pháp đã có trong DB không gửi lại. Đưa phần Telegram của thông báo ra khỏi danh sách hoãn ở mục 12. Cần migration thêm bảng `notification_deliveries`. **Chưa implement tại thời điểm phát hành (scope 69); đã implement và merge tại `28b9a92`.** Chi tiết: `spec/updates/2026-12-15-telegram-new-solution-notify.md`. Điểm (3) và quy tắc thử lại không giới hạn được CR-060 thay (mục 37).
37. **CR-060 (2026-12-15, user chốt hướng đi và duyệt plan):** ai nhắn riêng với bot đều đăng ký được (`/start`), dừng bằng `/stop`, chọn lĩnh vực bằng `/linhvuc`; nhận lệnh qua webhook; bỏ `TELEGRAM_CHAT_ID`; mỗi môi trường một bot. Migration chỉ thêm bảng người đăng ký, lựa chọn lĩnh vực và trạng thái gửi theo người nhận, không sửa bảng của 0008. **Rủi ro user đã chấp nhận cùng plan:** bất kỳ ai tìm thấy bot đều nhận được tên và link giải pháp mới (nội dung vốn công khai theo R-02); không giới hạn số người đăng ký, khi quá đông thì một phần tin tới chậm hoặc hết hạn sau 7 ngày; giới hạn trả lời không ngăn được việc nhiều tài khoản cùng gửi lệnh làm tốn tài nguyên API và database. **Chưa implement tại thời điểm phát hành (scope 70).** Chi tiết: `spec/updates/2026-12-15-telegram-subscriptions.md`.
38. **CR-061 (2026-12-16, user yêu cầu và duyệt plan):** bật Shortlist cũng đánh dấu Đã đọc; mục Đã đọc xếp bài đọc gần nhất lên đầu (cột mới `read_at`, migration 0010 thêm cột rỗng được, không backfill); Chi tiết có thanh nút dính ở góc phải với Thích, Danh sách rút gọn, Đã đọc (đảo CR-044 D9 một phần); tiêu đề thẻ là liên kết Chi tiết (đảo CR-045 chỉ cho tiêu đề). Mặc định đã duyệt: bỏ Shortlist không bỏ Đã đọc; lần Lưu đánh giá ở Chi tiết đổi sang Khả thi cũng đánh dấu đã đọc (đổi sang giá trị khác không bỏ Đã đọc); không đổi contract/DTO (API chỉ ghi `read_at` và đổi thứ tự khi `read=true`). **Chưa implement tại thời điểm phát hành (scope 71).** Chi tiết: `spec/updates/2026-12-16-shortlist-marks-read-detail-actions.md`.

39. **CR-062 (2026-12-16, user yêu cầu và duyệt plan):** danh sách, đếm và điều hướng Chi tiết đọc hai pha (chỉ mục nhẹ, rồi đầy đủ cho các bài của trang); `GET /api/tags` đếm từ cùng ảnh chụp; ảnh chụp trong bộ nhớ vô hiệu khi ghi qua API, ghi ngoài API hiện sau tối đa TTL 300 giây (`SOLUTION_INDEX_TTL_MS`). Giữ contract; chấp nhận request đếm `pageSize=1` đọc tối đa một dòng đầy đủ; hoãn gom 8 request đếm của Library; không làm lớp LRU cho dòng đầy đủ (đã bỏ khỏi phạm vi). Thêm R-52 (phi chức năng); làm rõ câu CR-021 về đếm (chỉ thêm nghĩa). CR-062 không thêm migration, môi trường cần 0010 và 0011 đã áp. Chi tiết: `spec/updates/2026-12-16-solutions-list-sql-pushdown.md`.

40. **CR-068 (2026-12-17, user chốt Q1–Q7 theo phương án đề xuất, và D1 — mở trực tiếp `/solutions/[id]` thì nền là Thư viện, đóng về `/solutions${query}`):** đổi ngôn ngữ thị giác theo bản xem trước `docs/design-preview/2026-12-17-redesign-nta-v2.html` (lịch sử, file đã xoá khỏi repo ở e1f8d17; chế độ dữ liệu thật): tách Home `/` và Thư viện `/solutions` (bỏ redirect `/solutions` → `/`); xem nhanh và xem đầy đủ dạng bảng; URL cũ `/?shortlisted|liked|read` chuyển sang `/solutions?…`. Thay đổi URL là breaking nên MAJOR. Không đổi API, DB, contract, migration; bản in A4 (CR-031) không đổi. Đóng PENDING-UI-01. Chưa implement tại thời điểm phát hành (scope 77, `implementationStatus: planned`). Chi tiết: `spec/updates/2026-12-17-redesign-ui-nta.md`.

### Còn mở — gate

1. **OPEN-01 — Email provider:** provider, sender/recipients và tên secrets; chặn implementation Email ở Phase 3.
2. **PENDING-UI-01 — Visual reference:** [ĐÓNG — CR-068, 2026-12-17] bản xem trước `docs/design-preview/2026-12-17-redesign-nta-v2.html` (lịch sử, file đã xoá khỏi repo ở e1f8d17) do user duyệt là visual reference; token, ngôn ngữ thị giác và screen spec nằm ở R-53 đến R-55.
3. **CR-068 — Đích đóng xem đầy đủ khi mở trực tiếp:** [ĐÓNG — 2026-12-17, user chốt D1] nền là Thư viện `/solutions${query}`, nút đóng chuyển sang đó, Back rời app (R-55).

**Gate:** PENDING-UI-01 và mục 3 đã đóng (CR-068), gate UI không còn chặn; không build notification Email trước OPEN-01. Các quyết định đã chốt ở trên không được builder tự thay đổi.

---

*Generated by: `/start` spec-init từ canonical BRD (không có app code để reverse-engineer).*  
*Validation target: `.agent/spec-validator.md`.*
