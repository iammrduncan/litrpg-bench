// Light-novel insert plates (sashie): black-and-white interior illustrations.
// Colour art from the portrait kit is desaturated through an SVG filter, then
// screentone and hatching are laid over it, the way LN plates are toned.
import { C, f2, svgDoc, sparkles, crack, rng, poly, smooth } from './svg.mjs';
import { textLine, textBlock } from './text.mjs';
import { tsuguPortrait } from './cards.mjs';
import { odranPortrait } from './cast.mjs';
import { figure, capsule } from './figure.mjs';
import { INK } from './portrait.mjs';

const W = 1000, H = 1420;
const MONO = `<filter id="mono" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncR type="gamma" amplitude="1.08" exponent="1.15" offset="0"/><feFuncG type="gamma" amplitude="1.08" exponent="1.15" offset="0"/><feFuncB type="gamma" amplitude="1.08" exponent="1.15" offset="0"/></feComponentTransfer>
  </filter>`;

function hand(x, y, { s = 1, rot = 0, mirror = 1, skin = C.skin, shade = C.skinShade } = {}) {
  const fingers = [[-15, 0, 30, -6], [-5, -3, 34, -2], [5, -3, 31, 3], [14, 0, 24, 8]];
  const parts = [{ d: 'M-20 46 L-24 4 Q-22 -6 -12 -6 L14 -6 Q24 -4 22 6 L18 46 Z' }];
  fingers.forEach(([fx, fy, len, ang]) => {
    const a = (ang * Math.PI) / 180;
    parts.push({ d: capsule([fx, fy], [fx + Math.sin(a) * len, fy - Math.cos(a) * len], 5.6, 4.4) });
  });
  parts.push({ d: capsule([-18, 26], [-40, 8], 7, 5.5) });
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${mirror * s} ${s})">
    <g fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round">${parts.map((p) => `<path d="${p.d}"/>`).join('')}</g>
    ${parts.map((p) => `<path d="${p.d}" fill="${skin}"/>`).join('')}
    <path d="M6 0 L18 46 L22 6 Q24 -4 14 -6 Z" fill="${shade}" opacity="0.6"/></g>`;
}

function plateCaption(lines, x, y, w, sub) {
  const h = 26 + lines.length * 34 + (sub ? 26 : 0);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${INK}" stroke-width="2"/>`;
  lines.forEach((t, i) => { s += textLine(t, [x + 18, y + 14 + i * 34, w - 36, 30], { size: 23, font: 'serif', fill: INK }); });
  if (sub) s += textLine(sub, [x + 18, y + 18 + lines.length * 34, w - 36, 20], { size: 14, fill: '#555', ls: 2 });
  return s;
}

