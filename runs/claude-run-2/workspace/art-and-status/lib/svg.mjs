// Shared SVG vocabulary: palette, document wrapper, filters, patterns, geometry.
export const C = {
  lacquer: '#0e0b0a', lacquer2: '#17110e', urushi: '#2a1410', ink: '#1a1512',
  gold: '#d6a94a', goldHi: '#f6dc8e', goldDeep: '#8f6420', goldPale: '#f3e3b0',
  vermilion: '#de4a2c', vermilionDeep: '#9e2a18', vermilionHi: '#ff7a55',
  indigo: '#1d2846', indigo2: '#2d3d6a', indigoHi: '#5f78b8', indigoPale: '#a9b8e0',
  jade: '#4fb39a', jadeHi: '#8fe3c9', jadeDeep: '#1f6e5c',
  washi: '#efe5cf', washi2: '#e3d5b6', washiDark: '#c9b58f',
  bronze: '#8a5a2b', bronzeHi: '#d39a55', bronzeDeep: '#3f2614', verdigris: '#5e9c8a',
  skin: '#f1cfb0', skinShade: '#d9a582', white: '#fffaf0',
};

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const f2 = (n) => +(+n).toFixed(2);
export const pts = (arr) => arr.map(([x, y]) => `${f2(x)},${f2(y)}`).join(' ');
export const poly = (arr, close = true) => 'M' + arr.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L') + (close ? ' Z' : '');

// Smooth closed path through points (Catmull-Rom -> cubic Bézier)
export function smooth(points, closed = true, tension = 0.5) {
  const p = points;
  const n = p.length;
  if (n < 3) return poly(p, closed);
  const get = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f2(p[0][0])} ${f2(p[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const t = tension / 3 * 2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t / 2, p1[1] + (p2[1] - p0[1]) * t / 2];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t / 2, p2[1] - (p3[1] - p1[1]) * t / 2];
    d += ` C${f2(c1[0])} ${f2(c1[1])} ${f2(c2[0])} ${f2(c2[1])} ${f2(p2[0])} ${f2(p2[1])}`;
  }
  return d + (closed ? ' Z' : '');
}

// Jagged crack polyline from a to b, with optional branches. Returns {main:[pts], branches:[[pts]]}
export function crack(a, b, { seed = 7, segs = 14, rough = 0.18, branches = 3, branchLen = 0.25 } = {}) {
  const r = rng(seed);
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const main = [a];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const off = (r() - 0.5) * 2 * rough * len / segs * 3;
    main.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]);
  }
  main.push(b);
  const br = [];
  for (let k = 0; k < branches; k++) {
    const i = 2 + Math.floor(r() * (segs - 4));
    const s = main[i];
    const ang = Math.atan2(dy, dx) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7);
    const L = len * branchLen * (0.5 + r() * 0.6);
    const q = [s];
    const m = 4 + Math.floor(r() * 3);
    for (let j = 1; j <= m; j++) {
      const t = j / m;
      const jit = (r() - 0.5) * L * 0.18;
      q.push([s[0] + Math.cos(ang) * L * t - Math.sin(ang) * jit, s[1] + Math.sin(ang) * L * t + Math.cos(ang) * jit]);
    }
    br.push(q);
  }
  return { main, branches: br };
}

const pl = (arr) => 'M' + arr.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L');

