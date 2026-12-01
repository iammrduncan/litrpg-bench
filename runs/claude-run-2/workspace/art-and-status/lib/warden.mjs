// The Cracked Warden: a three-storey bronze bell (bonshō silhouette: studded upper
// panels, lotus striking-seats, dragon-loop crown) walking on four buttress legs,
// split lip-to-crown by a single crack. Used by cover, manhwa, map, plates.
import { C, f2, crack, goldSeam, polyline } from './svg.mjs';
import { nid } from './ui.mjs';
import { capsule } from './figure.mjs';

const INK = '#120d0a';

export function wardenDefs() {
  return `<linearGradient id="bronzeBody" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2a1a0e"/><stop offset="0.22" stop-color="#8a5a2b"/><stop offset="0.38" stop-color="#d39a55"/>
      <stop offset="0.55" stop-color="#8a5a2b"/><stop offset="0.85" stop-color="#3f2614"/><stop offset="1" stop-color="#b3432a"/>
    </linearGradient>
    <linearGradient id="bronzeMono" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#222"/><stop offset="0.35" stop-color="#bbb"/><stop offset="0.6" stop-color="#666"/><stop offset="1" stop-color="#333"/>
    </linearGradient>
    <linearGradient id="legStone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b4a3c"/><stop offset="1" stop-color="#241a13"/></linearGradient>
    <linearGradient id="legBronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a6634"/><stop offset="0.5" stop-color="#5a3a1c"/><stop offset="1" stop-color="#2a1a0c"/></linearGradient>
    <radialGradient id="mouthDark" cx="0.5" cy="0.3" r="0.7"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#2a160c"/></radialGradient>`;
}

