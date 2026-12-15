# Talent Growth — Documentation Pack

Planning baseline for an AI-powered, evidence-backed professional portfolio platform. Start with `docs/PROJECT_SUMMARY.md` and `docs/PRD.md` (original supplied PRD preserved unchanged). P0 before P1.

## Reading order
1. PROJECT_SUMMARY.md → PRD.md → USER_FLOWS.md
2. SYSTEM_ARCHITECTURE.md → AI_ARCHITECTURE.md → DATABASE_SCHEMA.md → API_SPECIFICATION.md
3. FRONTEND_PLAN.md → DESIGN_SYSTEM.md → GOOGLE_STITCH_PROMPTS.md (copy master prompt, then screen batches)
4. BACKEND_PLAN.md → SECURITY_PLAN.md → AI_EVALUATION_PLAN.md → TESTING_PLAN.md
5. IMPLEMENTATION_ROADMAP.md → root AGENTS.md for Codex

## Open decisions
Exact AI providers/model IDs, Cloudinary account limits and private PDF delivery, Brevo sender configuration, hosting, retention policy and actual benchmark targets remain open. The visual baseline is approved in `docs/DESIGN_SYSTEM.md`. Database and API documents are design blueprints, not executed schemas or generated OpenAPI. No UI was generated, no code implemented and no vendor tests run. P0 model mapping fixed in code once selected, no admin switching. Proposed additions include UUIDs, durable outbox, snapshot publication, signed upload flow and API v1 prefix; review before coding.
