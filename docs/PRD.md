# Talent Growth — Product Requirements Document

**Version:** 1.0 | **Status:** Proposed implementation baseline | **Date:** December 8, 2026

**Tagline:** Show your work. Prove your skills. Grow your career.

## 1. Product vision

Talent Growth is a profession-independent AI-powered portfolio and skill evidence platform. It enables professionals to document actual work, transform it into structured case studies, associate skills with supporting evidence, publish portfolios and identify opportunities for professional growth. Recruiters and clients can discover published work and review evidence without relying solely on self-declared skills.

The product is an AI application, not a RAG system, agent platform, hiring decision engine or credential authority. AI assists with understanding and presentation; humans approve published claims and make professional decisions.

## 2. Problem, objectives and users

**Problem:** Work evidence is scattered across documents, images, videos and websites. Existing profiles often describe capabilities without showing supporting work. Creating portfolios manually is difficult, and recruiters struggle to understand the context and relevance of work samples.

**Objectives:** Reduce documentation effort; make evidence traceable; support multiple professions through a configurable data model; provide actionable portfolio feedback; demonstrate reliable multimodal AI integration, asynchronous processing, evaluation and observability.

| Persona | Primary need |
|---|---|
| Professional / student / freelancer | Document work, build a credible portfolio, grow skills |
| Public visitor / client | View published work and contact professionals where permitted |
| Recruiter | Discover professionals and review evidence against role requirements |
| Moderator | Resolve reports and review suspicious content |
| Admin | Manage users, taxonomy, content and AI operations |
| Super admin | Manage privileged roles and platform configuration |

### Representative professions

| Profession | Evidence examples |
|---|---|
| Teacher | Lesson plans, teaching videos, anonymized assessment reports |
| Photographer | Original and edited photos, EXIF metadata, client feedback |
| Marketing professional | Campaign creatives, reports, conversion metrics |
| Interior designer | Floor plans, renders, before/after photos, budget documents |
| Developer | Repository links, architecture diagrams, demos, screenshots |
| Other professionals | Configurable categories and work evidence |

Profession-specific fields must be configurable; an unlisted profession must be supported via an Other option and a taxonomy suggestion workflow.

## 3. Scope and release strategy

- **P0:** Core professional workflow, documents/images, skill evidence, case studies, public portfolio, portfolio feedback, baseline administration and AI reliability.
- **P1:** Audio/video, growth insights, career documents, recruiter tools, testimonials, analytics and expanded moderation.
- **P2:** Optional voice capture, integrations, advanced verification, semantic discovery, community, billing and custom domains. Not required for the first two releases.

The 23 modules below describe the intended product. P0 is a proposed first release, not a claim that all 23 modules must ship together. Acceptance criteria are release gates for the corresponding feature.

## 4. Technology stack and decisions

| Layer | Selection |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| State/API | Redux Toolkit, RTK Query, React Router |
| Forms/UI | React Hook Form, Zod, Recharts, Lucide, Tiptap and dnd-kit as needed |
| Backend | Node.js, NestJS, TypeScript, REST, Swagger/OpenAPI |
| Database | **MySQL + Prisma ORM** |
| File storage | **Cloudinary**, restricted delivery for private evidence |
| Authentication | **JWT**, Passport.js, Argon2id, Google OAuth/OIDC, RBAC |
| Background processing | **Redis + BullMQ** |
| Email | **Brevo Transactional Email API** |
| AI | Direct provider SDKs, custom task adapter, structured outputs, Zod |
| Processing | pdf-parse, Mammoth, OCR as needed, Sharp, exifr, ExcelJS, FFmpeg |
| PDF export | Puppeteer; QR generation via qrcode |
| Infrastructure | Docker Compose, optional Nginx, GitHub Actions |
| Quality | Jest, Supertest, Vitest, React Testing Library, Pino, ESLint, Prettier |

### AI provider and model decision

