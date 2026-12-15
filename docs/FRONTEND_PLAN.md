# Talent Growth — Frontend Plan

React + TypeScript + Vite, Tailwind, shadcn/ui, React Router, Redux Toolkit and RTK Query. React Hook Form/Zod for forms. Server state in RTK Query; Redux slices only for UI preferences and complex local workflows; never store access tokens in localStorage. Cookie credentials and CSRF header on writes. Use one guarded refresh attempt on 401 with mutex; clear session state on failure.

## Route and screen inventory
| Route | Screen | Phase |
|---|---|---|
| / | Landing with sample work and CTA | P0 |
| /login, /register, /verify-email, /forgot-password, /reset-password | Auth states | P0 |
| /onboarding | Multi-step profession/profile/resume setup | P0 |
| /app/dashboard | Project and evidence overview, next actions | P0 |
| /app/profile | Editable professional sections | P0 |
| /app/projects | Search/filter project cards | P0 |
| /app/projects/new, /app/projects/:id | Project editor, attachments, analysis | P0 |
| /app/projects/:id/review/:jobId | Source-linked AI review workspace | P0 |
| /app/projects/:id/case-study | Draft editor and approval | P0 |
| /app/skills | Skill inventory and evidence details | P0 |
| /app/portfolio | Template, sections, preview and publishing | P0 |
| /app/portfolio/feedback | Rubric and recommendations | P0 |
| /u/:slug | Public portfolio | P0 |
| /app/settings | Privacy, sessions, email preferences, export/delete | P0 |
| /app/growth, /app/resumes, /app/testimonials, /app/analytics | Growth and supporting tools | P1 |
| /recruiter/discover, /recruiter/saved, /recruiter/reviews/:id | Recruiter workflow | P1 |
| /admin, /admin/users, /admin/taxonomy, /admin/reports, /admin/ai, /admin/audit | Admin shell, operations and review | P0 |

## Layout and reusable components
Professional shell: sidebar, breadcrumbs, global header, avatar, responsive mobile navigation. Recruiter and admin have distinct navigation and role labels. Public portfolio has no dashboard chrome. Components: ProjectCard, EvidenceUploader, EvidencePreview, EvidenceLocatorLink, JobStatus, SkillChip with source status, ReviewDecisionRow, CaseStudyEditor, MetricWithSource, PortfolioTemplate, PublishChecklist, RubricBreakdown, ConfirmDialog, DataTable, EmptyState, ErrorState. Use native controls or accessible shadcn primitives; keyboard alternatives for reorder. Never imply AI verification via badges.

## State and integration
RTK endpoints grouped auth/profile/projects/evidence/ai/portfolio/admin. Tag by entity ID; invalidate related project/skills/portfolio after approval. Poll active jobs only, stop on terminal state/unmount; visibility-aware backoff. Upload progress from transport; job progress from server stages. Preserve edits on failed saves; detect 409 and offer reload/merge. Optimistic UI limited to reversible low-risk interactions, not publication or approval. Sanitized rich text; external URLs restricted to safe schemes; no generated HTML execution.

## UX accessibility
Desktop review: source panel left, draft right; mobile tab or stacked view. All errors include recovery action. Screen-reader live announcements for job completion, focus management in dialogs, visible focus, contrast target AA, reduced motion. Use neutral status language: self-declared, AI-suggested, evidence-backed, endorsed, externally verified only when established. Public profile shows source visibility explicitly. Build P0 using fixtures from teacher, photographer, marketer and designer; see GOOGLE_STITCH_PROMPTS.md for screen design handoff.
