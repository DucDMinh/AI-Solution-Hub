# CR-056 — Lưu đánh giá ở Chi tiết tự đồng bộ Danh sách rút gọn

**spec_version:** 15.2.0 → 16.0.0 (MAJOR) · **test scope:** 65 → 66 · **Trigger:** feature-update · **Trạng thái:** đã implement; reviewer STRICT PASS, spec-validator PASS cuối pha. Smoke trình duyệt chưa chạy (xem Residual).

User chốt yêu cầu và hai quyết định ngày 2026-12-14. Chi tiết: `spec/changes/archive/2026-12-14-detail-feasibility-syncs-shortlist.md`.

**Requirements:** SỬA R-27 (bỏ câu của CR-052 "đổi `feasibility` ở Chi tiết sau đó không tự bỏ Shortlist", thêm đoạn CR-056), SỬA R-28 (đoạn ngoại lệ của nút Lưu thành CR-044/052/056).

**Làm rõ trong R-27 khi implement:** "có đổi khả thi" nghĩa là form đang giữ một lựa chọn khả thi do người dùng tự chọn, khác **giá trị đang hiển thị tại lúc chọn** (gồm cả giá trị tạm của Shortlist đang chờ lưu). Chọn lại đúng giá trị đang hiển thị thì bỏ lựa chọn đó. Câu này không đổi quy tắc, chỉ làm rõ mốc so sánh để khớp hành vi đã làm.

- Lần bấm **Lưu đánh giá** có đổi khả thi gửi một PATCH gồm `feasibility`, ghi chú đã sửa và `is_shortlisted`. `feasible` thêm vào Danh sách rút gọn; `pending` và `not_feasible` bỏ khỏi danh sách. `not_feasible` vẫn bắt buộc ghi chú.
- Lần lưu chỉ sửa ghi chú không đụng Shortlist. Chọn radio mà chưa bấm Lưu không đổi gì. Lưu lỗi giữ nguyên giá trị đã lưu và bản nháp.
- Lựa chọn khả thi người dùng tự chọn trong form vẫn được giữ khi bấm nút Shortlist trước khi Lưu; lần Lưu sau áp dụng lựa chọn đó.
- Nút Shortlist (CR-044/052), API, contract, DB và dữ liệu đã có giữ nguyên. Không backfill. Gọi API trực tiếp không chịu quy tắc này.

**Vì sao MAJOR:** đảo một quy tắc đã phát hành của R-27, cùng loại thay đổi với CR-052 (14.0.0); `docs/SPEC_VERSIONING.md` xếp đổi ngữ nghĩa requirement vào MAJOR.

**Ảnh hưởng:** form đánh giá ở Chi tiết (`use-evaluation.ts`), revision Shortlist trong `PicksProvider` (`picks-provider.tsx`, số đếm bộ lọc Thư viện), số ở sidebar. Bài chuyển sang Cần xem xét/Không khả thi mất điều kiện Portfolio theo quy tắc hiện có (R-23).

**Kiểm tra đã có:** reviewer STRICT PASS; spec-validator PASS cuối pha; test component (detail-screen, evaluation-panel, picks-provider) bám 9 acceptance trong `current.json`.

**Residual / test cần chạy:**
- Smoke trình duyệt CHƯA chạy vì database local không chạy. Chưa coi là đã kiểm end-to-end. Cần chạy khi DB sẵn sàng: Chi tiết → Lưu đánh giá (Khả thi / Cần xem xét / Không khả thi) → kiểm nút Shortlist đầu trang, số sidebar, Danh sách rút gọn, số đếm bộ lọc khi quay về Thư viện, và không tải lại trang.
- Test hiện dùng server API giả; chưa xác nhận trên API/DB thật.

**Nợ tài liệu intent:** `docs/BRD.md` FR-EVAL-004/007 chưa mô tả quy tắc này và còn lệch từ CR-052 ("Khi tắt, chỉ bỏ trạng thái danh sách rút gọn"). Chỉ sửa khi user duyệt.