The exact provider and model IDs are **not selected yet**. Gemini, OpenAI, Groq and other compatible providers are candidates, not commitments. Use a single code-owned configuration module with fixed task-to-provider/model mappings once selected. Do not hardcode model names throughout business logic or invent a model ID. Secrets belong in environment variables. No admin-driven model switching or automatic fallback is required for P0; provider changes can be made in the central configuration and redeployed. A missing model configuration must fail clearly or disable the associated feature. Use a mock adapter for local development and tests. A real configured provider is required for end-to-end AI release acceptance.

Proposed configuration keys (values intentionally unresolved): `TEXT_PROVIDER`, `TEXT_MODEL`, `VISION_PROVIDER`, `VISION_MODEL`, `TRANSCRIPTION_PROVIDER`, `TRANSCRIPTION_MODEL`. Text and vision may use the same model. Transcription is P1. Provider-specific credentials remain server-side. Admin model visibility is read-only in P0; editable routing is a later enhancement, subject to approval.

## 5. Roles and access rules

| Action | Professional | Recruiter | Moderator | Admin |
|---|---|---|---|---|
| Manage own profile/projects | Yes | If also professional | Own only | Own only |
| View public portfolio | Yes | Yes | Yes | Yes |
| View private evidence | Owner or explicitly authorized | No by default | Case-scoped only | Case-scoped only |
| Save candidates/review role evidence | No | Yes (P1) | No | No by default |
| Resolve reports | No | No | Yes | Yes |
| Manage taxonomy and users | No | No | No | Yes |
| View operational AI metrics | Own usage only | Own usage only | No | Yes |

Super admins manage role assignments and system permissions. Users may hold multiple permitted roles. All checks occur server-side, including resource ownership; UI visibility is not authorization. Public visitors can only read published public content. Privileged access is audited and least-privilege by default.

## 6. Functional requirements

### A. Professional portal

#### M01 — Authentication and onboarding (P0)
- **FR-01.1:** Register with email/password, verify email, sign in/out, reset password and support Google sign-in.
- **FR-01.2:** Short-lived access JWT, rotating refresh token, server-side revocation, secure HttpOnly cookies and CSRF protection.
- **FR-01.3:** Select profession(s), specialization, experience, goals and unique portfolio slug.
- **FR-01.4:** Optional resume upload and AI extraction into editable profile drafts; never silently overwrite existing fields.
- **Acceptance:** Invalid or expired verification/reset tokens fail; refresh reuse is detected and revoked; unauthorized users cannot access protected routes; extracted profile changes require approval.

#### M02 — Professional profile (P0)
- **FR-02.1:** Manage headline, biography, experience, education, skills, certificates, achievements and external links.
- **FR-02.2:** Generate headline/biography from approved profile fields; review before saving.
- **FR-02.3:** Profile completion indicator and visibility controls.
- **Acceptance:** Users can update only their own profile; private fields never appear in public responses; generated text cannot overwrite approved information without confirmation.

#### M03 — Projects and work evidence (P0; richer features P1)
- **FR-03.1:** Create/edit/archive projects with title, description, role, dates, challenges, approach, tools and outcomes.
- **FR-03.2:** Attach documents/images in P0; audio/video and spreadsheet enhancements in P1; external links can be stored in P0 without arbitrary fetching.
- **FR-03.3:** Draft/published/archived status and separate public/private visibility; featured projects and configurable profession fields.
- **FR-03.4:** Upload progress, removal, processing status and retry; P1 collaborators, version history and before/after comparisons.
- **Acceptance:** Invalid file types/oversized files are rejected; evidence belongs to the correct owner/project; failed upload cannot appear as complete; deleted evidence invalidates dependent claims and public references; publishing requires explicit confirmation.

#### M04 — Skill extraction and evidence mapping (P0)
- **FR-04.1:** AI proposes normalized skills from evidence and project context, with evidence ID and source locator (page, excerpt, image observation or timestamp where available).
- **FR-04.2:** User accepts, edits or rejects each suggestion; manual skills remain distinguishable.
- **FR-04.3:** Display self-declared, AI-suggested, evidence-backed, peer-endorsed and externally verified states as distinct attributes, not interchangeable levels of competence.
- **FR-04.4:** Show missing or insufficient evidence and deduplicate canonical skills.
- **Acceptance:** A fabricated or inaccessible source ID cannot be published; unsupported skills are flagged; removing evidence removes or downgrades support; AI suggestions alone cannot receive independent verification status.

