// Full-body figures from forward-kinematic poses (fixed bone lengths, so every pose
// is a genuinely different body position, not a rotated puppet). Rendered as
// cel-shaded ink figures or as backlit silhouettes, with per-character costumes.
import { C, f2, poly } from './svg.mjs';

export const INK = '#15110e';
const D2R = Math.PI / 180;

// Bone lengths (head radius 12 ≈ 7.5-head adult).
const B = { torso: 62, neck: 9, headR: 12, upper: 33, fore: 29, hand: 7, thigh: 45, shin: 43, foot: 15, sw: 14, hw: 9 };

// angle measured from "straight down", positive toward the facing direction
const dirDown = (a, f) => [Math.sin(a * D2R) * f, Math.cos(a * D2R)];
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function solve(sp) {
  const f = sp.facing ?? 1;
  const s = sp.scale ?? 1;
  const k = (n) => n * s * (sp.build?.[n] ?? 1);
  const P = [sp.x, sp.y];
  const up = [Math.sin((sp.torso ?? 0) * D2R) * f, -Math.cos((sp.torso ?? 0) * D2R)];
  const perp = [-up[1], up[0]];
  const N = add(P, up, B.torso * s * (sp.build?.torso ?? 1));
  const hu = [Math.sin(((sp.torso ?? 0) + (sp.neck ?? 0)) * D2R) * f, -Math.cos(((sp.torso ?? 0) + (sp.neck ?? 0)) * D2R)];
  const H = add(N, hu, (B.neck + B.headR) * s);
  const swk = B.sw * s * (sp.build?.sw ?? 1) * (sp.turn ?? 0.55);
  const hwk = B.hw * s * (sp.build?.hw ?? 1) * (sp.turn ?? 0.55);
  const shoulder = [add(add(N, perp, -swk), up, -4 * s), add(add(N, perp, swk), up, -4 * s)];
  const hip = [add(P, perp, -hwk), add(P, perp, hwk)];
  const arm = (i, [ua, la]) => {
    const e = add(shoulder[i], dirDown(ua, f), B.upper * s);
    const h = add(e, dirDown(ua + la, f), B.fore * s);
    return { e, h, ang: ua + la };
  };
  const leg = (i, [ta, sa]) => {
    const kn = add(hip[i], dirDown(ta, f), B.thigh * s);
    const an = add(kn, dirDown(ta - sa, f), B.shin * s);
    const toe = add(an, dirDown((ta - sa) + 90 - (sp.toe?.[i] ?? 0), f), B.foot * s);
    return { k: kn, a: an, toe };
  };
  const aB = arm(0, sp.armB ?? [10, 10]), aF = arm(1, sp.armF ?? [-10, 10]);
  const lB = leg(0, sp.legB ?? [-6, 4]), lF = leg(1, sp.legF ?? [8, 4]);
  return { f, s, P, N, H, up, perp, shoulder, hip, arms: [aB, aF], legs: [lB, lF], headR: B.headR * s, sp };
}

// tapered capsule from a (radius ra) to b (radius rb)
export function capsule(a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1e-6;
  const d = [dx / L, dy / L], n = [-d[1], d[0]];
  const A1 = add(a, n, ra), A2 = add(a, n, -ra), B1 = add(b, n, rb), B2 = add(b, n, -rb);
  return `M${f2(A1[0])} ${f2(A1[1])} L${f2(B1[0])} ${f2(B1[1])} A${f2(rb)} ${f2(rb)} 0 0 0 ${f2(B2[0])} ${f2(B2[1])} L${f2(A2[0])} ${f2(A2[1])} A${f2(ra)} ${f2(ra)} 0 0 0 ${f2(A1[0])} ${f2(A1[1])} Z`;
}

