# Ta-Te accounts and progression

## Current implementation on the feature branch
- Production and Preview D1 databases are bound as `DB`; their existing schema supports player accounts and progression.
- The Worker now exposes registration, username login, logout, session lookup, progress sync, guest-progress import, and account-backed shop endpoints.
- Passwords are stored as salted PBKDF2-HMAC-SHA-256 hashes using Web Crypto. Session tokens are random, stored only as hashes, and issued in Secure, HttpOnly, SameSite cookies.
- Login and registration attempts are throttled. Successful sign-in clears the attempt counter.
- Email is optional at registration. An email address remains unverified until an outbound verification flow is configured; email-based login, verification, and password recovery are therefore not enabled yet.
- Guest play remains available. When a player signs in, their local planet results are imported once and merged into their account.

## Progression rules
- A planet's best result is 1–3 stars, based on rhythm accuracy: 92% for three stars, 78% for two, and a completed trial below that for one.
- The first successful harvest of a planet adds that planet's unique tea to the player's collection.
- First harvest reward: 50 Rhythm Points plus 10 per star earned. Replays award 10 points for each newly improved star tier; replaying without improvement does not farm currency.
- Rhythm Points are saved to the account and can be spent on optional teacup glazes in the Tea Cup Atelier.
- Achievements are awarded once for harvest milestones, tea collection, star milestones, and perfect three-star planets.
- Account-backed progress, tea, achievements, and cosmetics are stored in D1. Guest progress and shop purchases remain in that browser until an account import.

## Guardians and visual direction
- All 30 planets have individually named guardian characters and distinct vector silhouettes/palettes.
- Guardians, planets, and the teacup share an outlined, softly shaded illustrated style with gentle idle animation.
- The guardian is a keeper of the planet's tea. A successful musical trial grants permission to harvest; it is not described as a blessing.

## Test coverage
- Node tests cover rhythm generation, audio onset detection, guardian uniqueness, and planet star ratings.
- Workers integration tests cover the 60-player room and account registration, login/logout, progress rewards, tea collection, achievements, and shop purchases.
- Frontend modules are syntax-checked as part of `npm test`.
- Real microphone performance and multi-device browser testing still require hands-on Preview testing.

## Remaining deployment gates
1. Run the complete test suite and confirm the Preview build.
2. Confirm account registration, login, guest import, star/tea/Rhythm Point rewards, shop purchases, and guardian visuals on Preview.
3. Configure an outbound email sender before enabling email verification or password recovery.
4. After the checks pass, merge and deploy to Production, then verify the live Worker and Production D1 binding.