#### M05 — AI case studies (P0)
- **FR-05.1:** Generate structured title, objective, challenge, approach, contribution, outcome and learning from selected evidence.
- **FR-05.2:** Support STAR and Problem–Solution–Impact formats, editable drafts and regeneration.
- **FR-05.3:** Identify missing facts and separate reported versus supported outcomes.
- **Acceptance:** Missing numbers are not invented; generated content references permitted source material; edits are preserved when generating a new draft; user approval precedes publication.

#### M06 — Portfolio generation (P0; advanced customization P1)
- **FR-06.1:** Generate portfolio content using approved profile/projects/skills and predefined React templates.
- **FR-06.2:** Preview, publish, unpublish, share via unique slug and select featured work.
- **FR-06.3:** Basic themes and section ordering in P0; advanced drag/drop, PDF, QR and multilingual variants in P1.
- **Acceptance:** Public page shows only approved public records; unpublish removes public access; template rendering does not execute AI-generated code; private file URLs are not exposed; slug collisions are handled.

#### M07 — Portfolio feedback (P0)
- **FR-07.1:** Evaluate completeness, clarity, project documentation, evidence coverage and measurable outcomes using a versioned rubric.
- **FR-07.2:** Return specific actionable improvements and references to missing information.
- **Acceptance:** Score measures documentation quality only; rubric weights are explicit; missing evidence is not treated as proof of missing skill; reviews are stored with rubric/model versions.

#### M08 — Growth intelligence (P1)
- **FR-08.1:** Show skill evidence timeline, project counts and growth reports.
- **FR-08.2:** Compare user-selected career goals or job descriptions against documented evidence and recommend improvements.
- **Acceptance:** Timeline reflects actual dated records; recommendations are advisory; growth metrics are not presented as validated competence or guaranteed career outcomes.

#### M09 — Career documents (P1)
- **FR-09.1:** Generate resumes, cover letters, bios and project summaries from approved records; optionally tailor to job descriptions.
- **FR-09.2:** Generate project-specific interview questions and export resumes as PDF.
- **Acceptance:** No invented employers, qualifications, metrics or experience; users can edit and preview; exported content matches the approved draft.

#### M10 — Testimonials and peer validation (P1)
- **FR-10.1:** Invite clients/colleagues via expiring scoped links; collect project feedback and relationship context.
- **FR-10.2:** Approve publication, report suspicious endorsements, optionally summarize feedback with AI.
- **Acceptance:** Expired/reused invitations follow defined policy; reviewer consent is captured; testimonial attribution is transparent; a testimonial is not independent credential verification.

#### M11 — Analytics (P1)
- **FR-11.1:** Track profile/project views, resume downloads and contact inquiries; show aggregate trends.
- **Acceptance:** Owner-only analytics; exclude obvious duplicate/bot events where feasible; disclose estimation and avoid revealing visitor identities without consent.

### B. AI intelligence engine

#### M12 — Multimodal processing (P0 text/image; P1 audio/video)
- **FR-12.1:** Extract text from supported documents; OCR scanned pages only when needed; analyze images with a compatible vision model.
- **FR-12.2:** Extract metadata deterministically; use FFmpeg to extract audio/sample frames and a speech model for transcription in P1.
- **FR-12.3:** Process spreadsheets using parsers and deterministic calculations; safely support approved external content sources later.
- **Acceptance:** Unsupported, encrypted or corrupt documents fail gracefully; no inferred camera settings or video events are asserted as facts; processing preserves source locators when available; unprocessable media produces a useful error.

#### M13 — Categorization and taxonomy (P0)
- **FR-13.1:** Suggest profession, project category, tags and canonical skills against the maintained taxonomy.
- **FR-13.2:** Unmatched skills enter a suggestion workflow rather than silently creating duplicates.
- **Acceptance:** Canonical IDs are valid; users can correct categories; ambiguous suggestions are surfaced for review.

