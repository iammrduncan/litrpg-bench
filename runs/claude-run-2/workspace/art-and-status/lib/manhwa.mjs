// Vertical-scroll manhwa sequence: the Belfry climax of Book 1 (novel ch. 10, Day 15).
// Gutters are the metronome: the canon countdown windows (〔28〕 … 〔1〕) live in the
// gutters between panels; long gutters are silence, short ones are speed. Lighting
// alternates dark/white-hot panel to panel; framing never repeats.
import { C, f2, svgDoc, sparkles, crack, goldSeam, rng, poly, smooth, polyline } from './svg.mjs';
import { textLine, textBlock, textAt, richLine, measure } from './text.mjs';
import { figure, capsule } from './figure.mjs';
import { warden, wardenDefs } from './warden.mjs';
import { INK, eye, brow, nose, faceFill, neckEars, clump, mouth } from './portrait.mjs';
import { cassianPortrait } from './cast.mjs';
import { nid } from './ui.mjs';

const W = 800;

// ---------- lettering & UI helpers ----------
function caption(lines, x, y, w, { dark = false, head = true } = {}) {
  const h = 18 + lines.length * 26;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${dark ? '#0e0b0a' : '#f3ead6'}" stroke="${dark ? C.gold : INK}" stroke-width="2"/>`;
  lines.forEach((t, i) => {
    const isHead = head && i === 0;
    s += textLine(t, [x + 12, y + 10 + i * 26, w - 24, 22], { size: isHead ? 15 : 17, weight: isHead ? 'bold' : undefined, font: isHead ? 'sans' : 'serif', fill: dark ? (isHead ? C.gold : '#efe3c8') : INK, ls: isHead ? 2.5 : 0 });
  });
  return s;
}

function balloon(lines, x, y, w, h, tail, { size = 17, bold = false } = {}) {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry;
  const [tx, ty] = tail;
  const a = Math.atan2(ty - cy, tx - cx);
  const b1 = [cx + Math.cos(a - 0.25) * rx * 0.85, cy + Math.sin(a - 0.25) * ry * 0.85];
  const b2 = [cx + Math.cos(a + 0.25) * rx * 0.85, cy + Math.sin(a + 0.25) * ry * 0.85];
  let s = `<path d="M${f2(b1[0])} ${f2(b1[1])} L${tx} ${ty} L${f2(b2[0])} ${f2(b2[1])} Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
  s += `<ellipse cx="${f2(cx)}" cy="${f2(cy)}" rx="${f2(rx)}" ry="${f2(ry)}" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`;
  s += `<path d="M${f2(b1[0])} ${f2(b1[1])} L${f2(b2[0])} ${f2(b2[1])}" stroke="#fff" stroke-width="5"/>`;
  s += textBlock(lines.join('\n'), [x + w * 0.16, y + h * 0.2, w * 0.68, h * 0.6], { size, weight: bold ? 'bold' : undefined, font: 'sans', fill: INK, align: 'middle', valign: 'middle', lineHeight: 1.2, minSize: 11 });
  return s;
}

function sysPop(lines, x, y, w, { accent = C.gold } = {}) {
  const h = 22 + lines.length * 28;
  let s = `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="12" fill="none" stroke="${accent}" stroke-width="8" opacity="0.4" filter="url(#glow)"/>`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#0e0b0a" fill-opacity="0.9" stroke="${C.goldHi}" stroke-width="1.8"/>`;
  s += `<rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" rx="6" fill="none" stroke="${C.gold}" stroke-opacity="0.4"/>`;
  lines.forEach((ln, i) => {
    const yy = y + 12 + i * 28;
    if (typeof ln === 'string') s += textLine(ln, [x + 16, yy, w - 32, 24], { size: 17, fill: '#efe3c8', align: 'middle', valign: 'middle', font: 'serif' });
    else s += richLine(ln, [x + 16, yy, w - 32, 24], { align: 'middle' });
  });
  return s;
}

function countdown(n, cx, cy) {
  return `<circle cx="${cx}" cy="${cy}" r="30" fill="#0e0b0a" stroke="${C.vermilionHi}" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${C.vermilion}" stroke-width="6" opacity="0.35" filter="url(#glow)"/>
    ${textLine(String(n), [cx - 24, cy - 16, 48, 32], { size: 26, weight: 'bold', font: 'serif', fill: C.vermilionHi, align: 'middle', valign: 'middle' })}`;
}

// SFX lettering: per-letter, rotated, double-stroked. Box = safe area in the same frame.
function sfx(str, x, y, { size = 100, step = 0.74, rise = 0, rot = 0, grow = 0, fill = '#fff', stroke = C.vermilion, box }) {
  let s = '';
  let cx = x;
  [...str].forEach((ch, i) => {
    const sz = size * (1 + grow * i);
    const w = measure(ch, { font: 'sans', weight: 'bold', size: sz });
    const yy = y - rise * i;
    const m = sz * 0.75; // rotation margin
    const safe = [box[0] + m * 0.3, box[1] + m * 0.3, box[2] - m * 0.6, box[3] - m * 0.6].map((v) => f2(v));
    const attrs = { transform: `rotate(${f2(rot + (i % 2 ? 3 : -3))} ${f2(cx + w / 2)} ${f2(yy - sz * 0.35)})` };
    s += textAt(ch, f2(cx), f2(yy), safe, { size: f2(sz), weight: 'bold', fill: stroke, extra: { ...attrs, stroke, 'stroke-width': f2(sz * 0.16), 'stroke-linejoin': 'round' } });
    s += textAt(ch, f2(cx), f2(yy), safe, { size: f2(sz), weight: 'bold', fill, extra: { ...attrs, stroke: INK, 'stroke-width': f2(sz * 0.03) } });
    cx += w * step + sz * 0.02;
  });
  return s;
}

