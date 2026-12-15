# Project memory

## Product intent & audience

- Casual browser game site themed around a flying teacup hero ("teacup dude") conquering planets across a star map; game has levels with rhythm-based content and coffee-boss characters guarding planets.
- Includes a marketing/site shell (header logo, routes) around the game.
- Supports multiplayer/team games: host can create a game with a shareable code/QR; players join via a teacher's code.
- Audience likely includes classroom/teacher-led play (teacher join codes).

## Brand personality & voice

- Playful, friendly character art: teacup hero with eyes, smile, handle, steam; deep-space backdrop with glowing green routes and cartoon planets.
- Copy/structure of level text is considered authoritative — do not alter level definitions or their text.

## Visual design & UX direction

- Star map screen: absolutely positioned nodes on a map, planet dots (some ringed), guarded planets show boss character above them, flags on conquered planets, ship marker hovering next to the next level, faded/locked planets, empire/territory header, floating pill-shaped dock bar at bottom.
- Class vocabulary in use: `node`, `planet`, `ringed`, `flag`, `guard`, `here`, `label`, `empire`, `territory`, `dockbar`.
- Site logo and favicon match the teacup character's face; favicons are browser-cached — refresh may be needed.
- First-visit tutorial overlay on the star map: multi-step (4 steps) welcome pop-up with Next/Back buttons, dot progress indicators; closes via Escape or clicking outside. Round "?" button at the end of the dock bar reopens the tutorial anytime. "Skip tutorial" link available on every step.
- Site is bilingual (Hebrew + English) with a language toggle; all UI text (including tutorial) must exist in both languages.
- Avoid: bare stacked columns for map elements; duplicated/near-empty CSS blocks that silently drop rules.

## Decisions, constraints & rationale

- Fixed broken star map layout by rebuilding missing styles; planets anchor at coordinates via absolute positioning.
- Replaced site icon/logo with the in-game teacup character for brand consistency.
- Explicit constraint: main site text and game level content must not be changed.
- Tutorial built as a standalone module wired into the star map; auto-opens on first visit only, and marks itself as seen after finishing or skipping so it doesn't nag. Tutorial text lives in the i18n file alongside other strings.
- Watch for conflicting duplicate CSS rules (e.g., a later `position: relative` overriding map placement).
- Test suite couldn't run in this environment (test tooling not installed, pre-existing gap); verification so far is syntax-checking only.

## Open questions & assumptions

- Stack details and full site structure beyond header/routes not yet confirmed.
- Assumed the star map coordinate data and level logic in game code are correct and only styling was at fault.
- Whether other screens (e.g., battle) have similar missing-style issues is unknown.
- Exact storage mechanism for "tutorial seen" state (persistence across sessions) not yet verified.