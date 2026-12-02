# Maintain the foundation

Status: local review candidate. No stable release, remote repository or hosted deployment has yet been approved. Local candidate tags are for clean-provision verification only.

## Versions and upgrades

Use semantic versions. Tag only a verified commit, never working-tree state. Provision from that tag and record the source commit. Security fixes require an explicit learner notification and reviewed patch; framework upgrades are separate changes. Compare a learner's recorded source version with a newer base in a branch. Never overwrite their product files. Resolve conflicts with their business requirements, run verification and let the learner approve.

## Migration and rollback

The Drizzle schema records typed application tables; ordered SQL migrations additionally own provider-specific auth references, constraints, grants, RLS and storage policies. This deliberate split must be reviewed together. Do not apply Drizzle push to hosted data. Use additive migrations first, deploy compatible code, then remove old columns in a later release.

Code rollback restores a known Worker version. Schema rollback must not drop new user data; prefer a corrective forward migration. Before a destructive change, export and test recovery in an isolated environment. Database exports alone do not back up file contents or external OAuth credentials. The full backup/restore drill remains a release blocker and is not claimed as complete.

## Local isolation

The canonical preview uses Supabase project ID `coengineers-learner-base`, database port 21922, API port 21921, mail port 21923, Worker port 21924 and Vite port 21925. Provisioning assigns the copy a distinct Docker project and deterministic local ports, updating configuration, scripts, tests and documentation together. If those ports are already occupied, stop and choose a new destination rather than borrowing another application's services.

## Deployment gate

the founder explicitly requested local click-through approval before pushing. Do not create a release, push source or deploy before that approval. The intended remote is a **private** repository under the coengineers organisation. Confirm its visibility and owner after creation.

After approval, prove the learner-owned £0 Cloudflare/Supabase route, OAuth, RLS, files, quota/pause behaviour, backup recovery and CI. Separate local/UAT/production identity, files, database and secrets. Configure actual HTTPS origins and provider URLs; the checked-in loopback values must never serve a hosted app. No hosted service-role key is needed by the runtime.

Set `SUPABASE_PUBLISHABLE_KEY` to the project's publishable key or its legacy
`anon` key. A secret key or legacy `service_role` key in this field makes the
app refuse configuration and readiness. Keep privileged keys server-side.

Current hosted configuration and deployment automation are incomplete. The app is not yet W00 review-ready.