function speedLines(cx, cy, r0, r1, n, { color = '#fff', seed = 1, width = 3, opacity = 0.8 } = {}) {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, rr0 = r0 * (0.8 + r() * 0.5), w = width * (0.4 + r());
    const p1 = [cx + Math.cos(a) * rr0, cy + Math.sin(a) * rr0], p2 = [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1];
    const n2 = [-Math.sin(a) * w, Math.cos(a) * w];
    s += `<path d="M${f2(p1[0])} ${f2(p1[1])} L${f2(p2[0] + n2[0])} ${f2(p2[1] + n2[1])} L${f2(p2[0] - n2[0])} ${f2(p2[1] - n2[1])} Z" fill="${color}" opacity="${f2(opacity * (0.4 + r() * 0.6))}"/>`;
  }
  return s;
}

function hangingBells(w, h, seed, { color = '#1a1420', count = 40, ymax = 0.55 } = {}) {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < count; i++) {
    const x = r() * w, len = 20 + r() * h * ymax, sz = 6 + r() * 16, d = 0.35 + r() * 0.65;
    s += `<g opacity="${f2(d)}"><line x1="${f2(x)}" y1="-5" x2="${f2(x)}" y2="${f2(len)}" stroke="${color}" stroke-width="${f2(1 + sz * 0.06)}"/>
      <path d="M${f2(x - sz * 0.5)} ${f2(len + sz * 1.1)} L${f2(x - sz * 0.42)} ${f2(len + sz * 0.2)} Q${f2(x)} ${f2(len - sz * 0.2)} ${f2(x + sz * 0.42)} ${f2(len + sz * 0.2)} L${f2(x + sz * 0.5)} ${f2(len + sz * 1.1)} Z" fill="${color}"/></g>`;
  }
  return s;
}

// A stylised hand, palm toward viewer, fingers up. mirror=-1 flips.
function hand(x, y, { s = 1, rot = 0, mirror = 1, skin = C.skin, shade = C.skinShade, spread = 1, curl = 0 } = {}) {
  const fingers = [[-15, 0, 32, -8], [-5, -3, 36, -2], [5, -3, 33, 4], [14, 0, 26, 10]];
  const parts = [];
  parts.push({ d: `M-20 46 L-24 4 Q-22 -6 -12 -6 L14 -6 Q24 -4 22 6 L18 46 Z` });
  fingers.forEach(([fx, fy, len, ang]) => {
    const a = (ang * spread + curl) * Math.PI / 180;
    const tip = [fx + Math.sin(a) * len, fy - Math.cos(a) * len];
    const mid = [fx + Math.sin(a) * len * 0.55, fy - Math.cos(a) * len * 0.55];
    parts.push({ d: capsule([fx, fy], mid, 5.6, 5) }, { d: capsule(mid, tip, 5, 4.2) });
  });
  parts.push({ d: capsule([-18, 26], [-36, 6], 7, 6) }, { d: capsule([-36, 6], [-44, -10], 6, 5) });
  let o = `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${mirror * s} ${s})">`;
  o += `<g fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round">${parts.map((p) => `<path d="${p.d}"/>`).join('')}</g>`;
  o += parts.map((p) => `<path d="${p.d}" fill="${skin}"/>`).join('');
  o += `<path d="M6 0 L18 46 L22 6 Q24 -4 14 -6 Z" fill="${shade}" opacity="0.6"/>`;
  o += `<path d="M-14 22 Q-2 30 10 22 M-6 6 v6 M4 6 v6" stroke="${shade}" stroke-width="2" fill="none"/>`;
  o += `</g>`;
  return o;
}

