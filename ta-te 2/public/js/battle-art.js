// Cohesive original vector art: one teacup hero and thirty distinct planetary keepers.
const INK = '#17152b';
const svg = (box, body) => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;

export const SHIP = svg('0 0 160 140', `
  <defs><linearGradient id="cup" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9675"/><stop offset="1" stop-color="#d94758"/></linearGradient></defs>
  <path d="M38 62h84l-10 50q-3 14-32 14t-32-14z" fill="url(#cup)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <ellipse cx="80" cy="62" rx="42" ry="8" fill="#ffe08a" stroke="${INK}" stroke-width="4"/>
  <path d="M122 70h6a18 18 0 0 1 0 36h-10" fill="none" stroke="#e96868" stroke-width="9" stroke-linecap="round"/>
  <g fill="none" stroke="#a5f0dc" stroke-width="3" stroke-linecap="round"><path d="M52 48c-8-12 8-18 0-30"/><path d="M80 46c-6-14 10-16 2-28"/><path d="M108 50c-8-10 6-16 0-26"/></g>
  <g fill="#a5f0dc" stroke="${INK}" stroke-width="1.5"><path d="M62 28v-14m0 0q12 1 8 10l-8 4zM94 21v-13m0 0q12 1 8 10l-8 4z"/></g>
  <ellipse cx="64" cy="88" rx="6" ry="7" fill="#fff4d7" stroke="${INK}" stroke-width="2.5"/><ellipse cx="96" cy="88" rx="6" ry="7" fill="#fff4d7" stroke="${INK}" stroke-width="2.5"/>
  <circle cx="65" cy="88" r="2.3" fill="${INK}"/><circle cx="97" cy="88" r="2.3" fill="${INK}"/>
  <path d="M70 102q10 7 20 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
`);

const NAMES = [
  ['Mallow the Mossback','מַאלוֹ שומר הטחב'],['Pip the Prism Owl','פִּיפּ ינשוף המנסרה'],['Nori the Moon Jelly','נוֹרִי מדוזת הירח'],
  ['Brindle the Comet Fox','בְּרִינְדְל שועל השביט'],['Tumble the Pebble Giant','טַמְבְּל ענק החלוקים'],['Luma the Lantern Moth','לוּמָה עש הפנסים'],
  ['Coral the Tide Keeper','קוֹרָל שומרת הגאות'],['Thistle the Star Cactus','תִ׳יסְל קקטוס הכוכבים'],['Bramble the Cloud Ram','בְּרַמְבְּל איל העננים'],
  ['Kiko the Clockwork Finch','קִיקוֹ פרוש השעון'],['Mizu the Glass Koi','מִיזוּ דג הזכוכית'],['Mush the Nebula Gardener','מוּש גנן הערפילית'],
  ['Astra the Ringed Lynx','אַסְטְרָה שונר הטבעות'],['Pebble the Shell Sage','פֶּבְּל חכם הקונכייה'],['Vesper the Velvet Bat','וֶסְפֶּר עטלף הקטיפה'],
  ['Cinder the Ember Turtle','סִינְדֶר צב הגחלים'],['Wisp the Aurora Sprite','וִיסְפּ רוח הזוהר'],['Glim the Crystal Stag','גְלִים אייל הגביש'],
  ['Puddle the Rain Whale','פַּדְל לווייתן הגשם'],['Rook the Marble Raven','רוּק עורב השיש'],['Saffron the Sun Lion','סַפְרוֹן אריה השמש'],
  ['Dewdrop the Orchid Sprite','טיפת טל שדונית הסחלב'],['Quill the Meteor Porcupine','קְוִיל דורבן המטאור'],['Bloop the Bubble Dragon','בְּלוּפּ דרקון הבועות'],
  ['Fern the Ancient Stump','פֶרְן גזע היער הקדום'],['Sol the Golden Manta','סוֹל חתול הים הזהוב'],['Fable the Storybook Hare','פֵייבְּל ארנב האגדות'],
  ['Onyx the Night Heron','אוֹנִיקְס אנפת הלילה'],['Taffy the Sugar Golem','טַפִי גולם הסוכר'],['Nova the Star Whale','נוֹבָה לווייתן הכוכבים'],
];

