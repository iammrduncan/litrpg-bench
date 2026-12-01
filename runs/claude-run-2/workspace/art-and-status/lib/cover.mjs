// Cover / kuchie key visual: Tsugu, backlit, before the Cracked Warden on Floor 5.
import { C, f2, svgDoc, sparkles, crack, goldSeam, rng, poly, hankoKin, strip, smooth } from './svg.mjs';
import { textLine, textBlock, richLine } from './text.mjs';
import { figure } from './figure.mjs';
import { warden, wardenDefs } from './warden.mjs';

export function cover(canon) {
  const W = 1200, H = 1700, M = 72; // M = text safe margin
  const r = rng(99);
  let b = '';
  // sky + light
  b += `<rect width="${W}" height="${H}" fill="url(#coverSky)"/>`;
  b += `<rect width="${W}" height="${H}" fill="url(#asanoha)" opacity="0.05"/>`;
  b += `<circle cx="760" cy="620" r="520" fill="#ffcf6a" opacity="0.16" filter="url(#glowBig)"/>`;
  for (let i = 0; i < 5; i++) {
    const x0 = 80 + i * 170;
    b += `<path d="M${x0} -40 L${x0 + 110} -40 L${x0 + 480} ${H * 0.82} L${x0 + 300} ${H * 0.82} Z" fill="#f6dc8e" opacity="${f2(0.035 + r() * 0.04)}"/>`;
  }
  // floating shards of the Spire (background)
  for (let i = 0; i < 16; i++) {
    const cx = r() * W, cy = 140 + r() * 700, sz = 14 + r() * 60;
    const pts = Array.from({ length: 5 }, (_, j) => { const a = (j / 5) * Math.PI * 2 + r(); return [cx + Math.cos(a) * sz * (0.6 + r() * 0.5), cy + Math.sin(a) * sz * (0.5 + r() * 0.4)]; });
    b += `<path d="${poly(pts)}" fill="#1b1730" stroke="${C.gold}" stroke-opacity="0.35" stroke-width="1.5" opacity="${f2(0.5 + r() * 0.4)}"/>`;
  }
  // belfry frame: timber posts, beams, ropes
  b += `<path d="M0 0 H${W} V120 Q${W / 2} 210 0 120 Z" fill="#0d0a0c"/>`;
  b += `<rect x="-20" y="0" width="120" height="${H}" fill="#0f0b0b"/><rect x="${W - 100}" y="0" width="120" height="${H}" fill="#0f0b0b"/>`;
  b += `<path d="M100 120 L300 330 M${W - 100} 120 L${W - 300} 330" stroke="#0f0b0b" stroke-width="40"/>`;
  b += `<path d="M96 0 V${H}" stroke="${C.vermilion}" stroke-opacity="0.35" stroke-width="3"/><path d="M${W - 96} 0 V${H}" stroke="${C.vermilionHi}" stroke-opacity="0.5" stroke-width="3"/>`;
  b += `<path d="M240 160 Q250 420 228 640 M980 150 Q968 380 990 560" stroke="#2a201a" stroke-width="6" fill="none"/>`;
  // floor with perspective + floor cracks
  b += `<path d="M0 1250 L${W} 1250 L${W} ${H} L0 ${H} Z" fill="url(#coverFloor)"/>`;
  for (let i = -8; i <= 8; i++) b += `<path d="M${720 + i * 18} 1250 L${720 + i * 190} ${H}" stroke="#000" stroke-opacity="0.35" stroke-width="2"/>`;
  for (const y of [1290, 1350, 1440, 1560]) b += `<path d="M0 ${y} H${W}" stroke="#000" stroke-opacity="0.3" stroke-width="2"/>`;
  // the Warden
  const wd = warden({ x: 730, y: 1100, W: 690, H: 760, crackGlow: 1, seed: 8 });
  b += wd.svg;
  // ground glow under bell mouth
  b += `<ellipse cx="730" cy="1260" rx="420" ry="40" fill="${C.goldHi}" opacity="0.18" filter="url(#glowSoft)"/>`;
  // the great seam: top-left edge -> bell crown, and bell lip -> Tsugu's hand
  const crown = wd.crackPts[wd.crackPts.length - 1], lip = wd.crackPts[0];
  const s1 = crack([90, 250], crown, { seed: 31, segs: 18, rough: 0.07, branches: 3, branchLen: 0.12 });
  b += goldSeam(s1, { width: 7 });
  // Tsugu silhouette (backlit by the bell), facing the Warden
  // haze in front of the bell's feet (depth)
  b += `<rect x="0" y="1120" width="${W}" height="220" fill="url(#haze)"/>`;
  const T = coverTsugu();
  const tip = T.fingertip;
  // gold-seam light running from her fingertips into the foot of the crack
  const s2 = crack([tip[0] + 4, tip[1]], [lip[0] - 6, lip[1] - 26], { seed: 12, segs: 11, rough: 0.07, branches: 1, branchLen: 0.16 });
  b += `<g opacity="0.95">${goldSeam(s2, { width: 4.5 })}</g>`;
  b += T.svg;
  b += `<g filter="url(#glow)">${sparkles(26, [tip[0] - 6, tip[1] - 40, 120, 80], { seed: 3, rmax: 3.2 })}</g>`;
  b += sparkles(110, [tip[0], tip[1] - 160, 300, 240], { seed: 4, rmax: 2.4 });
  b += sparkles(120, [0, 0, W, 1250], { seed: 5, rmax: 1.8, opacity: 0.6 });
  // title block
  b += `<rect x="0" y="1180" width="${W}" height="${H - 1180}" fill="url(#coverFade)"/>`;
  b += textLine('THE KINTSUGI LEDGER  ·  VOLUME 1', [M, 1398, W - 2 * M, 24], { size: 21, weight: 'bold', fill: C.vermilionHi, ls: 7, align: 'middle' });
  b += `<g filter="url(#glowSoft)" opacity="0.55">${textLine('GOLD IN THE CRACKS', [M, 1438, W - 2 * M, 120], { size: 104, weight: 'bold', font: 'serif', fill: C.gold, ls: 3, align: 'middle', valign: 'middle' })}</g>`;
  b += textLine('GOLD IN THE CRACKS', [M, 1438, W - 2 * M, 120], { size: 104, weight: 'bold', font: 'serif', fill: 'url(#goldText)', ls: 3, align: 'middle', valign: 'middle', extra: { stroke: '#2a1a08', 'stroke-width': 1.5 } });
  b += `<rect x="${W / 2 - 220}" y="1572" width="440" height="1.5" fill="url(#goldEdge)"/>`;
  b += textLine('Appraised at zero. Paid in gold.', [M + 120, 1588, W - 2 * M - 240, 34], { size: 27, font: 'serif', fill: C.goldPale, align: 'middle' });
  b += hankoKin(W - M - 92, 1574, 92);
  b += textLine('A LIGHT NOVEL', [M, 1606, 220, 20], { size: 15, weight: 'bold', fill: '#9d8f78', ls: 4 });
  // top band
  b += textLine('BOOK 1  ·  FLOOR FIVE: THE BELFRY', [M + 40, 52, W - 2 * M - 80, 22], { size: 17, weight: 'bold', fill: C.goldHi, ls: 6, align: 'middle' });
  b += `<rect x="${W / 2 - 160}" y="86" width="320" height="1.5" fill="url(#goldEdge)"/>`;
  const defs = wardenDefs() + `
    <linearGradient id="coverSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1028"/><stop offset="0.45" stop-color="#2b2142"/><stop offset="0.72" stop-color="#3a1f1a"/><stop offset="1" stop-color="#120a08"/></linearGradient>
    <linearGradient id="coverFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a1e"/><stop offset="1" stop-color="#0c0806"/></linearGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3c77a" stop-opacity="0"/><stop offset="0.6" stop-color="#f3c77a" stop-opacity="0.12"/><stop offset="1" stop-color="#f3c77a" stop-opacity="0"/></linearGradient>
    <linearGradient id="coverFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0706" stop-opacity="0"/><stop offset="0.35" stop-color="#0a0706" stop-opacity="0.82"/><stop offset="1" stop-color="#070505" stop-opacity="0.98"/></linearGradient>`;
  return [{ file: 'cover/cover-gold-in-the-cracks.svg', kind: 'cover', title: 'Cover — Gold in the Cracks (Vol. 1)', svg: svgDoc({ w: W, h: H, title: 'Gold in the Cracks — The Kintsugi Ledger Vol. 1 — cover', desc: 'Kuchie key visual: Ishiyama Tsugu before the Cracked Warden on Floor 5, Day 15.', defs, body: b }) }];
}

