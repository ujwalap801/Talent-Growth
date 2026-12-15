# Talent Growth — AI Architecture

## Model policy
Exact AI provider and model IDs are intentionally TBD. A single code-owned task mapping contains fixed IDs once chosen; no runtime admin switching, no automatic fallback in P0. Secrets in environment variables. Mock adapter for tests; real adapter required for release. Text and vision may be the same model; speech P1. Choose after API access, data retention, structured output support, cost and sample evaluations.

```ts
type Task = 'resume_parse' | 'document_analyze' | 'image_analyze' | 'skill_extract' | 'case_study' | 'portfolio_generate' | 'portfolio_review' | 'bio_generate' | 'transcribe' | 'growth_review' | 'career_document' | 'role_evidence_review';
interface TaskConfig { provider: string; model: string; promptVersion: string; maxOutputTokens: number; timeoutMs: number; }
// Central code configuration: partial until model selection, validated at startup.
const taskConfig: Partial<Record<Task, TaskConfig>> = {};
```

## Task contracts
| Task | Inputs | Outputs | Release |
|---|---|---|---|
| Resume parse | Parsed text/pages | Proposed profile fields with sources | P0 |
| Document/image analysis | Authorized text/pages or image | Observations, source locators, category suggestions | P0 |
| Skill extraction | Observations and taxonomy candidates | Canonical skill proposals, evidence references, gaps | P0 |
| Achievement extraction | Evidence text and parsed metrics | Value/unit/baseline/period/source | P0 |
| Case study | Approved facts and evidence | Objective/challenge/actions/contribution/results/learning, missing facts | P0 |
| Bio/portfolio generation | Approved records | Structured copy and selected project IDs | P0 |
| Portfolio review | Portfolio draft, rubric | Criterion scores, reasons, actionable suggestions | P0 |
| Transcription | FFmpeg-extracted audio | Timestamped transcript | P1 |
| Growth/career documents | Approved profile and goal | Evidence gaps or editable document | P1 |
| Role evidence review | Selected public profile and job description | Requirement/source/status/questions, no ranking | P1 |

## Processing and safeguards
Document parser preserves pages; OCR only if necessary. For large inputs split by known page/size limits and aggregate all bounded segments; no retrieval/vector DB. Image analysis uses actual visible observations; EXIF is deterministic. Video P1 uses timestamps, sampled frames and transcripts; do not claim unseen events. Spreadsheets P1 parse cells and calculate metrics using code (zero denominator yields null). Extract text locally and screen secrets/PII before external transfer. Require user consent and approved provider data policy. Untrusted evidence is delimited as data, not instructions; model cannot invoke tools, write DB or publish.

## Structured contract example
```json
{"skills":[{"name":"Lesson planning","canonicalSkillId":null,"support":"supported","sources":[{"evidenceVersionId":"evv_demo","locator":{"page":2},"excerpt":"Lesson objectives and activities"}],"reason":"Structured objectives are present"}],"missingInformation":[]}
```
Validate Zod shape, allowed IDs, source ownership, version, page/time bounds, actual excerpt match, canonical taxonomy IDs and numeric ranges. Unknown IDs rejected; unsupported observations remain suggestions. No source means no evidence-backed label. Schema validity is not factual accuracy. Save original draft and edited/approved version separately.

## Worker design
Queues: evidence-validation, ai-analysis, ai-generation, email, maintenance. Job status QUEUED/PROCESSING/SUCCEEDED/FAILED/CANCELLED. Separate review status PENDING_REVIEW/APPROVED/REJECTED/SUPERSEDED. Key hash(owner, task, source versions, prompt/model, options); DB unique constraint. Record attempts; transient 429/5xx/network errors retry bounded with jitter and retry-after; invalid input/credentials/policy errors fail without retry. Cancellation discards late results. Concurrency and daily usage budgets controlled server-side. Store estimated costs with pricing version; unknown usage/cost is null, not zero. Cache scoped per owner and input version; revoke on deletion.

## Review rubric (proposed)
Completeness 20%, project documentation 25%, evidence coverage 30%, measurable outcomes 15%, clarity 10%. Each criterion 0–4 with explicit anchors; deterministic weighted sum. Allow not-applicable outcomes, renormalize applicable weights and disclose. Documentation quality only. Human approval of claims remains mandatory.

## Observability/evaluation
Store task/model/prompt/schema version, token counts if available, duration, status, error class, correction rate, cost estimate; no raw private input in logs. Compare labeled dataset outputs before model changes; see AI_EVALUATION_PLAN.md. Admin sees aggregate usage and read-only model identity; retry/limits/toggles audited.