// Each body is a different silhouette. Shared ink, face language, lighting and proportions
// keep the cast in one illustrated world while the forms remain recognisably individual.
const BODIES = [
  'M25 94Q18 54 45 35Q53 14 80 22Q111 12 123 43Q145 67 132 103Q116 130 80 128Q42 134 25 94Z',
  'M28 110Q25 70 42 39L57 13 75 34Q89 20 104 13L119 44Q138 78 126 111Q80 139 28 110Z',
  'M80 16Q102 32 116 47Q145 60 131 91Q123 121 80 131Q37 121 29 91Q15 60 44 47Q58 32 80 16Z',
  'M22 89Q10 55 39 46Q48 17 80 30Q110 14 121 45Q151 58 135 90Q119 120 80 126Q42 121 22 89Z',
  'M24 104L16 71 42 57 35 28 68 37 86 17 103 41 132 30 121 64 145 82 125 111 80 130Z',
  'M80 15Q102 17 110 39Q143 40 137 72Q153 103 119 112Q101 137 80 122Q59 137 41 112Q7 103 23 72Q17 40 50 39Q58 17 80 15Z',
  'M24 84Q18 48 52 43Q64 17 90 29Q117 20 126 51Q149 79 124 105Q105 130 69 124Q33 124 24 84Z',
  'M80 14L94 43 125 31 115 63 145 80 112 91 120 125 87 109 65 137 58 103 25 111 43 81 17 57 52 55Z',
  'M25 91Q12 58 46 44Q58 18 80 31Q102 18 114 44Q148 58 135 91L118 118 80 129 42 118Z',
  'M38 118L30 72 43 43 61 53 80 22 98 53 117 43 130 72 122 118Q80 136 38 118Z',
  'M19 83Q29 49 55 49Q69 22 96 35Q132 29 139 68Q144 106 111 119Q75 139 39 117Q15 105 19 83Z',
  'M25 105Q13 76 37 54L31 30 61 41Q80 18 99 41L130 30 123 58Q148 83 129 108Q80 137 25 105Z',
  'M22 88Q22 43 61 37Q80 12 99 37Q138 43 138 88L122 116 80 130 38 116Z',
  'M25 100Q13 65 45 48Q48 18 80 25Q112 18 115 48Q147 65 135 100L113 120 47 120Z',
  'M29 106Q14 70 43 50L37 22 67 40Q80 15 93 40L123 22 117 50Q146 70 131 106Q80 139 29 106Z',
  'M22 92Q17 52 53 44Q57 15 80 30Q103 15 107 44Q143 52 138 92Q121 126 80 128Q39 126 22 92Z',
  'M26 100Q15 67 43 48Q50 18 80 31Q110 18 117 48Q145 67 134 100L111 123 49 123Z',
  'M25 102Q13 72 38 55L30 33 61 43Q80 13 99 43L130 33 122 55Q147 72 135 102Q80 138 25 102Z',
  'M17 88Q20 52 49 45Q58 18 80 27Q102 18 111 45Q140 52 143 88Q126 121 80 130Q34 121 17 88Z',
  'M28 108L18 79 43 63 34 35 67 45 80 17 95 45 126 35 117 63 142 79 132 108 80 130Z',
  'M25 94Q12 61 43 48Q49 18 80 27Q111 18 117 48Q148 61 135 94Q121 126 80 128Q39 126 25 94Z',
  'M24 109Q15 79 35 58L30 31 59 47 80 18 101 47 130 31 125 58Q145 79 136 109Q80 138 24 109Z',
  'M21 88Q16 52 48 46Q57 19 80 29Q103 19 112 46Q144 52 139 88L123 114 102 108 80 130 58 108 37 114Z',
  'M24 99Q12 65 44 49Q50 18 80 30Q110 18 116 49Q148 65 136 99Q117 129 80 127Q43 129 24 99Z',
  'M20 91Q20 55 51 46Q61 18 80 29Q99 18 109 46Q140 55 140 91Q121 122 80 130Q39 122 20 91Z',
  'M24 103Q12 72 40 52L34 27 66 43 80 17 94 43 126 27 120 52Q148 72 136 103Q80 138 24 103Z',
  'M24 100Q13 62 46 47Q54 17 80 28Q106 17 114 47Q147 62 136 100L112 121 80 132 48 121Z',
  'M21 92Q15 58 45 48Q54 16 80 31Q106 16 115 48Q145 58 139 92Q122 125 80 129Q38 125 21 92Z',
  'M22 91Q13 57 43 46Q53 15 80 27Q107 15 117 46Q147 57 138 91Q121 125 80 130Q39 125 22 91Z',
];
const PALETTES = [
  ['#8ebf83','#d7efad','#e9b96e'],['#7a9bd9','#c8dcff','#ffe08b'],['#69c6c5','#b4f2e8','#e3a4d7'],
  ['#dc9a68','#f5d1a2','#8d5b68'],['#9a9aa9','#d7d5d0','#f0c66b'],['#b38bcf','#e8c9f4','#f7d58a'],
  ['#55a9a1','#b5e7d8','#ffb4a2'],['#81a85b','#d5e89a','#ffcb65'],['#7a9cbd','#d8e9f6','#f0c98a'],
  ['#8797a7','#d2dce4','#e9b96e'],['#4c9da7','#b4e2dc','#f4c5a4'],['#a28bc5','#e0c5e8','#a5d5a2'],
  ['#a8a0d7','#e5d7fa','#f4bd75'],['#b3a18c','#e8dcc9','#91c6c0'],['#736b9d','#c6b7e2','#f3b8b0'],
  ['#b86c55','#f1b18c','#f7d36d'],['#8a9fca','#d8e5ff','#f5d58b'],['#78a9b1','#c4e3e5','#e9c8a1'],
  ['#6598b5','#b4d9ea','#e8c2a1'],['#777c9e','#c9cce0','#f3c27d'],['#e0a84f','#f8df9c','#f47c66'],
  ['#7eaa77','#d4e9b4','#f1b8d1'],['#9c91b8','#d9cce9','#e5a86f'],['#5c9eb3','#b7e2ec','#f2d28a'],
  ['#688d69','#c2d7a7','#e6bb83'],['#b99558','#f2dca3','#80b8b7'],['#c58eaa','#f0cddd','#a3b7d8'],
  ['#596b87','#aebbd0','#f1c17d'],['#b68c72','#ead0a8','#9ac4a1'],['#7198c9','#d1e7ff','#f2d28a'],
];
const DECOR = [
  '<path d="M49 37Q80 8 111 37" fill="none" stroke="{a}" stroke-width="8"/><circle cx="80" cy="23" r="8" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M34 53L22 13 54 35M126 53l12-40-32 22" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M35 67Q5 39 19 20Q47 25 48 54M125 67q30-28 16-47-28 5-29 34" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M33 67Q8 40 25 22L58 51M127 67q25-27 8-45L102 51" fill="none" stroke="{a}" stroke-width="10" stroke-linecap="round"/>',
  '<path d="M54 30l-8-18 26 13M106 30l8-18-26 13" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 12v25m-12-13h24" stroke="{b}" stroke-width="7" stroke-linecap="round"/>',
  '<path d="M24 84Q8 70 15 53M136 84q16-14 9-31" fill="none" stroke="{a}" stroke-width="8" stroke-linecap="round"/>',
  '<path d="M80 18l10 17-10 10-10-10z" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M30 80Q4 68 15 43Q34 48 43 66M130 80q26-12 15-37-19 5-28 23" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<rect x="65" y="12" width="30" height="15" rx="6" fill="{b}" stroke="{ink}" stroke-width="3"/><path d="M71 12V5m18 7V5" stroke="{ink}" stroke-width="3"/>',
  '<path d="M25 70q-18-22 2-36 18 15 15 37m81-1q3-22 21-36 20 14 2 36" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 8q-23 18-8 38h16Q103 26 80 8" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M47 34l-9-22 27 13m23 0 27-13-9 22" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M40 53q40-24 80 0M35 66q45-20 90 0" fill="none" stroke="{b}" stroke-width="6"/>',
  '<path d="M44 25q-30-22-33 10 20 17 34 7m71-17q30-22 33 10-20 17-34 7" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 10l9 17-9 14-9-14z" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 10q-20 20-6 37h12q14-17-6-37" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M37 40l18 12-18 12m86-24L105 52l18 12" fill="none" stroke="{b}" stroke-width="7" stroke-linecap="round"/>',
  '<path d="M24 93Q4 60 27 47q26 13 27 42m68 4q20-33-3-46-26 13-27 42" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 8l7 20 21-8-12 18 18 13-22-2-12 21-12-21-22 2 18-13-12-18 21 8z" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M50 30q30-28 60 0l-8 12H58z" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M48 28q-30-17-30 14l34 10m60-24q30-17 30 14l-34 10" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 9l7 19 20-4-14 16 10 18-23-8-23 8 10-18-14-16 20 4z" fill="{b}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M28 62q-20-30 6-42 22 12 20 40m52 2q-2-28 20-40 26 12 6 42" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 9q-10 24 0 38 10-14 0-38m-26 8q-8 20 8 29m44-29q8 20-8 29" fill="none" stroke="{b}" stroke-width="7" stroke-linecap="round"/>',
  '<path d="M80 8q-26 18-12 37h24Q106 26 80 8" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M34 39l16 11-16 11m92-22L110 50l16 11" fill="none" stroke="{b}" stroke-width="8" stroke-linecap="round"/>',
  '<path d="M45 30l-14-19 34 14m50 5 14-19-34 14" fill="{a}" stroke="{ink}" stroke-width="3"/>',
  '<path d="M80 7l9 23 24 2-18 16 6 24-21-13-21 13 6-24-18-16 24-2z" fill="{b}" stroke="{ink}" stroke-width="3"/>',
];

