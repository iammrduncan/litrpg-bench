// Diegetic Appraisal UI components: frames, chips, gauges, emblems.
import { C, f2, crack, goldSeam, smooth, poly, rng } from './svg.mjs';
import { textLine, textBlock, esc } from './text.mjs';

let uid = 0;
export const nid = (p = 'u') => `${p}${++uid}`;

// Luminous lacquer window frame. Returns svg string. accent = header colour.
export function windowFrame({ x, y, w, h, accent = C.gold, seamSeed = 3, glow = 0.55, r = 16, fill = 'url(#lacquerPanel)' }) {
  const g = nid('wf');
  const corner = (cx, cy, sx, sy) => `<path d="M${f2(cx + sx * 34)} ${f2(cy)} L${f2(cx)} ${f2(cy)} L${f2(cx)} ${f2(cy + sy * 34)}" fill="none" stroke="${C.goldHi}" stroke-width="2.4"/>
    <circle cx="${f2(cx + sx * 6)}" cy="${f2(cy + sy * 6)}" r="2.4" fill="${C.goldHi}"/>`;
  const seam = crack([x + w - 118, y + 1], [x + w - 1, y + 92], { seed: seamSeed, segs: 11, rough: 0.12, branches: 1, branchLen: 0.3 });
  return `<g id="${g}">
    <rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="${r + 6}" fill="none" stroke="${accent}" stroke-width="10" opacity="${glow * 0.5}" filter="url(#glowSoft)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#scan)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="url(#goldEdge)" stroke-width="2"/>
    <rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" rx="${r - 6}" fill="none" stroke="${C.gold}" stroke-width="0.8" opacity="0.45"/>
    ${corner(x + 14, y + 14, 1, 1)}${corner(x + w - 14, y + 14, -1, 1)}${corner(x + 14, y + h - 14, 1, -1)}${corner(x + w - 14, y + h - 14, -1, -1)}
    <g clip-path="url(#${g}c)" opacity="0.85">${goldSeam(seam, { width: 1.8, glow: false })}</g>
    <clipPath id="${g}c"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath>
  </g>`;
}

export function panelDefs() {
  return `
  <linearGradient id="lacquerPanel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1c1512" stop-opacity="0.96"/><stop offset="0.55" stop-color="#110d0b" stop-opacity="0.95"/><stop offset="1" stop-color="#0b0807" stop-opacity="0.97"/>
  </linearGradient>
  <linearGradient id="copperBadge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0b48a"/><stop offset="0.5" stop-color="#b8693a"/><stop offset="1" stop-color="#6e3416"/></linearGradient>
  <linearGradient id="bronzeBadge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d39a"/><stop offset="0.5" stop-color="#a8773a"/><stop offset="1" stop-color="#5a3a14"/></linearGradient>
  <linearGradient id="silverBadge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#a8b3c2"/><stop offset="1" stop-color="#56606e"/></linearGradient>
  <linearGradient id="unratedBadge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b847a"/><stop offset="1" stop-color="#3b3630"/></linearGradient>
  <linearGradient id="barJade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.jadeDeep}"/><stop offset="1" stop-color="${C.jadeHi}"/></linearGradient>
  <linearGradient id="barVerm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.vermilionDeep}"/><stop offset="1" stop-color="${C.vermilionHi}"/></linearGradient>
  <linearGradient id="barGold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.goldDeep}"/><stop offset="1" stop-color="${C.goldHi}"/></linearGradient>
  <linearGradient id="barIndigo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.indigo2}"/><stop offset="1" stop-color="${C.indigoHi}"/></linearGradient>
  <radialGradient id="emblemBg" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="#3a2a1a"/><stop offset="1" stop-color="#0d0a08"/></radialGradient>`;
}

