# Sprint Development – Hướng dẫn thư mục

Thư mục này chứa toàn bộ tài liệu phát triển theo sprint, tuân theo rule **Document Organization** (`.cursor/rules/document-organization.mdc`).

## Cấu trúc

```
sprint_development/
├── README.md                 # File này – hướng dẫn thư mục
├── SPRINT_TRACKER.md         # Theo dõi sprint đang chạy
├── RELEASE_CHECKLIST.md      # Checklist chất lượng trước release
├── AGENT_RUNBOOK.md          # Hướng dẫn cho Sprint Agent
│
├── planning/                 # Kế hoạch
│   ├── PHASE_1_PLAN.md
│   └── SPRINT_01_DETAILED_PLAN.md
│
├── releases/                 # Release notes
│   └── SPRINT_1.0_RELEASE_NOTES.md
│
├── retrospectives/           # Tổng kết phase / sprint
│   └── (PHASE_X_AUDIT_REPORT, COMPLETION_SUMMARY, ...)
│
└── architecture/             # Thiết kế kỹ thuật
    └── MULTI_AGENT_CONTENT_ARCHITECTURE.md
```

## Quy ước

- **Planning** → `planning/`: MVP, phase plan (PHASE_X_PLAN.md), sprint chi tiết (SPRINT_XX_DETAILED_PLAN.md).
- **Release notes** → `releases/`: SPRINT_X.Y_RELEASE_NOTES.md.
- **Retrospective** → `retrospectives/`: PHASE_X_AUDIT_REPORT.md, PHASE_X_COMPLETION_SUMMARY.md.
- **Architecture** → `architecture/`: FEATURE_ARCHITECTURE.md, FEATURE_SPEC.md.

Không tạo file .md ngoài thư mục này (trừ README.md ở root dự án). Mọi tài liệu sprint đặt đúng folder và đúng tên theo rule.
