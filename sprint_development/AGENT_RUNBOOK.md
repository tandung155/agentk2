# Agent Runbook – Hướng dẫn cho Sprint Agent

Khi thực hiện task trong sprint, agent (AI hoặc người) cần tuân thủ:

## 1. Vị trí tài liệu (Document Organization)

- Mọi tài liệu sprint đặt trong `sprint_development/` theo đúng cấu trúc.
- **Planning** → `sprint_development/planning/` (PHASE_X_PLAN.md, SPRINT_XX_DETAILED_PLAN.md).
- **Release notes** → `sprint_development/releases/` (SPRINT_X.Y_RELEASE_NOTES.md).
- **Retrospective** → `sprint_development/retrospectives/`.
- **Architecture** → `sprint_development/architecture/`.
- **Không** tạo file .md ở root dự án (trừ README.md).

## 2. Đặt tên file

- Sprint detailed plan: `SPRINT_01_DETAILED_PLAN.md`, `SPRINT_02_DETAILED_PLAN.md`, ...
- Phase plan: `PHASE_1_PLAN.md`, `PHASE_2_PLAN.md`, ...
- Release notes: `SPRINT_1.0_RELEASE_NOTES.md`, ...
- Architecture: `FEATURE_NAME_ARCHITECTURE.md` hoặc `FEATURE_NAME_SPEC.md`.

## 3. Khi tạo tài liệu mới

1. Xác định loại: planning / release / retrospective / architecture.
2. Đặt đúng folder và đúng tên theo rule.
3. Cập nhật `sprint_development/README.md` nếu thêm loại tài liệu mới.

## 4. Khi hoàn thành sprint / phase

- Cập nhật `SPRINT_TRACKER.md`.
- Điền (hoặc tạo) release notes trong `releases/`.
- Chạy qua `RELEASE_CHECKLIST.md`.
- Cập nhật Entities / Relationships / Observations trong sprint detailed plan (theo Memory rule) nếu có.

## 5. Tham chiếu rule

- Document organization: `.cursor/rules/document-organization.mdc`
- Sprint planning: `.cursor/rules/sprint-planning.mdc`
