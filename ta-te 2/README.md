# Ta-Te: say the rhythm

A rhythm solfège game for music students, in Hebrew (default) and English, with light and dark mode.
The campaign has **30 levels across five galaxies**, with 13 time signatures:
2/4, 3/4, 4/4, 5/4, 5/8, 6/8, 7/8, 9/8, 11/8, 12/8, 13/8, 15/8 and 17/16.

## Put it on Cloudflare

1. Upload the contents of this folder (`public`, `src`, `wrangler.jsonc`, `package.json`, `README.md`) to the GitHub repository.
2. In Cloudflare **Workers & Pages**, create an application and import the GitHub repository.
3. Keep the project name as `ta-te` and use `npx wrangler deploy` as the deploy command.
4. Deploy. Cloudflare provides the link for your students.

Team games use Cloudflare Durable Objects and WebSockets. A static-only upload will not run team games.
If you prefer a terminal (with Node.js installed): `npm install`, then `npm run deploy`.

## The star map and 30-level campaign

The home page is a map of **30 planets in five galaxies**, unlocked one by one. The teacher control at the bottom of the map can open every planet on that device.

- Campaign difficulty, meters, speeds and battle patterns: `public/js/battle-rules.js`
- Rhythm figures, syllables, meters and practice generation: `public/js/rhythm.js`
- Planet and tea names, map layout and progression display: `public/js/galaxy.js`
- Voice onset detection and timing score: `public/js/listen.js` and `public/js/meter-worklet.js`

## Running a team game

1. On the computer connected to the speakers, choose **Host a game**.
2. Students scan the QR code, or open the site and enter the four-digit code.
3. In **Say it**, the team says its rhythm aloud and the host awards points.
   In **Match it** and **Build it**, everyone answers on their phone. A team's score is the average of its players' scores.

## Changing the site

- Wording in Hebrew and English: `public/js/i18n.js`
- Colours, layout and planet-ring styling: `public/styles.css`
- Original character and battle illustrations: `public/js/battle-art.js`

## Good to know

Individual voice practice checks the timing of detected syllable onsets; it does not identify which syllable was spoken.
Microphone recordings are processed locally and are not uploaded. Team-game names and scores are deleted after six idle hours.
