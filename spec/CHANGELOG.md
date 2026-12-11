# Spec Changelog

> Mỗi lần đổi `SPECIFICATIONS.md` → thêm 1 dòng. Version scheme: `docs/SPEC_VERSIONING.md`.

| Version | Ngày | Loại | Thay đổi | Scope sinh |
|---|---|---|---|---|
| 11.0.0 | 2026-12-11 | MAJOR | CR-044: thẻ Library chỉ còn nút Thích, Danh sách rút gọn và Đã đọc (bài đã đọc vào nhóm Lưu trữ, cột `is_read`); thêm Thích + danh sách "Đã thích" (`/?liked=1`, cột `is_liked`); bật Shortlist đặt luôn Khả thi; bỏ đánh giá nhanh trên thẻ (CR-020) và nút Hồ sơ giải pháp trên thẻ. THÊM R-50, R-51; SỬA R-12, R-17, R-20, R-21, R-23, R-27, R-28, R-29, R-32, R-37; DEPRECATED CR-020. Chưa implement tại thời điểm phát hành; test-scope sinh sau khi PASS | 54 (dự kiến) |
| 10.2.0 | 2026-12-11 | MINOR | CR-045: bỏ bấm thân thẻ giải pháp (ảnh, tiêu đề, mô tả, khoảng trống, badge, chỉ số) để mở Chi tiết; chỉ liên kết **Chi tiết** mở Chi tiết, giữ ngữ cảnh bộ lọc và bàn phím. Vô hiệu CR-044 D6. SỬA CR-037/R-20 | 52 |
| 10.1.0 | 2026-12-11 | MINOR | CR-043: lịch đồng bộ cho phép mỗi mốc giờ có giờ và phút độc lập (bỏ yêu cầu cùng một phút của CR-028/R-45); cơ chế pg_cron chuyển từ 1 job chung biểu thức sang cụm job mỗi mốc một job (`sheet-sync-3x` mốc 1 giữ nguyên tên, thêm `sheet-sync-2`/`sheet-sync-3`), lịch cũ cùng phút vẫn đọc/sửa được và chuyển cụm ở lần lưu đầu tiên. SỬA R-44, R-45 (+ §13 mục 30). Chưa implement tại thời điểm phát hành; test-scope sinh sau khi PASS (dự kiến 53) | 53 (dự kiến) |
| 9.3.0 | 2026-12-11 | MINOR | CR-041: Quản lý thẻ bỏ dòng ghi chú số lượng/thứ tự/màu, bỏ "thứ tự" khỏi danh sách và form tạo/sửa thẻ, mỗi thẻ một dòng (chấm màu, tên, slug, nút thao tác); DB/API giữ nguyên sort_order (R-35) | 50 |
| 10.0.0 | 2026-12-11 | MAJOR | CR-042: Library chọn số bài/trang 5/10/15/20/25/30 thay cho 5–10, mặc định giữ 10; sửa số hai chữ số bị tách dòng (R-20/CR-021, §13 mục 16) | 51 |
| 9.2.0 | 2026-12-10 | MINOR | CR-038: trình bày từng bước trên một dòng ở mục Giải pháp và căn lề, giãn dòng văn bản trên toàn trang Chi tiết giải pháp (R-25) | 46 |
| 9.1.0 | 2026-12-10 | MINOR | CR-037: mở Chi tiết từ ảnh, tiêu đề, mô tả và khoảng trống của thẻ giải pháp trên lưới và danh sách Library. Các nút chức năng và thẻ lọc giữ thao tác riêng (R-20) | 44 |
| 7.4.0 | 2026-12-10 | MINOR | CR-032: thiết kế lại đầu trang Library + khu vực tìm kiếm/lọc — bỏ PageHead/4 thẻ thống kê, tổng số thành pill theo bộ lọc, filter pill + popover (badge số đã chọn, khoảng ngày, chip + Xóa lọc), heading nhóm kèm số đếm, topbar bỏ "Không gian làm việc"; không đổi API/DB/contract (R-20, R-21, §13 mục 25) | 32 |
| 7.5.0 | 2026-12-10 | MINOR | CR-033: Library chặn khoảng ngày không hợp lệ — `min`/`max` theo hôm nay (giờ VN), Đến ≥ Từ; áp dụng khoảng sai không ghi URL, deep link sai bị chuẩn hoá; API/DB không đổi (R-21, §13 mục 26) | 34 |
| 7.5.0 | 2026-12-10 | BUG | CR-025: ổn định kiểm thử ngày xuất Portfolio khi nhận beforeprint (R-33) | 36 |
| 7.6.0 | 2026-12-10 | MINOR | CR-034: đưa Quản lý thẻ vào phạm vi bàn giao. Thêm tạo, chỉnh sửa, ẩn/hiện, gộp cùng nhóm và tạo/gắn thẻ tùy chỉnh từ chi tiết (R-35, R-18, §13 mục 27) | 38 |
| 7.5.0 | 2026-12-10 | BUG | Lọc mã lỗi công thức Google Sheets khỏi danh sách chỉ số và các trường danh sách liên quan (R-15, R-17) | 37 |
| 8.0.0 | 2026-12-10 | MAJOR | CR-035: Tin tức thêm tab Cụm tin đứng đầu (mặc định) gồm bài tổng hợp và deal nối theo mã cụm; hai phần đồng bộ độc lập (cụm tin + deal; bảng giá); link ngoài an toàn (http/https); `GET /api/news` thêm `sourceUrl`, thêm `GET /api/news/clusters`; migration additive (bảng cụm tin, deal; cột `source_url`). MAJOR vì đổi quy tắc lỗi của R-43 (tất cả-hoặc-không → từng phần). SỬA R-43, R-08, R-37, §13 mục 15; THÊM R-47, R-48, R-49, §13 mục 28 | 40 |
| 9.0.0 | 2026-12-10 | MAJOR | CR-036 (tiếp nối CR-035): chuyển danh sách deal và bộ lọc khỏi Cụm tin sang tab Deal Giam Gia Chi Tiet, mở từ cụm với mã đã chọn, bổ sung `GET /api/news/deals`. Đổi vị trí danh sách và bộ lọc trong R-48. SỬA R-43, R-37, R-48 và §13 mục 15, THÊM §13 mục 29 | 42 |
| 1.0.0 | 2026-12-07 | initial | Spec khởi tạo từ `docs/BRD.md` v1.1 (R-01..R-42) trong chuỗi `/start` | 1 |
| 1.0.1 | 2026-12-07 | PATCH | Reconcile design baseline: session/Drizzle/Outbox `cancelled`/notification two-channel/sort/search/archived; đóng W-01..W-04 | 2 |
| 1.0.2 | 2026-12-08 | PATCH | CR-001: domain lưu slug; `GET /api/tags` gồm tag chỉ có trong dữ liệu (§13 mục 10-11; làm rõ R-17, R-21, R-37) | 3 |
| 1.0.3 | 2026-12-08 | PATCH | CR-003 (layer-1 gap closeout): R-14 thêm guard archive khi tỷ lệ dòng lỗi >30%; §13 mục 13 — cắt màn `/sources` (gộp vào `/sync`), shortlist = filter `/solutions?shortlisted=1` trong Library; contract tags shape as-built; acceptance bổ sung (domain filter, fetch-all, library pagination, detail header/lightbox) | 4 |
| 2.0.0 | 2026-12-08 | MAJOR | CR-004: bỏ hoàn toàn đăng nhập, web + API mở công khai. SỬA R-02, R-01, R-37, R-38; DEPRECATED R-04..R-07, §13 mục 3; THÊM §13 mục 14 (rủi ro đã chấp nhận). Chưa implement tại thời điểm phát hành (scope 5); đã implement và merge tại `ddabab2` (scope 6) | 5, 6 |
| 3.0.0 | 2026-12-08 | MAJOR | CR-008: lưu nguyên văn cột chữ mô tả từ Sheet; API đổi `deployYear` từ số nguyên sang chuỗi, giữ `null` cho ô trống. Sửa R-09, R-15, R-17 | 7 |
| 3.3.0 | 2026-12-09 | MINOR | CR-012: nút "Cập nhật ngay" trên Header (R-16); số bài cạnh từng lựa chọn lọc (R-21); nhớ lựa chọn Portfolio trên trình duyệt (R-23). Phần còn lại của CR-012 thực hiện requirement sẵn có (R-16, R-21, R-23, R-30, R-32, R-33) | 12 |
| 4.0.0 | 2026-12-09 | MAJOR | CR-013: đồng bộ chỉ đọc `Solutions!A:U` (21 trường). SỬA R-08 (range), R-09 (schema nguồn bỏ V/W; UPSERT không ghi `status_updated_at`/`status_updated_by`). Không đổi contract, schema DB, migration, giao diện | 13 |
| 4.1.0 | 2026-12-09 | MINOR | CR-018: bật/tắt bộ lọc Library từ bốn nhóm badge trên thẻ giải pháp, lưu điều kiện vào URL (R-20, R-21) | 16 |
| 4.2.0 | 2026-12-09 | MINOR | CR-022: hiển thị mọi thẻ gắn với giải pháp và bật/tắt bộ lọc Thẻ ngay trên thẻ Library (R-20, R-21, thay tương tác CR-018) | 17 |
| 7.1.0 | 2026-12-09 | MINOR | CR-026: thêm R-46 đóng/mở thanh điều hướng desktop | 28 |
| 7.3.0 | 2026-12-09 | MINOR | CR-031: thiết kế lại bản in A4 Hồ sơ giải pháp theo mẫu Codex — `@page` A4 lề 0, bìa hero full-bleed, mục lục giữ thứ tự chọn, bảng 7 cột, mỗi giải pháp một tờ có masthead/footer, preview giả lập A4; không đổi API/DB/export (R-33) | 30 |
| 7.2.0 | 2026-12-09 | MINOR | CR-030: sửa R-46 — nút đóng sidebar vào trong sidebar (hàng logo) khi mở, nút mở ở topbar khi đóng; mỗi thời điểm một nút | 29 |
| 7.0.1 | 2026-12-09 | PATCH | CR-027/CR-028 reconcile docs ↔ code as-built: `GET /api/sync/schedule` đọc bằng pool chính (chỉ `POST` dùng `DATABASE_URL_SESSION`), lỗi quyền `42501` → `503`, bổ sung mã `500 SYNC_SCHEDULE_VERIFY_MISMATCH` và điều kiện "sắp tăng" vào R-45/API_SPEC; DESIGN bỏ "catch-up" cũ; test-scope `implemented` | 27 |
| 7.0.0 | 2026-12-09 | MAJOR | CR-028: màn Đồng bộ xem/sửa lịch pg_cron từ DB (`GET`/`POST /api/sync/schedule` công khai, không token), validate 1–3 mốc cùng phút; bỏ nút đồng bộ thủ công trên web (R-16/CR-012 bị thay thế), giữ `POST /api/sync` làm dự phòng. THÊM R-45; sửa R-10/R-16/R-02/R-37; §13 mục 21. Phụ thuộc CR-027 | 27 |
| 6.3.0 | 2026-12-09 | MINOR | CR-027: tự động đồng bộ Google Sheets bằng Supabase `pg_cron` + `pg_net` (miễn phí), `POST /api/sync/cron` + `x-sync-token`, pinger ngoài miễn phí gọi `GET /health` 1 lần/ngày chống Supabase pause, chung `runSync`/guard/`sync_logs` với `trigger_type='cron'`. SỬA R-10/R-02, làm rõ R-37/R-38; THÊM R-44; §13 mục 20. Thay CR-010/CR-011 đã huỷ | 26 |
| 6.2.0 | 2026-12-09 | MINOR | CR-029: Library mặc định 10 bài/trang, người dùng chỉnh 5–10, nhớ trên URL + localStorage (R-20/CR-021, §13 mục 16) | 25 |
| 6.1.0 | 2026-12-09 | MINOR | CR-019: bỏ popup Lịch sử đồng bộ + bảng log ở màn Đồng bộ và mục Sao lưu & khôi phục khỏi nav; giữ `sync_logs` nội bộ (R-16, §13 mục 19) | 24 |
| 6.0.0 | 2026-12-09 | MAJOR | CR-017: bỏ hoàn toàn Compare (R-23, R-30/R-31 DEPRECATED, bỏ API compare, sửa R-01/R-37/R-39/§13 4+7+12, thêm §13 mục 18) | 23 |
| 5.3.0 | 2026-12-09 | MINOR | CR-020: đánh giá nhanh (feasibility + ghi chú) trên thẻ Library bằng dialog, dùng API/quy tắc R-28; badge đổi ngay (R-28, §13 mục 17) | 22 |
| 5.2.0 | 2026-12-09 | MINOR | CR-016 + CR-021: Library lọc theo khoảng ngày cập nhật (`updatedFrom`/`updatedTo`) và phân trang server-side 24 bài/trang; sửa R-20, R-21, làm rõ R-37, thêm §13 mục 16 | 21 |
| 5.1.0 | 2026-12-09 | MINOR | CR-023: thêm mục Tin tức (deal và bảng giá API) đọc từ Google Sheet riêng, chung nút Đồng bộ. THÊM R-43; làm rõ R-08, R-10, R-16, R-37; §13 mục 15. Số phiên bản được đánh lại khi gộp với CR-024 (5.0.0) lúc đẩy lên staging; nội dung không đổi | 20 |
| 5.0.0 | 2026-12-09 | MAJOR | CR-024: nhóm Thẻ yêu cầu khớp tất cả giá trị đã chọn trong danh sách và điều hướng Chi tiết (R-21) | 19 |
| 4.2.0 | 2026-12-09 | MINOR | CR-022: hiển thị mọi thẻ gắn với giải pháp và bật/tắt bộ lọc Thẻ ngay trên thẻ Library (R-20, R-21, thay tương tác CR-018) | 17 |

- 2026-12-08 — CR-002: bản rút gọn bàn giao nhanh (hoãn cron/worker, ghi ngược Sheet, tag manager, thông báo, backup, export server). Xem spec/updates/2026-12-08-mvp-scope.md.
- 2026-12-08 — CR-006: bỏ hai dòng chân sidebar; không đổi requirement, không bump version. Đã implement, nằm trong scope 6.
