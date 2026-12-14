# CR-058 — Mỗi thẻ một màu riêng, thẻ mới tự được gán màu

**spec_version:** 17.0.0 → 18.0.0 (MAJOR) · **test scope:** 67 → 68 · **Trigger:** feature-update.

User yêu cầu ngày 2026-12-14: mỗi thẻ hiện có mang một màu không trùng, thẻ mới tự được gán màu. Chi tiết: `spec/changes/2026-12-14-tag-unique-colors.md`.

**Requirements:**
- SỬA R-18: màu riêng cho mọi definition; tạo definition cho thẻ chỉ có trong dữ liệu; thời điểm gán.
- SỬA R-35: từ chối màu trùng, bỏ "Không màu", các nơi hiện chấm màu.
- §13: chú thích mục 11, thêm mục 35.

**Vì sao MAJOR:** đảo hai quy tắc đã phát hành (thẻ được phép không màu; thẻ chỉ có trong dữ liệu không có definition).

**Ảnh hưởng:** API thẻ và đồng bộ, Quản lý thẻ, thẻ giải pháp, bộ lọc Thư viện, Chi tiết. Không đổi schema, không migration; dữ liệu `color_hex` trống hoặc trùng được gán lại.
