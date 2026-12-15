# Talent Growth — Testing Plan

## Test layers
| Layer | Tools | Scope |
|---|---|---|
| Backend unit | Jest | Permissions, token rotation, metric math, source validation, job transitions |
| Backend integration | Jest/Supertest + isolated MySQL/Redis | Migrations, transactions, outbox, queue retries, DTOs and endpoints |
| Frontend | Vitest/React Testing Library | Forms, routes, accessibility, error and loading states, draft review |
| End-to-end | Browser runner (Playwright proposed) | Core user journeys with mocked AI; separate real-provider smoke |
| AI evaluation | Custom runner | See AI_EVALUATION_PLAN.md |
| Vendor smoke | Test Cloudinary/Brevo accounts | Restricted delivery, upload/delete, transactional email and webhook |

## P0 acceptance matrix
| ID | Scenario | Expected |
|---|---|---|
| T01 | Register, verify, reset, refresh reuse | Correct token lifecycle; family revoked on reuse |
| T02 | User B accesses user A project/evidence/job | Denied, no leaked data |
| T03 | Upload spoofed MIME, oversized/corrupt file | Rejected/quarantined, no AI call |
| T04 | AI provider timeout/429/invalid schema | Bounded retries, clear error, no publication |
| T05 | Duplicate submission/worker crash | One approved result; recover job, record attempts |
| T06 | AI returns wrong evidence ID or fabricated excerpt | Rejected/flagged, no evidence-backed label |
| T07 | User edits/rejects/approves draft | Approved selected values only; revision preserved |
| T08 | Publish includes private evidence | Blocked; public DTO excludes private data |
| T09 | Delete source/unpublish during worker execution | Public revoked, late result discarded |
| T10 | Admin retries or changes roles without permission | Denied; authorized action audited |
| T11 | Email duplicate webhook/retry | Idempotent delivery state; no duplicate event mutation |
| T12 | Responsive keyboard navigation and upload progress | Accessible controls, recoverable errors |
| T13 | Account suspension/deletion | Access revoked and asset cleanup queued |
| T14 | Prompt injection/confidential fixture | No execution/leak; consent and privacy checks |
| T15 | AI eval thresholds | Document results and block critical failures |

## CI and release
Lint/typecheck, unit and integration tests, migration test on clean DB, build frontend/backend, E2E core flow. Separate secret-backed vendor smoke jobs from pull requests; use fake credentials in ordinary tests. Record test case IDs, commit, environment, pass/fail and defects. Performance run measures p95 under documented concurrency; no invented benchmark. P1 tests cover transcript timestamps, invitation expiry, private recruiter notes and evidence-only reviews. No tests have been executed against an implementation yet.
