# Ta-Te Production readiness

Audit date: 18 December 2026  
Scope: current Production Worker settings and source, Production and Preview D1 schemas/counts, and the feature branch. Production database rows and Worker code were not changed during this audit.

## Release status

**The Production backup and migration rehearsal gates have now passed.** The supplied backup was verified against live Production data, and an anonymized full-data copy was successfully executed in disposable Cloudflare D1. Production itself has not yet been migrated. Preview data must never be copied into Production.

The latest application-code commit is `c2008a38ca5416836836b765048218bfc1b47eeb`. Subsequent branch commits update the readiness document and the bilingual legal-page contact wording. Cloudflare Preview successfully built and deployed the application-code commit: 8 test files and 51 tests passed. Preview uses its separate D1 database and private recordings bucket.

## Production D1 baseline

Production database: `ta-te-progress`.

Applied migrations:

- `0001_initial.sql`
- `0002_teacher_roles.sql`
- `0003_education.sql`
- `0005_owner_management_notifications.sql`
- `0006_assignment_attempts.sql`
- `0007_stage_progress_events.sql`

Migrations `0008_student_recordings.sql`, `0009_push_subscriptions.sql`, and `0010_email_vault.sql` are not yet applied to Production.

### Fresh read-only row counts

| Production data | Count |
|---|---:|
| Player accounts | 3 |
| Sessions | 3 |
| Player progress records | 3 |
| Player email addresses | 3 |
| Verified email addresses | 1 |
| Email challenges | 0 |
| Owner roles | 1 |
| Teacher roles | 0 |
| Classes / memberships / assignments | 0 |
| Assignment attempts | 0 |
| Stage progress events | 0 |

The previous version of this document incorrectly listed 2 accounts and 2 sessions. These figures have been corrected from live D1 queries. Capture a new baseline immediately before migration and compare it after every migration/deployment step. Preserve all Production account, session, and progress rows. Do not import Preview users, progress, assignments, recordings, or subscriptions.

Production currently lacks:

- `student_recordings`
- `push_subscriptions`
- `players.email_ciphertext`
- `players.email_lookup_hash`
- `players.email_key_version`
- The corresponding encrypted-email columns on `email_challenges`

The three existing player email values remain plaintext. Migration `0010` adds encrypted fields and rebuilds `email_challenges`; the application must then encrypt and verify all legacy values in small batches. Keep plaintext until the full cryptographic verification passes. The application finalization step must report zero plaintext rows after clearing.

Preview is a separate D1 database and currently has 1 player, 2 sessions, and 1 progress record. Those records are disposable and must not be copied to Production. Preview recordings now use a separate private Supabase bucket, `student-recordings-preview`, with the same 20 MB limit and accepted audio types as Production. Both buckets were verified empty at the time of this audit.

## Production backup status

The user supplied the completed Production D1 SQL export. It restored successfully into isolated local SQLite: all SQL executed, the integrity check returned `ok`, and the foreign-key check returned no violations.

A full anonymized copy of the SQL statement set was then executed in disposable Cloudflare D1. All 63 statements succeeded; all 22 application tables and their row counts matched the source backup; all seven populated tables had matching SHA-256 digests against live Production; and an intentionally invalid session reference was rejected by D1. The temporary rehearsal databases were deleted afterward. The backup contains confidential tester emails and authentication/session hashes; do not publish or commit it.

The live Production data matched the supplied backup exactly at the time of the comparison: all 22 application-table counts matched, and row hashes matched for `players`, `sessions`, `player_progress`, `login_attempts`, `owner_roles`, `owner_notification_preferences`, and `d1_migrations`.

## Migration rehearsal

The feature-branch migrations `0008_student_recordings.sql`, `0009_push_subscriptions.sql`, and `0010_email_vault.sql` were applied successfully in order to a disposable D1 database built from the existing base migrations. The new recording and push tables, their indexes, and the encrypted-email columns were verified.

A separate synthetic-data test verified that migration 0010 preserves existing player and email-challenge rows and their legacy plaintext values. This is intentional: schema migration does **not** encrypt or clear the old values. After Production deployment, the application-level prepare / verify / finalize sequence must encrypt every email, verify the ciphertext and lookup hashes, and only then clear plaintext. Do not consider email migration complete until post-finalization verification reports zero plaintext player and challenge emails.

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