// ---------- panels ----------
function p1Establishing(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="url(#mhSky1)"/>`;
  s += hangingBells(pw, ph, 3, { color: '#2a2036', count: 46, ymax: 0.42 });
  s += `<path d="M0 ${ph * 0.74} L${pw} ${ph * 0.7} L${pw} ${ph} L0 ${ph} Z" fill="url(#mhFloor)"/>`;
  for (let i = -6; i <= 6; i++) s += `<path d="M${470 + i * 14} ${ph * 0.71} L${470 + i * 120} ${ph}" stroke="#000" stroke-opacity="0.35"/>`;
  // light wedge from the crack
  s += `<path d="M455 ${ph * 0.69} L490 ${ph * 0.69} L640 ${ph} L250 ${ph} Z" fill="#fff3c8" opacity="0.28"/>`;
  const wd = warden({ x: 470, y: 352, W: 250, H: 250, crackGlow: 1, seed: 8, glowColor: '#fff3c8' });
  s += `<circle cx="470" cy="230" r="180" fill="#fff3c8" opacity="0.22" filter="url(#glowBig)"/>` + wd.svg;
  // party, backlit
  const sil = (sp, o) => figure(sp, { style: 'silhouette', fill: '#0d0a10', rim: C.goldHi, rimOffset: [2, -1], ...o }).svg;
  s += sil({ x: 150, y: 432, facing: 1, scale: 0.62, torso: 18, armB: [30, 40], armF: [70, 30], legB: [-4, 100], legF: [80, 85] }, { who: 'odran' });
  s += sil({ x: 250, y: 440, facing: 1, scale: 0.58, torso: -4, armB: [10, 10], armF: [60, 40], legB: [-6, 4], legF: [8, 4] }, { who: 'pell' });
  s += sil({ x: 395, y: 425, facing: 1, scale: 0.6, torso: 6, armB: [-10, 10], armF: [120, -20], legB: [-12, 4], legF: [10, 6] }, { who: 'tsugu' });
  s += sil({ x: 640, y: 440, facing: -1, scale: 0.62, torso: 0, armB: [0, 4], armF: [40, 30], legB: [-4, 2], legF: [6, 2] }, { who: 'iseul', propF: 'lantern', propAng: 0 });
  s += sil({ x: 712, y: 452, facing: -1, scale: 0.6, torso: 20, armB: [40, 30], armF: [50, 60], legB: [-4, 100], legF: [80, 85] }, { who: 'cassian' });
  s += caption(['FLOOR 5 · THE BELFRY', 'The note was rising.'], 22, 22, 300);
  s += countdown(28, pw - 54, 54);
  return s;
}

function p2Toll(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="url(#mhBurst)"/>`;
  s += speedLines(400, 330, 160, 900, 70, { color: '#fff6dc', seed: 9, width: 7, opacity: 0.55 });
  for (let i = 0; i < 6; i++) {
    const rx = 140 + i * 120, ry = 40 + i * 34;
    s += `<ellipse cx="400" cy="${380 + i * 8}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-width="${f2(10 - i * 1.3)}" opacity="${f2(0.75 - i * 0.1)}" filter="url(#blur2)"/>`;
    s += `<ellipse cx="400" cy="${380 + i * 8}" rx="${rx}" ry="${ry}" fill="none" stroke="${C.goldHi}" stroke-width="2" opacity="${f2(0.9 - i * 0.12)}"/>`;
  }
  const wd = warden({ x: 400, y: 370, W: 560, H: 470, crackGlow: 1, seed: 8, swing: 5, glowColor: '#ffffff', legs: true });
  s += wd.svg;
  // debris
  const r = rng(12);
  for (let i = 0; i < 24; i++) {
    const a = r() * Math.PI * 2, d = 260 + r() * 260, cx = 400 + Math.cos(a) * d, cy = 380 + Math.sin(a) * d * 0.5, sz = 6 + r() * 14;
    s += `<path d="M${f2(cx)} ${f2(cy)} l${f2(sz)} ${f2(-sz * 0.4)} l${f2(-sz * 0.3)} ${f2(sz)} z" fill="#3a2414" stroke="${INK}" stroke-width="1.5"/>`;
    s += `<path d="M${f2(cx)} ${f2(cy)} l${f2(-Math.cos(a) * 30)} ${f2(-Math.sin(a) * 15)}" stroke="#fff" stroke-width="2" opacity="0.7"/>`;
  }
  // two figures braced against the blast
  s += figure({ x: 110, y: 520, facing: 1, scale: 0.9, torso: 34, neck: 10, armB: [120, 40], armF: [140, 40], legB: [-40, 10], legF: [30, 40] }, { who: 'pell', style: 'silhouette', fill: '#120c0a', wind: [-1, 0] }).svg;
  s += figure({ x: 690, y: 528, facing: -1, scale: 0.95, torso: 30, neck: 6, armB: [100, 60], armF: [130, 30], legB: [-36, 10], legF: [36, 36] }, { who: 'iseul', style: 'silhouette', fill: '#120c0a', wind: [1, 0] }).svg;
  s += sfx('GOOOOONG', 34, 570, { size: 84, step: 0.8, rise: 18, grow: 0.04, box: [0, 0, pw, ph] });
  return s;
}

function p3Eyes(pw, ph) {
  // extreme close-up: Tsugu opens the Sight. Face features reused from the portrait kit at 3.4x.
  const k = 3.4;
  let s = `<rect width="${pw}" height="${ph}" fill="#2a1a12"/>`;
  s += `<g transform="translate(${pw / 2} ${ph / 2 - 40}) scale(${k})">`;
  s += `<rect x="-130" y="-60" width="260" height="140" fill="${C.skin}"/>`;
  s += `<path d="M30 -80 C60 -40 66 40 10 90 L140 90 L140 -80 Z" fill="${C.skinShade}" opacity="0.4"/>`;
  s += eye(-33, 16, -1, { iris: '#8a5526', shape: 'round', look: [1, 0] }) + eye(33, 16, 1, { iris: '#8a5526', shape: 'round', look: [-1, 0] });
  s += brow(-36, -14, -1, { color: '#26160f', angle: 8, len: 38, arch: 4 }) + brow(36, -14, 1, { color: '#26160f', angle: 8, len: 38, arch: 4 });
  s += nose({ x: 3, y: 50 });
  // gold hairlines reflected in the irises
  for (const ex of [-33, 33]) {
    const c1 = crack([ex - 9, 6], [ex + 8, 26], { seed: 3 + ex, segs: 5, rough: 0.35, branches: 2, branchLen: 0.5 });
    s += [c1.main, ...c1.branches].map((p) => `<path d="${polyline(p)}" stroke="${C.goldHi}" stroke-width="0.9" fill="none"/>`).join('');
  }
  s += clump([[-130, -64], [130, -64], [130, -30], [104, -44], [80, -20], [64, -46], [40, -16], [24, -50], [0, -22], [-20, -52], [-44, -18], [-62, -46], [-86, -16], [-108, -40], [-130, -22]], 0.06).replace(/^/, '<path d="').concat(`" fill="#3b2620" stroke="${INK}" stroke-width="1.2"/>`);
  s += `</g>`;
  // white-hot light from the crack (right)
  s += `<rect width="${pw}" height="${ph}" fill="url(#mhHot)"/>`;
  // the System writes in gold brush-strokes over the crack
  s += `<g filter="url(#glow)" opacity="0.8">${textLine('Silence the Fifth Bell — Gold Seam ×3 on the Broken crack · 0/3', [40, ph - 50, pw - 80, 30], { size: 21, font: 'serif', weight: 'bold', fill: C.goldHi, align: 'middle' })}</g>`;
  s += textLine('Silence the Fifth Bell — Gold Seam ×3 on the Broken crack · 0/3', [40, ph - 50, pw - 80, 30], { size: 21, font: 'serif', weight: 'bold', fill: '#fff6d8', align: 'middle' });
  return s;
}

