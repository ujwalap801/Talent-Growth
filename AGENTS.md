# Talent Growth — Coding Agent Instructions

Read docs/PRD.md first; it is the product baseline. Read relevant architecture, database, API, security and test plans before editing. Supporting documents are proposed implementation details; surface conflicts instead of silently changing scope.

## Non-negotiable stack
React/TypeScript/Vite, Tailwind/shadcn, Redux Toolkit/RTK Query; NestJS REST, MySQL/Prisma, Cloudinary, JWT/Passport/Argon2id, Redis/BullMQ, Brevo. No RAG, vector DB, agents, Keycloak, RabbitMQ or microservices in initial release. Exact AI model/provider IDs unselected: central code-owned mapping only, mock adapter in tests, never invent IDs or admin model switching.

## Rules
- Implement P0 vertical slice first; do not expand to P1 without explicit direction.
- Never commit secrets; use .env.example placeholders. Private evidence by default, server-side owner/RBAC, consent before external AI processing.
- AI drafts require human approval; source attribution validated; no invented claims or hiring scores. No arbitrary external URL fetching.
- Use migrations, typed DTOs, Zod AI contracts, durable job state and idempotency. Do not expose raw ORM rows, private URLs or provider payloads.
- Before each task identify relevant PRD requirements, propose minimal changes, implement and run applicable tests. Report actual results and remaining blockers. Do not claim tests or deployments succeeded unless verified.
- Update affected docs when contracts change. UI references in GOOGLE_STITCH_PROMPTS.md are proposed; use accessible components and preserve functional states.

## First task
Scaffold local workspace and Docker Compose, then implement identity and one teacher upload-to-publication vertical slice. Do not configure a real provider until credentials and model IDs are chosen.
