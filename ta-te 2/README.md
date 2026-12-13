# Ta-Te: say the rhythm

A rhythm solfège game for music students, in Hebrew (default) and English, with light and dark mode.
Seven levels and six time signatures (2/4, 3/4, 4/4, 6/8, 5/8, 7/8).

## Put it on Cloudflare (no terminal needed)

1. Unzip this folder.
2. On github.com, create a new repository called `ta-te`. Choose "uploading an existing file",
   then drag in everything **inside** the folder (`public`, `src`, `wrangler.jsonc`, `package.json`, `README.md`).
   Press "Commit changes".
3. On dash.cloudflare.com, open **Workers & Pages**, create a new application, and choose to import a GitHub repository.
4. Pick `ta-te`. The project name must stay `ta-te`. Leave the deploy command as `npx wrangler deploy`.
5. Deploy. Cloudflare gives you a link ending in `.workers.dev`. That is the link for your students.

Later changes: upload the new files to the same repository and Cloudflare updates the site by itself.

If you prefer a terminal (with Node.js installed): `npm install`, then `npm run deploy`.

Team games use Cloudflare Durable Objects, which work on the free plan within its daily limits.
Dragging the folder into a static-only upload will not run team games.

## Star map and battles
The home page is a map of 18 planets, unlocked one by one. "Teacher: open every planet" at the bottom of the map
unlocks them all on that device. Rhythms, time signatures and speed per level are in `public/js/battle-rules.js`;
tea names are in `public/js/galaxy.js`.

## Running a team game
1. On the computer connected to your speakers: Host a game.
2. Students scan the QR code, or open the site and type the 4-digit code.
3. "Say it": each team says its own rhythm aloud and you award the points.
   "Match it" and "Build it": everyone answers on their phone. A team scores the average of its players.

## Changing things
- Syllables, figures, levels and time signatures: `public/js/rhythm.js`
- Wording in both languages: `public/js/i18n.js`
- Colours: the top of `public/styles.css`

## Good to know
"Say it" on a phone checks timing only. It does not check which syllable was said.
Recordings stay on the student's phone and are never uploaded.
Game names and scores are deleted after 6 idle hours.