function p4Purse(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="url(#mhViolet)"/>`;
  s += speedLines(600, 200, 40, 700, 60, { color: '#fff', seed: 4, width: 5, opacity: 0.35 });
  // Cassian, two-thirds of a sword lowered, throwing arm forward
  s += `<g transform="translate(200 300) rotate(-8) scale(0.92)">${cassianPortrait({ rapier: false, bruised: true })}</g>`;
  const sh = [300, 330], el = [430, 270], hd = [540, 200];
  const arm = (a, b, r1, r2, fill) => `<path d="${capsule(a, b, r1 + 2.5, r2 + 2.5)}" fill="${INK}"/><path d="${capsule(a, b, r1, r2)}" fill="${fill}"/>`;
  s += arm(sh, el, 32, 26, '#1c2238') + arm(el, hd, 26, 20, '#1c2238');
  s += `<path d="M${el[0] - 30} ${el[1] + 4} L${hd[0] - 20} ${hd[1] + 8}" stroke="${C.gold}" stroke-width="3"/>`;
  s += hand(hd[0] + 24, hd[1] - 10, { s: 1.15, rot: 70, skin: '#f4f1ea', shade: '#cfc8b8', spread: 1.6 });
  // the purse in flight
  s += `<g transform="translate(640 150) rotate(24)">
    <path d="M-120 -14 L-40 -8 M-130 10 L-44 8 M-110 30 L-40 22" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
    <path d="M-28 -20 Q-44 22 0 34 Q44 22 28 -20 Q0 -10 -28 -20 Z" fill="#7a1f2a" stroke="${INK}" stroke-width="3"/>
    <path d="M-24 -16 Q0 -6 24 -16" stroke="${C.goldHi}" stroke-width="3" fill="none" stroke-dasharray="5 4"/>
    <path d="M-20 4 Q0 14 20 4" stroke="${C.gold}" stroke-width="2" fill="none" stroke-dasharray="4 4"/>
    <path d="M-28 -20 Q0 -36 28 -20" stroke="${INK}" stroke-width="3" fill="none"/></g>`;
  s += `<g filter="url(#glow)">${sparkles(18, [560, 150, 160, 90], { seed: 8, rmax: 3 })}</g>` + sparkles(30, [540, 140, 200, 110], { seed: 9, rmax: 2.2 });
  s += balloon(['Fifteen grains.', 'Consider it an investment.'], 380, 318, 360, 150, [380, 290], { size: 19 });
  s += countdown(19, 60, 60);
  return s;
}

function p5Fragments(pw, ph) {
  const r = rng(23);
  let s = `<rect width="${pw}" height="${ph}" fill="#3a2c22"/>`;
  s += `<rect width="${pw}" height="${ph}" fill="url(#crossHatch)" opacity="0.12"/>`;
  // light wedge
  s += `<path d="M${pw * 0.55} 0 L${pw} 0 L${pw} ${ph} L${pw * 0.2} ${ph} Z" fill="#fff3c8" opacity="0.14"/>`;
  // oilcloth fallen open
  s += `<path d="M140 120 L560 70 L690 300 L120 340 Z" fill="#4a4a2a" stroke="${INK}" stroke-width="3"/>`;
  s += `<path d="M140 120 L250 190 L120 340 M560 70 L520 180 L690 300" stroke="#2e2e18" stroke-width="3" fill="none"/>`;
  s += `<path d="M180 160 L540 110 L640 290 L170 310 Z" fill="#5a5a34" opacity="0.6"/>`;
  // twenty-three fragments of Hearthward
  for (let i = 0; i < 23; i++) {
    const cx = 200 + r() * 420, cy = 130 + r() * 180, sz = 12 + r() * 30, a = r() * Math.PI;
    const pts = [[0, -sz], [sz * 0.35, -sz * 0.1], [sz * 0.12, sz * 0.9], [-sz * 0.3, sz * 0.2]].map(([px, py]) => [cx + px * Math.cos(a) - py * Math.sin(a), cy + px * Math.sin(a) + py * Math.cos(a)]);
    s += `<path d="${poly(pts)}" fill="url(#steel)" stroke="${INK}" stroke-width="2"/>`;
    if (i % 3 === 0) s += `<path d="M${f2(pts[0][0])} ${f2(pts[0][1])} L${f2(pts[1][0])} ${f2(pts[1][1])}" stroke="${C.goldHi}" stroke-width="2.6"/>`;
    if (i % 4 === 0) s += `<path d="M${f2(cx - 6)} ${f2(cy)} h12 M${f2(cx)} ${f2(cy - 6)} v12" stroke="#fff" stroke-width="2"/>`;
  }
  // the frame-spine flung like a javelin (from top right)
  s += `<g transform="translate(560 40) rotate(-152)"><rect x="-8" y="-150" width="16" height="190" rx="4" fill="#c9a27a" stroke="${INK}" stroke-width="3"/><path d="M-8 -60 l6 -5 l4 6 l6 -5" stroke="${C.goldHi}" stroke-width="3" fill="none"/></g>`;
  s += `<path d="M610 10 L700 -40 M590 24 L690 -20 M630 30 L720 -6" stroke="#fff" stroke-width="3" opacity="0.6"/>`;
  // rapier tip skittering in from the left: "tink"
  s += `<path d="M30 300 L96 286 L32 292 Z" fill="#d7dde4" stroke="${INK}" stroke-width="2"/><path d="M-10 300 L20 296 M-6 288 L22 290" stroke="#fff" stroke-width="2" opacity="0.7"/>`;
  s += textAt('tink', 96, 270, [0, 0, pw, ph], { size: 22, weight: 'bold', fill: '#fff', extra: { transform: 'rotate(-10 110 262)', stroke: INK, 'stroke-width': 1 } });
  // her knees / apron edge at the bottom
  s += `<path d="M0 ${ph} L0 ${ph - 40} Q200 ${ph - 70} 400 ${ph - 50} Q600 ${ph - 70} ${pw} ${ph - 36} L${pw} ${ph} Z" fill="#2b3a66" stroke="${INK}" stroke-width="3"/>`;
  s += caption(['Twenty-three pieces of Hearthward,', 'bright in the white light.'], 24, 20, 360, { dark: true, head: false });
  s += countdown(9, pw - 54, 54);
  return s;
}

function p6Join(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="#0a0706"/>`;
  s += `<circle cx="400" cy="330" r="300" fill="${C.goldHi}" opacity="0.25" filter="url(#glowBig)"/>`;
  s += `<circle cx="400" cy="330" r="120" fill="#fff6d8" opacity="0.65" filter="url(#glowSoft)"/>`;
  s += speedLines(400, 330, 70, 520, 50, { color: C.goldHi, seed: 31, width: 4, opacity: 0.45 });
  // the five vessels converging, gold seams forming between them
  const pieces = [
    { a: -2.3, fill: 'url(#steel)', pts: [[0, -34], [16, -6], [6, 30], [-14, 4]] },            // Hearthward steel
    { a: -0.9, fill: '#c9a27a', pts: [[-8, -40], [8, -40], [10, 40], [-10, 40]] },             // ash-wood spine
    { a: 0.3, fill: '#e8b04a', pts: [[-22, -18], [22, -18], [18, 22], [-18, 22]], lattice: true }, // lantern brass + amber glass
    { a: 1.6, fill: '#d7dde4', pts: [[-6, -36], [6, -36], [3, 30], [-3, 30]] },              // Assay's etched tip
    { a: 3.0, fill: '#7c8f86', pts: [[-16, -12], [14, -16], [18, 12], [-12, 16]] },            // Oribe shard
  ];
  const centers = pieces.map((p) => [400 + Math.cos(p.a) * 112, 330 + Math.sin(p.a) * 84]);
  for (let i = 0; i < centers.length; i++) {
    const a = centers[i], b = centers[(i + 1) % centers.length];
    s += `<path d="M${f2(a[0])} ${f2(a[1])} Q400 330 ${f2(b[0])} ${f2(b[1])}" stroke="${C.goldHi}" stroke-width="4" fill="none" filter="url(#glow)"/>`;
    s += `<path d="M${f2(a[0])} ${f2(a[1])} Q400 330 ${f2(b[0])} ${f2(b[1])}" stroke="#fff6d8" stroke-width="1.6" fill="none"/>`;
  }
  pieces.forEach((p, i) => {
    const [cx, cy] = centers[i];
    const rot = (p.a * 180) / Math.PI + 90;
    s += `<g transform="translate(${f2(cx)} ${f2(cy)}) rotate(${f2(rot)}) scale(1.5)"><path d="${poly(p.pts)}" fill="${p.fill}" stroke="${INK}" stroke-width="2"/>`;
    if (p.lattice) s += `<path d="M-7 -18 V22 M7 -18 V22 M-20 2 H20" stroke="${C.goldDeep}" stroke-width="2"/><rect x="7" y="2" width="11" height="18" fill="#15151c"/>`;
    if (i === 3) s += `<path d="M-2 -20 h4 M-2 -8 h4 M-1 4 h3" stroke="#7d8996" stroke-width="1.2"/>`;
    if (i === 4) s += `<path d="M-16 -12 L-4 -2 L-12 16" stroke="${C.goldHi}" stroke-width="2.4" fill="none"/>`;
    s += `</g>`;
  });
  // her hands, cupped around the light
  s += hand(240, 470, { s: 2.3, rot: 28, mirror: 1, spread: 1.3 });
  s += hand(560, 470, { s: 2.3, rot: -28, mirror: -1, spread: 1.3 });
  s += `<g filter="url(#glow)">${sparkles(40, [220, 160, 360, 340], { seed: 44, rmax: 3.4 })}</g>`;
  s += sysPop([
    [{ t: 'HIDDEN CONDITION MET', size: 14, weight: 'bold', fill: C.jadeHi, ls: 3 }],
    [{ t: 'Five Vessels, One Seam', size: 22, weight: 'bold', font: 'serif', fill: C.goldHi }],
    [{ t: '[Yobitsugi — Borrowed Shards] · 10 grains · five broken vessels', size: 15, fill: '#efe3c8' }],
  ], 110, 26, 580);
  s += sysPop([[{ t: 'Yobitsugi  ·  Gilt ', size: 18, fill: '#efe3c8' }, { t: '−10', size: 22, weight: 'bold', fill: C.vermilionHi }, { t: '  →  ', size: 18, fill: '#8c8170' }, { t: '23', size: 22, weight: 'bold', font: 'serif', fill: C.goldHi }]], 250, ph - 70, 300, { accent: C.vermilion });
  return s;
}

