# Ta-Te Production readiness

Audit date: 19 December 2026  
Scope: current Production Worker settings and source, Production and Preview D1 schemas/counts, and the feature branch. Production database rows and Worker code were not changed during this audit.

## Release status

**The Production backup, migration rehearsal, and email-vault migration gates have passed.** Migrations `0008_student_recordings.sql`, `0009_push_subscriptions.sql`, and `0010_email_vault.sql` were applied to Production on 17 December 2026. Migration `0011_owner_account_deletion.sql` was applied successfully on 19 December 2026; the `owner_account_deletion_challenges` table is present in Production. The application-level email-vault prepare / verify / finalize process was completed on 18 December 2026.

A fresh read-only Production query confirms that all three player email addresses are stored encrypted with lookup hashes and that no plaintext player or challenge email values remain. There are currently no email challenges. The current Production Worker version observed after PR #47 is `648bf80c-2fff-4edb-97cc-8cd44e7a586e`, receiving 100% of traffic.

Preview continues to use its separate D1 database and private recordings bucket. Preview data must never be copied into Production.

## Production D1 baseline

Production database: `ta-te-progress`.

Applied migrations:

- `0001_initial.sql`
- `0002_teacher_roles.sql`
- `0003_education.sql`
- `0005_owner_management_notifications.sql`
- `0006_assignment_attempts.sql`
- `0007_stage_progress_events.sql`
- `0008_student_recordings.sql`
- `0009_push_subscriptions.sql`
- `0010_email_vault.sql`
- `0011_owner_account_deletion.sql`

### Fresh read-only row counts (18 December 2026)

| Production data | Count |
|---|---:|
| Player accounts | 3 |
| Sessions | 3 |
| Player progress records | 3 |
| Encrypted player email addresses | 3 |
| Plaintext player email addresses | 0 |
| Verified email addresses | 2 |
| Email challenges | 0 |
| Plaintext challenge email addresses | 0 |
| Owner roles | 1 |
| Teacher roles | 0 |
| Classes / memberships / assignments | 0 |
| Assignment attempts | 0 |
| Stage progress events | 0 |

The Production schema includes the encrypted-email fields on `players` and `email_challenges`, plus the `student_recordings` and `push_subscriptions` tables. The three existing player emails were encrypted and verified; plaintext clearing completed successfully. Do not rerun the legacy migration or clear plaintext values again. Preserve all Production account, session, and progress rows.

Preview is a separate D1 database and currently has its own test data. Do not import Preview users, progress, assignments, recordings, or subscriptions into Production. Preview recordings use the separate private Supabase bucket `student-recordings-preview`; Production uses `student-recordings`.

## Production backup status

The user supplied the completed Production D1 SQL export. It restored successfully into isolated local SQLite: all SQL executed, the integrity check returned `ok`, and the foreign-key check returned no violations.

A full anonymized copy of the SQL statement set was then executed in disposable Cloudflare D1. All 63 statements succeeded; all 22 application tables and their row counts matched the source backup; all seven populated tables had matching SHA-256 digests against live Production; and an intentionally invalid session reference was rejected by D1. The temporary rehearsal databases were deleted afterward. The backup contains confidential tester emails and authentication/session hashes; do not publish or commit it.

The live Production data matched the supplied backup exactly at the time of the comparison: all 22 application-table counts matched, and row hashes matched for `players`, `sessions`, `player_progress`, `login_attempts`, `owner_roles`, `owner_notification_preferences`, and `d1_migrations`.

## Migration rehearsal

The feature-branch migrations `0008_student_recordings.sql`, `0009_push_subscriptions.sql`, and `0010_email_vault.sql` were applied successfully in order to a disposable D1 database built from the existing base migrations. The new recording and push tables, their indexes, and the encrypted-email columns were verified.

A synthetic-data test confirmed that migration 0010 preserves existing player and email-challenge rows and their legacy plaintext values at schema-migration time. Production deployment was followed by the application-level encryption workflow. The final live read-only check confirms three encrypted player email records, zero plaintext player emails, zero email challenges, and zero plaintext challenge emails. This migration is complete; do not repeat it.

## Production Worker configuration

The deployed Worker is `ta-te`, bound to the Production D1 database.

The current Worker settings list these secret names (values were not read):

- `EMAIL_VAULT_KEY`
- `VAPID_PRIVATE_KEY`
- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_FROM`
- `GMAIL_SMTP_APP_PASWORD` (legacy misspelled name)
- `SUPABASE_SECRET_KEY`

The Production public VAPID key and subject are configured and differ from Preview. The three Worker rate-limit bindings for registration, password reset, and room creation are present. The owner email-test action has its own D1 fallback rate limit.

The actual daily cleanup schedule `0 3 * * *` is configured on the Production Worker. Query-string redaction is enabled. Workers Logs are enabled with invocation logs disabled; Traces are currently disabled. Compatibility date is `2026-09-01`.

The existence of Gmail OAuth secret bindings does not prove the refresh token's granted scope, consent-screen publishing state, or successful delivery. Do not remove the legacy SMTP secret until a real email test succeeds through the intended Gmail API path.

## Live configuration drift

The live Production settings now match the important intended configuration: the daily cleanup cron is present, query-string redaction is enabled, and the registration / password-reset / room-creation rate-limit bindings are attached.

Workers Traces are disabled. This is not blocking the current email work; review trace contents and potential personal-data exposure before enabling them.

## Gmail OAuth readiness

Production already has the Gmail OAuth secret bindings `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `GMAIL_FROM`. The application code exchanges the refresh token for a short-lived access token and sends through the Gmail API. When all OAuth bindings are present, OAuth is preferred over SMTP.

