# Talent Growth — Security and Privacy Plan

## Threat controls
| Threat | Control / verification |
|---|---|
| Account takeover | Argon2id, throttling, neutral auth responses, verified OAuth subject, rotate refresh tokens and revoke reuse family |
| CSRF/session theft | Secure HttpOnly cookies, SameSite policy, CSRF token and Origin verification, TLS, explicit CORS |
| Cross-user access | Owner/role policy in service queries, deny-by-default, tests across every ID endpoint |
| Privilege escalation | Super-admin role grants, audited actions, case-scoped moderator access |
| Upload abuse | Size and MIME allowlist, actual file signature checks, scan/quarantine, decompression/page limits, isolated FFmpeg/OCR processes |
| Cloudinary leakage | Restricted delivery, signed short-lived access, server-verified asset ownership; test raw PDF and image URLs with unauthenticated client |
| XSS/injection | DTO validation, ORM parameterization, sanitized rich text, safe URL schemes, CSP; no model-generated executable code |
| SSRF | P0 external links stored only; no arbitrary fetching; future allowlist and network restrictions |
| Prompt injection | Untrusted content delimiters, no model tools/write access, strict schemas and source validation |
| AI data exposure | Consent, local minimization/redaction, provider retention review, no raw evidence in logs, restricted service credentials |
| Cost abuse | Per-user/task budgets, rate limit, queue concurrency, bounded retry and input length |
| Webhook forgery | Provider-supported authentication, replay/dedup receipt, strict schema |
| Publication race | Transactional snapshot, revocation and source validity checks; invalidate caches and dependent claims |

## Data lifecycle
Private by default. Explicitly select published evidence; warnings for student/minor/client/confidential data. Obtain rights and permissions; use synthetic material for demo. Consent before external AI transfer; user can withdraw consent and stop future processing. Delete account revokes sessions/public access immediately; queue asset and derivative deletion; reconcile failures; backups expire per documented policy. Actual retention periods, jurisdiction and vendor retention terms are unresolved; do not claim regulatory compliance before review. Downloaded copies cannot be recalled.

## Operations
Separate service credentials by environment, never commit `.env`; rotate compromised keys, audit privilege changes and retries. Log request/job IDs without tokens, raw prompts, signed URLs or private documents. Incident playbook: contain, revoke credentials, preserve minimal logs, assess exposure, notify according to policy/law, fix and retest. P0 release requires security test evidence and confirmed vendor settings.
