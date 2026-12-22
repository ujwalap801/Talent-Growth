# TalentGrowth

TalentGrowth turns private project evidence into an approved case study and public portfolio. Review page-linked skill suggestions, edit the draft, and choose what to publish.

## Run locally

Requires Node.js 22.12+, npm, and a running Docker engine with Compose. The mock demo needs no provider keys. Python is required for live PDF analysis.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
docker compose up -d --wait
npm.cmd run db:generate
npm.cmd run db:migrate
```

Run **npm.cmd run dev:api** and **npm.cmd run dev:web** in separate terminals. Open [TalentGrowth](http://localhost:5173) and check [API readiness](http://localhost:3000/health/ready). MySQL and Redis use host ports 3307 and 6380. On shells without npm.cmd, use npm.

## Demo

1. Register, open the verification link printed in the API terminal, and complete onboarding.
2. Save a project draft and attach the [bundled lesson-plan PDF](fixtures/classroom-water-quality-lab.pdf).
3. Grant consent, start analysis, review the suggestions, edit the case study, and approve it.
4. Open **Manage portfolio**, preview and publish, then open the public link in a signed-out window.

The mock worker uses the exact bundled sample. To analyze other text-based PDFs, set up Python and a live provider using the [AI guide](docs/implementation/AI_INTEGRATION.md). Google sign-in and Brevo mail are optional. Configure the Google callback at the frontend origin followed by /api/v1/auth/google/callback. See the [admin walkthrough](docs/implementation/ADMIN_WALKTHROUGH.md) for local admin setup.

## Repository layout

| Path | Purpose |
|---|---|
| apps/web | React, TypeScript, Vite and Tailwind frontend |
| apps/api/src | NestJS REST API, Zod validation, cookie sessions, access checks and BullMQ worker |
| apps/api/prisma | MySQL schema and migrations |
| scripts | Smoke tests, Python PDF extraction, local admin bootstrap |
| fixtures | Synthetic demo evidence |
| docs/implementation | Feature walkthroughs, design coverage and manual QA |

MySQL persists job state and Redis runs the BullMQ queue. The live worker checks citations against extracted page text. The published URL serves an approved snapshot while source files remain private.

## Verify

With Compose services running and migrations applied:

```powershell
npm.cmd run typecheck
npm.cmd run build
node scripts/smoke-accounts.mjs
```

The smoke suite starts a separate API on port 3051 and creates synthetic accounts in the local database. It exercises the account-to-publication and moderation flow with mock AI. The [manual QA guide](docs/implementation/MANUAL_QA.md) covers browser and live provider checks.

The app runs locally. OCR, image analysis, production file storage and scanning, and hosting remain future work.