function p7Strike(pw, ph) {
  // Dutch angle: the panel itself is rotated by the caller.
  let s = `<rect width="${pw}" height="${ph}" fill="url(#bronzeBody)"/>`;
  for (let r0 = 0; r0 < 5; r0++) for (let c = 0; c < 6; c++) s += `<circle cx="${60 + c * 70}" cy="${60 + r0 * 70}" r="16" fill="#000" opacity="0.3"/><circle cx="${56 + c * 70}" cy="${56 + r0 * 70}" r="11" fill="#e2ab64" opacity="0.7"/>`;
  const pose = { x: 175, y: 440, facing: 1, scale: 3.1, torso: 28, neck: -12, armB: [92, 6], armF: [100, -4], legB: [-56, 30], legF: [48, 70], toe: [10, 0] };
  const probe = figure(pose, { who: 'tsugu' }).J;
  const hnd = probe.arms[1].h, ang = 104 * Math.PI / 180;
  const ip = [hnd[0] + Math.sin(ang) * 72 * 3.1, hnd[1] + Math.cos(ang) * 72 * 3.1];
  // the crack: a river of white light, running through the point of impact
  const k = crack([ip[0] + 50, -20], [ip[0] - 40, ph + 20], { seed: 81, segs: 14, rough: 0.06, branches: 4, branchLen: 0.18 });
  s += `<g filter="url(#glowBig)">${[k.main, ...k.branches].map((p) => `<path d="${polyline(p)}" stroke="#fff6d8" stroke-width="80" fill="none"/>`).join('')}</g>`;
  s += [k.main, ...k.branches].map((p, i) => `<path d="${polyline(p)}" stroke="#fff" stroke-width="${i ? 8 : 26}" fill="none" stroke-linejoin="round"/>`).join('');
  s += speedLines(ip[0], ip[1], 60, 800, 70, { color: '#fff', seed: 17, width: 6, opacity: 0.6 });
  // Tsugu mid-swing (cel, rim-lit by the crack)
  s += figure(pose, { who: 'tsugu', style: 'cel', rim: '#fff6d8', rimOffset: [7, -3], wind: [-1, 0.25], propF: 'patchwork', propAng: 104, apronFlap: 1.4 }).svg;
  // impact flash at the hairline
  const star = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? 34 : 110; return [ip[0] + Math.cos(a) * rr, ip[1] + Math.sin(a) * rr]; });
  s += `<path d="${poly(star)}" fill="#fff" stroke="${C.goldHi}" stroke-width="4"/>`;
  s += sfx('KA-CHIN!!', 34, 178, { size: 90, step: 0.76, rise: 8, grow: 0.025, fill: '#fff', stroke: INK, box: [0, 0, pw, ph] });
  s += sysPop([[{ t: 'Tap Test · Hairline  ', size: 16, fill: '#efe3c8' }, { t: 'Fracture +60', size: 19, weight: 'bold', fill: C.vermilionHi }]], 380, ph - 96, 340, { accent: C.vermilion });
  return s;
}