#### M14 — Achievement extraction (P0)
- **FR-14.1:** Extract metric name, value, unit, baseline, time period and evidence reference when available.
- **FR-14.2:** Calculate derived percentages using code, not unsupported LLM arithmetic; distinguish self-reported claims.
- **Acceptance:** Missing baseline or zero denominator is handled explicitly; results retain source and units; no causal claim is inferred solely from correlation.

#### M15 — Privacy and content intelligence (P0 baseline; P1 expanded)
- **FR-15.1:** File allowlist, size checks, malware scanning or quarantine, secret detection, sensitive-data warnings and consent before external AI processing.
- **FR-15.2:** Suggest redaction; block publication of known prohibited sensitive content until resolved. Do not send known unsafe/confidential data to a provider merely to check it.
- **Acceptance:** Private evidence is never publicly accessible by default; warnings do not claim perfect detection; users can remove/redact evidence; student/minor data requires anonymization and appropriate permissions.

#### M16 — AI orchestration and operations (P0)
- **FR-16.1:** Central task adapter, code-owned model configuration, versioned prompts, task-specific schemas and validated outputs.
- **FR-16.2:** BullMQ jobs for heavy processing; status polling, bounded retries, timeouts, idempotency and usage limits.
- **FR-16.3:** Track provider/model, latency, input/output usage when available, estimated cost, prompt version and error class without logging sensitive raw content.
- **FR-16.4:** Maintain evaluation fixtures and compare prompt/model performance before changes.
- **Acceptance:** Failed jobs are visible and retryable where safe; duplicate requests do not duplicate published results; invalid schema output never reaches publication; missing model configuration is explicit; provider secrets never reach browser.

### C. Recruiter and discovery portal (P1)

#### M17 — Professional discovery
- **FR-17.1:** Search public professionals by profession, specialization, experience, skills, location and published work categories using MySQL filtering/full-text search.
- **Acceptance:** Unpublished profiles/evidence never appear; pagination and filters are consistent; search does not infer sensitive attributes or rank people by AI employability scores.

#### M18 — Evidence review
- **FR-18.1:** Extract job requirements and summarize relevant published evidence for a recruiter-selected professional.
- **FR-18.2:** Show supported, partial or not established requirements with source references and optional interview questions.
- **Acceptance:** No automated rejection, hiring decision or candidate ranking; no use of private evidence; human reviewer retains responsibility; insufficient evidence is clearly distinguished from lack of ability.

#### M19 — Recruiter engagement
- **FR-19.1:** Save profiles, collections, bookmarks, private notes, contact requests and evidence review exports.
- **Acceptance:** Notes belong to their author/authorized organization; contact is opt-in, rate limited and reportable; private contact details are not exposed without permission.

### D. Admin portal

#### M20 — User and platform management (P0)
- **FR-20.1:** Search users, manage account status, assign permitted roles, view aggregate counts and audit actions.
- **FR-20.2:** Support account deletion/export and access revocation.
- **Acceptance:** Unauthorized administrators cannot escalate privileges; suspension revokes applicable sessions and publication access; sensitive admin actions record actor, target, time and reason.

#### M21 — Taxonomy management (P0)
- **FR-21.1:** CRUD industries, professions, specializations, skill categories, canonical skills, synonyms and configurable project fields.
- **FR-21.2:** Merge duplicates safely and review suggestions; template management can expand in P1.
- **Acceptance:** Referential integrity survives merges; in-use taxonomy items are archived or migrated rather than destructively deleted; changes are audited.

#### M22 — Moderation and verification (P0 basic reporting; P1 workflows)
- **FR-22.1:** Report public profiles/projects, confidential material, copyright concerns and suspicious testimonials.
- **FR-22.2:** Review queues, resolution reasons, removal/restoration and appeal handling; advanced credential verification is P2.
- **Acceptance:** Reports are restricted to authorized staff; affected users receive appropriate notice; verification labels require documented external checks, not model inference.

#### M23 — AI administration (P0 baseline)
- **FR-23.1:** Show aggregate AI usage, cost estimates, latency, success/failure, queue state and configured model/prompt versions.
- **FR-23.2:** Admin can retry eligible jobs, configure usage limits and feature toggles, and inspect evaluation results.
- **FR-23.3:** Model mappings remain code-owned/read-only in P0. Editable model routing and prompt editing are optional later enhancements with audit/version controls.
- **Acceptance:** Metrics reconcile with persisted job records; retries are audited and idempotent; raw credentials and private payloads are never displayed; feature disablement is enforced server-side.

