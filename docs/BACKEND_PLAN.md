# Talent Growth — Backend Plan

NestJS modular monolith; separate entrypoints `main.ts` (API), `worker.ts` (jobs). Shared domain modules without HTTP dependency. Prisma migrations separate from server startup. REST DTOs class-validator; AI outputs Zod. Avoid circular module imports; use explicit services/contracts.

## Suggested structure
```text
backend/src/
  main.ts
  worker.ts
  config/              # env validation, central fixed model mapping
  common/              # guards, errors, logging, request IDs
  prisma/
  auth/ users/ profiles/
  taxonomy/ projects/ evidence/ skills/ achievements/
  case-studies/ portfolios/ reviews/
  ai/                  # adapters, prompts, schemas, task handlers, evaluations
  queues/ outbox/ storage/ email/
  admin/ moderation/ audit/ settings/
  growth/ career-documents/ testimonials/ analytics/ recruiters/  # P1
```

## Module responsibilities
Auth owns credentials, OAuth state, token lifecycle and revocation. Profile owns editable personal data; taxonomy owns canonical skill/profession IDs. Projects own work records; Evidence owns upload lifecycle, validation, access, deletion and versions. Skills/Achievements own approved claims; AI owns generated drafts only. CaseStudies/Portfolios own revision approval and publication. Admin delegates domain changes to owning service, never bypasses invariants. Audit records sensitive changes. Storage wraps Cloudinary signed upload/restricted access/delete; Email wraps Brevo transactional API; both injectable for tests.

## Implementation sequence
1. Config validation, request IDs, error filter, Prisma, health and Redis. Unit test foundations.
2. Auth/RBAC/ownership, Brevo verification/reset and secure sessions. Seed roles.
3. Taxonomy and profile CRUD, project/evidence upload lifecycle; validate file bytes and quarantine. Cloudinary callback/receipt verification and cleanup.
4. Durable outbox + BullMQ workers, AI mock adapter then real SDK; task schemas and evaluation fixtures.
5. Review transactions, skill normalization, metrics, case studies, versioned publication and privacy invalidation.
6. Feedback rubric, admin usage/jobs/settings/moderation, end-to-end and security checks. P1 modules after release gate.

## Operational contracts
Job payload contains IDs not file bodies/secrets. Workers fetch authorized records, recheck consent and source version, use timeouts and bounded concurrency. Transactions for draft approval, publish, skill merge, outbox and token rotation. No external API call inside long DB transaction. Dedup webhook receipt and apply status changes idempotently. Use Pino structured redacted logs, trace requestId/jobId; health and readiness checks; shutdown drains jobs or allows safe recovery. Retry only transient failures; cancellation is cooperative. Reconcile Cloudinary orphans and job state periodically.

## Config inventory
DATABASE_URL, REDIS_URL, JWT_ACCESS_SECRET, refresh token signing secret if using JWT refresh, GOOGLE_CLIENT_ID/SECRET, CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET, BREVO_API_KEY/SENDER_EMAIL/SENDER_NAME, APP_ORIGIN, API_ORIGIN, provider-specific API keys after selection. Fixed model IDs belong in central code mapping, not admin settings. `.env.example` contains names/placeholders only. Separate secrets by environment. No live vendor integrations have been implemented in this planning pack.
