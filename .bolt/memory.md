# Project memory

## Product intent & audience

- Casual browser game site themed around a flying teacup hero ("teacup dude") conquering planets across a star map; levels include rhythm-based (sing along) content and coffee-boss characters guarding planets.
- Includes a marketing/site shell (header logo, routes) around the game.
- Supports multiplayer/team games: host creates a game with a shareable code/QR; players join via a teacher's code.
- Audience includes classroom/teacher-led play — teacher-facing clarity for hosting/joining is a stated requirement.

## Brand personality & voice

- Playful, friendly character art: teacup hero with eyes, smile, handle, steam; deep-space backdrop with glowing green routes and cartoon planets.
- Copy/structure of level text is authoritative — do not alter level definitions or their text.

## Visual design & UX direction

- Star map: absolutely positioned nodes, planet dots (some ringed), boss character above guarded planets, flags on conquered planets, ship marker at next level, faded/locked planets, empire/territory header, floating pill-shaped dock bar at bottom.
- Class vocabulary in use: `node`, `planet`, `ringed`, `flag`, `guard`, `here`, `label`, `empire`, `territory`, `dockbar`.
- Site logo and favicon match the teacup character's face; favicons are browser-cached — refresh may be needed.
- First-visit tutorial overlay on the star map: 4-step welcome pop-up with Next/Back, dot progress indicators, closes via Escape or outside click; round "?" button at end of dock bar reopens it; "Skip tutorial" link on every step. Auto-opens only on first visit, then marks itself as seen.
- Host/join multiplayer made discoverable: "Host a game" and "Join a game" buttons always visible in the dock bar; tutorial step 3 + "?" button explain the code/QR flow for teachers.
- Site is bilingual (Hebrew + English) with a language toggle; all UI text (including tutorial) must exist in both languages.
- Avoid: bare stacked columns for map elements; duplicated/near-empty CSS blocks that silently drop rules.

## Decisions, constraints & rationale

- Fixed broken star map layout by rebuilding missing styles; planets anchor at coordinates via absolute positioning.
- Replaced site icon/logo with the in-game teacup character for brand consistency.
- Explicit constraint: main site text and game level content must not be changed.
- Tempo caps on fast stages: stages 11, 13, 23, 24, 26, 29, 30 capped at 92–94 BPM on hardest difficulty; stage 23 down to 72 BPM. Level text/figures untouched. User asked to OK the amounts — slowdowns were applied; stage 23's 32nd notes remain too fast for mic detection at any singable tempo (figure replacement may still be needed).
- QR library lazy-loaded: downloads only when a host reaches the team-game lobby and the QR code is about to show (was the largest file on every page).
- Caution: a later project overwrite once reverted the tempo caps and QR lazy-load; they were re-applied. Re-check these fixes after large project regenerations/updates.
- Tutorial built as a standalone module wired into the star map; tutorial text lives in the i18n file alongside other strings. User asked to be notified when it's kept — keep it in memory.
- Watch for conflicting duplicate CSS rules (e.g., a later `position: relative` overriding map placement).
- Test suite can't run in this environment (tooling not installed, pre-existing gap); verification is syntax-check only.

## Open questions & assumptions

- Stack details and full site structure beyond header/routes not yet confirmed.
- Assumed the star map coordinate data and level logic in game code are correct and only styling was at fault.
- Whether other screens (e.g., battle) have similar missing-style issues is unknown.
- Exact storage mechanism for "tutorial seen" state (persistence across sessions) not yet verified.
- Whether stage 23's 32nd-note figures should be replaced with simpler patterns (user hasn't confirmed).
- User approval of the exact slowdown amounts (92–94 BPM cap; stage 23 at 72) still pending explicit confirmation.