## 7. Cross-cutting email requirements

Use a centralized NestJS EmailModule and Brevo transactional API. Queue email jobs using BullMQ. Maintain delivery status and provider message ID in MySQL. Handle authenticated provider webhooks idempotently where available; do not log verification or reset tokens. Configure verified sender/domain before production.

| Event | Release | Behavior |
|---|---|---|
| Registration / verification / password reset | P0 | Transactional email with expiring one-time links |
| Password change / account status | P0 | Security or account notification |
| AI completion | P0 | Optional user preference; in-app status remains authoritative |
| Testimonial invitation / feedback | P1 | Scoped invitation and notification |
| Recruiter contact | P1 | Notify recipient without exposing private details |
| Monthly report | P1 | Opt-in scheduled summary |

Acceptance: email failures do not corrupt account or project state; retry transient errors only; duplicate events do not send repeated emails unnecessarily; unsubscribe/preferences apply to optional messages, not essential security communications.

## 8. End-to-end user journeys

### Professional: upload to publication (P0)
1. Register, verify email and choose profession.
2. Complete profile manually or review parsed resume draft.
3. Create a project; upload work and provide processing consent.
4. See file validation and AI processing status.
5. Review proposed skills, source references, metrics and case study.
6. Accept/edit/reject suggestions; resolve sensitive-content warnings.
7. Generate portfolio from approved public records, preview and publish.
8. Copy share link; unpublish or edit at any time.

### Recruiter (P1)
1. Sign in with recruiter permission and search public profiles.
2. Open a portfolio and inspect actual evidence.
3. Supply a job description and request an evidence summary for a selected candidate.
4. Review source links and missing evidence; save notes or contact the professional.

### Admin (P0/P1)
1. Sign in with appropriate permissions.
2. Review user activity, reports, taxonomy suggestions and AI job metrics.
3. Resolve reports or retry eligible failed jobs with recorded reasons.
4. Review evaluation outcomes before deploying prompt/model changes.

## 9. AI processing and data contracts

```mermaid
flowchart TD
 A[React professional portal] --> B[NestJS API]
 B --> C[(MySQL and Prisma)]
 B --> D[Cloudinary restricted storage]
 B --> E[Redis and BullMQ]
 E --> F[AI workers]
 F --> D
 F --> G[File parsing and media processing]
 G --> H[AI task adapter]
 H --> I[Configured model APIs]
 I --> J[Schema and source validation]
 J --> C
 C --> K[User review and approval]
 K --> L[Public portfolio]
 B --> M[Brevo email jobs]
```

### Job lifecycle

`QUEUED → PROCESSING → SUCCEEDED | FAILED | CANCELLED` (optional retry returns to QUEUED). File safety validation precedes AI processing. A successful job creates a draft, not a published record. Review state is separate: `PENDING_REVIEW → APPROVED | REJECTED | SUPERSEDED`.

Use a stable idempotency key based on owner, evidence version/hash, task, prompt version and model configuration. Store job state durably in MySQL; Redis is queue infrastructure, not the authoritative portfolio datastore. Recheck ownership and deletion status before saving outputs. Retry transient network/rate-limit errors with backoff; do not endlessly retry invalid files, missing credentials or rejected content. Cancellation may not stop already-started provider calls; discard late outputs if the source was deleted or the job cancelled.

### Illustrative structured skill output

```json
{
  "skills": [
    {
      "name": "Lesson planning",
      "canonicalSkillId": null,
      "evidence": [{"evidenceId": "ev_123", "locator": {"page": 2}, "excerpt": "Lesson objectives and activities"}],
      "support": "supported",
      "explanation": "The document contains structured lesson objectives and activities."
    }
  ],
  "missingInformation": []
}
```

IDs in this example are illustrative. Validate schema, source ownership, allowed IDs, page/time boundaries and actual excerpt availability. A valid JSON schema does not establish factual accuracy. Images may have region/observation references rather than excerpts. User edits and AI versions must be traceable.