export function chip(label, x, y, { color = C.jade, w, h = 26, textColor, font = 'sans', size = 13, weight = 'bold', ls = 1.2, filled = false } = {}) {
  const width = w ?? 120;
  return `<rect x="${x}" y="${y}" width="${width}" height="${h}" rx="${h / 2}" fill="${filled ? color : 'none'}" fill-opacity="${filled ? 0.9 : 0}" stroke="${color}" stroke-width="1.5"/>
    <rect x="${x}" y="${y}" width="${width}" height="${h}" rx="${h / 2}" fill="${color}" opacity="${filled ? 0 : 0.12}"/>
    ${textLine(label, [x + 8, y + 3, width - 16, h - 6], { size, weight, font, ls, fill: textColor ?? (filled ? C.lacquer : color), align: 'middle', valign: 'middle' })}`;
}

export function badge(tierName, x, y, s = 1) {
  const grad = { Copper: 'copperBadge', Bronze: 'bronzeBadge', Silver: 'silverBadge' }[tierName] || 'unratedBadge';
  const hex = [];
  for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i - Math.PI / 2; hex.push([x + Math.cos(a) * 34 * s, y + Math.sin(a) * 34 * s]); }
  const inner = hex.map(([px, py]) => [x + (px - x) * 0.78, y + (py - y) * 0.78]);
  return `<path d="${poly(hex)}" fill="url(#${grad})" stroke="${C.goldHi}" stroke-width="1.5"/>
    <path d="${poly(inner)}" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1"/>
    ${textLine(tierName.toUpperCase(), [x - 27 * s, y - 9 * s, 54 * s, 18 * s], { size: 11 * s, weight: 'bold', fill: C.lacquer, align: 'middle', valign: 'middle', ls: 0.6 })}`;
}

export function gauge({ x, y, w, label, valueText, frac, grad = 'barJade', color = C.jade, note }) {
  return `${textLine(label, [x, y, w * 0.5, 16], { size: 12, weight: 'bold', fill: color, ls: 2 })}
    ${textLine(valueText, [x + w * 0.4, y - 4, w * 0.6, 22], { size: 18, weight: 'bold', font: 'serif', fill: '#fff', align: 'end' })}
    <rect x="${x}" y="${y + 24}" width="${w}" height="10" rx="5" fill="#000" stroke="${color}" stroke-opacity="0.5"/>
    <rect x="${x + 1.5}" y="${y + 25.5}" width="${f2(Math.max(0, (w - 3) * frac))}" height="7" rx="3.5" fill="url(#${grad})"/>
    ${Array.from({ length: 9 }, (_, i) => `<line x1="${f2(x + (w * (i + 1)) / 10)}" y1="${y + 25}" x2="${f2(x + (w * (i + 1)) / 10)}" y2="${y + 33}" stroke="#000" stroke-opacity="0.45"/>`).join('')}
    ${note ? textLine(note, [x, y + 40, w, 16], { size: 11, fill: C.indigoPale }) : ''}`;
}