export const allCover = (canon) => cover(canon);

// Hand-authored three-quarter-back silhouette of Tsugu for the cover: cord-tied bun with two
// trailing cord tails, long-sleeved shirt with draped sleeves, indigo work-apron ties and
// skirt flaps blown back by the bell's wind, kanazuchi in the lowered hand, reaching hand open.
function coverTsugu() {
  const DARK = '#0b0807', APRON = '#1e2a55', CORD = '#c23a24', RIM = C.goldHi;
  const parts = []; // [d, fill]
  const add = (d, fill = DARK) => parts.push([d, fill]);
  // apron flaps + ties (behind the body)
  add(smooth([[266, 1098], [238, 1130], [212, 1180], [204, 1232], [236, 1246], [258, 1206], [272, 1150]], true, 0.4), APRON);
  add(smooth([[326, 1100], [352, 1146], [372, 1196], [390, 1244], [362, 1250], [344, 1200], [326, 1150]], true, 0.4), APRON);
  add(strip([[294, 1094], [266, 1100], [236, 1112], [206, 1130]], [5, 5, 4, 1.4]), APRON);
  add(strip([[296, 1098], [270, 1118], [246, 1140], [222, 1164]], [5, 4.6, 3.6, 1.2]), APRON);
  // legs (loose trousers) + feet
  add(strip([[276, 1112], [262, 1168], [250, 1224], [236, 1282], [224, 1334]], [27, 25, 21, 18, 15]));
  add(strip([[320, 1112], [350, 1164], [378, 1216], [388, 1272], [396, 1330]], [27, 25, 20, 17, 15]));
  add(smooth([[204, 1330], [234, 1328], [242, 1346], [194, 1352], [190, 1342]], true, 0.3));
  add(smooth([[392, 1330], [420, 1332], [446, 1344], [440, 1352], [392, 1352]], true, 0.3));
  // torso (back three-quarter view)
  add(smooth([[262, 952], [250, 985], [252, 1040], [262, 1085], [258, 1118], [334, 1116], [330, 1080], [338, 1030], [344, 975], [330, 950], [312, 942], [288, 944]], true, 0.35));
  // apron bow at the small of the back
  add(`M276 1084 Q284 1076 298 1090 Q284 1098 276 1084 Z`, APRON);
  add(`M318 1082 Q312 1076 298 1090 Q312 1098 318 1082 Z`, APRON);
  // lowered arm (her left): sleeve with wind-blown drape, fist, kanazuchi
  add(strip([[262, 965], [252, 1005], [246, 1045], [243, 1080], [242, 1106]], [17, 16, 14.5, 13, 12]));
  add(`M250 1010 C226 1036 222 1070 230 1094 L244 1084 Z`);
  add(`M255.5 1120 A13.5 13.5 0 1 0 228.5 1120 A13.5 13.5 0 1 0 255.5 1120 Z`);
  add(strip([[243, 1112], [240, 1160], [238, 1206]], [4.4, 4.2, 4]));
  add(`M206 1199 L270 1194 Q273 1203 271 1214 L207 1219 Q204 1209 206 1199 Z`);
  // reaching arm (her right): sleeve, hanging drape, open hand with spread fingers
  add(strip([[336, 962], [378, 968], [420, 974], [458, 980], [494, 985]], [17, 15.5, 14, 12.5, 11]));
  add(`M400 984 C418 1020 458 1022 488 1000 L494 988 Z`);
  add(`M527 983 A15 11 -12 1 0 497 983 A15 11 -12 1 0 527 983 Z`);
  const fingers = [
    [[[519, 975], [536, 964], [548, 957]], [4.2, 3.6, 2.8]],
    [[[524, 980], [544, 974], [558, 970]], [4.2, 3.6, 2.8]],
    [[[524, 987], [543, 988], [555, 989]], [4, 3.4, 2.6]],
    [[[519, 994], [533, 1000], [543, 1004]], [3.6, 3, 2.2]],
    [[[505, 976], [509, 962], [517, 951]], [4.4, 3.6, 2.8]],
  ];
  for (const [p, w] of fingers) add(strip(p, w, 0.3));
  // neck + head in profile, chin lifted toward the bell
  const head = `M-14 34 C-34 26 -40 -6 -30 -24 C-20 -40 8 -42 22 -30 C30 -22 33 -12 32 -4 L34 2 C38 8 42 12 41 15 C38 17 35 18 35 20 L37 23 L34 25 L36 28 C34 34 28 38 22 38 C14 38 6 40 2 46 L4 62 L-12 64 Z`;
  const headTf = 'translate(302 886) rotate(-8)';
  // bun + loose strands (head-local)
  const bun = `M-12 -26 A16 16 0 1 0 -44 -26 A16 16 0 1 0 -12 -26 Z`;
  const strands = [strip([[-26, 20], [-46, 22], [-66, 31]], [3, 2, 0.4]), strip([[-20, -36], [-40, -45], [-60, -43]], [2.6, 1.8, 0.3])];
  // cord: band around the bun + two tails trailing back in the wind (head-local)
  const band = strip([[-40, -14], [-28, -24], [-17, -36]], [3.2, 3.4, 3.2], 0.3);
  const tails = [
    strip([[-37, -16], [-62, -14], [-92, -2], [-120, -6], [-148, 4]], [3.6, 3.4, 3, 2.3, 0.7]),
    strip([[-35, -11], [-58, 3], [-84, 18], [-108, 22], [-130, 34]], [3.3, 3, 2.6, 1.9, 0.6]),
  ];
  const draw = (fillOverride) => {
    let o = parts.map(([d, f]) => `<path d="${d}" fill="${fillOverride || f}"/>`).join('');
    o += `<g transform="${headTf}">${[head, bun, ...strands].map((d) => `<path d="${d}" fill="${fillOverride || DARK}"/>`).join('')}
      ${[band, ...tails].map((d) => `<path d="${d}" fill="${fillOverride || CORD}"/>`).join('')}</g>`;
    return o;
  };
  let svg = '';
  svg += `<g transform="translate(9 -5)" filter="url(#glowSoft)" opacity="0.55">${draw(RIM)}</g>`; // bloom toward the bell
  svg += `<g transform="translate(4 -3)">${draw(RIM)}</g>`;                                   // crisp rim light
  svg += draw();
  // tasuki cords crossing her back, the hammer head's steel catching the light
  svg += `<path d="M266 962 L330 1062 M340 962 L268 1062" stroke="#6e2214" stroke-width="5" opacity="0.8"/>`;
  svg += `<path d="M207 1201 L269 1196" stroke="${RIM}" stroke-width="2" opacity="0.8"/>`;
  return { svg, fingertip: [558, 970] };
}
