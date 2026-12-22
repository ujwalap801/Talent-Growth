# Talent Growth — REST API Specification

**Base:** `/api/v1`; JSON unless multipart/upload; UUID IDs; ISO UTC timestamps. This is a proposed contract for OpenAPI/DTO implementation, not a running API. JWT HttpOnly cookies, CSRF header on unsafe requests, RBAC and owner checks. Public endpoints require no account. List default 20/max 100, stable sort (createdAt,id), cursor pagination `{items,nextCursor}`. Errors `{error:{code,message,fieldErrors?,requestId}}`; no stack traces. 400 invalid, 401 unauthenticated, 403 forbidden, 404 inaccessible/unknown resource, 409 conflict, 413 size, 415 type, 422 unprocessable, 429 limit, 503 unavailable. Create 201, delete 204, async 202 `{jobId,status,statusUrl}`. `Idempotency-Key` for job creation/publish; version field for edits. Return allowlisted DTOs, never raw ORM rows.

## P0 endpoints
| Method / path | Request / response | Access |
|---|---|---|
| POST /auth/register | email,password,name → neutral acknowledgement | public |
| POST /auth/verify-email | token → success | public |
| POST /auth/resend-verification | email → neutral acknowledgement | public |
| POST /auth/login | email,password → user summary + cookies | public |
| GET /auth/google / GET /auth/google/callback | state/nonce/PKCE OAuth redirect | public |
| POST /auth/refresh | refresh cookie → rotated cookies | session |
| POST /auth/logout | revoke session, clear cookies | session |
| POST /auth/forgot-password | email → neutral acknowledgement | public |
| POST /auth/reset-password | token,newPassword | public |
| GET /auth/me | id, roles, onboarding status | authenticated |
| GET /taxonomy/professions | industry/search filter → paginated list | public |
| GET /taxonomy/skills | category/search → list | authenticated |
| POST /taxonomy/suggestions | type,label → suggestion | authenticated |
| PATCH /me/profile | Phase 1 onboarding fields: profession, specialization, yearsExperience, goal, slug | owner |
| GET/PATCH /me/profile (full profile planned) | profile fields, version → profile | owner |
| POST /me/profile/resume-analysis | evidenceId → job | owner |
| POST /me/profile/bio/generate | tone,approved field IDs → job | owner |
| GET/POST /me/experiences | list/create experience | owner |
| PATCH/DELETE /me/experiences/:id | fields/version or remove | owner |
| GET/POST /me/education | list/create education | owner |
| PATCH/DELETE /me/education/:id | fields/version or remove | owner |
| GET/POST /me/certifications | list/create certification | owner |
| PATCH/DELETE /me/certifications/:id | fields/version or remove | owner |
| GET/POST /projects | filters or title,professionId,description → project | owner |
| GET/PATCH/DELETE /projects/:id | project detail/edit/archive or delete | owner |
| POST /projects/:id/evidence | name,mime,size,kind → pending evidence + signed upload parameters | owner |
| POST /me/evidence | same for resume evidence | owner |
| POST /evidence/:id/complete | upload receipt → validation job | owner |
| GET/DELETE /evidence/:id | metadata or delete/invalidate | owner |
| POST /evidence/:id/access | authorized short-lived delivery | owner or permitted public reference |
| POST /evidence/:id/analyze | consent version, task → job | owner |
| PATCH /evidence/:id/visibility | visibility,version | owner |
| GET /ai/jobs/:id | status,progressStage,errorCode,resultId | owner |
| POST /ai/jobs/:id/retry | eligible failed job → 202 | owner |
| POST /ai/jobs/:id/cancel | cancellation request | owner |
| GET /ai/results/:id | draft,source manifest,review status | owner |
| POST /ai/results/:id/review | version,per-item decisions and edits → reviewed draft and approved domain records | owner |
| GET /me/skills | normalized skills, evidence state | owner |
| POST /projects/:id/skills | skillId,optional approved locator IDs | owner |
| PATCH /skills/evidence/:id | review decision/support change | owner |
| POST /projects/:id/case-studies/generate | approved source IDs,format → job | owner |
| PATCH /case-studies/:id | draft content,version → updated draft | owner |
| POST /case-studies/:id/approve | version → approved revision | owner |
| GET/PATCH /me/portfolio | template/theme/sections/version | owner |
| POST /me/portfolio/generate | approved project IDs,template → job | owner |
| POST /me/portfolio/publish | version,selected evidence IDs,confirmation → slug/revision | owner |
| POST /me/portfolio/unpublish | version → status | owner |
| GET /public/portfolios/:slug | sanitized published snapshot | public |
| GET /public/portfolios/:slug/evidence/:id | authorized published evidence delivery | public if selected |
| POST /me/portfolio/reviews | current draft/version → job | owner |
| GET /me/portfolio/reviews | reviews with stale indicator | owner |
| POST /reports | targetType,targetId,reason | public/rate-limited |
| GET/PATCH /me/settings | preferences | owner |
| POST /me/export | reauth → export job | owner |
| DELETE /me/account | reauth/confirmation → deletion request | owner |
| GET /admin/users | filters → user summaries | admin |
| PATCH /admin/users/:id/status | status,reason | admin |
| PUT /admin/users/:id/roles | roleIds,reason | super admin |
| GET/POST /admin/taxonomy/:type | list/create allowed type | admin |
| PATCH/DELETE /admin/taxonomy/:type/:id | edit/archive | admin |
| POST /admin/taxonomy/skills/:id/merge | targetSkillId,reason | admin |
| GET /admin/taxonomy/suggestions | filter | admin |
| POST /admin/taxonomy/suggestions/:id/review | decision,canonicalId | admin |
| GET /admin/reports | status filters | moderator/admin |
| POST /admin/reports/:id/resolve | action,reason | moderator/admin |
| GET /admin/ai/jobs | status/task filters, redacted metadata | admin |
| POST /admin/ai/jobs/:id/retry | reason → job | admin |
| GET /admin/ai/metrics | date range,task → aggregates | admin |
| GET /admin/ai/config | read-only provider/model/prompt versions | admin |
| PATCH /admin/settings/:key | permitted limit/toggle,version,reason | admin |
| GET /admin/audit-logs | filters | authorized admin |
| GET /admin/evaluations | run summaries | admin |
| POST /webhooks/brevo | authenticated provider event → acknowledgement | provider |