function guardianArt(index) {
  const [body, light, accent] = PALETTES[index];
  const decoration = (DECOR[index] || DECOR[index % DECOR.length]).replaceAll('{a}', accent).replaceAll('{b}', light).replaceAll('{ink}', INK);
  const eye = index % 3 === 0
    ? '<ellipse cx="62" cy="78" rx="6" ry="8" fill="#fff7e6" stroke="{ink}" stroke-width="2"/><ellipse cx="98" cy="78" rx="6" ry="8" fill="#fff7e6" stroke="{ink}" stroke-width="2"/>'
    : index % 3 === 1
      ? '<circle cx="62" cy="78" r="7" fill="#fff7e6" stroke="{ink}" stroke-width="2"/><circle cx="98" cy="78" r="7" fill="#fff7e6" stroke="{ink}" stroke-width="2"/>'
      : '<path d="M54 77q8-9 16 0m12 0q8-9 16 0" fill="none" stroke="{ink}" stroke-width="4" stroke-linecap="round"/>';
  const face = eye.replaceAll('{ink}', INK);
  return svg('0 0 160 150', `
    <defs><linearGradient id="guardian${index}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${body}"/></linearGradient></defs>
    <ellipse cx="80" cy="137" rx="47" ry="7" fill="#16152b" opacity=".16"/>
    ${decoration}
    <path d="${BODIES[index]}" fill="url(#guardian${index})" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M39 95Q80 112 121 95" fill="none" stroke="${accent}" stroke-width="4" opacity=".7"/>
    ${face}
    <path d="M73 94q7 7 14 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="48" cy="91" r="5" fill="${accent}" opacity=".7"/><circle cx="112" cy="91" r="5" fill="${accent}" opacity=".7"/>
    <path d="M60 117q20 10 40 0" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round"/>
  `);
}