function p8Silhouette(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="url(#mhWhite)"/>`;
  s += speedLines(400, 0, 20, 900, 40, { color: '#ffd98a', seed: 6, width: 18, opacity: 0.35 });
  // the crack opened like a door: a tall white aperture
  s += `<path d="M370 0 L440 0 L470 ${ph * 0.62} L340 ${ph * 0.62} Z" fill="#fff" filter="url(#glowSoft)"/>`;
  // Tsugu, seen from behind, both bare hands raised into the opened crack
  const T = figure({ x: 400, y: 392, facing: 1, scale: 2.2, torso: -2, neck: -22, armB: [168, 10], armF: [176, 2], legB: [-6, 4], legF: [8, 6], turn: 0.9 },
    { who: 'tsugu', style: 'silhouette', fill: '#0a0706', wind: [0.2, 1] });
  s += T.svg;
  for (const hnd of [T.J.arms[0].h, T.J.arms[1].h]) {
    s += `<ellipse cx="${f2(hnd[0])}" cy="${f2(hnd[1] - 6)}" rx="10" ry="13" fill="#0a0706"/>`;
    for (const [dx, len] of [[-8, 18], [-3, 22], [2, 21], [7, 17]]) s += `<path d="${capsule([hnd[0] + dx, hnd[1] - 12], [hnd[0] + dx * 1.5, hnd[1] - 12 - len], 3, 2.4)}" fill="#0a0706"/>`;
    s += `<path d="${capsule([hnd[0] - 9, hnd[1] - 4], [hnd[0] - 20, hnd[1] - 16], 3.4, 2.6)}" fill="#0a0706"/>`;
  }
  // "I felt a hand on my back. Then another." — four arms entering the frame
  const back = (k) => [T.J.N[0] + (T.J.P[0] - T.J.N[0]) * k, T.J.N[1] + (T.J.P[1] - T.J.N[1]) * k];
  const arm = (from, elbow, to, r1, r2, cuff) => {
    let o = `<path d="${capsule(from, elbow, r1, r1 * 0.85)}" fill="#0a0706"/><path d="${capsule(elbow, to, r1 * 0.85, r2)}" fill="#0a0706"/>`;
    o += `<ellipse cx="${f2(to[0])}" cy="${f2(to[1])}" rx="${f2(r2 * 1.5)}" ry="${f2(r2 * 1.15)}" fill="#0a0706"/>`;
    if (cuff) { const c = [elbow[0] + (to[0] - elbow[0]) * 0.78, elbow[1] + (to[1] - elbow[1]) * 0.78]; o += `<circle cx="${f2(c[0])}" cy="${f2(c[1])}" r="${f2(r2 * 1.05)}" fill="none" stroke="${cuff}" stroke-width="4"/>`; }
    return o;
  };
  const [bx, by] = back(0.25), [mx, my] = back(0.55), elb = T.J.arms[1].e;
  s += arm([-30, ph], [150, 430], [mx - 12, my + 6], 34, 20, '#9aa6b2');        // Odran: broad, gauntleted
  s += arm([ph + 400, ph + 20], [640, 440], [mx + 14, my - 4], 18, 12, null);   // Pell: small, hard grip
  s += arm([-20, 330], [180, 300], [bx - 4, by], 15, 10, '#1f6f73');            // Iseul: light, between the shoulders
  s += arm([pw + 30, 300], [610, 250], [elb[0] + 10, elb[1] + 6], 17, 11, '#f4f1ea'); // Cassian: formal, holding up her elbow
  s += `<rect x="0" y="${ph - 70}" width="${pw}" height="70" fill="#0a0706"/>`;
  // three seals stamped across the light
  ['Seal 1/3 · Gilt −4 → 19', 'Seal 2/3 · Gilt −4 → 15', 'Seal 3/3 · Gilt −4 → 11'].forEach((t, i) => {
    s += `<rect x="${40 + i * 250}" y="${ph - 54}" width="220" height="38" rx="8" fill="#0e0b0a" stroke="${C.goldHi}" stroke-width="1.6"/>`;
    s += textLine(t, [50 + i * 250, ph - 50, 200, 30], { size: 15, weight: 'bold', fill: C.goldHi, align: 'middle', valign: 'middle' });
  });
  s += textLine('BREAK', [40, 30, 200, 40], { size: 34, weight: 'bold', fill: '#0a0706', ls: 10 });
  return s;
}

function p9Aftermath(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="url(#mhPale)"/>`;
  s += hangingBells(pw, ph, 77, { color: '#8a7e92', count: 60, ymax: 0.35 });
  s += `<path d="M0 ${ph * 0.66} L${pw} ${ph * 0.62} L${pw} ${ph} L0 ${ph} Z" fill="#c9b99a"/>`;
  for (let i = -6; i <= 6; i++) s += `<path d="M${400 + i * 16} ${ph * 0.64} L${400 + i * 130} ${ph}" stroke="#8a7a60" stroke-opacity="0.5"/>`;
  // the Warden kneels: legs folded, crack now a gold seam (three seals)
  s += `<ellipse cx="400" cy="${ph * 0.66 + 6}" rx="210" ry="22" fill="#000" opacity="0.18"/>`;
  for (const sx of [-1, 1]) s += `<path d="${capsule([400 + sx * 120, 400], [400 + sx * 230, 380], 22, 16)}" fill="#5a3a1c" stroke="${INK}" stroke-width="3"/><path d="${capsule([400 + sx * 230, 380], [400 + sx * 250, 420], 16, 12)}" fill="#5a3a1c" stroke="${INK}" stroke-width="3"/>`;
  s += `<circle cx="400" cy="250" r="150" fill="${C.goldHi}" opacity="0.25" filter="url(#glowBig)"/>`;
  s += warden({ x: 400, y: 440, W: 250, H: 250, healed: true, seams: 3, legs: false, tongue: false, seed: 8 }).svg;
  // the party, small, after
  const cel = (sp, who, o = {}) => figure(sp, { who, style: 'cel', ...o }).svg;
  s += cel({ x: 210, y: 500, facing: -1, scale: 0.7, torso: 84, neck: 0, armB: [160, 0], armF: [140, 20], legB: [76, 6], legF: [70, 20] }, 'tsugu');
  s += cel({ x: 600, y: 470, facing: -1, scale: 0.72, torso: 2, armB: [70, 20], armF: [80, 10], legB: [-4, 2], legF: [6, 2] }, 'odran', { propF: 'patchwork', propAng: 90 });
  s += cel({ x: 120, y: 500, facing: 1, scale: 0.66, torso: -20, armB: [-30, 20], armF: [40, 60], legB: [80, 20], legF: [86, 40] }, 'pell');
  s += cel({ x: 690, y: 486, facing: -1, scale: 0.7, torso: 0, armB: [10, 4], armF: [20, 10], legB: [-4, 2], legF: [6, 2] }, 'iseul');
  s += cel({ x: 300, y: 510, facing: 1, scale: 0.68, torso: 30, armB: [40, 40], armF: [150, 30], legB: [84, 30], legF: [80, 50] }, 'cassian');
  s += sysPop([
    [{ t: 'The Cracked Warden has ', size: 17, fill: '#efe3c8' }, { t: 'yielded', size: 18, weight: 'bold', fill: C.jadeHi }],
    [{ t: 'Re-appraised: The Mended Warden, Keeper of the Fifth Bell', size: 16, fill: '#efe3c8', font: 'serif' }],
    [{ t: 'class · ', size: 16, fill: '#8c8170' }, { t: 'HEIRLOOM', size: 24, weight: 'bold', fill: C.goldHi, ls: 4 }],
  ], 110, 14, 580);
  s += sysPop([[{ t: 'Value ', size: 17, fill: '#efe3c8' }, { t: '+300', size: 22, weight: 'bold', fill: C.goldHi }, { t: '  →  ', size: 17, fill: '#8c8170' }, { t: '550', size: 22, weight: 'bold', font: 'serif', fill: C.goldHi }, { t: '  ·  Copper → ', size: 16, fill: '#efe3c8' }, { t: 'BRONZE', size: 20, weight: 'bold', fill: '#f3d39a', ls: 2 }]], 150, ph - 74, 500);
  return s;
}

