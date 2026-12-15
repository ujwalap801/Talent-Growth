# Talent Growth — Project Summary

**Tagline:** Show your work. Prove your skills. Grow your career.

Talent Growth transforms professional work into evidence-backed portfolios for any profession. Professionals upload documents and images (P0), later audio/video and spreadsheets (P1). AI extracts skills, source references and outcomes; users approve or reject drafts before publication. Recruiters later discover published work and inspect evidence against requirements without automated hiring decisions.

## Scope
- P0: authentication, onboarding, profile, projects, restricted evidence, AI analysis, skills, case studies, portfolio publishing, portfolio feedback, taxonomy, basic moderation and operations.
- P1: multimedia expansion, career growth, resumes, testimonials, analytics, recruiter discovery and review.
- P2: optional integrations, semantic discovery, advanced verification and community; not committed.

## Stack
React/TypeScript/Vite, Tailwind/shadcn, Redux Toolkit/RTK Query, NestJS REST, MySQL/Prisma, Cloudinary, Redis/BullMQ, JWT/Passport/Argon2id, Brevo, direct AI SDKs, Zod, Docker Compose. Model/provider IDs remain unselected; central code-owned mapping, no admin switching in P0.

## Success
A user can upload permitted work, review traceable AI output and publish a public portfolio without leaking private data. Evaluation measures extraction precision/recall, citation correctness, unsupported claims, cost and latency. See PRD.md for the 23 modules and acceptance criteria. No RAG, agents or vector database in initial scope.
