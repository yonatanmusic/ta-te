# Ta-Te Production readiness

Audit date: 17 December 2026  
Scope: read-only inspection of the live Production Worker and D1 database, plus the feature branch. No Production resources were changed.

## Current release status

**Do not deploy the current feature branch to Production yet.** The Production D1 schema is behind the code, and required Worker secrets are missing. Preview data must not be copied into Production.

## Production D1 baseline

The live Production database currently records migrations:

- `0001_initial.sql`
- `0002_teacher_roles.sql`
- `0003_education.sql`
- `0005_owner_management_notifications.sql`
- `0006_assignment_attempts.sql`
- `0007_stage_progress_events.sql`

The live Preview database has also applied `0008_student_recordings.sql`, `0009_push_subscriptions.sql`, and `0010_email_vault.sql`.

Production currently lacks:

- `student_recordings`
- `push_subscriptions`
- `players.email_ciphertext`
- `players.email_lookup_hash`
- `players.email_key_version`
- The corresponding encrypted-email columns on `email_challenges`

The Production email columns are still plaintext. Migration `0010_email_vault.sql` adds the encrypted fields and rebuilds `email_challenges`, copying its existing fields. The application then encrypts legacy email values in batches. Keep the existing plaintext fallback until the migration process has verified every row; do not manually clear the legacy fields.

The Preview database currently has one player email encrypted with a lookup hash and no remaining plaintext player email; it has no email-challenge rows. Production still has two plaintext email addresses and has not yet run this migration.

### Read-only baseline counts

| Production data | Count |
|---|---:|
| Player accounts | 2 |
| Accounts with an email address | 2 |
| Verified email addresses | 0 |
| Session records | 2 |
| Owner roles | 1 |
| Teacher roles | 0 |
| Classes / memberships / assignments | 0 |
| Assignment attempts / stage progress events | 0 |
| Email challenges | 0 |

Capture a fresh baseline immediately before any approved migration and compare it afterward. Preserve all existing Production accounts, sessions, and progress. Do not import Preview accounts, assignments, recordings, or subscriptions.

## Production Worker configuration

The live Worker is bound to the Production D1 database. The currently observed secret *names* include:

- Gmail OAuth: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_FROM`
- `SUPABASE_SECRET_KEY`
- A legacy misspelled binding: `GMAIL_SMTP_APP_PASWORD`

The live Worker did not list these required bindings at audit time:

- `EMAIL_VAULT_KEY`
- `VAPID_PRIVATE_KEY`
- The configured rate-limit bindings `ROOM_CREATE_LIMITER` and `PASSWORD_RESET_LIMITER`

The current branch now supports Gmail OAuth and SMTP. Production can use its existing OAuth configuration if the refresh token has the Gmail API send permission and the sender address is an authorized Gmail account/alias. Preview can continue using its SMTP secret. CI tests mock both transports; they do not prove that the live OAuth credentials or scopes work. Do not remove the misspelled legacy secret until the real OAuth send path has been verified.

The Production email-vault key must be installed before deploying the email-vault code or running migration `0010`. Production currently has no encrypted-email columns or ciphertext, so a dedicated Production key is preferable to reusing the Preview key. Once encrypted records exist, never rotate that key without a planned re-encryption migration.

## Push configuration

The former shared VAPID public key was the Preview key. The feature branch now keeps that key under `previews.vars` and leaves the Production `VAPID_PUBLIC_KEY` empty until a separate Production keypair is ready.

Before enabling Production push:

1. Generate a new Production VAPID keypair.
2. Install its private key as the Production Worker secret `VAPID_PRIVATE_KEY`.
3. Set only its matching public key in the base Production `VAPID_PUBLIC_KEY` variable.
4. Keep the Preview public/private pair separate.

Never pair the Preview public key with a different private key.

## Other live configuration drift

- The live Worker reported `redact_query_string: false`; the feature-branch Wrangler configuration specifies `true`. Keep query-string redaction enabled before enabling invocation/request logging.
- Live Worker settings did not list the rate-limit bindings currently defined in Wrangler. Verify that `ROOM_CREATE_LIMITER`, `PASSWORD_RESET_LIMITER`, and the new `REGISTRATION_LIMITER` appear in the deployed settings after an approved deployment.
- The current branch uses compatibility date `2026-09-01`, matching the live Worker at audit time.

## Approved code changes prepared on the feature branch

- Gmail OAuth and SMTP transports share one readiness check; email verification, password recovery, and Owner alerts use it.
- Email-dependent routes return a clear service-unavailable response if the email-vault key is absent rather than failing during key derivation.
- Push request bodies are bounded while streaming, including requests without a `Content-Length` header.
- The daily scheduled task also removes expired sessions and email challenges, plus stale login-attempt rows, without touching active records.
- Account registration, password recovery, and room creation are rate-limited by source client, with D1 fallbacks if Cloudflare limiter bindings are unavailable.
- Push subscriptions are capped at ten devices per account using a conditional insert, and the settings UI explains the limit in English and Hebrew.
- Baseline security response headers include HSTS, nosniff, clickjacking protection, a strict referrer policy, and a permissions policy that still permits microphone use for practice recordings.
- Analytics coverage includes account activity, registrations, practice activity, assignments, classes, recordings, and teacher views.
- Education charts and progress bars have accessible labels/roles; tables use scoped column headers; keyboard focus and reduced-motion preferences are supported.

## Remaining security/product gaps to resolve

- No self-service account-deletion endpoint was found. Design deletion to remove related D1 records and private Supabase recording objects safely.
- No active-session listing or “revoke other sessions” endpoint was found. Current logout and password recovery do not replace full session management.
- A full end-to-end live recording upload/playback test and a real Gmail OAuth delivery test remain outstanding.
- Review CSP separately before adding it; the current site has not yet been checked for all inline scripts, external origins, and media requirements.

## Production release sequence (requires separate approval)

1. Confirm Production secrets and the dedicated Production VAPID pair are installed. Do not share secret values in chat.
2. Create and verify a restorable Production D1 backup. Confirm the available D1 recovery/Time Travel window and retain an export outside the live database.
3. Record fresh Production row counts and confirm the backup contains the current player/session data.
4. Review and apply migrations `0008`, `0009`, and `0010` to Production in order. Do not copy Preview rows.
5. Allow the application to encrypt existing Production email records in batches; verify that every legacy email/challenge row has its ciphertext and keyed lookup before considering plaintext removal.
6. Deploy the reviewed Worker code and verify authentication, email delivery, push, analytics, class/recording authorization, scheduled cleanup, and PWA behavior.
7. Only after those checks, decide whether to retire Preview and clean up Preview-only rows/objects. The Preview and Production D1 databases are separate; the Supabase project is shared, so identify Preview recording objects by their D1 paths before deleting anything.

**No Production deployment, D1 migration, secret mutation, or Preview deletion is authorized by this document.** Those actions require the user's separate explicit approval.
