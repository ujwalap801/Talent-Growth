# Talent Growth — System Architecture

## Decisions
Modular monolith with separately runnable API and worker processes sharing typed domain services. MySQL is durable source of truth; Redis is disposable queue/cache infrastructure, not publication authority. Cloudinary stores assets; Brevo sends email. No RAG, agents or microservices.

```mermaid
flowchart LR
 Browser[React SPA] -->|HTTPS REST cookies| API[NestJS API]
 API --> DB[(MySQL)]
 API -->|signed upload authorization| Browser
 Browser -->|restricted upload| Media[Cloudinary]
 API --> Q[(Redis BullMQ)]
 API -->|outbox records| DB
 Q --> W[NestJS workers]
 W --> DB
 W --> Media
 W --> AI[Configured AI APIs]
 W --> Email[Brevo]
 Email -->|authenticated webhook| API
 API -->|published snapshot| Public[Public portfolio]
```

## Components and boundaries
| Component | Responsibilities |
|---|---|
| API | Authentication, RBAC/ownership, DTO validation, CRUD, publication, signed media access, job submission |
| Worker | Parse/OCR/media preprocess, AI requests, validate outputs, email, cleanup, retry |
| MySQL | Accounts, taxonomy, projects, versioned evidence, approved records, drafts, jobs, audit, outbox |
| Redis | BullMQ queues; separate logical cache or separate Redis deployment when needed; queue instance noeviction |
| Cloudinary | Restricted evidence, public selected derivatives only where appropriate, asset reconciliation |
| AI adapter | Central model mapping, task schemas, prompts, provider capability checks |
| Brevo adapter | Transactional messages, delivery records and authenticated webhook handling |

## Upload sequence
1. API validates owner, project, MIME/size request and creates pending upload record. Generate signed restricted upload parameters with server-owned asset identifier; never expose secret.
2. Browser uploads; API verifies asset metadata against Cloudinary server-side, actual bytes/type and scan status via worker. Direct upload does not imply trusted content.
3. Mark ready only after validation; reject/quarantine invalid assets; cleanup orphaned pending objects. Consent is required before AI transfer.
4. Access is through authorized endpoint issuing short-lived permitted delivery or proxying; confirm actual Cloudinary delivery controls for PDFs and raw files. Public routes resolve explicitly selected assets only; no permanent unrestricted URLs for private evidence.

## AI and data consistency
API writes AIJob and outbox entry in same DB transaction. Dispatcher enqueues using deterministic job ID; repeated dispatch safe. Worker claims job using conditional update, checks source version/consent/ownership, performs task, validates and writes AIResult draft in transaction. Recheck cancellation/deletion before commit. Reconciliation repairs stuck jobs and outbox retries. External API exactly-once cannot be guaranteed; record attempts and bound retries to manage duplicate costs.

## Publication
Separate editable working records and immutable publication snapshot. Publish transaction validates approved fields and source visibility, generates revision and sets current pointer. Public reader checks active account and portfolio pointer. Source removal/unpublish immediately disables affected public references and invalidates cache; issue fresh authorized delivery only. Downloaded copies cannot be recalled.

## Deployment and resilience
Docker Compose: web, api, worker, mysql, redis; optional reverse proxy. Persistent volumes, migrations as one-off step, readiness checks and graceful shutdown. Separate API and worker concurrency; bound payloads/timeouts; no provider secrets in frontend. Use same-site HTTPS deployment where possible; precise CORS and CSRF controls. MySQL backup and restore drills; document asset retention and deletion reconciliation. Health endpoints expose no secrets. Track queue depth, job age, DB errors, external latency and estimated spend. Structured logs with correlation IDs and redaction.

## Proposed targets
Non-AI reads p95 <500 ms at documented demo load; enqueue acknowledgement <2s after ready input. Benchmark AI durations before setting SLO. Scale worker independently; add DB indexes based on query plans. No production hosting or vendor quotas finalized.