const COSTUME = {
  tsugu: { skin: C.skin, top: '#ece3d0', topS: '#c9bb9b', legs: '#28324f', legsS: '#1a2038', feet: '#1a1512', hair: '#3b2620', accent: C.vermilion, apron: '#2b3a66', apronS: '#1b2547', thick: { thigh: [10, 8], shin: [8, 6] } },
  odran: { skin: '#e0ae88', top: '#6e2a22', topS: '#4c1c16', legs: '#3a3330', legsS: '#262120', feet: '#2a2420', hair: '#3a3836', accent: '#9aa6b2', cloak: '#4a3526', thick: { thigh: [12, 10], shin: [10, 8], upper: [9, 8], fore: [8, 7] }, build: { torso: 1.05, sw: 1.45, hw: 1.2 } },
  pell: { skin: '#efc29c', top: '#6b4a32', topS: '#4b3222', legs: '#4a4436', legsS: '#332f25', feet: '#3a2a1a', hair: '#a3532c', accent: '#d1a23d', thick: { thigh: [8, 7], shin: [7, 5] } },
  iseul: { skin: '#f3d6c0', top: '#24262d', topS: '#17181d', legs: '#1b1c22', legsS: '#111216', feet: '#0f0f13', hair: '#121218', accent: '#1f6f73', thick: { thigh: [8, 7], shin: [7, 5] } },
  cassian: { skin: '#f6dcc6', top: '#1c2238', topS: '#121729', legs: '#e8e2d4', legsS: '#c2bba9', feet: '#2a2220', hair: '#e3c27a', accent: C.gold, thick: { thigh: [8, 7], shin: [6.5, 5] } },
};

// Props drawn in the front hand. Returns svg in figure space.
function prop(kind, hand, ang, f, s, c) {
  const a = (ang ?? 180) * D2R;
  const dir = [Math.sin(a) * f, Math.cos(a)];
  const end = (len) => add(hand, dir, len * s);
  const ink = (d, fill, w = 2) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${f2(w * s)}" stroke-linejoin="round"/>`;
  const line = (p, q, w, col) => `<line x1="${f2(p[0])}" y1="${f2(p[1])}" x2="${f2(q[0])}" y2="${f2(q[1])}" stroke="${col}" stroke-width="${f2(w)}" stroke-linecap="round"/>`;
  const n = [-dir[1], dir[0]];
  if (kind === 'hammer') {
    const tip = end(34), base = end(-6);
    const h1 = add(tip, n, 10 * s), h2 = add(tip, n, -10 * s);
    return line(base, tip, 6 * s, INK) + line(base, tip, 3.4 * s, '#c79a5a') + line(h1, h2, 11 * s, INK) + line(h1, h2, 7.5 * s, '#d6dbe0');
  }
  if (kind === 'patchwork') {
    // the yobitsugi blade: segmented, gold-joined
    const L = 92, segs = ['#b8c2cc', '#7c8f86', '#bfe4ee', '#d7d0c4'];
    let out = '';
    const g1 = add(hand, n, 9 * s), g2 = add(hand, n, -9 * s);
    out += line(end(-10), hand, 6 * s, INK) + line(end(-10), hand, 3.5 * s, '#4a2f1d');
    for (let i = 0; i < 4; i++) {
      const p = end(6 + (i * L) / 4), q = end(6 + ((i + 1) * L) / 4);
      const w = (i === 3 ? 4 : 6) * s;
      out += `<path d="${poly([add(p, n, w), add(q, n, i === 3 ? 0.5 : w * 0.95), add(q, n, i === 3 ? -0.5 : -w * 0.95), add(p, n, -w)])}" fill="${segs[i]}" stroke="${INK}" stroke-width="${f2(1.6 * s)}"/>`;
      if (i) out += line(add(p, n, w), add(p, n, -w), 2.4 * s, C.goldHi);
    }
    out += line(g1, g2, 6 * s, INK) + line(g1, g2, 3.6 * s, '#c9a27a');
    return out;
  }
  if (kind === 'greatsword') {
    const tip = end(110), g = end(8);
    const g1 = add(g, n, 13 * s), g2 = add(g, n, -13 * s);
    return `<path d="${poly([add(g, n, 6 * s), add(end(100), n, 6 * s), tip, add(end(100), n, -6 * s), add(g, n, -6 * s)])}" fill="#b8c2cc" stroke="${INK}" stroke-width="${f2(2 * s)}"/>`
      + line(end(24), end(30), 3 * s, C.goldHi) + line(end(-12), g, 5 * s, INK) + line(end(-12), g, 3 * s, '#3a2416') + line(g1, g2, 6 * s, INK) + line(g1, g2, 3.8 * s, C.bronze);
  }
  if (kind === 'rapier') {
    const tip = end(96), g = end(4);
    return line(g, tip, 2.4 * s, INK) + line(g, tip, 1.3 * s, '#e8edf2') + `<circle cx="${f2(g[0])}" cy="${f2(g[1])}" r="${f2(5 * s)}" fill="${C.gold}" stroke="${INK}" stroke-width="${f2(1.4 * s)}"/>`;
  }
  if (kind === 'lantern') {
    const top = add(hand, [0, 1], 4 * s);
    return `<g transform="translate(${f2(top[0])} ${f2(top[1])}) scale(${s})"><circle cy="18" r="26" fill="#ffd77a" opacity="0.35"/><path d="M0 0 V6" stroke="${INK}" stroke-width="2"/>
      ${ink('M-9 6 H9 L7 30 H-7 Z', '#ffe7a0', 1.6)}<path d="M-3 7 V29 M3 7 V29" stroke="${C.goldDeep}" stroke-width="1"/><rect x="2.6" y="16" width="4" height="13" fill="#15151c"/></g>`;
  }
  if (kind === 'purse') {
    return `<g transform="translate(${f2(hand[0])} ${f2(hand[1])}) scale(${s})">${ink('M-7 -2 Q-10 10 0 12 Q10 10 7 -2 Z', '#7a5230', 1.6)}<path d="M-6 -2 Q0 -6 6 -2" stroke="${C.gold}" stroke-width="2" fill="none"/></g>`;
  }
  return '';
}

