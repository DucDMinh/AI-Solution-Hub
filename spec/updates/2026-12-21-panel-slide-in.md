# Spec Update — CR-074 · Hiệu ứng trượt khi mở bảng Xem nhanh và Xem đầy đủ

- **Ngày** 2026-12-21
- **Phiên bản** 23.5.0 → 23.6.0 (MINOR)
- **Test scope** 92 → 93
- **Trigger** `feature-update` (ADDITIVE, UI)
- **Trạng thái** Đã triển khai; Reviewer xem `.context/review-reports/feature-panel-slide-in-phase-1-task-01-round-1-review.md`.

Nguồn yêu cầu: user qua `/change` (spec/changes/2026-12-21-panel-slide-in.md). User chốt qua câu hỏi (2026-12-21): chỉ hiệu ứng mở, không hiệu ứng đóng; chỉ trượt khi người dùng bấm; 220 ms ease-out. Mốc kiểm scope: `origin/staging` (scope 92) nên cấp 93.

## Requirements

- **R-55 (THÊM 1 mục)** — "CR-074 — Hiệu ứng mở": bấm mở thì bảng Xem nhanh và Xem đầy đủ trượt vào từ mép phải (khoảng 220 ms; nền mờ hiện dần khoảng 180 ms), tôn trọng `prefers-reduced-motion`. Không hiệu ứng khi bảng tự mở (Home mở sẵn bài đầu), khi mở thẳng hoặc tải lại `/solutions/[id]` (R-24), khi đổi bài trong bảng đang mở hay bài trước/sau, và khi đóng.
- R-24: không đổi.

## Ảnh hưởng

- `quick-view.tsx` (cờ trượt chốt lúc mount, `open.manual`), `full-view-panel.tsx` (cờ chốt ở render đầu: từ slot, không có bảng khác sống, không vừa đóng trong 300 ms), `globals.css` (token `--animate-panel-in`, `--animate-scrim-in`), `app-shell.tsx` (`overflow-x-clip` tránh cuộn ngang khi bảng trượt ở xl).
- Không đổi `use-quick-view.ts` (CR-071), bố cục CR-073, focus, Esc/X/Back.
