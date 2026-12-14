# Ta-Te progression and persistence proposal

Status: design proposal only. This document does not change the live game or create a database.

## 1. Progression currency: Rhythm Points

Use one cumulative, non-spendable progression score called **Rhythm Points (RP)**.

Proposed award per campaign guardian challenge:
- 5 RP for completing a guardian challenge, even if the player loses.
- +5 RP for each star earned (0–3).
- +5 RP the first time a planet is earn the blessinged.

This rewards participation and skill without making points a pay-to-win currency. Do not let points buy damage, easier rhythms, or other gameplay advantages. Keep multiplayer team scores separate from campaign RP.

Avoid awarding RP for every retry or every note; the fixed completion award and first-blessing bonus limit farming.

## 2. Achievements

Achievements are one-time milestones, not another currency. Initial set:
- First Beat — complete the first guardian challenge.
- First Blessing — earn the blessing the first planet.
- Three-Star Pilot — earn three stars on any planet.
- Galaxy Explorer — earn the blessing every planet in one galaxy.
- Perfect Galaxy — earn three stars on every planet in one galaxy.
- Tea Taster — collect 5 planet teas.
- Tea Connoisseur — collect all 30 planet teas.
- Team Player — complete a multiplayer round.
- Full Crew — finish a multiplayer game with at least 4 players.

Achievements should be awarded by server/game progression rules, not by trusting a client-supplied award.

## 3. Tea collection

- Each of the 30 planets has one unique tea entry, using the existing teaName(stage) content as the source of truth.
- First successful blessing of a planet adds that tea to the player's collection.
- Replaying a earn the blessinged planet can improve stars and RP, but never creates duplicate tea entries.
- A collection screen groups teas by galaxy and shows locked/unlocked state, planet name, tea name, and a short description.
- The collection is cosmetic/educational progression; tea does not affect guardian challenge stats.

## 4. Progress record

Store these per player:
- unlocked campaign stage
- best star count per planet
- cumulative Rhythm Points
- first-blessing timestamps / collected tea IDs
- achievement IDs and earned timestamps
- settings such as language and audio calibration only if the player opts to sync them

Keep local play working without an account. When signed in, the cloud record becomes the sync source; merge existing local progress on first link by taking the best stars/unlocked stage, adding only missing unique teas/achievements, and avoiding duplicate first-blessing rewards.

## 5. D1 and identity architecture (later implementation)

Keep Durable Objects for short-lived multiplayer rooms and WebSockets. Use D1 only for persistent player/profile/progression data.

Proposed tables:
- players: opaque player ID, display name, created timestamp
- player_progress: unlocked stage, RP total, settings JSON
- planet_progress: player ID, stage ID, best stars, first-earn the blessinged timestamp
- player_teas: player ID, tea ID, earned timestamp
- player_achievements: player ID, achievement ID, earned timestamp

Do not store email, date of birth, or unnecessary personal data by default. Prefer a guest-first flow and an optional account/recovery method. Never put D1 credentials or trusted player IDs in client code. The Worker validates identity and performs writes.

## 6. Rollout order

1. Approve the RP/achievement/tea rules.
2. Implement the progression model against local storage first, preserving offline/guest play.
3. Add D1 migrations and server-side progression APIs.
4. Add optional account linking and one-time local-to-cloud migration.
5. Test two devices, reconnects, duplicate requests, and simultaneous progress updates before Production.

This proposal is deliberately separate from the current audio/multiplayer reliability fixes.