export function warden({ x, y, W, H, swing = 0, crackGlow = 1, seams = 0, style = 'color', legs = true, tongue = true, seed = 5, glowColor = C.goldHi, healed = false }) {
  const body = style === 'mono' ? 'url(#bronzeMono)' : style === 'silhouette' ? '#0a0706' : 'url(#bronzeBody)';
  const line = style === 'silhouette' ? '#0a0706' : INK;
  const k = (fx, fy) => `${f2(fx * W)} ${f2(fy * H)}`;
  let s = '';
  // legs (back pair first, darker)
  const leg = (sx, back) => {
    // jointed, spider-like buttress legs: attachment -> high knee -> planted foot
    const A = back ? [sx * 0.3 * W, -0.5 * H] : [sx * 0.42 * W, -0.42 * H];
    const K = back ? [sx * 0.6 * W, -0.8 * H] : [sx * 0.76 * W, -0.66 * H];
    const F = back ? [sx * 0.7 * W, 0.22 * H] : [sx * 0.92 * W, 0.3 * H];
    const t = (back ? 0.05 : 0.068) * W;
    const fill = style === 'silhouette' ? '#0a0706' : style === 'mono' ? (back ? '#3a3a3a' : '#666') : back ? '#2a1d12' : 'url(#legBronze)';
    const sw = f2(W * 0.006);
    let out = `<path d="${capsule(A, K, t * 0.9, t * 0.7)}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`;
    out += `<path d="${capsule(K, F, t * 0.72, t * 0.42)}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`;
    out += `<circle cx="${f2(K[0])}" cy="${f2(K[1])}" r="${f2(t * 0.95)}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`;
    out += `<path d="M${f2(F[0] - t)} ${f2(F[1] + t * 0.15)} L${f2(F[0] + t)} ${f2(F[1] + t * 0.15)} L${f2(F[0] + t * 0.6)} ${f2(F[1] - t * 0.55)} L${f2(F[0] - t * 0.6)} ${f2(F[1] - t * 0.55)} Z" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`;
    if (style === 'color' && !back) {
      out += `<circle cx="${f2(K[0] - t * 0.25)}" cy="${f2(K[1] - t * 0.3)}" r="${f2(t * 0.35)}" fill="#e2ab64" opacity="0.55"/>`;
      out += `<path d="M${f2(A[0])} ${f2(A[1] - t * 0.5)} L${f2(K[0])} ${f2(K[1] - t * 0.6)}" stroke="#e2ab64" stroke-width="${f2(W * 0.006)}" opacity="0.45"/>`;
      out += `<path d="M${f2(K[0] + sx * t * 0.4)} ${f2(K[1] + t * 0.3)} L${f2(F[0] + sx * t * 0.25)} ${f2(F[1] - t * 0.6)}" stroke="${C.verdigris}" stroke-width="${f2(W * 0.008)}" opacity="0.4"/>`;
    }
    return out;
  };
  let g = '';
  if (legs) g += leg(-1, true) + leg(1, true);
  // tongue (hammer clapper) seen under the lip
  const mouth = `<ellipse cx="0" cy="0" rx="${f2(0.5 * W)}" ry="${f2(0.065 * H)}" fill="url(#mouthDark)" stroke="${line}" stroke-width="${f2(W * 0.006)}"/>`;
  const tng = tongue ? `<rect x="${f2(-0.012 * W)}" y="${f2(-0.02 * H)}" width="${f2(0.024 * W)}" height="${f2(0.16 * H)}" fill="${style === 'color' ? '#4a2f1d' : '#222'}" stroke="${line}" stroke-width="${f2(W * 0.004)}"/>
    <rect x="${f2(-0.07 * W)}" y="${f2(0.13 * H)}" width="${f2(0.14 * W)}" height="${f2(0.055 * H)}" rx="${f2(0.01 * W)}" fill="${style === 'color' ? '#6b4a2a' : '#444'}" stroke="${line}" stroke-width="${f2(W * 0.005)}"/>` : '';
  // body
  const bodyD = `M${k(-0.5, -0.02)} L${k(-0.44, -0.86)} Q${k(-0.42, -1)} ${k(-0.26, -1)} L${k(0.26, -1)} Q${k(0.42, -1)} ${k(0.44, -0.86)} L${k(0.5, -0.02)} Z`;
  const clip = nid('bell');
  g += mouth + tng;
  g += `<path d="${bodyD}" fill="${body}" stroke="${line}" stroke-width="${f2(W * 0.008)}" stroke-linejoin="round"/>`;
  if (style !== 'silhouette') {
    const band = (fy, h) => `<rect x="${f2(-0.5 * W)}" y="${f2(fy * H)}" width="${f2(W)}" height="${f2(h * H)}" fill="#000" opacity="0.22"/><line x1="${f2(-0.5 * W)}" y1="${f2(fy * H)}" x2="${f2(0.5 * W)}" y2="${f2(fy * H)}" stroke="${INK}" stroke-width="${f2(W * 0.004)}"/><line x1="${f2(-0.5 * W)}" y1="${f2((fy + h) * H)}" x2="${f2(0.5 * W)}" y2="${f2((fy + h) * H)}" stroke="${INK}" stroke-width="${f2(W * 0.004)}"/>`;
    let det = band(-0.6, 0.035) + band(-0.24, 0.03) + band(-0.1, 0.1);
    for (const vx of [-0.13, 0.13]) det += `<rect x="${f2(vx * W - 0.012 * W)}" y="${f2(-0.98 * H)}" width="${f2(0.024 * W)}" height="${f2(0.38 * H)}" fill="#000" opacity="0.2"/>`;
    // studs (nyū) in the two outer upper panels
    for (const side of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const cx = side * (0.2 + c * 0.075) * W, cy = (-0.9 + r * 0.075) * H;
      det += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(0.018 * W)}" fill="#000" opacity="0.35"/><circle cx="${f2(cx - 0.004 * W)}" cy="${f2(cy - 0.004 * W)}" r="${f2(0.013 * W)}" fill="${style === 'mono' ? '#ddd' : '#e2ab64'}" opacity="0.85"/>`;
    }
    // lotus striking seats
    for (const side of [-1, 1]) {
      const cx = side * 0.27 * W, cy = -0.4 * H, rr = 0.065 * W;
      det += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(rr)}" fill="#000" opacity="0.3" stroke="${INK}" stroke-width="${f2(W * 0.004)}"/>`;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; det += `<ellipse cx="${f2(cx + Math.cos(a) * rr * 0.55)}" cy="${f2(cy + Math.sin(a) * rr * 0.55)}" rx="${f2(rr * 0.3)}" ry="${f2(rr * 0.16)}" transform="rotate(${f2((a * 180) / Math.PI)} ${f2(cx + Math.cos(a) * rr * 0.55)} ${f2(cy + Math.sin(a) * rr * 0.55)})" fill="${style === 'mono' ? '#ccc' : '#c88a48'}" opacity="0.8"/>`; }
      det += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(rr * 0.25)}" fill="${style === 'mono' ? '#eee' : '#f0c27a'}"/>`;
    }
    // verdigris streaks
    if (style === 'color') for (let i = 0; i < 7; i++) det += `<path d="M${f2((-0.4 + i * 0.13) * W)} ${f2(-0.6 * H)} q${f2(0.01 * W)} ${f2(0.12 * H)} 0 ${f2(0.26 * H)}" stroke="${C.verdigris}" stroke-width="${f2(0.01 * W)}" opacity="0.35" stroke-linecap="round"/>`;
    g += `<clipPath id="${clip}"><path d="${bodyD}"/></clipPath><g clip-path="url(#${clip})">${det}</g>`;
  }
  // crown: dragon loop
  g += `<path d="M${k(-0.2, -1)} Q${k(-0.22, -1.2)} ${k(0, -1.2)} Q${k(0.22, -1.2)} ${k(0.2, -1)} L${k(0.12, -1)} Q${k(0.12, -1.12)} ${k(0, -1.12)} Q${k(-0.12, -1.12)} ${k(-0.12, -1)} Z" fill="${body}" stroke="${line}" stroke-width="${f2(W * 0.007)}"/>`;
  g += `<circle cx="${f2(-0.2 * W)}" cy="${f2(-1.06 * H)}" r="${f2(0.035 * W)}" fill="${body}" stroke="${line}" stroke-width="${f2(W * 0.006)}"/><circle cx="${f2(0.2 * W)}" cy="${f2(-1.06 * H)}" r="${f2(0.035 * W)}" fill="${body}" stroke="${line}" stroke-width="${f2(W * 0.006)}"/>`;
  // the crack (lip to crown)
  const c = crack([0.05 * W, -0.02 * H], [-0.03 * W, -1.0 * H], { seed, segs: 16, rough: 0.09, branches: 4, branchLen: 0.14 });
  if (healed) {
    g += goldSeam(c, { width: 0.012 * W, glow: true });
  } else {
    const glow = style === 'silhouette' ? '#fff6d8' : glowColor;
    g += `<g filter="url(#glowSoft)" opacity="${f2(crackGlow)}">${[c.main, ...c.branches].map((p) => `<path d="${polyline(p)}" fill="none" stroke="${glow}" stroke-width="${f2(0.03 * W)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</g>`;
    g += [c.main, ...c.branches].map((p, i) => `<path d="${polyline(p)}" fill="none" stroke="${INK}" stroke-width="${f2((i ? 0.008 : 0.016) * W)}" stroke-linejoin="round"/>`).join('');
    g += [c.main, ...c.branches].map((p, i) => `<path d="${polyline(p)}" fill="none" stroke="${glow}" stroke-width="${f2((i ? 0.003 : 0.007) * W)}" stroke-linejoin="round" opacity="${f2(crackGlow)}"/>`).join('');
  }
  // seams across the crack (sealing progress)
  const seamAt = [0.25, 0.5, 0.75];
  for (let i = 0; i < seams; i++) {
    const p = c.main[Math.round(seamAt[i] * (c.main.length - 1))];
    g += `<g filter="url(#glow)"><rect x="${f2(p[0] - 0.07 * W)}" y="${f2(p[1] - 0.012 * H)}" width="${f2(0.14 * W)}" height="${f2(0.024 * H)}" rx="${f2(0.01 * H)}" fill="${C.goldHi}"/></g>
      <rect x="${f2(p[0] - 0.065 * W)}" y="${f2(p[1] - 0.009 * H)}" width="${f2(0.13 * W)}" height="${f2(0.018 * H)}" rx="${f2(0.008 * H)}" fill="url(#goldGrad)" stroke="${INK}" stroke-width="${f2(W * 0.003)}"/>`;
  }
  if (legs) g += leg(-1, false) + leg(1, false);
  s += `<g transform="translate(${f2(x)} ${f2(y)}) rotate(${swing} 0 ${f2(-1.1 * H)})">${g}</g>`;
  return { svg: s, crackPts: c.main.map(([px, py]) => [x + px, y + py]) };
}