// ---------- Emblems (vector icons) ----------
export const emblem = {
  scale(x, y, s = 1, col = C.gold) {
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round">
      <path d="M0 -14 V14 M-10 14 H10 M-16 -8 H16"/><path d="M-16 -8 L-22 4 H-10 Z M16 -8 L10 4 H22 Z" fill="${col}" fill-opacity="0.25"/><circle cx="0" cy="-16" r="2.5" fill="${col}"/></g>`;
  },
  hammer(x, y, s = 1, col = C.goldHi) {
    return `<g transform="translate(${x} ${y}) scale(${s}) rotate(-35)">
      <rect x="-3.5" y="-6" width="7" height="44" rx="3" fill="#c79a5a" stroke="${C.lacquer}" stroke-width="1.5"/>
      <rect x="-15" y="-16" width="30" height="12" rx="2.5" fill="${col}" stroke="${C.lacquer}" stroke-width="1.5"/>
      <rect x="-15" y="-16" width="30" height="4" rx="2" fill="#fff" opacity="0.5"/></g>`;
  },
  bowlSeam(x, y, s = 1) {
    const c = crack([-18, -4], [16, 22], { seed: 4, segs: 6, rough: 0.3, branches: 1, branchLen: 0.4 });
    return `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-30 -6 H30 C30 18 16 30 0 30 C-16 30 -30 18 -30 -6 Z" fill="#5d6f6a" stroke="${C.lacquer}" stroke-width="2"/>
      <path d="M-30 -6 H30 C28 -2 20 0 0 0 C-20 0 -28 -2 -30 -6 Z" fill="#8fa39c"/>
      <path d="M-12 26 H12 V32 H-12 Z" fill="#4a5a56" stroke="${C.lacquer}" stroke-width="1.5"/>
      ${goldSeam(c, { width: 3, glow: false })}</g>`;
  },
  eyeCrack(x, y, s = 1) {
    const rays = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.3; const r1 = 6, r2 = 11 + (i % 3) * 2;
      return `M${f2(Math.cos(a) * r1)} ${f2(Math.sin(a) * r1)} L${f2(Math.cos(a + 0.15) * (r1 + r2) / 2)} ${f2(Math.sin(a + 0.15) * (r1 + r2) / 2)} L${f2(Math.cos(a) * r2)} ${f2(Math.sin(a) * r2)}`;
    }).join(' ');
    return `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-34 0 C-18 -20 18 -20 34 0 C18 20 -18 20 -34 0 Z" fill="#f5ecd8" stroke="${C.lacquer}" stroke-width="2.4"/>
      <circle r="14" fill="${C.indigo2}"/><circle r="14" fill="none" stroke="${C.lacquer}" stroke-width="1.5"/>
      <path d="${rays}" stroke="${C.goldHi}" stroke-width="1.6" fill="none"/>
      <circle r="5.5" fill="${C.lacquer}"/><circle cx="-5" cy="-5" r="3" fill="#fff"/>
      <path d="M-34 0 C-18 -20 18 -20 34 0" fill="none" stroke="${C.lacquer}" stroke-width="4"/></g>`;
  },
  drip(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round">
      <path d="M-30 -22 C-10 -8 10 -8 30 -22 M-28 -22 C-22 0 -26 10 -24 22 M0 -14 C2 4 -2 14 0 28 M28 -22 C22 0 26 12 22 20 M-26 4 C-10 12 10 12 26 4" fill="none" stroke="#5a1f14" stroke-width="5"/>
      <path d="M-30 -22 C-10 -8 10 -8 30 -22 M-28 -22 C-22 0 -26 10 -24 22 M0 -14 C2 4 -2 14 0 28 M28 -22 C22 0 26 12 22 20 M-26 4 C-10 12 10 12 26 4" fill="none" stroke="${C.vermilion}" stroke-width="2.4"/>
      <path d="M-24 22 C-28 30 -20 32 -21 26 Z M0 28 C-4 37 5 37 2 30 Z M22 20 C18 28 27 29 24 22 Z" fill="${C.vermilion}" stroke="#5a1f14" stroke-width="1"/></g>`;
  },
  shards(x, y, s = 1) {
    const cols = ['#9aa7b4', '#c9a27a', '#bfe4ee', '#d7d0c4', '#6f7f76'];
    const sh = [
      [[-26, -26], [-6, -30], [-2, -8], [-22, -4]], [[-2, -30], [22, -24], [18, -6], [2, -8]],
      [[-22, 0], [-2, -4], [0, 16], [-18, 22]], [[4, -4], [20, -2], [24, 18], [4, 14]], [[-14, 24], [2, 18], [20, 22], [6, 32]],
    ];
    return `<g transform="translate(${x} ${y}) scale(${s})">
      ${sh.map((p, i) => `<path d="${poly(p)}" fill="${cols[i]}" stroke="${C.lacquer}" stroke-width="1.6"/>`).join('')}
      <path d="M-24 -4 L-4 -6 L-2 -30 M-4 -6 L2 -6 L20 -4 M0 16 L4 14 L22 20 M-2 -6 L0 16 L-16 23" fill="none" stroke="${C.goldHi}" stroke-width="2.6" stroke-linejoin="round"/></g>`;
  },
  lock(x, y, s = 1, col = '#7d7468') {
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 -2 V-9 A8 8 0 0 1 8 -9 V-2" fill="none" stroke="${col}" stroke-width="3"/><rect x="-12" y="-3" width="24" height="18" rx="3" fill="${col}"/><circle cy="5" r="2.5" fill="${C.lacquer}"/></g>`;
  },
  grains(x, y, s = 1) {
    const r = rng(17); let d = '';
    for (let i = 0; i < 22; i++) { const a = r() * Math.PI; const rr = r() * 14; d += `<circle cx="${f2(Math.cos(a) * rr * 1.3)}" cy="${f2(8 - Math.sin(a) * rr * 0.7)}" r="${f2(1.6 + r() * 1.6)}" fill="${i % 3 ? C.gold : C.goldHi}"/>`; }
    return `<g transform="translate(${x} ${y}) scale(${s})">${d}</g>`;
  },
  vigor(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 12 C-14 2 -14 -10 -6 -12 C-2 -13 0 -9 0 -7 C0 -9 2 -13 6 -12 C14 -10 14 2 0 12 Z" fill="${C.jade}" stroke="${C.jadeHi}" stroke-width="1.2"/></g>`;
  },
  strain(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-12 6 L-6 -6 L0 6 L6 -6 L12 6" fill="none" stroke="${C.vermilion}" stroke-width="3" stroke-linejoin="round"/></g>`;
  },
  pawnballs(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-26 -30 H26 M-18 -30 V-12 M18 -30 V-12 M0 -30 V12" stroke="#b9b2c9" stroke-width="2.2"/>
      ${[[-18, -2], [18, -2], [0, 22]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="11" fill="url(#goldGrad)" stroke="${C.lacquer}" stroke-width="1.5"/><circle cx="${cx - 4}" cy="${cy - 4}" r="3" fill="#fff" opacity="0.7"/>`).join('')}
    </g>`;
  },
  sword(x, y, s = 1, { seamed = true } = {}) {
    return `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-7 -60 L0 -74 L7 -60 L7 30 L-7 30 Z" fill="#b8c2cc" stroke="${C.lacquer}" stroke-width="2"/>
      <path d="M0 -72 V30" stroke="#fff" stroke-opacity="0.5" stroke-width="1.5"/>
      ${seamed ? `<path d="M-7 8 L-2 4 L1 10 L7 6" fill="none" stroke="${C.goldHi}" stroke-width="2.6"/>` : ''}
      <rect x="-22" y="30" width="44" height="7" rx="2" fill="${C.bronze}" stroke="${C.lacquer}" stroke-width="1.5"/>
      <rect x="-4" y="37" width="8" height="26" fill="#4a2f1d" stroke="${C.lacquer}" stroke-width="1.5"/>
      <circle cy="67" r="6" fill="${C.bronze}" stroke="${C.lacquer}" stroke-width="1.5"/></g>`;
  },
};

// A labelled skill row used inside status windows.
export function skillRow({ x, y, w, icon, name, kind, costs = [], locked = false, isNew = false, note }) {
  const nameCol = locked ? '#7d7468' : '#fff';
  let chips = '', cx = x + w;
  for (const c of [...costs].reverse()) {
    const cw = Math.max(58, c.label.length * 7.6 + 18);
    cx -= cw + 6;
    chips += chip(c.label, f2(cx), y + 12, { color: c.color, w: cw, h: 22, size: 11, ls: 0.4 });
  }
  const nameW = cx - (x + 58) - 10;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="46" rx="8" fill="${isNew ? C.jade : '#fff'}" opacity="${isNew ? 0.1 : 0.035}"/>
    ${isNew ? `<rect x="${x}" y="${y}" width="${w}" height="46" rx="8" fill="none" stroke="${C.jade}" stroke-width="1.2"/>` : ''}
    <circle cx="${x + 26}" cy="${y + 23}" r="18" fill="#000" stroke="${locked ? '#5a534a' : C.gold}" stroke-width="1.2"/>
    ${icon}
    ${textLine(name, [x + 56, y + 6, nameW, 20], { size: 16, weight: 'bold', font: 'serif', fill: nameCol })}
    ${textLine((isNew ? 'NEW · ' : '') + kind + (note ? ' · ' + note : ''), [x + 56, y + 27, nameW, 15], { size: 11, fill: isNew ? C.jadeHi : locked ? '#6d655b' : C.indigoPale, ls: 0.8 })}
    ${chips}
  </g>`;
}
