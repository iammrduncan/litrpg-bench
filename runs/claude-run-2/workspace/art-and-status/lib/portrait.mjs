// Portrait kit: cel-shaded bust primitives (face, eyes, brows, mouths, hair clumps,
// fists) used to build each cast member with a distinct silhouette.
import { C, f2, poly, smooth } from './svg.mjs';
import { nid } from './ui.mjs';

export const INK = '#1a1410';

// Closed path through points whose edges bow outward by `bulge` × edge length.
// Corners stay sharp, giving anime-style hair clumps with pointed tips.
export function clump(points, bulge = 0.12, bulges) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  const sgn = area > 0 ? 1 : -1;
  let d = `M${f2(points[0][0])} ${f2(points[0][1])}`;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const dx = x2 - x1, dy = y2 - y1;
    const b = (bulges && bulges[i] !== undefined ? bulges[i] : bulge) * sgn;
    // outward normal for this orientation
    const nx = dy, ny = -dx;
    d += ` Q${f2(mx + nx * b)} ${f2(my + ny * b)} ${f2(x2)} ${f2(y2)}`;
  }
  return d + ' Z';
}

export function facePath({ cheek = 76, jaw = 62, jawY = 62, chin = 118, chinW = 22, top = -70 } = {}) {
  return `M${-cheek + 4} ${top} C${-cheek - 2} -20 ${-cheek - 2} 30 ${-jaw} ${jawY} C${-jaw + 14} ${jawY + 30} ${-chinW} ${chin - 4} 0 ${chin} C${chinW} ${chin - 4} ${jaw - 14} ${jawY + 30} ${jaw} ${jawY} C${cheek + 2} 30 ${cheek + 2} -20 ${cheek - 4} ${top} C${cheek - 16} ${top - 56} ${-cheek + 16} ${top - 56} ${-cheek + 4} ${top} Z`;
}

// Neck + ears (drawn before the face).
export function neckEars(shape, { skin = C.skin, shade = C.skinShade, neckW = 30, neckBottom = 185 } = {}) {
  const ex = shape.cheek - 3;
  return `<path d="M${-neckW} 70 L${-neckW - 4} ${neckBottom} Q0 ${neckBottom + 16} ${neckW + 4} ${neckBottom} L${neckW} 70 Z" fill="${skin}" stroke="${INK}" stroke-width="3"/>
    <path d="M${-neckW} 88 Q0 ${150} ${neckW} 88 L${neckW + 2} 128 Q0 ${168} ${-neckW - 2} 128 Z" fill="${shade}" opacity="0.85"/>
    ${[-1, 1].map((s) => `<ellipse cx="${s * ex}" cy="14" rx="11" ry="21" fill="${skin}" stroke="${INK}" stroke-width="3"/>
      <path d="M${s * (ex - 2)} 4 Q${s * (ex + 5)} 12 ${s * (ex - 1)} 24" fill="none" stroke="${shade}" stroke-width="3"/>`).join('')}`;
}

