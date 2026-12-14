# Ta-Te accounts and D1 rollout

## Current state
- Cloudflare D1 databases exist for Production and Preview.
- The Worker config binds them as `DB` and uses the preview database for Preview builds.
- `migrations/0001_initial.sql` defines player identities, sessions, optional email verification/recovery challenges, rate-limit counters, and campaign progression.
- The app still plays as a guest; account screens and authenticated API routes are not enabled yet.

## Account choices
1. Username + password, with no email required at registration.
2. Email + password, with email verification before email-based recovery is enabled.
3. A username account can add and verify an email later.
4. Guest play remains available.

Both methods map to one player record. Passwords must be stored as salted PBKDF2 hashes using Web Crypto, never plaintext. Session tokens must be random, stored only as hashes, and issued in Secure, HttpOnly, SameSite cookies. Login attempts need server-side throttling. Email verification and recovery require a configured outbound email provider; the Worker must not claim an email was verified before a user proves control of that address.

## Progression data
- `player_progress`: unlocked stage, Rhythm Points, and optional settings.
- `planet_progress`: best stars, attempts, and first blessing.
- `player_teas`: unique tea collection entries.
- `player_achievements`: one-time achievement awards.

Progression writes must be calculated and validated server-side. Guest progress remains local until an explicit account-link/import step; merging should preserve the best star result and union unique tea and achievement IDs without duplicate rewards.

## Deployment gates
1. Apply the migration to both D1 databases.
2. Implement and test account registration, login, logout, session expiry, optional email verification/recovery, and guest-progress import.
3. Configure an outbound email sender before enabling email verification.
4. Test on Preview, including two-device sync and duplicate requests.
5. Only then enable account registration in Production.
