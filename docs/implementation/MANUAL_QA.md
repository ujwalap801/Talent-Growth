# TalentGrowth manual end-to-end QA

Each row is a separate test. Record Pass, Fail, or Blocked with the browser width, test account, steps, and actual result. Use separate browser profiles for signed-in users and a private window for the visitor. Run account closure and suspension last, on disposable accounts only.

## Setup and test personas

Start Docker Compose, apply the current migrations, and start both applications using the [project README](../../README.md). Check that http://localhost:3000/health/ready reports both database and Redis ready. Use the Google callback and provider setup already documented there. For Gemini, install the PDF parser, use AI_DEV_MOCK=false, and restart the API. Use two synthetic, selectable-text PDFs with different content. The bundled classroom lab can be the first sample. Do not use confidential work for a provider test. See [AI setup](AI_INTEGRATION.md).

| Persona | Account | Purpose |
|---|---|---|
| A · Maya, teacher | New verified email/password account | Full workflow, owns the first project and public portfolio |
| B · Leena, designer | Separate Google test account | Google onboarding, second PDF, and owner isolation |
| C · Ravi, moderator | Separate verified password account granted the regular admin role | Account management, taxonomy, reports, job retry, audit |
| D · Sam, super admin | Separate verified account bootstrapped locally | Role provisioning and protected administrator actions |
| E · Visitor | Signed-out private window | Public portfolio and reporting |
| F · Test account | Disposable password account | Suspension, reset, session revocation, and closure |

Set up C and D using the [admin guide](ADMIN_WALKTHROUGH.md). Give A and B different slugs. Keep a second signed-in window for F where available.

## Accounts and onboarding

| ID | Who | Steps | Expected |
|---|---|---|---|
| AUTH-01 | A | Register. Try signing in before opening the verification link. Open the link and sign in again. | The unverified account cannot sign in. The verified account can. |
| AUTH-02 | A | Reopen the used verification link and request a new one through the verification screen. | The used link is rejected, and the resend screen gives a neutral response. |
| AUTH-03 | F | Request password reset. Open the link, set a new password, try the old password, then try the new one. Open the reset link again. | Old password and used link fail. The new password works. Earlier sessions are revoked. |
| AUTH-04 | B | Continue with Google. Cancel once, then try again with a distinct test Google account. Sign out and sign back in. | Cancellation returns to sign-in with feedback. First sign-in opens onboarding. Returning sign-in opens the existing workspace. |
| AUTH-05 | B | If available, try Google sign-in using the email of a pre-existing password account. | The app does not automatically link the two identities. The existing password account remains accessible through password sign-in. |
| AUTH-06 | A, B | Enter an invalid slug and check availability for A's reserved slug from B. Save a unique valid slug as B. | Invalid values fail validation. A's slug is unavailable to B. A unique slug saves successfully. |
| AUTH-07 | E | Visit /app/dashboard and /admin directly while signed out. | The private workspace and admin data remain unavailable. |

## Projects, PDF evidence, and AI

| ID | Who | Steps | Expected |
|---|---|---|---|
| PRJ-01 | A | Create a draft, edit its title and outcome, search for it, and toggle project status filters. Reload. | Saved fields persist and the library filters match. |
| PRJ-02 | A | Upload the bundled PDF. Try a renamed invalid file and an oversized file separately. | The valid file shows progress and appears as private evidence. Unsupported uploads show a clear error. |
| PRJ-03 | A | Leave consent off after uploading. Grant consent, open Analyze, then cancel the confirmation. | No fresh analysis starts until consent and confirmation are given. |
| AI-01 | A | Confirm analysis on a fresh copy of the bundled PDF with live Gemini enabled. Review the result. | Status reaches a result or gives a useful failure. On success, provider/model and page references are visible. Quotes match the document pages. |
| AI-02 | B | Upload a different text-based PDF, consent, and analyze. Compare it with A's result. | Source evidence and AI draft sections reflect B's document. A's results never appear in B's workspace. |
| AI-03 | A | Try a scanned or image-only PDF. If testing a provider failure, use an isolated development configuration with an unavailable model, restore the valid model, then retry. | Scanned PDF shows a text-extraction error. A failed provider job can retry if attempts remain. No failed job is publishable. |
| AI-04 | A | Open a completed review, accept one skill, edit or reject another, and save the draft. Try to approve while a suggestion is undecided, then finish all decisions. | Draft saves and reopens. Approval requires all decisions and required draft fields. Edited names are not automatically published as evidence-backed. |
| PRJ-04 | B | Paste A's known private project and analysis URLs into B's browser. Then compare both project lists. | A's project and analysis stay unavailable to B. Published snapshots can still be viewed from their public URLs. |