// Plate 1 — Chapter 2: Tsugu seams Pell's pack frame at the Lamp & Ladle, 7 a.m.
function platePackFrame() {
  const r = rng(5);
  let art = `<rect width="${W}" height="${H}" fill="#e9e4da"/>`;
  // window light (left) + wall
  art += `<rect x="70" y="210" width="230" height="330" fill="#fff"/><path d="M185 210 V540 M70 375 H300" stroke="#555" stroke-width="10"/><rect x="70" y="210" width="230" height="330" fill="none" stroke="#333" stroke-width="6"/>`;
  art += `<path d="M300 210 L520 880 L40 880 L70 540 Z" fill="#fff" opacity="0.35"/>`;
  // beams + posts
  art += `<rect x="0" y="100" width="${W}" height="56" fill="#6b5a4a"/><rect x="0" y="150" width="${W}" height="8" fill="#3a2e24"/>`;
  for (let i = 0; i < 40; i++) art += `<path d="M${f2(r() * W)} ${f2(104 + r() * 44)} h${f2(30 + r() * 80)}" stroke="#4a3c30" stroke-width="1.5"/>`;
  art += `<rect x="900" y="150" width="60" height="740" fill="#5a4a3c"/>`;
  // shelves of cups (right wall)
  for (const sy of [380, 520]) {
    art += `<rect x="700" y="${sy}" width="200" height="12" fill="#5a4a3c"/>`;
    for (let i = 0; i < 5; i++) art += `<path d="M${712 + i * 38} ${sy} l4 -30 h24 l4 30 z" fill="#d8d8d0" stroke="#333" stroke-width="2"/>`;
  }
  // hanging lamp
  art += `<path d="M690 158 V230" stroke="#333" stroke-width="3"/><circle cx="690" cy="262" r="120" fill="#fff" opacity="0.7" filter="url(#glowSoft)"/>`;
  art += `<path d="M668 230 H712 L720 280 H660 Z" fill="#f6f2e8" stroke="#333" stroke-width="3"/><path d="M660 280 H720 L708 296 H672 Z" fill="#666" stroke="#333" stroke-width="2"/>`;
  // Tsugu behind the table, eyes down on the work
  art += `<g transform="translate(470 520) scale(1.06)">${tsuguPortrait({ hammer: false, gaze: 'down' })}</g>`;
  // the table (near edge toward the viewer)
  art += `<path d="M20 860 L980 860 L1000 1180 L0 1180 Z" fill="#8a7460" stroke="#2a2018" stroke-width="4"/>`;
  for (let i = 0; i < 16; i++) art += `<path d="M${20 + i * 62} 862 Q${30 + i * 64} 1000 ${i * 66} 1178" stroke="#5a4a3a" stroke-width="2" fill="none" opacity="0.7"/>`;
  art += `<rect x="0" y="1170" width="${W}" height="30" fill="#3a2e24"/>`;
  // the pack frame lying across the table
  const bar = (y, h, col) => `<rect x="60" y="${y}" width="880" height="${h}" rx="6" fill="${col}" stroke="${INK}" stroke-width="4"/>`;
  art += bar(1030, 34, '#c9a27a') + `<rect x="64" y="1052" width="872" height="8" fill="#9c7650"/>`;
  for (const x of [160, 400, 640, 860]) art += `<path d="M${x} 924 L${x + 16} 1046" stroke="${INK}" stroke-width="24" stroke-linecap="round"/><path d="M${x} 924 L${x + 16} 1046" stroke="#c9a27a" stroke-width="16" stroke-linecap="round"/>`;
  art += bar(900, 30, '#d3ae86') + `<rect x="64" y="920" width="872" height="6" fill="#9c7650"/>`;
  // the split, taking gold — rendered as light
  const k = crack([300, 914], [700, 916], { seed: 14, segs: 14, rough: 0.05, branches: 2, branchLen: 0.08 });
  art += `<path d="M${k.main.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L')}" stroke="#fff" stroke-width="16" fill="none" filter="url(#glow)"/>`;
  art += `<path d="M${k.main.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L')}" stroke="${C.goldHi}" stroke-width="5" fill="none"/>`;
  art += `<circle cx="500" cy="915" r="160" fill="#fff" opacity="0.4" filter="url(#glowBig)"/>`;
  // her forearms and hands, flat on either side of the split
  art += `<path d="${capsule([300, 760], [392, 880], 30, 22)}" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>`;
  art += `<path d="${capsule([660, 760], [606, 880], 30, 22)}" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>`;
  art += hand(400, 900, { s: 1.25, rot: 160, mirror: 1 }) + hand(600, 900, { s: 1.25, rot: -160, mirror: -1 });
  art += sparkles(40, [300, 820, 400, 120], { seed: 6, color: '#fff', rmax: 3 });
  // Pell, over-the-shoulder in the foreground (cap, cropped hair), deep in screentone
  art += `<path d="M-60 ${H} C-40 1260 80 1180 210 1180 C340 1180 420 1260 450 ${H} Z" fill="#2c2c2c"/>`;
  art += `<circle cx="215" cy="1110" r="104" fill="#3a3a3a"/>`;
  art += `<path d="M100 1080 C110 1000 180 970 250 975 C320 980 350 1030 340 1080 Z" fill="#4a4a4a" stroke="#111" stroke-width="3"/><path d="M330 1078 Q390 1086 410 1102 L340 1100 Z" fill="#222"/>`;
  art += `<rect x="-60" y="960" width="520" height="460" fill="url(#dots)" opacity="0.35"/>`;
  let s = `<g filter="url(#mono)">${art}</g>`;
  // tone + hatch passes on top (true B&W)
  s += `<rect x="900" y="150" width="60" height="740" fill="url(#hatch)" opacity="0.5"/>`;
  s += `<path d="M20 1100 L980 1100 L1000 1180 L0 1180 Z" fill="url(#hatchLight)" opacity="0.5"/>`;
  s += `<rect x="0" y="0" width="${W}" height="100" fill="url(#dotsFine)" opacity="0.25"/>`;
  s += plateCaption(['“Don’t go soppy on me, Zero,” she said.', '“It’s a pack frame.”'], 470, 196, 500, 'CHAPTER 2 · THE PACK FRAME');
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="${INK}" stroke-width="8"/>`;
  return { file: 'plates/plate-02-the-pack-frame.svg', kind: 'plate', title: 'Insert plate — Ch. 2 “The Pack Frame”', svg: svgDoc({ w: W, h: H, title: 'LN insert plate — Chapter 2, The Pack Frame', desc: 'Tsugu seams the split in Pell’s pack frame at the Lamp & Ladle (Day 2, canon event E03).', defs: MONO, body: s }) };
}

// Plate 2 — Chapter 1: Odran on the Assay Hall steps, half a sword across his knees.
function plateSteps() {
  const r = rng(8);
  let art = `<rect width="${W}" height="${H}" fill="#f2efe8"/>`;
  // the Hollow Spire, coming apart a third of the way into the sky
  art += `<path d="M610 640 L640 330 L700 330 L730 640 Z" fill="#cfcfcf" stroke="#555" stroke-width="3"/>`;
  for (let i = 0; i < 9; i++) { const y = 300 - i * 34, x = 650 + (r() - 0.5) * i * 22, w = 50 + r() * 50; art += `<path d="M${f2(x - w / 2)} ${f2(y)} l${f2(w)} ${f2(-6 + r() * 12)} l${f2(-10)} ${f2(18)} l${f2(-w + 20)} 0 z" fill="#d8d8d8" stroke="#555" stroke-width="2.5" transform="rotate(${f2((r() - 0.5) * 20)} ${f2(x)} ${f2(y)})"/>`; }
  for (let i = 0; i < 26; i++) art += `<path d="M${f2(560 + r() * 230)} ${f2(20 + r() * 260)} l6 -2 l2 6 z" fill="#777"/>`;
  // the city rising toward the sky
  for (let i = 0; i < 30; i++) { const bx = 300 + i * 24, bh = 40 + r() * 90; art += `<rect x="${bx}" y="${f2(660 - bh)}" width="22" height="${f2(bh)}" fill="#d0d0d0" stroke="#777" stroke-width="1.5"/>`; }
  // Assay Hall columns + doors (left)
  art += `<rect x="0" y="0" width="300" height="700" fill="#bdbdbd"/><rect x="40" y="120" width="190" height="580" fill="#3a3a3a"/><rect x="58" y="140" width="154" height="560" fill="#555"/>`;
  for (const x of [0, 250]) art += `<rect x="${x}" y="0" width="50" height="720" fill="#e0e0e0" stroke="#444" stroke-width="3"/>`;
  // the wide steps, descending toward the viewer
  for (let i = 0; i < 9; i++) {
    const y = 700 + i * 82;
    art += `<path d="M0 ${y} L${W} ${y - 40 + i * 4} L${W} ${y + 82} L0 ${y + 82} Z" fill="${i % 2 ? '#dcdcdc' : '#e8e8e8'}" stroke="#444" stroke-width="3"/>`;
    art += `<path d="M0 ${y + 14} L${W} ${y - 26 + i * 4}" stroke="#999" stroke-width="2"/>`;
  }
  // Tsugu, on the top step (seated, knees up), looking down at him
  art += figure({ x: 200, y: 706, facing: 1, scale: 2.7, torso: 20, neck: 20, armB: [6, 22], armF: [14, 18], legB: [84, 92], legF: [90, 100], toe: [0, 0] }, { who: 'tsugu', style: 'mono' }).svg;
  // Odran, two steps below, in the foreground
  art += `<g transform="translate(640 860) scale(1.02)">${odranPortrait({ sword: 'broken-lap' })}</g>`;
  let s = `<g filter="url(#mono)">${art}</g>`;
  s += `<rect x="0" y="0" width="${W}" height="330" fill="url(#dotsFine)" opacity="0.18"/>`;
  s += `<rect x="40" y="120" width="190" height="580" fill="url(#crossHatch)" opacity="0.35"/>`;
  s += `<path d="M0 1240 L${W} 1240 L${W} ${H} L0 ${H} Z" fill="url(#hatchLight)" opacity="0.4"/>`;
  s += plateCaption(['Across his knees lay a sword.', 'Half a sword.'], 40, 1250, 420, 'CHAPTER 1 · ZERO MARKS');
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="${INK}" stroke-width="8"/>`;
  return { file: 'plates/plate-01-assay-hall-steps.svg', kind: 'plate', title: 'Insert plate — Ch. 1 “Zero Marks”', svg: svgDoc({ w: W, h: H, title: 'LN insert plate — Chapter 1, the Assay Hall steps', desc: 'Day 1 (canon event E01): Odran Kesh with broken Hearthward; Tsugu on the top step.', defs: MONO, body: s }) };
}

export const allPlates = () => [plateSteps(), platePackFrame()];