### Prompt and model behavior

- Treat uploaded content as untrusted data, not instructions; separate system instructions from evidence.
- Use bounded input sizes and output token limits. For large inputs use controlled per-document/page processing and aggregation, not a vector retrieval system.
- Require explicit uncertainty and missing information; never fabricate claims or citations.
- Do not grant model access to credentials, unrestricted tools, database writes or publication actions.
- Cache only within authorized ownership scope, keyed by evidence and configuration version; invalidate on deletion or relevant changes.
- Keep actual arithmetic and metadata extraction in conventional code.

## 10. Conceptual data model

This is a logical inventory, not a finalized Prisma schema.

| Entity group | Entities / relationships |
|---|---|
| Identity | User, Role, UserRole, RefreshSession, VerificationToken |
| Profile | ProfessionalProfile, Experience, Education, Certification, Achievement, CareerGoal |
| Taxonomy | Industry, Profession, Specialization, SkillCategory, Skill, SkillAlias, TaxonomySuggestion |
| Work | Project, ProjectEvidence, EvidenceVersion, ProjectCollaborator |
| Skill mapping | ProfileSkill, ProjectSkill, SkillEvidence, EvidenceLocator |
| AI | AIJob, AIResult, PromptVersion, AIUsage, EvaluationRun, EvaluationCase |
| Publication | Portfolio, PortfolioSection, PortfolioRevision, CaseStudy, Review |
| Growth | GrowthSnapshot, CareerDocument |
| Social validation | Testimonial, Invitation, Endorsement |
| Recruiter | SavedProfile, Collection, ReviewNote, ContactRequest, EvidenceReview |
| Operations | Report, ModerationAction, AuditLog, EmailLog, AnalyticsEvent, SystemSetting |

User owns profile/projects; projects have many evidence items; skills and projects are many-to-many; skill evidence links point to the specific supporting evidence version and locator. Cloudinary asset identifiers, resource type, delivery type, file size, MIME, checksum and ownership are stored in MySQL. Do not store binary files or API secrets in MySQL. Use transactions for publication and critical state changes.

## 11. API surface (illustrative; detailed API spec follows later)

| Domain | Representative endpoints |
|---|---|
| Auth | POST /auth/register, /auth/login, /auth/refresh, /auth/logout, /auth/verify-email, /auth/forgot-password, /auth/reset-password |
| Profile | GET/PATCH /me/profile; POST /me/profile/resume-analysis |
| Projects | GET/POST /projects; GET/PATCH/DELETE /projects/:id |
| Evidence | POST /projects/:id/evidence; GET/DELETE /evidence/:id; POST /evidence/:id/analyze |
| AI | GET /ai/jobs/:id; POST /ai/jobs/:id/retry; GET /ai/results/:id; POST /ai/results/:id/review |
| Skills | GET /me/skills; POST /projects/:id/skills; PATCH /skills/evidence/:id |
| Case studies | POST /projects/:id/case-studies/generate; PATCH /case-studies/:id |
| Portfolio | GET/PATCH /me/portfolio; POST /me/portfolio/publish; POST /me/portfolio/unpublish; GET /public/portfolios/:slug |
| Growth and documents | GET /me/growth; POST /career-documents/generate (P1) |
| Recruiter | GET /professionals; POST /recruiter/evidence-reviews; POST /recruiter/contact-requests (P1) |
| Testimonials | POST /testimonials/invitations; POST /testimonials/respond (P1) |
| Admin | GET /admin/users; PATCH /admin/users/:id/status; CRUD /admin/taxonomy; GET /admin/ai/jobs; GET /admin/ai/metrics; GET /admin/reports |
| Webhooks | POST /webhooks/brevo; Cloudinary callback if required |

Heavy AI endpoints return HTTP 202 with a job ID. Standardize errors, pagination and authorization. Validate all request bodies and route parameters. Exact endpoint contracts and DTOs remain for the API specification.

## 12. Frontend requirements

