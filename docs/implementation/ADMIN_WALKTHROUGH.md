# Admin walkthrough

## Create the first local super admin

1. Run the API migrations and start TalentGrowth. Register an account and verify its email.
2. From the repository root, run the command with that verified email. The script requires an active verified account and refuses to create another initial super admin.

   ```powershell
   node scripts/bootstrap-admin.mjs "your-verified-email@example.com"
   ```

3. Sign in again because the bootstrap revokes the account's existing sessions. Open [Administration](http://localhost:5173/admin), or use the **Administration** link from the signed-in dashboard.

| Role | Access |
|---|---|
| Professional | Own professional workspace and public portfolio. Admin API access is denied. |
| Admin | Overview, users, taxonomy, reports, mock and fixture AI operations, and audit. Can manage eligible professional accounts. |
| Super admin | All admin views, plus granting and removing the regular admin role and managing eligible regular admin accounts. The app protects super-admin accounts from these user-management actions. |

The API checks the signed-in user's current role and status. Admin mutations record the successful action, actor, target, and timestamp in the same transaction. User actions, report resolutions, and AI retries also record the submitted reason.

## Admin screens

| Route | Workflow | What changes |
|---|---|---|
| `/admin` | Review counts for accounts, projects, open reports, and AI queue activity. | Read-only overview. |
| `/admin/users` | Search by name or email, select an available action, and supply a reason. | Suspension revokes sessions and removes the publication. Reactivation allows sign-in again. A super admin's role grant or removal revokes target sessions. |
| `/admin/taxonomy` | Add or edit entries and toggle whether they are active. | Saves entries to the flat catalog and rejects duplicates of the same type. Onboarding is separate from this catalog. |
| `/admin/reports` | Read the report, choose dismiss or unpublish, then enter a resolution reason. | Dismissal resolves the report. Unpublishing checks the reported publication version, removes public access, and applies a hold to that reviewed case study. |
| `/admin/ai` | View the configured adapter, job counts, and recent status. Enter a reason to retry an eligible failed job. | Requeues the job within retry limits when the owner, draft, and consent are still eligible. The screen exposes job metadata. |
| `/admin/audit` | Filter recent entries by action, actor, target, or date. | Read-only activity log. |

## Try a report end to end

1. Publish a case study from a separate professional account. Open its `/u/<slug>` page in a signed-out window.
2. Choose **Report this portfolio**, select the target and reason, and enter a short synthetic example.
3. As an admin, open **Reports**, locate the slug, and choose **Unpublish reported portfolio** with a reason.
4. Refresh the public link and confirm it is unavailable. Open **Audit log** and look for the report unpublish entry.
5. Return to the owner account and confirm that the held case study is unavailable for publication.

The local workflow currently covers one initial super admin, a flat taxonomy, report dismissal or removal, and fixture job status and retries. Production admin provisioning, taxonomy hierarchy and merges, report restoration and appeals, and live AI cost and latency dashboards are pending.
