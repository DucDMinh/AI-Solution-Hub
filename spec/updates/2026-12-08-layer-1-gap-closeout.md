# Spec Delta — Layer 1 gap closeout (CR-003)

- **Ngày:** 2026-12-08 · **Loại:** MODIFY + ADDITIVE · **spec_version:** 1.0.2 → 1.0.3 · **scopeVersion:** 3 → 4
- **Nguồn:** change doc `spec/changes/2026-12-08-layer-1-gap-closeout.md` + phase validation report `.context/review-reports/start-ai-solutions-hub-layer-1-phase-validation.md` (PASS; 0 HIGH / 4 MEDIUM / 2 LOW)
- **Quyết định user đã chốt (không mở lại):** G1 = cắt màn `/sources`; G2 = shortlist là filter trong Library; #2 = guard archive 30%.

## 1. R-14 — Guard tỷ lệ dòng lỗi khi sync (MODIFY)

**Trước:** R-14 chỉ xử lý "mất khỏi tập Sheet hợp lệ" (`is_archived=TRUE`) và code hiện tại (`apps/api/src/modules/sync/service.ts:137-141`) chỉ chặn archive khi **0 dòng hợp lệ**. Nếu phần lớn dòng sai định dạng thì hầu hết DB bị archive hàng loạt — đúng chữ nhưng rủi ro dữ liệu.

**Sau (bổ sung vào R-14, ngưỡng do Product Owner chốt 2026-12-08):**

- Khi tỷ lệ dòng lỗi (dòng bị parse/validation loại) **> 30%** của tổng dòng đọc được → **chặn archive toàn bộ đợt sync**: throw sync error, ghi `sync_logs.status='failed'` kèm tổng số lỗi, **dữ liệu nội bộ (`feasibility`, `internal_note`, `is_shortlisted`, `custom_tags`) và dữ liệu nguồn hiện có giữ nguyên**.
- Tỷ lệ lỗi **≤ 30%** → archive theo đúng R-14 hiện hành (dòng lỗi bị loại khỏi tập Sheet hợp lệ → `is_archived=TRUE`, có `errorMessage` tóm tắt).
- Không đổi R-12 (bảo toàn dữ liệu nội bộ) và R-11 (UPSERT theo `id`); guard chỉ là điều kiện tiền xử lý trước `writeSolutions`.
- **Test bắt buộc:** guard ≤30% archive bình thường; >30% throw + log `failed` + DB không đổi.

## 2. Task 1.05 — Shortlist là FILTER trong Library (MODIFY)

- **Không dựng màn `/shortlist`** và không có route `/shortlist` trong `apps/web/src/app/(app)/`.
- Shortlist hiển thị bằng filter trên Library: URL `/solutions?shortlisted=1`, dùng cột `is_shortlisted` sẵn có; nút bật/tắt shortlist vẫn ở card (R-27) và detail header (R-24) như cũ.
- Acceptance task 1.05 được đối chiếu lại theo as-built này (GAP LOW #6): các AC đòi "màn shortlist riêng" được thay bằng "filter shortlisted trong Library + count hiển thị".
- Spec không đổi hành vi R-21/R-27 (filter shortlist đã nằm trong R-21 dòng lọc) — đây là **reconcile task doc + UI**, không đổi requirement gốc.

## 3. Task 1.07 — CẮT màn `/sources` (MODIFY)

- Màn `/sources` (task 1.07 "Nhật ký đồng bộ + Kiểm tra nguồn") **chính thức bị cắt** khỏi phạm vi đợt này; không dựng route `sources` trong `apps/web/src/app/(app)/`.
- "Kiểm tra nguồn" gộp vào màn `/sync` hiện có: trạng thái kết nối nguồn (STALE_AFTER_MINUTES=5; `GET /api/sync/status` trả 401 khi chưa đăng nhập; `503 SYNC_NOT_CONFIGURED` và `409 SYNC_RUNNING` thuộc `POST /api/sync`) + log sync gần nhất — đã đủ và đã khớp docs/API_SPEC (doc consistency điểm 5).
- Kiểm URL nguồn sau sync (phần "chỉ cảnh báo") vẫn thuộc nhóm hoãn của bản rút gọn CR-002 (SPECIFICATIONS §13 mục 12) — không mở lại.

## 4. Contract tags (ADDITIVE, shape giữ nguyên)

- Thêm `packages/contracts/src/tags.ts`: type tag definition (group_key/slug/display_label/aliases/sort_order) + response item của `GET /api/tags` — **shape giữ nguyên 100%** theo as-built `apps/api/src/modules/tags/read.ts:20,38-39,69,97` (nhóm cột `domain/tech_type/scale_tier`; `device_tag`←`tags_json`, `custom_tag`←`custom_tags`; item `{id: null, …, count}` cho tag chỉ có trong dữ liệu).
- Export qua `packages/contracts/src/index.ts`; `apps/api/src/modules/tags/read.ts` thay type nội bộ bằng contract (refactor compile-time, không đổi wire format).
- Task 1.10 (GAP MEDIUM #4) đóng bằng task này.

## 5. Acceptance bổ sung (thêm vào test-scope scopeVersion 4)

- Sync chặn archive khi tỷ lệ dòng lỗi >30%, ghi `sync_logs.status='failed'`, dữ liệu nội bộ giữ nguyên (≤30% archive bình thường).
- `GET /api/solutions?domain=<slug>` trả đúng solution thuộc domain (test mới — acceptance mục 2 trước đây NOT COVERED).
- `fetch-all-solutions` trả đủ mọi trang (không cắt im lặng); Library tải đủ dữ liệu khi >100 dòng (pagination util sẵn có).
- Library hỗ trợ filter `/solutions?shortlisted=1` đúng các solution `is_shortlisted=TRUE`.
- Detail assertion: header có năm triển khai, ngày cập nhật, tag, nút shortlist; ảnh có lightbox (nâng acceptance mục 6 từ PARTIAL → COVERED).
- `mock-adapter*` không còn trong repo; typecheck/lint/test xanh.

## 6. Reconcile tài liệu (không đổi intent docs)

- Filter builder as-built nằm ở `apps/api/src/modules/solutions/list-query.ts` (không phải `packages/core/src/filter/query-builder.ts` như task 1.02 ghi) — chỉ cập nhật task doc, **as-built là đúng chỗ** (GAP LOW #5).
- `PLAN-3H.md`: đánh dấu Lô 1–4 Layer 1 đã xong; Layer 2 gốc (task 2.01–2.06: migration 0004, export job, worker PDF Playwright, XLSX, lịch sử export) **bị CR-002 cắt** — re-plan theo change này, không chạy Layer 2 gốc. Lưu ý executor (đính chính 2026-12-08): file `tasks/build-ai-solutions-hub/PLAN-3H.md` **có tồn tại trên đĩa** nhưng **ngoài git** vì `.git/info/exclude:8:tasks/` exclude cả thư mục `tasks/`; nội dung plan cũng có trong journal `.context/runs/start-ai-solutions-hub-layer-1.md`.
- Không đổi `docs/BRD.md`/`docs/PRD.md` (intent docs) — mọi thay đổi ở đây đều do user duyệt qua change này.