function p10Palms(pw, ph) {
  let s = `<rect width="${pw}" height="${ph}" fill="#efe6d6"/>`;
  s += `<rect width="${pw}" height="${ph}" fill="url(#dotsFine)" opacity="0.08"/>`;
  s += textBlock('“It’s something new. It’s everyone’s.”', [40, 18, pw - 80, 36], { size: 22, font: 'serif', fill: INK, align: 'middle', valign: 'middle' });
  s += textLine('— Ishiyama Sōken', [40, 56, pw - 80, 20], { size: 14, fill: '#6a5a44', align: 'middle' });
  // two broad palms (Odran's), the patchwork blade laid flat across them
  s += hand(150, 260, { s: 1.5, rot: 80, mirror: 1, skin: '#e0ae88', shade: '#b98260', spread: 0.5, curl: 10 });
  s += hand(450, 260, { s: 1.5, rot: -80, mirror: -1, skin: '#e0ae88', shade: '#b98260', spread: 0.5, curl: 10 });
  const by = 186;
  const segs = [['#b8c2cc', 70, 200], ['#7c8f86', 200, 244], ['#c9a27a', 244, 330], ['#e8b04a', 330, 410], ['#d7d0c4', 410, 540]];
  segs.forEach(([col, a, b]) => { s += `<path d="M${a} ${by} L${b} ${by} L${b} ${by + 24} L${a} ${by + 24} Z" fill="${col}" stroke="${INK}" stroke-width="2.5"/>`; });
  s += `<path d="M540 ${by} L572 ${by + 12} L540 ${by + 24} Z" fill="#d7d0c4" stroke="${INK}" stroke-width="2.5"/>`;
  s += `<rect x="40" y="${by + 4}" width="30" height="16" fill="#4a2f1d" stroke="${INK}" stroke-width="2.5"/><rect x="62" y="${by - 8}" width="10" height="40" fill="#c9a27a" stroke="${INK}" stroke-width="2.5"/>`;
  for (const x of [200, 244, 330, 410]) s += `<path d="M${x} ${by - 2} L${x + 3} ${by + 12} L${x - 2} ${by + 26}" stroke="${C.goldHi}" stroke-width="5" fill="none"/><path d="M${x} ${by - 2} L${x + 3} ${by + 12} L${x - 2} ${by + 26}" stroke="${C.goldDeep}" stroke-width="1.2" fill="none"/>`;
  s += `<rect x="${pw - 230}" y="${ph - 40}" width="210" height="1" fill="${INK}" opacity="0.3"/>`;
  return s;
}