export function faceFill(shape, { skin = C.skin, shade = C.skinShade, light = 'left', blush = 0 } = {}) {
  const id = nid('fc');
  const d = facePath(shape);
  const s = light === 'left' ? 1 : -1;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath>
    <path d="${d}" fill="${skin}"/>
    <g clip-path="url(#${id})">
      <path d="M${s * 34} -140 C${s * 62} -40 ${s * 66} 40 ${s * 8} 140 L${s * 140} 140 L${s * 140} -140 Z" fill="${shade}" opacity="0.55"/>
      <path d="M-120 -78 Q0 -40 120 -78 L120 -140 L-120 -140 Z" fill="${shade}" opacity="0.5"/>
      ${blush ? `<ellipse cx="-44" cy="50" rx="18" ry="8" fill="#e98a7a" opacity="${blush}"/><ellipse cx="44" cy="50" rx="18" ry="8" fill="#e98a7a" opacity="${blush}"/>` : ''}
    </g>
    <path d="${d}" fill="none" stroke="${INK}" stroke-width="3.4"/>`;
}

// One eye centred at (cx, cy). side = 1 (viewer's right) or -1 (mirrored).
export function eye(cx, cy, side, { iris = '#7a4a24', shape = 'round', lid = 0, look = [0, 0], lash = INK } = {}) {
  const S = {
    round: { top: -13, bot: 10, w: 22, flick: 6 },
    narrow: { top: -7, bot: 6, w: 24, flick: 8 },
    heavy: { top: -9, bot: 7, w: 21, flick: 3 },
    half: { top: -10, bot: 8, w: 22, flick: 5 },
    soft: { top: -11, bot: 9, w: 21, flick: 4 },
  }[shape];
  const { top, bot, w, flick } = S;
  const white = `M${-w + 2} 2 C${-w + 8} ${top + 2} ${w - 10} ${top - 1} ${w} ${-1} C${w - 6} ${bot + 1} ${-w + 10} ${bot + 2} ${-w + 2} 2 Z`;
  const id = nid('eye');
  const lidLine = `M${-w} 3 C${-w + 6} ${top} ${w - 10} ${top - 3} ${w + 2} -1 L${w + 2 + flick} ${-flick * 0.7}`;
  const lidY = top + (bot - top) * lid; // drooping lid covering part of iris
  const [lx, ly] = look;
  return `<g transform="translate(${cx} ${cy}) scale(${side} 1)">
    <clipPath id="${id}"><path d="${white}"/></clipPath>
    <path d="${white}" fill="#fbf6ee"/>
    <g clip-path="url(#${id})">
      <ellipse cx="${lx}" cy="${1 + ly}" rx="${shape === 'narrow' ? 9.5 : 11}" ry="${shape === 'narrow' ? 10 : 13}" fill="${iris}"/>
      <ellipse cx="${lx}" cy="${-3 + ly}" rx="${shape === 'narrow' ? 9.5 : 11}" ry="6" fill="#000" opacity="0.35"/>
      <ellipse cx="${lx}" cy="${1 + ly}" rx="4.6" ry="5.6" fill="#0b0807"/>
      <circle cx="${lx - 4}" cy="${-3 + ly}" r="3.3" fill="#fff"/><circle cx="${lx + 4}" cy="${5 + ly}" r="1.5" fill="#fff" opacity="0.9"/>
      <rect x="-40" y="-40" width="80" height="${f2(40 + lidY)}" fill="${C.skinShade}" opacity="${lid ? 1 : 0}"/>
      <path d="M${-w} ${top + 3} Q0 ${top - 3} ${w} ${top + 2}" fill="none" stroke="#000" stroke-opacity="0.25" stroke-width="5"/>
    </g>
    ${lid ? `<path d="M${-w + 1} ${f2(lidY + 2)} Q0 ${f2(lidY - 2)} ${w} ${f2(lidY + 1)}" fill="none" stroke="${INK}" stroke-width="2.2"/>` : ''}
    <path d="${lidLine}" fill="none" stroke="${lash}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${-w + 6} ${bot + 2} Q2 ${bot + 4} ${w - 4} ${bot - 1}" fill="none" stroke="${INK}" stroke-width="1.6" opacity="0.7"/>
  </g>`;
}

export function brow(cx, cy, side, { color = INK, angle = 0, thick = 5, len = 40, arch = 8 } = {}) {
  return `<g transform="translate(${cx} ${cy}) scale(${side} 1) rotate(${angle})">
    <path d="M${-len / 2} 4 Q0 ${-arch - thick / 2} ${len / 2} ${2} Q0 ${-arch + thick} ${-len / 2} ${4 + thick * 0.6} Z" fill="${color}"/></g>`;
}

export function nose({ x = 4, y = 50 } = {}) {
  return `<path d="M${x} ${y - 8} Q${x + 7} ${y + 4} ${x - 2} ${y + 9}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>`;
}