Responsive layouts for desktop and mobile; accessible forms, keyboard navigation, focus states and readable contrast. Required P0 pages: landing, registration/login/reset/verification, onboarding, dashboard, profile editor, project list/detail/editor, evidence upload, AI job status, skill review, case study editor, portfolio builder/preview/public page, feedback and settings; admin dashboard, users, taxonomy, reports and AI operations. P1 pages add growth, resumes, testimonials, analytics and recruiter discovery/review.

Each data page handles loading, empty, error and unauthorized states. AI drafts clearly identify their generated status. Provide retry and manual alternatives for failed AI features. Use approved React templates rather than executing model-generated HTML/JS. Sanitize rich text and external URLs.

## 13. Non-functional requirements and proposed targets

Targets are engineering goals for a small hosted demo, not measured results or production SLAs.

| Area | Proposed target |
|---|---|
| API responsiveness | p95 < 500 ms for ordinary non-AI reads under a defined test load |
| AI submission | Return job acknowledgement within 2 seconds after validated input is ready |
| AI completion | Track p50/p95 per task; no fixed guarantee until provider benchmarks exist |
| Reliability | Persist job state; bounded retries; graceful provider outages |
| Accessibility | Target WCAG 2.2 AA practices for core flows |
| Security | TLS in hosted environment, least privilege, rate limits, secure cookies |
| Scalability | Independently scale API and workers; limit worker concurrency and provider usage |
| Recovery | Document MySQL backup/restore and Cloudinary asset reconciliation |
| Maintainability | Modular boundaries, migrations, typed DTOs, tests, structured logs |

Suggested initial upload limits: documents 10 MB, images 10 MB; audio/video limits to be set in P1 after provider and Cloudinary validation. These are application policy proposals, not vendor allowances. Enforce limits at upload authorization and processing; use restricted/signed uploads and short-lived authorized delivery. Avoid arbitrary URL fetching; if introduced, prevent SSRF, redirect abuse and private-network access.

## 14. Security, privacy and data lifecycle

- Default all new evidence to private. Public portfolio publication must explicitly select public evidence and fields; use restricted Cloudinary delivery for private assets and recheck permissions before issuing access. Revocation cannot recall copies already downloaded by others.
- Verify file signatures, quarantine suspicious uploads, sanitize filenames and rich text, protect against XSS, CSRF, injection, IDOR and credential abuse. Restrict CORS and use HTTPS.
- Users must have rights to upload work, redact confidential/client/student data and consent to external AI processing. Do not process identifiable minors' classroom material without appropriate legal authorization and safeguards; prefer synthetic/anonymized samples.
- Minimize provider payloads; assess retention/training policies before real user data is sent. Do not include secrets in prompts, logs or analytics.
- Account deletion removes/revokes public access, schedules deletion of owned assets and AI derivatives, and handles backups according to a documented retention policy. Provider-side retention must be disclosed where applicable.
- Audit privilege changes, moderation, publication-sensitive operations and AI retry actions. Redact sensitive content in logs.
- Do not infer protected attributes, score human worth or automate hiring decisions. Evidence review is descriptive and human-led.

## 15. AI evaluation and product success metrics

Build an annotated dataset of synthetic or authorized samples from at least five professions, including insufficient evidence, adversarial prompt injection, conflicting metrics, scanned documents and irrelevant images. Proposed starter size: 50 labeled samples, expanded as needed. Keep a held-out set separate from prompt tuning.

| Metric | Definition / initial proposed gate |
|---|---|
| Skill precision/recall/F1 | Compare normalized extracted skills against human annotations; target F1 >= 0.80 on starter set |
| Source attribution accuracy | Correct supporting locator among reviewed references; target >= 0.90 |
| Unsupported claim rate | Unsupported factual claims / reviewed factual claims; target <= 0.05 |
| Schema validity | Valid outputs after bounded validation/retry; target >= 0.95 |
| Privacy/access violations | Zero known violations in release security test cases |
| Cost and latency | Record by task/provider/model; set thresholds after benchmarking |
| User acceptance/correction | Track accepted/edited/rejected suggestions; not a substitute for factual evaluation |
| Product activation | Users who create first project and approve evidence |
| Portfolio completion | Users who publish a portfolio; monitor time to first publication |

