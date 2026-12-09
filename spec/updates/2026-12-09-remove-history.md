# Spec Update — 2026-12-09 remove-history

**spec_version:** 5.0.0 → 5.1.0 (MINOR — bỏ phần lịch sử của R-16, giữ trạng thái sync)
**Trigger:** feature-update
**Requirements:** SỬA R-16, THÊM §13 mục 19.
**Change request:** CR-019.

## Thay đổi

- **R-16:** Header chỉ hiển thị trạng thái + lần sync gần nhất + số mới, không còn popup lịch sử. Màn Đồng bộ (giữ tên "Nhật ký đồng bộ", route `/sync`) chỉ còn lần chạy gần nhất + nút đồng bộ + **nguyên văn lỗi của lần gần nhất** (Solutions và Tin tức, đọc từ `logs[0]`), không còn bảng log. Lỗi của các lần cũ hơn không hiển thị.
- `sync_logs` vẫn được ghi/đọc nội bộ cho khóa chống chạy song song, trạng thái và thông báo lỗi; không migration, không xoá bảng.
- Nav: bỏ mục placeholder **Sao lưu & khôi phục** (không đổi requirement backup Phase 4 R-41).
- Không đụng `status_history` (R-13 vẫn hoãn).

## Ảnh hưởng

- Web: `components/layout/sync-status.tsx` (bỏ dialog), `components/sync/sync-screen.tsx` (bỏ bảng log), `components/sync/sync-run.tsx` (giữ loader/status; bỏ export LogTable nếu không còn dùng), `components/layout/sidebar.tsx` (bỏ mục sao lưu), test liên quan.
- Docs: `docs/DESIGN.md` reconcile bỏ lịch sử sync nếu đang mô tả.
- Không đổi API ( `GET /api/sync/status` giữ nguyên vì cần trạng thái).