// Kintsugi seam: lacquer underlay + gold body + hot core + optional glow
export function goldSeam(c, { width = 6, glow = true, id = 'goldGrad', core = true } = {}) {
  const all = [c.main, ...c.branches];
  const w = (k) => (k === 0 ? width : width * 0.55);
  let s = '';
  if (glow) s += `<g filter="url(#glow)" opacity="0.9">${all.map((p, k) => `<path d="${pl(p)}" fill="none" stroke="${C.goldHi}" stroke-width="${f2(w(k) * 2.2)}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</g>`;
  s += all.map((p, k) => `<path d="${pl(p)}" fill="none" stroke="${C.urushi}" stroke-width="${f2(w(k) + 2.5)}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  s += all.map((p, k) => `<path d="${pl(p)}" fill="none" stroke="url(#${id})" stroke-width="${f2(w(k))}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  if (core) s += all.map((p, k) => `<path d="${pl(p)}" fill="none" stroke="${C.goldHi}" stroke-width="${f2(Math.max(0.8, w(k) * 0.28))}" stroke-linejoin="round" stroke-linecap="round" opacity="0.95"/>`).join('');
  return s;
}

export const polyline = pl;

// Common <defs>: filters + gradients + patterns used across the suite.
export function commonDefs() {
  return `
  <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${C.goldHi}"/><stop offset="0.45" stop-color="${C.gold}"/>
    <stop offset="0.7" stop-color="${C.goldDeep}"/><stop offset="1" stop-color="${C.goldHi}"/>
  </linearGradient>
  <linearGradient id="goldText" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff2c4"/><stop offset="0.5" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/>
  </linearGradient>
  <linearGradient id="goldEdge" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="${C.goldDeep}"/><stop offset="0.5" stop-color="${C.goldHi}"/><stop offset="1" stop-color="${C.goldDeep}"/>
  </linearGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="glowSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="glowBig" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
  <filter id="blur2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.09 0"/>
  </filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="11" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.33  0 0 0 0 0.2  0 0 0 0.22 0"/>
  </filter>
  <pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="#000"/></pattern>
  <pattern id="dotsFine" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="0.95" fill="#000"/></pattern>
  <pattern id="dotsGold" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.2" fill="${C.gold}" opacity="0.5"/></pattern>
  <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1.4"/></pattern>
  <pattern id="hatchLight" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><line x1="0" y1="0" x2="0" y2="7" stroke="#000" stroke-width="0.8"/></pattern>
  <pattern id="crossHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0V7M0 0H7" stroke="#000" stroke-width="1.1"/></pattern>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#ffffff" opacity="0.035"/></pattern>
  <pattern id="seigaiha" width="48" height="24" patternUnits="userSpaceOnUse">
    <g fill="none" stroke="${C.gold}" stroke-width="1.6" opacity="0.5">
      ${[22, 16, 10, 4].map((r) => `<circle cx="24" cy="24" r="${r}"/><circle cx="0" cy="12" r="${r}"/><circle cx="48" cy="12" r="${r}"/>`).join('')}
    </g>
  </pattern>
  <pattern id="asanoha" width="40" height="69.28" patternUnits="userSpaceOnUse">
    <g fill="none" stroke="${C.gold}" stroke-width="1" opacity="0.6">
      <path d="M0 0 L20 34.64 L40 0 M0 69.28 L20 34.64 L40 69.28 M20 0 V69.28 M0 34.64 H40 M0 0 L40 69.28 M40 0 L0 69.28"/>
    </g>
  </pattern>`;
}

export function svgDoc({ w, h, title, desc = '', defs = '', body = '', bg }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
<desc>${desc.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</desc>
<defs>${commonDefs()}${defs}</defs>
${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}
${body}
</svg>
`;
}

// Gold dust / sparkles
export function sparkles(n, box, { seed = 5, color = C.goldHi, rmin = 0.6, rmax = 2.4, opacity = 0.9 } = {}) {
  const r = rng(seed);
  const [x, y, w, h] = box;
  let s = '';
  for (let i = 0; i < n; i++) {
    const cx = x + r() * w, cy = y + r() * h, rr = rmin + r() * (rmax - rmin);
    if (r() < 0.12) {
      const L = rr * 4;
      s += `<path d="M${f2(cx - L)} ${f2(cy)} L${f2(cx + L)} ${f2(cy)} M${f2(cx)} ${f2(cy - L)} L${f2(cx)} ${f2(cy + L)}" stroke="${color}" stroke-width="${f2(rr * 0.45)}" opacity="${opacity}"/>`;
    }
    s += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(rr)}" fill="${color}" opacity="${f2(opacity * (0.4 + r() * 0.6))}"/>`;
  }
  return s;
}

// The hand-drawn kanji 金 ("gold") as stroke geometry inside a hanko seal.
// (No CJK font is assumed to be installed, so the character is drawn, not typed.)
export function hankoKin(x, y, size, { color = C.vermilion, paper = C.white } = {}) {
  const s = size / 100;
  const P = (d) => d.replace(/(-?\d+(\.\d+)?)/g, (m) => f2(+m * s));
  const strokes = [
    'M50 14 L18 44', 'M50 14 L82 44', // roof 人
    'M34 46 H66', 'M24 60 H76', // two bars
    'M50 46 V86', // vertical
    'M33 66 L39 78', 'M67 66 L61 78', // dots
    'M18 87 H82', // base
  ];
  return `<g transform="translate(${f2(x)} ${f2(y)})">
    <rect x="${f2(2 * s)}" y="${f2(2 * s)}" width="${f2(96 * s)}" height="${f2(96 * s)}" rx="${f2(10 * s)}" fill="${color}"/>
    <rect x="${f2(7 * s)}" y="${f2(7 * s)}" width="${f2(86 * s)}" height="${f2(86 * s)}" rx="${f2(6 * s)}" fill="none" stroke="${paper}" stroke-width="${f2(2.5 * s)}"/>
    <path d="${P(strokes.join(' '))}" fill="none" stroke="${paper}" stroke-width="${f2(7.5 * s)}" stroke-linecap="square" stroke-linejoin="miter"/>
  </g>`;
}

// Tapered organic strip along a polyline; half[i] = half-width at pts[i]. Ends round off.
export function strip(points, half, tension = 0.4) {
  const L = [], R = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const w = half[i];
    L.push([p[0] - dy * w, p[1] + dx * w]);
    R.push([p[0] + dy * w, p[1] - dx * w]);
  }
  return smooth([...L, ...R.reverse()], true, tension);
}