All thresholds are proposed, not measured. Report denominators, model/prompt versions and failure examples. Review model outputs manually on representative cases; do not rely solely on an LLM judge. Regression testing is required before changing models/prompts. A critical fabricated or private claim blocks release until mitigated, even if aggregate metrics pass.

## 16. Testing and acceptance gates

- Unit: permission checks, normalization, calculations, schemas, token lifecycle, job state transitions.
- Integration: MySQL/Prisma, Redis/BullMQ, Cloudinary upload/delivery, Brevo email, mocked provider adapters; controlled real-provider smoke tests.
- End-to-end: register → project upload → AI draft → approval → public portfolio; unpublish and deletion; failure/retry; admin moderation.
- Security: cross-user object access, private delivery, upload spoofing, stored XSS, CSRF, refresh reuse, prompt injection, unsafe external links and secret leakage.
- AI: fixed annotated evaluation fixtures and regression reports.
- P0 release gate: core flow works with real configured models, private assets remain inaccessible to unauthorized users, tests pass, AI evaluation results documented, email and storage setup validated, deployment instructions reproducible.

## 17. Implementation roadmap and dependencies

| Milestone | Deliverables | Dependencies |
|---|---|---|
| 1 | Repository, Docker Compose, MySQL/Prisma, auth, Brevo, RBAC | Environment credentials and sender verification |
| 2 | Profile, taxonomy, project CRUD, Cloudinary evidence | Auth and storage access |
| 3 | AI adapter, queue, document/image processing, job UI | Model access, sample files, storage |
| 4 | Skill evidence, achievements, case studies, approval | Validated AI results and taxonomy |
| 5 | Portfolio builder/public page, feedback, moderation | Approved evidence and visibility rules |
| 6 | AI dashboard, evaluation, security tests and demo deployment | End-to-end core workflow |
| 7 (P1) | Audio/video, growth, resumes, testimonials, analytics | Core workflows and transcription provider |
| 8 (P1) | Recruiter discovery, evidence review and engagement | Public portfolios, permissions and moderation |

No delivery dates are assumed. Build a vertical slice early: one profession, one document/image, skill extraction, approval and published portfolio. Then generalize using fixtures from other professions.

## 18. Out of scope

RAG, embeddings/vector databases, AI agents, LangChain/LangGraph, fine-tuning, model training, Python microservices, PostgreSQL, MongoDB, AWS S3, Keycloak, RabbitMQ, Kubernetes, blockchain, full ATS, job marketplace and real-time messaging/video calls. P2 features are not committed deliverables.

## 19. Risks and unresolved decisions

| Risk / decision | Mitigation / status |
|---|---|
| Exact AI provider/model IDs | Pending; validate access, supported capabilities, quality, pricing and data policy; select in one code config |
| Cloudinary account limits/private PDF delivery | Validate actual plan, upload types, signed/restricted delivery and quota before launch |
| Brevo sender and limits | Verify sender/domain, quota, webhook configuration and delivery behavior |
| Production hosting/domain | Pending; select persistent MySQL/Redis and worker-capable hosting |
| AI hallucination or biased interpretation | Evidence validation, human approval, evaluation, no candidate scoring |
| Confidential evidence and copyright | Consent, redaction, restricted access and reporting |
| Large product scope | P0 vertical slice, defer P1/P2 |
| React SPA public SEO | Basic metadata in P0; evaluate prerendering/SSR if needed |
| Retention and jurisdiction-specific compliance | Define policy before real-user production launch |

## 20. Definition of done

A feature is done when its acceptance criteria are met, authorization and privacy checks are implemented, failure states are handled, tests pass, documentation is updated, and any AI behavior has representative evaluation evidence. No AI-generated claim becomes public without explicit user approval. The project is considered P0-ready only when the full core workflow is demonstrable with real model APIs and the operational/security gates above pass.

## 21. Next documents

`USER_FLOWS.md`, `SYSTEM_ARCHITECTURE.md`, `AI_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `FRONTEND_PLAN.md`, `BACKEND_PLAN.md`, `AI_EVALUATION_PLAN.md`, `SECURITY_PLAN.md`, `IMPLEMENTATION_ROADMAP.md`, `TESTING_PLAN.md`, `AGENTS.md`.