// ---------- assembly ----------
export function manhwaStrip(canon) {
  const seq = [
    { gap: 40, x: 24, w: 752, h: 520, draw: p1Establishing },
    { gap: 60, x: 0, w: 800, h: 600, draw: p2Toll, bleed: true },
    { gap: 150, x: 0, w: 800, h: 260, draw: p3Eyes, bleed: true, gutter: (y) => countdown(22, 400, y) + textLine('· · · o o o n g', [200, y + 40, 400, 22], { size: 18, fill: '#6d5a4a', align: 'middle', ls: 6 }) },
    { gap: 40, x: 24, w: 752, h: 520, draw: p4Purse, slant: true },
    { gap: 90, x: 24, w: 752, h: 380, draw: p5Fragments, gutter: (y) => textLine('“Give them to me. All of them. Now.”', [60, y - 14, 680, 30], { size: 20, font: 'serif', fill: '#efe3c8', align: 'middle' }) },
    { gap: 40, x: 0, w: 800, h: 620, draw: p6Join, bleed: true },
    { gap: 210, x: 20, w: 760, h: 700, draw: p7Strike, rot: -7, gutter: (y) => countdown(7, 400, y - 34) + textLine('I ran.', [300, y + 12, 200, 30], { size: 22, font: 'serif', fill: '#efe3c8', align: 'middle' }) },
    { gap: 60, x: 0, w: 800, h: 560, draw: p8Silhouette, bleed: true },
    { gap: 230, x: 24, w: 752, h: 640, draw: p9Aftermath, gutter: (y) => textLine('The Warden rang.', [200, y - 40, 400, 30], { size: 24, font: 'serif', fill: '#3a2a1a', align: 'middle' }) + textLine('Once.', [300, y + 6, 200, 30], { size: 24, font: 'serif', weight: 'bold', fill: '#3a2a1a', align: 'middle' }) },
    { gap: 70, x: 100, w: 600, h: 300, draw: p10Palms },
  ];
  let y = 0;
  let body = '';
  const placed = [];
  for (const p of seq) {
    const gy = y + p.gap / 2;
    if (p.gutter) placed.push({ gutterSvg: p.gutter(gy) });
    y += p.gap;
    placed.push({ ...p, y });
    y += p.h + (p.rot ? 40 : 0);
  }
  const H = y + 90;
  // gutter colour: black through the fight, warming to paper for the resolution
  body += `<rect width="${W}" height="${H}" fill="url(#gutterGrad)"/>`;
  for (const p of placed) {
    if (p.gutterSvg) { body += p.gutterSvg; continue; }
    const id = nid('pn');
    const shape = p.slant ? `M0 0 L${p.w} 36 L${p.w} ${p.h} L0 ${p.h - 36} Z` : `M0 0 H${p.w} V${p.h} H0 Z`;
    const cy = p.y + (p.rot ? 20 : 0);
    const tf = p.rot ? `translate(${p.x} ${cy}) rotate(${p.rot} ${p.w / 2} ${p.h / 2})` : `translate(${p.x} ${cy})`;
    body += `<g transform="${tf}" data-panel="${p.draw.name}">
      <clipPath id="${id}"><path d="${shape}"/></clipPath>
      <g clip-path="url(#${id})">${p.draw(p.w, p.h)}</g>
      ${p.bleed ? '' : `<path d="${shape}" fill="none" stroke="${p.y > 4200 ? INK : '#f3e3b0'}" stroke-width="3"/>`}
    </g>`;
  }
  body += textLine('THE KINTSUGI LEDGER · EP. 10 “YOBITSUGI” · END', [40, H - 56, W - 80, 22], { size: 14, weight: 'bold', fill: '#6a5a44', ls: 4, align: 'middle' });
  const defs = wardenDefs() + `
    <linearGradient id="gutterGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0808"/><stop offset="0.62" stop-color="#0a0808"/><stop offset="0.74" stop-color="#d8ccb4"/><stop offset="1" stop-color="#efe6d6"/></linearGradient>
    <linearGradient id="mhSky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1530"/><stop offset="0.7" stop-color="#4a2a2a"/><stop offset="1" stop-color="#2a1a14"/></linearGradient>
    <linearGradient id="mhFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3626"/><stop offset="1" stop-color="#1a120c"/></linearGradient>
    <radialGradient id="mhBurst" cx="0.5" cy="0.62" r="0.8"><stop offset="0" stop-color="#fff6d8"/><stop offset="0.35" stop-color="#f0b45a"/><stop offset="0.8" stop-color="#7a2a14"/><stop offset="1" stop-color="#2a0e08"/></radialGradient>
    <linearGradient id="mhHot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0.6"/></linearGradient>
    <linearGradient id="mhViolet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2448"/><stop offset="1" stop-color="#f5d79a"/></linearGradient>
    <radialGradient id="mhWhite" cx="0.5" cy="0.3" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#fff1c4"/><stop offset="0.8" stop-color="#f0b45a"/><stop offset="1" stop-color="#b8661e"/></radialGradient>
    <linearGradient id="mhPale" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe6ee"/><stop offset="0.6" stop-color="#f3ead6"/><stop offset="1" stop-color="#e8dcc0"/></linearGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f8fb"/><stop offset="0.5" stop-color="#a9b4bf"/><stop offset="1" stop-color="#6a7682"/></linearGradient>`;
  return [{ file: 'manhwa/belfry-climax-strip.svg', kind: 'manhwa', title: 'Manhwa — The Belfry climax (vertical scroll)', minPanels: 8, svg: svgDoc({ w: W, h: H, title: 'The Kintsugi Ledger — Ep. 10 “Yobitsugi” — vertical manhwa sequence', desc: 'Book 1 climax (novel ch. 10, Day 15): countdown windows set in the gutters.', defs, body }) }];
}

export const allManhwa = (canon) => manhwaStrip(canon);
