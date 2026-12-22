# Stitch coverage

**Design implementation is incomplete.** The [Stitch project](https://stitch.google.com/projects/13582683720298849191?pli=1) has 25 frames. Each frame has a corresponding route, view, or form in the current code. Several are simplified, and two pairs of screens are combined into shared views. This inventory comes from the documented Stitch frames and frontend routes in the workspace. Visual fidelity across desktop and mobile has not been verified through a side-by-side browser pass.

| # | Stitch screen | Current implementation and gap |
|---|---|---|
| 1 | Sign in | `/login`. Basic account form, password reset link, and conditional Google button. |
| 2 | Onboarding | `/onboarding`. Profession list with Other, and an authenticated URL availability check before saving. |
| 3 | Overview | `/app/dashboard`. Live next action, draft and review counts, portfolio status, recent projects, and workspace navigation. |
| 4 | Project and evidence | `/app/projects/new` and `/app/projects/:id`. Working editor, upload progress, quarantine, and consent. Safety scanning and general evidence previews are pending. |
| 5 | AI skill review | `/app/analysis/:id`, skill tab. Source excerpts and accept, edit, reject actions. Analysis is limited to the synthetic PDF. |
| 6 | Case study editor | `/app/analysis/:id`, case study tab. Editable draft and source excerpts share the review page. |
| 7 | Portfolio preview and publishing | `/app/portfolio`. One featured case study, three themes, section ordering, optional headline and biography, preview, publish, and unpublish. |
| 8 | Public portfolio | `/u/:slug`. Editorial page with the published case study, accepted skills, and optional owner-approved headline and biography. |
| 9 | Landing | `/`. Hero, worked example, sample case studies across three professions, and the project-to-publication workflow. |
| 10 | Register | `/register`. Shared account form. |
| 11 | Verify email | `/verify-email`. Shared view for opening a link and requesting a new one. |
| 12 | Forgot password | `/forgot-password`. Account form with neutral request confirmation. |
| 13 | Reset password | `/reset-password`. Account form with link handling and password update. |
| 14 | Professional profile | `/app/profile`. Private profile fields and simple lists. Résumé import and AI profile drafting are pending. |
| 15 | Project library | `/app/projects`. Search, status filter, and project cards. |
| 16 | Skill inventory | `/app/skills`. Manual skills and source-linked suggestions in a simplified list. |
| 17 | Portfolio feedback | `/app/portfolio/feedback`. Weighted on-demand documentation checklist. |
| 18 | Account settings | `/app/settings`. Preferences, sessions, metadata export, and password-account closure. File export and permanent purge are pending. |
| 19 | Admin overview | `/admin`. Aggregate counts in simple cards. |
| 20 | Admin users | `/admin/users`. Search and an account drawer with role-appropriate actions. |
| 21 | Admin taxonomy | `/admin/taxonomy`. Flat active and archived catalog. Hierarchical taxonomy, suggestions, and merges are pending. |
| 22 | Admin reports | `/admin/reports`. Report list with a details and resolution drawer. Restoration and appeals are pending. |
| 23 | Admin AI operations | `/admin/ai`. Adapter, job status and retries. Usage, cost, latency, and evaluation views are pending. |
| 24 | Admin audit log | `/admin/audit`. Filterable recent events with an audit detail drawer. |
| 25 | Public report | Report dialog launched from the published page. |

A follow-up visual pass should compare each implemented screen against its named Stitch frame. The shared authentication and review screens still need a frame-by-frame visual check. The table records functionality gaps that depend on separate backend work.