## P1 endpoints
`GET /me/growth`, `POST /me/growth/review`, `GET /career-documents`, `POST /career-documents/generate`, `PATCH /career-documents/:id`, `POST /career-documents/:id/export`, `POST /testimonials/invitations`, `POST /testimonials/respond`, `PATCH /testimonials/:id/approval`, `GET /me/analytics`, `GET /professionals`, `POST /recruiter/evidence-reviews`, `GET /recruiter/evidence-reviews/:id`, `GET/POST /recruiter/saved-profiles`, `DELETE /recruiter/saved-profiles/:id`, `GET/POST /recruiter/collections`, `POST /recruiter/notes`, `POST /recruiter/contact-requests`. Recruiter routes use recruiter permission; only published evidence is supplied for review. Invitation route uses scoped token. Add owner CRUD routes for P1 records as detailed DTOs are finalized.

## Example: upload then analyze
```json
{"name":"lesson-plan.pdf","mime":"application/pdf","size":128000,"kind":"document"}
```
201 response includes `evidenceId`, signed upload fields and expiry; client uploads directly to restricted Cloudinary target. Completion endpoint verifies receipt using server-side API; validation worker marks ready. Analyze request `{ "consentVersion":"v1", "task":"document_analyze" }` returns 202.
```json
{"jobId":"job_demo","status":"QUEUED","statusUrl":"/api/v1/ai/jobs/job_demo"}
```
Polling returns `status`, `progressStage`, `resultId` only when successful; no fictional percentage. Review request includes `version` and decisions `{itemId,action,editedValue?}`; backend validates source ownership/locator and materializes approved items transactionally. Retry creates a new attempt or returns same active job; no duplicate approved records.

