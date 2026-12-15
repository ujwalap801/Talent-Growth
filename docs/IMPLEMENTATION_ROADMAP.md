# Talent Growth — Implementation Roadmap

No dates assumed. Milestones are dependency gates, not calendar promises. Keep PRD P0/P1 boundaries.

| Milestone | Build | Exit gate |
|---|---|---|
| 0 | Repo, AGENTS.md, documentation, Stitch design, fixtures, CI | Core screens reviewed, project runs locally |
| 1 | Docker Compose, MySQL/Prisma, Redis, auth, RBAC, Brevo | Register/verify/login/refresh/reset tests |
| 2 | Taxonomy, profile, projects, restricted Cloudinary upload | Cross-owner and invalid file tests pass |
| 3 | Outbox/BullMQ, parsing, AI mock and real adapter | Document and image jobs complete or fail safely |
| 4 | Skill evidence, achievement, case study approval | Traceable sources, no unsupported auto-publication |
| 5 | Portfolio templates, preview/publication, feedback | Publish/unpublish and deletion privacy tests pass |
| 6 | Admin, taxonomy, reports, AI monitoring, evaluations | Metrics, audit, retry, all P0 gates pass |
| 7 (P1) | Audio/video/spreadsheets, growth, resumes, testimonials, analytics | Feature-specific acceptance tests |
| 8 (P1) | Recruiter discovery, role review, contact and collections | Public-only human-led review and access tests |

## First vertical slice
Teacher demo: verify account → create lesson plan project → upload synthetic PDF → extract skills → review source page → approve → generate case study → publish portfolio. Extend to photo and marketing samples only after working end-to-end. Do not build every CRUD module before testing the AI flow.

## Backlog and blockers
Select actual provider/model IDs before milestone 3 real-adapter gate; check Cloudinary restricted raw/PDF delivery and quotas before milestone 2; verify Brevo sender before milestone 1 release; choose hosting and retention policy before public launch. Recruiter and multimedia features remain P1. Each milestone updates docs, tests and demo fixtures; do not mark work complete without evidence.