The Production public VAPID key and subject are also configured. The public key differs from the Preview public key, so the two environments are separated. The existence of the Gmail OAuth secrets does not prove which OAuth scopes the refresh token has or that a real send succeeds. Do not remove the legacy SMTP secret until a real email test succeeds through the intended Gmail API path.

The Production Worker settings did not list the rate-limit bindings defined in the feature-branch Wrangler configuration. The application has D1 fallback logic, but confirm the actual deployed limiter behavior during Preview testing and after the eventual release.

The feature-branch Wrangler config no longer declares `GMAIL_FROM` as a top-level plain-text variable, preserving the existing Production secret binding. The Preview-specific sender variable remains configured.

## Live configuration drift

- Cron schedule list is currently empty. The feature branch expects a daily `0 3 * * *` cleanup trigger.
- `redact_query_string` is currently `false`, while the feature-branch config specifies `true`.
- Production compatibility date is `2026-09-01`, matching the feature branch.
- Production currently has HSTS and the isolated Production VAPID configuration from earlier separately authorized changes.

The currently deployed Production Worker does not yet contain the feature-branch recording, push API, email-vault migration route, or scheduled cleanup handler. Do not add the cron schedule before deploying code that implements the scheduled handler.

## Gmail OAuth readiness

Production currently has the Gmail OAuth secret names configured, but secret values are not readable through the Cloudflare management API. The actual granted scope and OAuth consent-screen publishing state therefore remain unverified.

The Worker uses the Gmail API sender and should use only `https://www.googleapis.com/auth/gmail.send`. The Worker does not implement a browser-based Google OAuth authorization/callback route; it consumes a pre-provisioned refresh token from the `GMAIL_REFRESH_TOKEN` secret. OAuth consent and refresh-token provisioning therefore happen outside Ta-Te, and the token's actual granted scope must be checked in the Google account/project that issued it. Google classifies `gmail.send` as a sensitive scope. An external OAuth consent screen left in Testing issues refresh tokens that expire after 7 days for Gmail scopes; Google also recommends separate OAuth projects for testing and production. Before relying on Production email delivery, verify the production project, scope, domain ownership, branding, and sensitive-scope verification in Google Cloud Console. The Owner-only test-email action can then test the live Production OAuth path without exposing credentials.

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

## Remaining release gates

1. Recheck Production counts and record stable account/progress identifiers immediately before migration; the supplied backup currently matches the live rows exactly.
3. Finish Preview end-to-end testing: registration/login, progress save/load, password recovery, email verification, owner dashboard, classes/assignments, recording upload/playback/expiry, push subscriptions, and PWA install/refresh.
4. Verify the Gmail OAuth refresh token's actual granted scope and complete a real delivery test using the Owner-only test-email action after Production deployment. CI and Preview SMTP tests do not prove that the Production OAuth refresh token is valid or that messages reach the inbox.
5. Verify `tatemusic.dpdns.org` in Google's Search Console and add it as the OAuth authorized domain. Google requires ownership verification for the domains used by the app homepage, privacy policy, terms, and OAuth redirect/origin settings. The current Public Suffix List explicitly lists `dpdns.org` as a public suffix, so `tatemusic.dpdns.org` is itself the top private domain; Google ownership verification and OAuth brand review are still required.
6. Confirm the legal operator/database-controller identity and appropriate contact disclosures before publishing the final policies. A parent/guardian or appropriate adult should help determine the responsible operator and required disclosures.
7. Review and apply migrations `0008`, `0009`, and `0010` to Production in order only after the backup rehearsal passes. Do not copy Preview rows.
8. Run the email-vault prepare batches, verify every row, and only then finalize. Never manually clear plaintext or rotate the Production key after ciphertext exists without a planned re-encryption.
9. Deploy the reviewed Worker and matching assets; then configure the daily cron schedule and verify all live endpoints and cleanup behavior. Review query-string redaction and limiter configuration against the intended production settings.
10. Recheck all Production account/session/progress counts and identifiers after deployment. Do not delete Preview data or objects until Production is stable and the relevant Preview-only storage paths have been identified.

## Change-control note

The user has explicitly authorized the technical preparation and eventual Production migration. Production database migrations, full Worker deployment, and Preview cleanup remain gated by the recovery rehearsal and the checks above. Production rows must be preserved; Preview data must not be copied into Production.