## Contract rules
Validate file size/type and ownership before signing; never accept arbitrary remote URL to fetch. Webhook authentication must match Brevo supported mechanism and dedup event. Public responses exclude drafts, private fields, internal storage IDs and private notes. Admin config does not expose keys or allow model switching. DTOs and generated OpenAPI are implementation deliverables; this design has not been validated against a live server.

## Local Phase 2 implementation

The local project list and editor use the owner-scoped /api/v1/projects and /api/v1/projects/:id routes. The list returns the current user's projects for client-side search and status filtering. POST /api/v1/projects/:id/archive makes a draft read-only.

POST /api/v1/projects/:id/evidence accepts multipart/form-data with one file field in development. It returns allowlisted metadata for a private quarantined file. PATCH /api/v1/projects/:id/evidence/:evidenceId/consent accepts a consent boolean. DELETE on the same evidence route without the consent suffix removes the attachment and returns 204. The production signed upload, validation, analysis and delivery routes in the P0 table remain planned.

## Local Phase 3 implementation

POST /api/v1/projects/:projectId/evidence/:evidenceId/analyze creates or returns the existing mock job. GET /api/v1/ai/jobs/:id returns status and the private result for its owner while consent is active and the project is a draft. POST /api/v1/ai/jobs/:id/retry requeues an eligible failure. PATCH /api/v1/ai/jobs/:id/review saves decisions and an editable case study with optional explicit approval. The original result is preserved separately from the human review. Removing evidence or withdrawing consent removes the job and its review.

## Local Phase 4A implementation

GET /api/v1/portfolio returns eligible approved case studies and publication status for the signed-in owner. POST /api/v1/portfolio/preview accepts analysisId, theme and firstSection and returns the allowlisted public content with a previewToken. POST /api/v1/portfolio/publish requires that token and returns 409 if the preview no longer matches. DELETE /api/v1/portfolio/publication unpublishes and returns 204. GET /api/v1/public/portfolios/:slug serves the published snapshot without authentication or exposes a 404 when inaccessible. Drafts, original evidence metadata, raw assets, and private review data are excluded from the snapshot.

## Local Phase 4B implementation

GET/PATCH /api/v1/me/profile/details reads or updates private profile details. GET /api/v1/me/skills lists manual skills and AI-derived suggestions. POST /api/v1/me/skills/manual adds a self-declared skill and DELETE /api/v1/me/skills/manual/:id removes an owned manual skill. GET /api/v1/me/portfolio-feedback evaluates the versioned workspace documentation checklist. The /api/v1/me/settings routes support reading preferences and sessions, updating email opt-in, revoking owned sessions, exporting account metadata, and closing the account after password confirmation. Closure immediately revokes access and publication; permanent deletion and file export remain planned.

## Local Phase 5 implementation

GET /api/v1/admin/{overview,users,taxonomy,reports,ai,audit} provides bounded admin views. PATCH /api/v1/admin/users/:id accepts an action and reason. Only super admins may grant or remove admin access. POST/PATCH /api/v1/admin/taxonomy maintains catalog entries. POST /api/v1/public/portfolios/:slug/reports accepts public reports with an allowed target and reason. PATCH /api/v1/admin/reports/:id records dismissal or unpublishes the reported version and applies a moderation hold. POST /api/v1/admin/ai/:id/retry requeues eligible mock jobs. Successful admin mutations write an audit entry in the same transaction.

## Release integration routes

GET /api/v1/auth/providers advertises Google availability without exposing secrets. GET /api/v1/auth/google initiates the OIDC code flow. The same-origin callback at /api/v1/auth/google/callback exchanges the code, verifies the identity token and issues the usual TalentGrowth session cookies. Existing password accounts require a separate account-linking flow. Register, resend-verification and forgot-password can deliver through Brevo when the local email adapter is disabled.