Cloudflare exposes the secret names but not their values, so the actual refresh-token scope and validity cannot be read here. The required application scope is `https://www.googleapis.com/auth/gmail.send`; confirm that this is the only Gmail scope granted unless another is genuinely needed. The Owner-only `/api/owner/email-test` action sends to the signed-in Owner's own verified address and exercises the configured Gmail path. It cannot run until that account's email is verified.

Check the Google Auth Platform consent-screen publishing status. For an external app left in Testing, Google says refresh tokens for Gmail scopes expire after 7 days. A small private group may qualify for Google's personal-use exception to full app verification, but the Testing-mode refresh-token limit still matters. Confirm the production project, test-user list if still in Testing, branding, privacy-policy links, and authorized-domain ownership in Google Cloud Console. Domain ownership for the app's homepage, privacy policy, and terms must be verified through Search Console before any required Google OAuth review. Keep the app limited to the minimum `gmail.send` scope.

The secret values and refresh token must never be pasted into chat or committed to GitHub. The real Owner test-email action is the remaining practical check of the OAuth connection and delivery.

## Feature-branch hardening

The feature branch includes:

- Email encryption with authenticated encryption and keyed lookup hashes, with a staged prepare / verify / finalize migration.
- Owner-only email-vault migration endpoint, with same-origin and explicit confirmation checks.
- Gmail OAuth and SMTP transports, shared readiness checks, and email-verification/password-reset flows.
- Bounded request bodies, registration/password-reset/room-creation rate limiting with D1 fallback, and push-subscription limits.
- Private assignment recordings with a 20 MB limit, teacher/student authorization, expiry timestamps, and scheduled cleanup.
- Daily cleanup of expired sessions, email challenges, and stale login-attempt rows.
- Security headers, analytics, accessibility improvements, keyboard focus, reduced-motion support, and PWA assets.

Additional fixes now being tested:

- The owner dashboard's legacy email migration helper is exported and available.
- Email-vault finalization now rejects a result unless post-finalization verification reports zero plaintext player and challenge emails.
- Scheduled recording cleanup reports partial storage deletion failures instead of silently treating them as success.
- Tests cover recording cleanup behavior and the email-vault migration paths.
- The Privacy Policy now accurately says privacy requests are handled through the contact email; there is no in-app privacy-request form or dedicated push alert at present.
- The Owner dashboard now has a rate-limited test-email action that sends only to the signed-in Owner's own verified address. In Production it will exercise the configured Gmail OAuth path when the OAuth secrets are present; the Preview environment uses its separate SMTP test secret.
- PR #41 adds automatic one-click email verification, original-tab refresh via BroadcastChannel with a storage-event fallback, a return-to-account link, and clearer transactional email wording plus a Ta-Te sender display name.

## Current deployment update (19 December 2026)

- PR #46 (icon and push setup) is merged.
- PR #47 (Owner account deletion) is merged and deployed. Production migration `0011_owner_account_deletion.sql` is applied and the challenge table is present. No real account was deleted.
- The Production Worker is receiving 100% of traffic on the post-#47 version.
- PR #45 is still open and conflicts with newer main-branch changes. Its policy text and documentation are being refreshed on a new branch; do not merge the stale branch as-is.

## Remaining release gates

1. Complete a Preview end-to-end rehearsal of the Owner deletion workflow using synthetic accounts and recordings. Pay special attention to the fact that deleting a teacher-created class/assignment can remove other students' memberships, assignment data and recordings, and that current code deletes Owner audit rows involving the target.
2. Finish Preview end-to-end testing: registration/login, progress save/load, password recovery, email verification, Owner dashboard, classes/assignments, recording upload/playback/expiry, push subscriptions and PWA install/refresh.
3. Verify the Google OAuth project, exact granted `gmail.send` scope, branding, privacy/terms URLs and verified authorized domain in Google Auth Platform. Do not publish until these are checked. Cloudflare secret names do not prove which scopes the existing refresh token has.
4. After an appropriate adult has reviewed the legal disclosures and service operator/controller identity, update and merge the refreshed policy/docs PR.
5. After OAuth settings are checked, reauthorize the dedicated service Gmail account if needed, then test the Owner-only email-test action on Production using the Owner's own verified address. Confirm the delivered message's SPF, DKIM and DMARC results using Gmail **Show original**.
6. Have the ethical-hacker reviewer assess Preview only, under written scope, using synthetic accounts and recordings. Fix and retest any findings before inviting additional users.
7. Recheck Production account, session, progress and email-encryption counts after any further deployment. Preserve Production rows; do not copy Preview data into Production or clean Preview until its assets are identified.

Production migrations 0008–0011 and the email-vault migration are complete. Do not repeat those steps or copy Preview rows into Production.

## Change-control note

The user has explicitly authorized the technical preparation and eventual Production migration. Production database migrations, full Worker deployment, and Preview cleanup remain gated by the recovery rehearsal and the checks above. Production rows must be preserved; Preview data must not be copied into Production.
