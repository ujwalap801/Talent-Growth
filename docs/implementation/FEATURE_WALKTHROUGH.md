# Feature walkthrough

## Start the app

From the repository root, install dependencies, start Docker Compose, generate Prisma Client, and run the migrations. Start the API and web app in separate terminals. Open http://localhost:5173 and check http://localhost:3000/health/ready. See the [project README](../../README.md) for the commands and environment settings.

For the most repeatable local demo, use `AUTH_DEV_EMAIL=true`, `EVIDENCE_DEV_STORAGE=true`, and `AI_DEV_MOCK=true`, then restart the API. Use the exact bundled `fixtures/classroom-water-quality-lab.pdf`. The worker checks its SHA-256 digest, so re-exporting or altering the PDF changes eligibility.

| Step | What you do | What the app does |
|---|---|---|
| 1. Register and verify | Open `/register`, submit an email and password, then open the verification link. For local email, copy the link from the API terminal. | Stores an Argon2id password hash and issues an expiring, single-use verification token. Verification activates the account. Brevo can deliver the link when configured. |
| 2. Sign in and onboard | Sign in and choose a profession, specialization, experience, goal, and unique portfolio slug. | Creates a session with HTTP-only cookies. Saves the professional profile and opens `/app/dashboard`. A duplicate slug returns a conflict. |
| 3. Create a draft project | Go to **Projects → New project**. Add a title and any context, dates, role, approach, or outcome, then save. | Creates an owner-scoped project in MySQL. The library supports search and status filters. Archiving makes the draft read-only. |
| 4. Attach evidence | Upload the bundled PDF in the project editor. | Accepts PDF, JPEG, and PNG up to 10 MB each for local storage, with up to 10 files per project. It checks the file signature, stores the bytes privately in MySQL and starts the file in quarantine. |
| 5. Analyze the fixture | Enable consent on the PDF and select **Analyze or open review**. | Records consent, queues an analysis through BullMQ and Redis, and returns a job the UI polls. The mock branch returns fixture excerpts. The live adapter extracts text from a text-based PDF after explicit consent and verifies page citations in the AI output. |
| 6. Review the skills and case study | Open the AI review, accept, edit, or reject each suggestion, then switch to **Case study editor**. Save or approve the case study. | Stores the original suggestions and human review separately. The review stays private. Only accepted original skill names can appear as evidence-backed on the public snapshot. |
| 7. Preview and publish | Open **Manage portfolio**, select one approved case study, choose the theme and section order, opt in to publishing your headline and biography if desired, preview, then confirm publishing. | Checks the preview is current and publishes a snapshot at `/u/<slug>`. It includes approved case-study text and allowed profile fields and skills. Evidence files and private review notes stay private. |
| 8. Verify public access | Open the public link in a signed-out browser window. Then choose **Unpublish** in your workspace and refresh the link. | Returns the public snapshot while published and a 404 after unpublishing. Removing the supporting evidence, withdrawing consent, or archiving the project also removes public access. |

## Other professional features

| Screen | What you can do |
|---|---|
| **Profile** `/app/profile` | Update your private headline, biography, experience, education, certifications, achievements, and links. |
| **Skills** `/app/skills` | Add or remove self-declared skills. See AI suggestions and evidence-backed skills with links to the source review. |
| **Feedback** `/app/portfolio/feedback` | See weighted documentation checks for your profile and latest approved case study. The score reflects documentation completeness. |
| **Settings** `/app/settings` | Change email opt-in, revoke sessions, export profile and project metadata as JSON, or close a password account with confirmation. Closure disables access, revokes sessions, and removes the publication. File export, permanent purge, and Google-only account closure are pending. |
| **Public report** `/u/<slug>` | Submit a report on a published portfolio or its featured case study. The admin reviews the report. |

Google sign-in is shown when both OAuth credentials are configured. A password account with the same email continues to use its password. Live AI configuration is selected by backend environment variables. Scanned PDF and image analysis, production upload safety scanning, and Cloudinary storage remain pending.

For moderator and administrator actions, see the [Admin walkthrough](ADMIN_WALKTHROUGH.md).