export function mouth(kind = 'neutral', { y = 84, x = 0 } = {}) {
  const m = {
    neutral: `M${x - 12} ${y} Q${x} ${y + 3} ${x + 12} ${y}`,
    smile: `M${x - 16} ${y - 3} Q${x} ${y + 9} ${x + 16} ${y - 3}`,
    smirk: `M${x - 12} ${y + 2} Q${x + 4} ${y + 4} ${x + 16} ${y - 5}`,
    flat: `M${x - 14} ${y} L${x + 14} ${y}`,
    frown: `M${x - 12} ${y + 3} Q${x} ${y - 2} ${x + 12} ${y + 3}`,
  }[kind];
  if (kind === 'grin') {
    return `<path d="M${x - 18} ${y - 4} Q${x} ${y + 16} ${x + 18} ${y - 6} Q${x} ${y + 2} ${x - 18} ${y - 4} Z" fill="#7a2a22" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M${x - 14} ${y - 3} Q${x} ${y + 3} ${x + 14} ${y - 4} L${x + 13} ${y} Q${x} ${y + 5} ${x - 13} ${y + 1} Z" fill="#fff"/>`;
  }
  return `<path d="${m}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M${x - 6} ${y + 10} Q${x} ${y + 12} ${x + 6} ${y + 10}" fill="none" stroke="${C.skinShade}" stroke-width="2.4" stroke-linecap="round"/>`;
}

// A gripping fist (knuckles facing viewer), rotation in degrees.
export function fist(x, y, { s = 1, rot = 0, skin = C.skin, shade = C.skinShade, glove } = {}) {
  const fill = glove || skin;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <path d="M-24 -16 Q-26 -30 -10 -30 L18 -30 Q30 -30 30 -16 L30 14 Q30 28 14 28 L-12 28 Q-26 28 -26 14 Z" fill="${fill}" stroke="${INK}" stroke-width="3"/>
    <path d="M-24 -14 Q-10 -20 -4 -14 M-4 -14 L-4 -28 M8 -14 L8 -29 M20 -14 L20 -28 M-4 -14 Q8 -20 30 -12" fill="none" stroke="${INK}" stroke-width="2" opacity="0.8"/>
    <path d="M30 -10 L30 14 Q30 28 14 28 L4 28 Q22 20 22 -8 Z" fill="${glove ? '#000' : shade}" opacity="${glove ? 0.18 : 0.6}"/>
    <path d="M-26 0 Q-36 -2 -34 -16 Q-30 -26 -20 -22" fill="${fill}" stroke="${INK}" stroke-width="3"/>
  </g>`;
}

// Generic torso (bust) shape between shoulder half-width sw and bottom.
export function torsoPath(sw = 150, { neckY = 175, shoulderY = 200, bottom = 440, slope = 40 } = {}) {
  return `M${-sw} ${bottom} C${-sw - 4} ${shoulderY + 90} ${-sw + 8} ${shoulderY + 10} ${-sw + slope + 20} ${shoulderY} L${-34} ${neckY} L34 ${neckY} L${sw - slope - 20} ${shoulderY} C${sw - 8} ${shoulderY + 10} ${sw + 4} ${shoulderY + 90} ${sw} ${bottom} Z`;
}

// Hair shine band (anime "angel ring")
export function shine(cx, cy, r, { color = '#fff', opacity = 0.35, spread = 0.7 } = {}) {
  const a0 = -Math.PI / 2 - spread, a1 = -Math.PI / 2 + spread;
  const p = (a, rr) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  const [x0, y0] = p(a0, r), [x1, y1] = p(a1, r), [x2, y2] = p(a1, r - 9), [x3, y3] = p(a0, r - 9);
  return `<path d="M${f2(x0)} ${f2(y0)} A${r} ${r} 0 0 1 ${f2(x1)} ${f2(y1)} L${f2(x2)} ${f2(y2)} A${r - 9} ${r - 9} 0 0 0 ${f2(x3)} ${f2(y3)} Z" fill="${color}" opacity="${opacity}"/>`;
}