## Publishing and professional settings

| ID | Who | Steps | Expected |
|---|---|---|---|
| PUB-01 | A | Approve the review, choose a theme and section order, preview, and publish. Include headline and biography for one preview, then regenerate with that option off. | The preview reflects the selected settings. Public content changes only after confirmation. Optional private profile text appears only when included. |
| PUB-02 | E | Open A's public URL and inspect it. Return to the same URL after A unpublishes. | The approved public snapshot is visible while published. Private files and review notes are absent. The link becomes unavailable after unpublish. |
| PUB-03 | A | Republish a throwaway test case study. Withdraw consent or remove its source. Repeat with a separate archived test project. | The associated public page becomes unavailable and the archived project is read-only. |
| WORK-01 | A | Edit profile details and add a manual skill. Try adding the same skill with different capitalization. | Profile changes persist privately. Manual skills are deduplicated and shown separately from AI suggestions and evidence-backed skills. |
| WORK-02 | A | Open portfolio feedback before and after completing profile and case-study fields. | The checklist reflects documentation changes and offers actions for incomplete items. |
| WORK-03 | F | Toggle email preferences, download account data, revoke a session from another browser window, then close the disposable account with its password. | Preference persists. Export contains account metadata without credentials. Revoked sessions lose access. Closed account cannot sign in. |

## Administrator and visitor

| ID | Who | Steps | Expected |
|---|---|---|---|
| ADM-01 | A, C, D | Visit /admin as A and C. As D, grant C regular admin, verify C must sign back in, then remove that role after the other admin tests. | A is denied. C gains or loses access after the role change, and existing sessions are revoked. |
| ADM-02 | C, F | Search for F, open account details, enter a reason and suspend F. Verify F cannot sign in. Reactivate F. | Suspension revokes access and removes any publication. Reactivation allows sign-in. |
| ADM-03 | C | Add a taxonomy entry. Try creating a duplicate, then edit and archive the original. | Duplicate fails, valid changes persist, and audit entries exist. |
| ADM-04 | E, C | E reports a published test portfolio. C opens the report drawer, dismisses one report, and unpublishes a second reported snapshot with a reason. | Dismissal leaves that publication visible. Removal takes the targeted publication offline and holds the reviewed case study. Audit records the action and reason. |
| ADM-05 | A, E, C | E reports a publication, A republishes an updated snapshot, and C tries to remove the older reported version. | A stale report cannot unpublish a different publication version. |
| ADM-06 | C, D | C attempts to change admin privileges, then D performs a permitted role change on a test account. | Regular admin cannot grant or remove the admin role. The permitted super-admin action is audited. |
| ADM-07 | C | Check AI operations and retry an eligible failed test job. Review the audit log and open its detail drawer. | Job status and retry eligibility are visible without raw evidence. A successful retry and its reason appear in the audit log. |

## Responsive and accessibility pass

Use 390 px and 1440 px to compare against the [V2 Stitch frames](https://stitch.google.com/projects/13582683720298849191?pli=1). Also check 320 px and tablet width. Walk through landing, sign-in, onboarding, projects, upload, AI review, publishing, public portfolio, reports, and every admin route. Inspect any long filename, slug, email address, citation and audit ID for wrapping. Verify there is no horizontal page scroll, important actions can be reached with the keyboard, form labels and errors are visible, and drawers close with Escape and return focus to their trigger.

The existing V2 frames cover the six primary user journeys. Use the original admin frames as the design reference for admin navigation and detail views. Successful local builds do not certify these manual scenarios. Mark live Google, Gemini, and Brevo cases Blocked if the corresponding test service is unavailable.