// Render a solved figure. style: 'cel' | 'silhouette' | 'mono' (B&W ink + greys)
export function figure(sp, { who = 'tsugu', style = 'cel', fill = '#000', rim, rimOffset = [3, -2], wind = [-1, 0.2], propF, propB, propAng, propAngB, apronFlap = 0 } = {}) {
  const c = COSTUME[who];
  const spx = { ...sp, build: { ...(c.build || {}), ...(sp.build || {}) } };
  const J = solve(spx);
  const { s, f } = J;
  const T = c.thick;
  const r = (key, def) => (T[key] || def).map((v) => v * s);
  const parts = []; // {d, fill, shade?}
  const mono = style === 'mono';
  const col = (k) => (style === 'silhouette' ? fill : mono ? ({ skin: '#fff', top: '#d8d8d8', topS: '#9a9a9a', legs: '#5a5a5a', legsS: '#3a3a3a', feet: '#222', hair: '#2a2a2a', accent: '#777', apron: '#4a4a4a', apronS: '#2e2e2e', cloak: '#6a6a6a' }[k] ?? '#888') : c[k]);
  const limbSet = (i, back) => {
    const sh = J.shoulder[i], a = J.arms[i], h = J.hip[i], l = J.legs[i];
    const shade = back && style === 'cel';
    const [ur0, ur1] = r('upper', [6, 5]), [fr0, fr1] = r('fore', [5, 4]);
    const [tr0, tr1] = r('thigh', [9, 7]), [sr0, sr1] = r('shin', [7, 5]);
    const legParts = [
      { d: capsule(h, l.k, tr0, tr1), fill: shade ? col('legsS') : col('legs') },
      { d: capsule(l.k, l.a, sr0, sr1), fill: shade ? col('legsS') : col('legs') },
      { d: capsule(l.a, l.toe, 4.2 * s, 3.4 * s), fill: col('feet') },
    ];
    const sleeve = who === 'tsugu' ? (shade ? col('topS') : col('top')) : who === 'pell' || who === 'odran' || who === 'iseul' || who === 'cassian' ? (shade ? col('topS') : col('top')) : col('top');
    const fore = who === 'tsugu' ? col('skin') : sleeve;
    const armParts = [
      { d: capsule(sh, a.e, ur0, ur1), fill: sleeve },
      { d: capsule(a.e, a.h, fr0, fr1), fill: fore },
      { d: `M${f2(a.h[0] + 4.6 * s)} ${f2(a.h[1])} A${f2(4.6 * s)} ${f2(4.6 * s)} 0 1 0 ${f2(a.h[0] - 4.6 * s)} ${f2(a.h[1])} A${f2(4.6 * s)} ${f2(4.6 * s)} 0 1 0 ${f2(a.h[0] + 4.6 * s)} ${f2(a.h[1])} Z`, fill: style === 'silhouette' ? fill : who === 'cassian' ? (mono ? '#fff' : '#f4f1ea') : who === 'odran' ? col('accent') : col('skin') },
    ];
    return { legParts, armParts };
  };
  const back = limbSet(0, true), front = limbSet(1, false);
  // torso polygon
  const [s0, s1] = J.shoulder, [h0, h1] = J.hip;
  const torsoD = `M${f2(s0[0])} ${f2(s0[1])} L${f2(s1[0])} ${f2(s1[1])} L${f2(h1[0])} ${f2(h1[1])} L${f2(h0[0])} ${f2(h0[1])} Z`;
  const neckD = capsule(J.N, add(J.N, J.up, 8 * s), 4.5 * s, 4.2 * s);
  // costume layers
  const behind = [];
  const over = [];
  const hr = J.headR;
  if (who === 'tsugu') {
    // bun at back of head + cord ribbons trailing with the wind
    const bun = add(add(J.H, [-f * 0.7, -0.6], hr * 0.9), [0, 0]);
    behind.push({ d: `M${f2(bun[0] + 7 * s)} ${f2(bun[1])} A${f2(7 * s)} ${f2(7 * s)} 0 1 0 ${f2(bun[0] - 7 * s)} ${f2(bun[1])} A${f2(7 * s)} ${f2(7 * s)} 0 1 0 ${f2(bun[0] + 7 * s)} ${f2(bun[1])} Z`, fill: col('hair') });
    const r1 = add(bun, wind, 26 * s), r2 = add(bun, [wind[0] * 0.8, wind[1] + 0.35], 22 * s);
    const ribbon = mono ? '#777' : C.vermilion;
    over.push({ stroke: true, d: `M${f2(bun[0])} ${f2(bun[1])} Q${f2((bun[0] + r1[0]) / 2)} ${f2((bun[1] + r1[1]) / 2 - 6 * s)} ${f2(r1[0])} ${f2(r1[1])}`, color: ribbon, w: 3.6 * s });
    over.push({ stroke: true, d: `M${f2(bun[0])} ${f2(bun[1])} Q${f2((bun[0] + r2[0]) / 2)} ${f2((bun[1] + r2[1]) / 2 + 5 * s)} ${f2(r2[0])} ${f2(r2[1])}`, color: ribbon, w: 2.8 * s });
    // apron: chest -> knees, flaps with motion
    const ct0 = lerp(s0, h0, 0.38), ct1 = lerp(s1, h1, 0.38);
    const kb = lerp(h0, J.legs[0].k, 0.9), kf = lerp(h1, J.legs[1].k, 0.9);
    const flap = [wind[0] * apronFlap * 14 * s, wind[1] * apronFlap * 6 * s];
    over.push({ d: `M${f2(ct0[0])} ${f2(ct0[1])} L${f2(ct1[0])} ${f2(ct1[1])} L${f2(kf[0] + flap[0] + 4 * s * f)} ${f2(kf[1] + flap[1])} L${f2(kb[0] + flap[0] - 4 * s * f)} ${f2(kb[1] + flap[1])} Z`, fill: col('apron'), afterTorso: true });
  }
  if (who === 'odran') {
    const cl0 = add(s0, [0, 0]), cl1 = s1;
    const kb = add(J.legs[0].k, wind, 18 * s), kf = add(J.legs[1].k, wind, 22 * s);
    behind.push({ d: `M${f2(cl0[0])} ${f2(cl0[1])} L${f2(cl1[0])} ${f2(cl1[1])} L${f2(kf[0])} ${f2(kf[1] + 10 * s)} L${f2(kb[0])} ${f2(kb[1] + 14 * s)} Z`, fill: col('cloak') });
  }
  if (who === 'iseul') {
    const kb = add(J.legs[0].k, wind, 10 * s), kf = add(J.legs[1].k, wind, 6 * s);
    over.push({ d: `M${f2(s0[0])} ${f2(s0[1])} L${f2(s1[0])} ${f2(s1[1])} L${f2(kf[0] + 6 * s * f)} ${f2(kf[1] + 12 * s)} L${f2(kb[0] - 6 * s * f)} ${f2(kb[1] + 14 * s)} Z`, fill: col('top'), afterTorso: true });
    behind.push({ d: capsule(J.H, add(J.H, [-f * 0.3, 1], 40 * s), hr * 0.95, hr * 0.8), fill: col('hair') });
  }
  if (who === 'cassian') {
    const kb = add(lerp(h0, J.legs[0].k, 0.5), wind, 12 * s), kf = add(lerp(h1, J.legs[1].k, 0.5), wind, 8 * s);
    behind.push({ d: `M${f2(h0[0])} ${f2(h0[1] - 8 * s)} L${f2(h1[0])} ${f2(h1[1] - 8 * s)} L${f2(kf[0])} ${f2(kf[1])} L${f2(kb[0])} ${f2(kb[1])} Z`, fill: col('topS') });
  }
  if (who === 'pell') {
    // pack frame on the back
    const b0 = add(J.N, J.perp, -f * 0), back = [-f * 1, 0];
    const top = add(add(J.N, back, 10 * s), J.up, 30 * s), bot = add(add(J.P, back, 12 * s), J.up, -14 * s);
    behind.push({ d: capsule(top, bot, 3.2 * s, 3.2 * s), fill: style === 'silhouette' ? fill : '#c9a27a' });
    const top2 = add(top, back, 9 * s), bot2 = add(bot, back, 9 * s);
    behind.push({ d: capsule(top2, bot2, 3 * s, 3 * s), fill: style === 'silhouette' ? fill : '#9c7650' });
    behind.push({ d: capsule(lerp(top, top2, -0.2), lerp(top, top2, 1.2), 2 * s, 2 * s), fill: style === 'silhouette' ? fill : '#c9a27a' });
    behind.push({ d: `M${f2(top[0])} ${f2(top[1] - 10 * s)} h${f2(-f * 16 * s)} v${f2(14 * s)} h${f2(f * 16 * s)} Z`, fill: style === 'silhouette' ? fill : '#7a6a4a' });
  }
  // head: hair mass (back/top) + face ellipse (front) + fringe
  const H = J.H;
  const circ = (c, rx, ry) => `M${f2(c[0] + rx)} ${f2(c[1])} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(c[0] - rx)} ${f2(c[1])} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(c[0] + rx)} ${f2(c[1])} Z`;
  const hairBackD = circ([H[0] - f * 0.16 * hr, H[1] - 0.08 * hr], hr * 1.08, hr * 1.1);
  const headD = circ([H[0] + f * 0.2 * hr, H[1] + 0.14 * hr], hr * 0.84, hr * 0.92);
  const fringe = `M${f2(H[0] - f * 0.3 * hr)} ${f2(H[1] - 1.12 * hr)} Q${f2(H[0] + f * 1.0 * hr)} ${f2(H[1] - 1.05 * hr)} ${f2(H[0] + f * 1.06 * hr)} ${f2(H[1] - 0.05 * hr)} L${f2(H[0] + f * 0.7 * hr)} ${f2(H[1] - 0.42 * hr)} L${f2(H[0] + f * 0.5 * hr)} ${f2(H[1] - 0.12 * hr)} L${f2(H[0] + f * 0.22 * hr)} ${f2(H[1] - 0.5 * hr)} L${f2(H[0] - f * 0.1 * hr)} ${f2(H[1] - 0.2 * hr)} Z`;
  const hairCap = fringe;
  const extraHead = [];
  if (who === 'pell') extraHead.push({ d: `M${f2(H[0] - hr * 1.2)} ${f2(H[1] - 2 * s)} Q${f2(H[0])} ${f2(H[1] - hr * 2)} ${f2(H[0] + hr * 1.2)} ${f2(H[1] - 2 * s)} L${f2(H[0] + f * hr * 1.6)} ${f2(H[1])} Z`, fill: style === 'silhouette' ? fill : mono ? '#555' : '#5d5b3c' });
  if (who === 'iseul') extraHead.push({ d: `M${f2(H[0] - f * 0.4 * hr)} ${f2(H[1] - 1.1 * hr)} Q${f2(H[0] + f * 1.1 * hr)} ${f2(H[1] - 1.0 * hr)} ${f2(H[0] + f * 1.08 * hr)} ${f2(H[1] - 0.25 * hr)} L${f2(H[0] - f * 0.2 * hr)} ${f2(H[1] - 0.25 * hr)} Z`, fill: col('hair') });

  // assemble with outline pass (unified ink contour) then fills
  const order = [
    ...behind,
    ...back.legParts, ...back.armParts,
    { d: torsoD, fill: col('top'), torso: true },
    { d: neckD, fill: col('skin') },
    ...over.filter((o) => o.afterTorso),
    ...front.legParts,
    { d: hairBackD, fill: col('hair') },
    { d: headD, fill: col('skin') },
    { d: hairCap, fill: col('hair') },
    ...extraHead,
    ...front.armParts,
  ];
  const ow = style === 'silhouette' ? 0 : 2.2 * s;
  let out = '';
  const strokeParts = over.filter((o) => o.stroke);
  if (rim) {
    out += `<g transform="translate(${rimOffset[0]} ${rimOffset[1]})" fill="${rim}">${order.map((p) => `<path d="${p.d}" stroke="${rim}" stroke-width="${p.torso ? f2(6 * s) : 0}" stroke-linejoin="round"/>`).join('')}
      ${strokeParts.map((p) => `<path d="${p.d}" fill="none" stroke="${rim}" stroke-width="${f2(p.w)}" stroke-linecap="round"/>`).join('')}
      ${propF ? prop(propF, J.arms[1].h, propAng, f, s).replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="${rim}"`) : ''}
      ${propB ? prop(propB, J.arms[0].h, propAngB, f, s).replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="${rim}"`) : ''}</g>`;
  }
  if (ow) out += `<g fill="${INK}" stroke="${INK}" stroke-linejoin="round">${order.map((p) => `<path d="${p.d}" stroke-width="${f2(ow * 2 + (p.torso ? 6 * s : 0))}"/>`).join('')}</g>`;
  const sil = (svg) => (style === 'silhouette' ? svg.replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="${fill}"`) : svg);
  if (propB) out += sil(prop(propB, J.arms[0].h, propAngB, f, s));
  for (const p of order) {
    out += `<path d="${p.d}" fill="${p.fill}" ${p.torso ? `stroke="${p.fill}" stroke-width="${f2(6 * s)}" stroke-linejoin="round"` : ''}/>`;
  }
  // cel accents
  if (style === 'cel' || style === 'mono') {
    // torso shade on the far side
    out += `<path d="M${f2(s0[0])} ${f2(s0[1])} L${f2(lerp(s0, s1, 0.45)[0])} ${f2(lerp(s0, s1, 0.45)[1])} L${f2(lerp(h0, h1, 0.4)[0])} ${f2(lerp(h0, h1, 0.4)[1])} L${f2(h0[0])} ${f2(h0[1])} Z" fill="#000" opacity="0.18"/>`;
    // face: eye, brow, mouth on the visible side (detail scales with figure size)
    const ex = [J.H[0] + f * hr * 0.46, J.H[1] + 0.06 * hr];
    if (s >= 1.4) {
      out += `<ellipse cx="${f2(ex[0])}" cy="${f2(ex[1])}" rx="${f2(hr * 0.14)}" ry="${f2(hr * 0.2)}" fill="${INK}"/><circle cx="${f2(ex[0] - f * hr * 0.04)}" cy="${f2(ex[1] - hr * 0.07)}" r="${f2(hr * 0.05)}" fill="#fff"/>`;
      out += `<path d="M${f2(ex[0] - f * hr * 0.2)} ${f2(ex[1] - hr * 0.36)} L${f2(ex[0] + f * hr * 0.22)} ${f2(ex[1] - hr * 0.4)}" stroke="${INK}" stroke-width="${f2(1.4 * s)}" stroke-linecap="round"/>`;
      out += `<path d="M${f2(J.H[0] + f * hr * 0.38)} ${f2(J.H[1] + hr * 0.62)} l${f2(f * hr * 0.26)} ${f2(-hr * 0.04)}" stroke="${INK}" stroke-width="${f2(1.2 * s)}" stroke-linecap="round"/>`;
    } else {
      out += `<path d="M${f2(ex[0] - 2.4 * s)} ${f2(ex[1] - 1 * s)} h${f2(4.8 * s * f)}" stroke="${INK}" stroke-width="${f2(1.8 * s)}" stroke-linecap="round"/>`;
    }
  }
  for (const p of strokeParts) out += `<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="${f2(p.w + (ow ? 2 * s : 0))}" stroke-linecap="round" opacity="${ow ? 1 : 0}"/><path d="${p.d}" fill="none" stroke="${p.color}" stroke-width="${f2(p.w)}" stroke-linecap="round"/>`;
  if (propF) out += sil(prop(propF, J.arms[1].h, propAng, f, s));
  return { svg: out, J };
}
