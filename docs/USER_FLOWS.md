# Talent Growth — User Flows

Baseline: PRD v1.0; P0 first, P1 later. Every protected step checks role and ownership server-side.

## P0 professional journeys
| Flow | Steps | Alternative / failure |
|---|---|---|
| Registration | Register → verification email → verify → login → onboarding | Duplicate email: neutral response; expired link: resend; OAuth account linking requires verified ownership |
| Onboarding | Profession/Other → specialization → goals → slug → optional resume → review extracted fields → dashboard | Skip resume; edit manually; collision: choose another slug |
| Profile | Dashboard → edit profile → save → optional AI bio → approve | Preserve existing values; validation errors inline |
| Evidence | Projects → create draft → upload → consent → validation → ready → analyze | Invalid file: reject; failed upload: retry/remove; privacy warning: redact/replace |
| Analysis | Submit → queued → processing → result ready → review skills, metrics, categories → approve selected | Retry eligible failures; cancel; insufficient evidence marked; manual entry always available |
| Case study | Select evidence → generate → review source-linked draft → edit → approve | Missing facts shown as questions; regeneration creates new draft |
| Portfolio | Choose template → select approved sections and public evidence → preview → publish → copy link | Block invalid sources/private material; slug conflict; unpublish immediately |
| Feedback | Request review → see rubric and recommendations → open relevant editor → rerun | Show stale review when content changes; no competence score |
| Settings | Change password/preferences → manage sessions → export/delete account | Reauthenticate sensitive actions; deletion revokes sessions/public access |

```mermaid
flowchart TD
 A[Onboarding] --> B[Project draft]
 B --> C[Upload and validate evidence]
 C --> D{Consent and safety checks pass?}
 D -->|No| E[Redact or replace]
 E --> C
 D -->|Yes| F[Queue AI analysis]
 F --> G{Job succeeded?}
 G -->|No| H[Retry or manual entry]
 H --> I[Review draft]
 G -->|Yes| I
 I --> J[Approve skills and case study]
 J --> K[Portfolio preview]
 K --> L{Explicit publication approval?}
 L -->|Yes| M[Public portfolio]
 L -->|No| K
 M --> N[Unpublish or revise]
```

## P1 professional journeys
Growth: select goal → review dated evidence timeline → compare role requirements → recommended next projects. Career documents: choose approved facts → generate → edit → preview → PDF export. Testimonial: select project → send scoped invitation via Brevo → reviewer submits consented feedback → owner approves publication. Analytics: select date range → inspect aggregate views/downloads/inquiries. Audio/video: upload → FFmpeg processing → transcription/frame analysis → review source timestamps.

## Public and recruiter
Public visitor opens slug → views published snapshot → opens permitted asset → optional report/contact (contact P1). Unpublished/unknown slug returns indistinguishable 404. Recruiter P1: login → filters → selected profile → open evidence → supply job description → inspect supported/partial/not established requirements → save notes/collection → opt-in contact. No candidate score, rank or automated decision. Private notes never exposed to candidate/public.

## Admin and moderator
Admin dashboard → users → suspend/restore with reason → audit. Taxonomy → create/rename/archive → review suggestions → merge with transaction. Reports → triage → authorized case-scoped evidence → resolve/remove/restore → notify and audit. AI operations → inspect aggregate metrics/jobs → eligible retry with reason → monitor. Model/prompt versions read-only in P0; limits/toggles editable with audit. Super admin controls privileged roles.

## Common UI states
Loading skeleton, empty state with next action, validation error, 401 session recovery, 403 permission, 404 not found, 409 stale edit, 429 usage limit, 503 provider unavailable. Never show a failed AI job as published. Preserve draft input on recoverable errors. Mobile routes retain the same capabilities.