export const GUARDIANS = NAMES.map(([name, he], index) => ({
  name, he, art: guardianArt(index), color: PALETTES[index][0], light: PALETTES[index][1], accent: PALETTES[index][2],
  title: name.split(' the ')[1] || name,
}));
export const BOSSES = GUARDIANS.map((guardian) => guardian.art);
export const guardianFor = (stage) => GUARDIANS[(stage - 1) % GUARDIANS.length];
export const planetLook = (stage) => {
  const g = guardianFor(stage);
  return { color: g.color, light: g.light, accent: g.accent, pattern: (stage - 1) % 6 };
};

// Planet skies use the same palette as their guardian and planet, with varied terrain motifs.
const TERRAIN = [
  '<path d="M0 270Q65 185 140 262T290 238T400 250V320H0Z" fill="#17152b"/>',
  '<g fill="#17152b"><path d="M0 230h400v90H0z"/><path d="M25 230v-70h35v70m30 0v-95h42v95m32 0v-56h30v56m36 0v-82h42v82m28 0v-65h45v65"/></g>',
  '<g fill="none" stroke="#fff" stroke-width="5" opacity=".25"><circle cx="70" cy="230" r="35"/><circle cx="180" cy="250" r="55"/><circle cx="330" cy="220" r="40"/></g>',
  '<path d="M0 285Q100 200 200 278T400 265V320H0Z" fill="#17152b"/><g fill="#17152b"><path d="M40 260l25-80 25 80m175 0 30-95 30 95"/></g>',
  '<g fill="#17152b"><path d="M0 285Q60 240 120 285T240 285T400 285V320H0Z"/><path d="M70 285q-15-90 20-120 35 30 20 120m130 0q-10-70 25-100 35 30 25 100"/></g>',
  '<path d="M0 270Q100 230 200 275T400 260V320H0Z" fill="#17152b"/><g fill="none" stroke="#fff" stroke-width="3" opacity=".35"><path d="M20 210q50-30 100 0t100 0 100 0"/><path d="M0 240q60-30 120 0t120 0 120 0"/></g>',
];
export function sky(stage) {
  const g = guardianFor(stage);
  const stars = Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 230}" r="${i % 5 ? 1 : 2}"/>`).join('');
  return `<svg class="sky" viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky${stage}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g.accent}"/><stop offset="1" stop-color="${g.color}"/></linearGradient>
    <radialGradient id="planetSky${stage}"><stop stop-color="${g.light}" stop-opacity=".8"/><stop offset="1" stop-color="${g.color}" stop-opacity="0"/></radialGradient></defs>
    <rect width="400" height="320" fill="#11132a"/><ellipse cx="200" cy="150" rx="230" ry="160" fill="url(#planetSky${stage})"/>
    <rect width="400" height="320" fill="url(#sky${stage})" opacity=".22"/><g class="stars" fill="#fff">${stars}</g>
    <circle cx="75" cy="110" r="37" fill="${g.light}" opacity=".38"/><ellipse cx="75" cy="110" rx="60" ry="11" fill="none" stroke="${g.accent}" stroke-width="3" transform="rotate(-16 75 110)"/>
    ${TERRAIN[(stage - 1) % TERRAIN.length]}
    <path d="M0 300H400" stroke="${g.accent}" stroke-width="3" opacity=".7"/></svg>`;
}
