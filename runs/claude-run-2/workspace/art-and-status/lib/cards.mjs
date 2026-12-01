// Character cards: stylized cel-shaded portraits with distinct silhouettes and
// shape language, plus canon stats from story-engine/data/characters.json.
import { C, f2, svgDoc, sparkles, crack, goldSeam, rng, poly, hankoKin } from './svg.mjs';
import { textLine, textBlock, richLine, measure } from './text.mjs';
import { windowFrame, panelDefs, chip, badge, nid } from './ui.mjs';
import { INK, clump, facePath, neckEars, faceFill, eye, brow, nose, mouth, fist, torsoPath, shine } from './portrait.mjs';
import { tsuguAt } from './canon.mjs';
import { pellPortrait, pellBg, odranPortrait, odranBg, iseulPortrait, iseulBg, cassianPortrait, cassianBg, hesperPortrait, hesperBg, PANE_DEFS } from './cast.mjs';

const ol = (d, fill, w = 3, extra = '') => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
const cap = (x1, y1, x2, y2, w, fill) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`;

// ---------------------------------------------------------------- TSUGU
export function tsuguPortrait({ hammer = true, gaze = 'front' } = {}) {
  const shape = { cheek: 74, jaw: 60, jawY: 62, chin: 116, chinW: 20 };
  const hair = '#3b2620', hairS = '#26160f';
  const shirt = '#ece3d0', shirtS = '#c9bb9b', apron = '#2b3a66', apronS = '#1b2547';
  let s = '';
  // bun + cord (behind)
  s += `<circle cx="40" cy="-118" r="42" fill="${hair}" stroke="${INK}" stroke-width="3"/>
    <circle cx="74" cy="-140" r="24" fill="${hairS}" stroke="${INK}" stroke-width="3"/>
    <path d="M30 -152 Q52 -150 60 -128 M46 -90 Q70 -100 80 -118" stroke="${hairS}" stroke-width="3" fill="none"/>`;
  s += `<path d="M96 -122 C132 -104 124 -52 150 -22 C160 -10 172 -6 184 -8" stroke="${INK}" stroke-width="12" fill="none" stroke-linecap="round"/>
    <path d="M96 -122 C132 -104 124 -52 150 -22 C160 -10 172 -6 184 -8" stroke="${C.vermilion}" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M92 -118 C118 -84 104 -40 118 -4" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M92 -118 C118 -84 104 -40 118 -4" stroke="${C.vermilionHi}" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M14 -148 Q50 -116 98 -126" stroke="${INK}" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="M14 -148 Q50 -116 98 -126" stroke="${C.vermilion}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  // torso (shirt)
  s += ol(torsoPath(150), shirt);
  s += `<path d="M60 185 L105 200 C140 215 152 300 150 440 L80 440 Z" fill="${shirtS}" opacity="0.7"/>`;
  // kimono collar V: right lapel under, left lapel over
  s += ol('M34 176 L52 182 L-2 262 L-22 250 Z', '#ddd2bb', 2.5);
  s += ol('M-34 176 L-14 172 L40 300 L18 306 Z', '#f4ecdb', 2.5);
  s += `<path d="M-14 172 L34 176 L-2 262 Z" fill="${apronS}"/>`;
  // apron bib + straps
  s += ol('M-104 254 L104 254 L118 440 L-118 440 Z', apron);
  s += `<path d="M30 254 L104 254 L118 440 L56 440 Z" fill="${apronS}" opacity="0.8"/>`;
  s += ol('M-100 256 L-118 196 L-100 190 L-84 256 Z', apron, 2.5) + ol('M100 256 L118 196 L100 190 L84 256 Z', apronS, 2.5);
  // apron pocket + lacquer brush
  s += ol('M28 330 L92 330 L94 392 L30 392 Z', apronS, 2.5);
  s += `<rect x="52" y="292" width="8" height="52" rx="3" fill="#6b3a22" stroke="${INK}" stroke-width="2"/><path d="M52 292 Q56 276 60 292 Z" fill="${C.goldHi}" stroke="${INK}" stroke-width="1.5"/>`;
  s += `<path d="M36 342 H86" stroke="#4a5a8c" stroke-width="2" stroke-dasharray="4 4"/>`;
  // lacquer stains on apron
  // lacquer stains at her left hip (viewer's right), where she wipes the brush
  s += `<circle cx="98" cy="414" r="7" fill="#5a1f14" opacity="0.85"/><circle cx="84" cy="430" r="4" fill="#5a1f14" opacity="0.85"/><path d="M76 404 q8 -6 14 2" stroke="#5a1f14" stroke-width="4" fill="none"/><path d="M-30 300 q6 -4 10 2" stroke="${C.gold}" stroke-width="3" fill="none"/>`;
  // tasuki cords over shoulders
  s += `<path d="M-128 200 C-150 214 -158 250 -150 290" stroke="${INK}" stroke-width="11" fill="none"/><path d="M-128 200 C-150 214 -158 250 -150 290" stroke="${C.vermilion}" stroke-width="6" fill="none"/>
    <path d="M128 200 C150 214 158 250 150 290" stroke="${INK}" stroke-width="11" fill="none"/><path d="M128 200 C150 214 158 250 150 290" stroke="${C.vermilionDeep}" stroke-width="6" fill="none"/>`;
  // neck, ears, face
  s += neckEars(shape);
  s += faceFill(shape, { blush: 0.25 });
  const down = gaze === 'down';
  s += eye(-33, 16, -1, { iris: '#8a5526', shape: 'round', look: down ? [2, 5] : [2, 0], lid: down ? 0.5 : 0 }) + eye(33, 16, 1, { iris: '#8a5526', shape: 'round', look: down ? [-2, 5] : [-2, 0], lid: down ? 0.5 : 0 });
  s += brow(-36, -14, -1, { color: hairS, angle: -4, len: 38, arch: 6 }) + brow(36, -14, 1, { color: hairS, angle: -4, len: 38, arch: 6 });
  s += nose() + mouth('smile', { y: 82 });
  // gold smudge on cheek (lacquer work)
  s += `<path d="M42 62 q10 -3 16 2" stroke="${C.gold}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  // side strands + bangs
  s += ol(clump([[-86, -40], [-98, 20], [-92, 80], [-80, 116], [-82, 62], [-76, 0], [-70, -40]], 0.1), hair);
  s += ol(clump([[86, -40], [96, 10], [88, 62], [74, 92], [80, 40], [74, -8], [68, -40]], 0.1), hair);
  const bangs = [[-84, -6], [-94, -80], [-66, -130], [-14, -150], [46, -142], [86, -104], [94, -40], [86, 6], [74, -26], [66, -52], [52, -20], [40, -54], [22, -26], [12, -58], [-6, -30], [-14, -78], [-30, -36], [-42, -62], [-58, -26], [-66, -54], [-78, -4]];
  s += ol(clump(bangs, 0.11), hair);
  s += `<path d="M-40 -122 Q-10 -96 -6 -64 M20 -132 Q36 -100 28 -72 M60 -118 Q70 -90 64 -70" stroke="${hairS}" stroke-width="3" fill="none"/>`;
  s += shine(0, -18, 118, { opacity: 0.22, spread: 0.45 });
  if (!hammer) return s;
  // raised hand with kanazuchi (viewer's left)
  s += `<path d="M-205 450 L-168 440 L-120 300 L-150 290 Z" fill="${C.skin}" stroke="${INK}" stroke-width="3"/>
    <path d="M-168 440 L-120 300 L-132 296 L-186 446 Z" fill="${C.skinShade}" opacity="0.7"/>
    <path d="M-212 452 Q-188 420 -160 438 L-168 470 Z" fill="${shirt}" stroke="${INK}" stroke-width="3"/>`;
  s += `<rect x="-131" y="146" width="14" height="190" rx="5" fill="#c79a5a" stroke="${INK}" stroke-width="3"/>
    <rect x="-128" y="150" width="4" height="180" fill="#fff" opacity="0.35"/>
    <rect x="-170" y="120" width="92" height="34" rx="5" fill="#d6dbe0" stroke="${INK}" stroke-width="3"/>
    <rect x="-170" y="120" width="92" height="10" rx="4" fill="#fff" opacity="0.6"/>
    <path d="M-170 140 H-78" stroke="${C.gold}" stroke-width="3"/>`;
  s += fist(-124, 286, { rot: 0, s: 1.05 });
  return s;
}

function tsuguBg(w, h) {
  const c = crack([-40, h * 0.15], [w + 40, h * 0.78], { seed: 21, segs: 18, rough: 0.12, branches: 3, branchLen: 0.18 });
  return `<rect width="${w}" height="${h}" fill="url(#bgTsugu)"/>
    <circle cx="${w / 2}" cy="${h * 0.48}" r="${w * 0.46}" fill="none" stroke="${C.goldHi}" stroke-opacity="0.18" stroke-width="22"/>
    <circle cx="${w / 2}" cy="${h * 0.48}" r="${w * 0.38}" fill="none" stroke="${C.goldHi}" stroke-opacity="0.1" stroke-width="6"/>
    <g opacity="0.55">${goldSeam(c, { width: 5 })}</g>
    <rect y="${h * 0.72}" width="${w}" height="${h * 0.28}" fill="url(#seigaiha)" opacity="0.3"/>
    ${sparkles(70, [0, 0, w, h], { seed: 4, rmax: 2.6 })}`;
}

// ---------------------------------------------------------------- card layout
const THEMES = {
  tsugu: { grad: ['#7a5523', '#1a0f08'], accent: C.gold, portrait: tsuguPortrait, bg: tsuguBg, scale: 0.8, at: [278, 236] },
  pell: { grad: ['#2f6a5e', '#0a1815'], accent: C.jade, portrait: pellPortrait, bg: pellBg, scale: 0.8, at: [266, 250] },
  odran: { grad: ['#7a2d1c', '#140705'], accent: C.vermilion, portrait: odranPortrait, bg: odranBg, scale: 0.78, at: [250, 236] },
  iseul: { grad: ['#283a6e', '#060912'], accent: C.indigoHi, portrait: iseulPortrait, bg: iseulBg, scale: 0.8, at: [296, 236] },
  cassian: { grad: ['#4a4370', '#0d0b17'], accent: '#c9c2ff', portrait: cassianPortrait, bg: cassianBg, scale: 0.8, at: [252, 236] },
  hesper: { grad: ['#6e4a22', '#140b05'], accent: C.goldHi, portrait: hesperPortrait, bg: hesperBg, scale: 0.8, at: [256, 246] },
};

export function characterCard(canon, id, { stats, quote, role }) {
  const ch = canon.charById[id];
  const th = THEMES[id];
  const W = 600, H = 900, px = 34, py = 34, pw = 532, ph = 540;
  const clip = nid('pc');
  let b = `<rect width="${W}" height="${H}" fill="#0b0a0d"/>`;
  b += windowFrame({ x: 16, y: 16, w: W - 32, h: H - 32, accent: th.accent, seamSeed: id.length * 5 });
  b += `<clipPath id="${clip}"><rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="12"/></clipPath>
    <g clip-path="url(#${clip})"><g transform="translate(${px} ${py})">${th.bg(pw, ph)}
      <g transform="translate(${th.at[0]} ${th.at[1]}) scale(${th.scale})">${th.portrait()}</g></g>
      <rect x="${px}" y="${py + ph - 120}" width="${pw}" height="120" fill="url(#fadeDown)"/></g>
    <rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="12" fill="none" stroke="${C.gold}" stroke-opacity="0.55" stroke-width="1.5"/>`;
  // name plate
  b += textLine(ch.name.toUpperCase(), [48, 588, 420, 46], { size: 36, weight: 'bold', font: 'serif', fill: 'url(#goldText)', ls: 1 });
  b += badge(stats.tier, 520, 598, 1.2);
  const labels = [
    { t: `CLASS · ${ch.class.split('(')[0].trim().toUpperCase()}`, color: th.accent === C.gold ? C.jade : th.accent },
    { t: role.toUpperCase(), color: C.indigoHi },
    ...(stats.extra ? [{ t: stats.extra.toUpperCase(), color: C.gold }] : []),
  ];
  const nat = labels.map((l) => measure(l.t, { weight: 'bold', size: 12, ls: 1.2 }) + 30);
  const avail = 504 - (labels.length - 1) * 10;
  const k = Math.min(1, avail / nat.reduce((a, v) => a + v, 0));
  let cx = 48;
  labels.forEach((l, i) => { const cw = nat[i] * k; b += chip(l.t, f2(cx), 642, { color: l.color, w: f2(cw), size: 12 }); cx += cw + 10; });
  // quote
  b += `<path d="M48 690 h6 v-6 a10 10 0 0 1 10 -10" fill="none"/>`;
  b += `<rect x="48" y="684" width="4" height="70" fill="${th.accent}" opacity="0.8"/>`;
  b += textBlock(`“${quote}”`, [64, 684, 488, 72], { size: 18, font: 'serif', fill: '#efe3c8', lineHeight: 1.32, minSize: 12, valign: 'middle' });
  // stats
  const tw = (W - 96 - 3 * 10) / 4;
  stats.tiles.forEach((t, i) => {
    const x = 48 + i * (tw + 10), y = 772;
    b += `<rect x="${f2(x)}" y="${y}" width="${f2(tw)}" height="62" rx="8" fill="#fff" opacity="0.04" stroke="${t.color}" stroke-opacity="0.5"/>`;
    b += textLine(t.label, [f2(x + 12), y + 9, f2(tw - 24), 14], { size: 11, weight: 'bold', fill: t.color, ls: 1.6 });
    b += textLine(String(t.value), [f2(x + 12), y + 26, f2(tw - 24), 28], { size: 22, weight: 'bold', font: 'serif', fill: '#fff' });
  });
  b += textLine(`Voice — ${ch.voice}`, [48, 846, 504, 16], { size: 11.5, fill: '#8c8170' });
  const defs = PANE_DEFS + `<linearGradient id="fadeDown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0a0d" stop-opacity="0"/><stop offset="1" stop-color="#0b0a0d" stop-opacity="0.92"/></linearGradient>
    <radialGradient id="bg${id[0].toUpperCase() + id.slice(1)}" cx="0.5" cy="0.42" r="0.75"><stop offset="0" stop-color="${th.grad[0]}"/><stop offset="1" stop-color="${th.grad[1]}"/></radialGradient>`;
  return { file: `cards/card-${id}.svg`, kind: 'character-card', title: `${ch.name} — character card`, svg: svgDoc({ w: W, h: H, title: `Character card — ${ch.name}`, defs: panelDefs() + defs, body: b }) };
}

export function allCards(canon) {
  const last = canon.events[canon.events.length - 1].id;
  const end = tsuguAt(canon, last);
  const ch = canon.charById;
  const T = (label, value, color) => ({ label, value, color });
  const tierName = (id) => (canon.system.tiers.find((t) => t.id === id) || { name: 'Unrated' }).name;
  const specs = [
    ['tsugu', { role: 'Protagonist · Isekai', quote: 'It isn’t ruined. It’s only telling me where the gold goes.',
      stats: { tier: end.tier.name, tiles: [T('VALUE', end.value, C.goldHi), T('VIGOR', end.vigor, C.jadeHi), T('STRAIN CAP', end.strainCap, C.vermilionHi), T('GILT', end.gilt, C.gold)] } }],
    ['pell', { role: 'Ally · Porter', quote: 'Five grains. Plus interest. Plus one more grain for that look.',
      stats: { tier: tierName(ch.pell.tier), extra: `AGE ${ch.pell.age}`, tiles: [T('ART', canon.skillById.heavy_pack.name, C.jadeHi), T('FRAME', 'Seamed', C.goldHi), T('LOAN', '5 grains', C.vermilionHi), T('UNION', 'Saltstair', C.indigoHi)] } }],
    ['odran', { role: 'Ally · Shield', quote: 'Stand. Behind me.',
      stats: { tier: tierName(ch.odran.tier), extra: `AGE ${ch.odran.age}`, tiles: [T('VIGOR', ch.odran.vigor, C.jadeHi), T('POWER', ch.odran.power, C.indigoHi), T('GUARD', ch.odran.guard, C.indigoHi), T('BOND', 'Hearthward', C.goldHi)] } }],
    ['iseul', { role: 'Co-lead · Regressor', quote: 'One: you die on Floor Five. Two: you weren’t there last time. Three: I hate variables.',
      stats: { tier: tierName(ch.iseul.tier), extra: `AGE ${ch.iseul.age}`, tiles: [T('VIGOR', ch.iseul.vigor, C.jadeHi), T('POWER', ch.iseul.power, C.indigoHi), T('GUARD', ch.iseul.guard, C.indigoHi), T('LOOPS', ch.iseul.regressions, C.vermilionHi)] } }],
    ['cassian', { role: 'Rival · Gilded Concord', quote: 'A zero-value class is a liability, Miss Ishiyama. I say so with the deepest respect for liabilities.',
      stats: { tier: tierName(ch.cassian.tier), extra: `AGE ${ch.cassian.age}`, tiles: [T('VIGOR', ch.cassian.vigor, C.jadeHi), T('POWER', ch.cassian.power, C.indigoHi), T('GUARD', ch.cassian.guard, C.indigoHi), T('EYE', 'Appraiser', C.goldHi)] } }],
    ['hesper', { role: 'Mentor · Assay Hall', quote: 'Ten grains, the attic, and advice, which is free, though nobody ever takes the free thing, do they.',
      stats: { tier: 'Unrated', extra: `AGE ${ch.hesper.age}`, tiles: [T('LOAN', '10 grains', C.vermilionHi), T('RENT', `${canon.system.currency.rent_per_week}/week`, C.gold), T('LENS', 'Gold-seamed', C.goldHi), T('PIPE', 'Always', C.indigoHi)] } }],
  ];
  return specs.map(([id, spec]) => characterCard(canon, id, spec));
}
