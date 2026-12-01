// Cast portraits (besides Tsugu): Pell, Odran, Iseul, Cassian, Hesper.
// Each is built for silhouette first: Pell = towering pack frame; Odran = broad
// trapezoid + vertical greatsword; Iseul = high collar + lantern; Cassian = thin
// diagonals + rapier; Hesper = bun, round spectacles, pipe smoke.
import { C, f2, sparkles, crack, goldSeam, rng, poly } from './svg.mjs';
import { INK, clump, neckEars, faceFill, eye, brow, nose, mouth, fist, torsoPath, shine, facePath } from './portrait.mjs';
import { nid } from './ui.mjs';

const ol = (d, fill, w = 3, extra = '') => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
const rect = (x, y, w, h, fill, rx = 3, sw = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`;

// ------------------------------------------------------------------ PELL
export function pellPortrait() {
  const shape = { cheek: 72, jaw: 58, jawY: 58, chin: 108, chinW: 24 };
  const skin = '#efc29c', shade = '#cf9a73';
  const hair = '#6b4a2e', hairS = '#4a311c';
  const ash = '#c9a27a', ashS = '#9c7650';
  let s = '';
  // the pack frame (signature silhouette)
  s += rect(-176, -360, 26, 820, ash, 4) + rect(150, -360, 26, 820, ash, 4);
  s += `<rect x="-163" y="-360" width="10" height="820" fill="${ashS}" opacity="0.6"/><rect x="163" y="-360" width="10" height="820" fill="${ashS}" opacity="0.6"/>`;
  for (const y of [-300, -150, 40, 230]) s += rect(-176, y, 352, 18, ash, 3) + `<rect x="-174" y="${y + 11}" width="348" height="6" fill="${ashS}" opacity="0.7"/>`;
  // gold seam on the left upright (mended Day 2)
  // the split in her LEFT upright (viewer's right), seamed in gold on Day 2
  s += `<path d="M163 -200 L158 -150 L166 -100 L159 -40 L165 10" stroke="${C.urushi}" stroke-width="7" fill="none"/><path d="M163 -200 L158 -150 L166 -100 L159 -40 L165 10" stroke="${C.goldHi}" stroke-width="3.4" fill="none"/>`;
  // bundles: bedroll + sack lashed on top
  s += ol('M-140 -340 Q-150 -300 -140 -268 L140 -268 Q150 -300 140 -340 Z', '#7a6a4a');
  s += `<path d="M-140 -322 H140 M-140 -288 H140" stroke="#5a4a32" stroke-width="2"/><path d="M-60 -342 V-266 M60 -342 V-266" stroke="${C.vermilionDeep}" stroke-width="7"/>`;
  s += ol('M70 -268 Q40 -250 46 -190 Q60 -150 120 -152 Q150 -170 140 -230 Q132 -262 104 -268 Z', '#8f7a52');
  s += `<path d="M78 -262 Q96 -250 112 -262" stroke="#5a4a32" stroke-width="3" fill="none"/>`;
  // torso: jacket
  s += ol(torsoPath(128, { bottom: 460 }), '#6b4a32');
  s += `<path d="M50 190 L90 200 C120 214 130 300 128 460 L70 460 Z" fill="#4b3222" opacity="0.8"/>`;
  s += ol('M-70 330 L-30 336 L-34 376 L-74 372 Z', '#8a6a48', 2.5) + `<path d="M-66 338 L-62 368 M-40 340 L-42 372" stroke="#3a2a1a" stroke-dasharray="3 3" stroke-width="1.5"/>`;
  // straps
  s += ol('M-112 200 L-92 196 L-70 460 L-92 460 Z', '#5a3a22', 2.5) + ol('M112 200 L92 196 L70 460 L92 460 Z', '#4a2e1a', 2.5);
  s += `<rect x="-96" y="300" width="28" height="22" rx="3" fill="none" stroke="${C.gold}" stroke-width="3"/><rect x="68" y="300" width="28" height="22" rx="3" fill="none" stroke="${C.gold}" stroke-width="3"/>`;
  // neck + scarf
  s += neckEars(shape, { skin, shade, neckW: 26, neckBottom: 175 });
  s += ol('M-66 150 Q0 182 66 150 L74 196 Q0 230 -74 196 Z', '#d1a23d');
  s += `<path d="M-66 172 Q0 204 66 172" stroke="#a87b22" stroke-width="3" fill="none"/>`;
  s += ol('M24 200 L54 196 L66 296 L46 304 L40 292 L34 300 Z', '#c4952f', 2.5);
  // face
  s += faceFill(shape, { skin, shade, blush: 0.2 });
  const r = rng(8);
  for (let i = 0; i < 16; i++) { const sx = i % 2 ? 1 : -1; s += `<circle cx="${f2(sx * (30 + r() * 30))}" cy="${f2(38 + r() * 18)}" r="${f2(1.6 + r() * 1.2)}" fill="#b8693a" opacity="0.75"/>`; }
  s += eye(-31, 14, -1, { iris: '#4f8f5e', shape: 'round', look: [3, 1] }) + eye(31, 14, 1, { iris: '#4f8f5e', shape: 'round', look: [3, 1] });
  s += brow(-34, -14, -1, { color: hairS, angle: 10, len: 34, arch: 10 }) + brow(34, -18, 1, { color: hairS, angle: -12, len: 34, arch: 12 });
  s += nose({ x: 3, y: 48 }) + mouth('grin', { y: 80, x: 4 });
  s += `<path d="M2 77 L7 77 L4.5 82 Z" fill="${INK}"/>`; // chipped front tooth
  // hair tufts under the cap
  s += ol(clump([[-70, -70], [-96, -40], [-104, 0], [-90, -10], [-96, 30], [-78, 6], [-72, 40], [-64, -30]], 0.1), hair);
  s += ol(clump([[70, -70], [98, -40], [104, -6], [90, -14], [92, 24], [76, 0], [66, -30]], 0.1), hair);
  s += ol(clump([[-70, -66], [70, -66], [58, -40], [44, -54], [30, -30], [18, -56], [2, -34], [-12, -58], [-28, -32], [-40, -56], [-56, -36]], 0.08), hair);
  // flat wool cap, shoved down
  s += `<g transform="rotate(-6 0 -100)">
    ${ol('M-100 -64 C-108 -96 -76 -126 -4 -132 C66 -136 108 -112 112 -82 C114 -70 106 -62 98 -60 Z', '#5a5548')}
    <path d="M20 -134 C70 -130 110 -108 108 -70 L98 -60 C102 -92 76 -122 20 -134 Z" fill="#433f35"/>
    <path d="M-90 -80 Q0 -100 100 -78" stroke="#3a372e" stroke-width="2.2" fill="none" stroke-dasharray="5 4"/>
    ${ol('M-88 -70 Q10 -50 108 -66 L116 -54 Q10 -26 -94 -56 Z', '#2f2c24')}
  </g>`;
  // a long scrape healing on one cheekbone
  s += `<path d="M-58 36 l22 -8 M-56 44 l20 -7" stroke="#c0504a" stroke-width="2.2" stroke-linecap="round"/>`;
  // thumbs in straps
  s += fist(-82, 350, { rot: 10, s: 0.9, skin, shade }) + fist(82, 350, { rot: -10, s: 0.9, skin, shade });
  return s;
}
export function pellBg(w, h) {
  const r = rng(31);
  let roofs = '';
  let x = -20;
  while (x < w + 20) {
    const bw = 40 + r() * 60, bh = 60 + r() * 120;
    roofs += `<path d="M${f2(x)} ${h} V${f2(h - bh)} L${f2(x + bw / 2)} ${f2(h - bh - 24 - r() * 20)} L${f2(x + bw)} ${f2(h - bh)} V${h} Z" fill="#0d2420" opacity="0.85"/>`;
    if (r() < 0.6) roofs += `<rect x="${f2(x + bw * 0.4)}" y="${f2(h - bh + 20)}" width="9" height="12" fill="${C.goldHi}" opacity="0.6"/>`;
    x += bw - 6;
  }
  let crates = '';
  for (let i = 0; i < 26; i++) { const cx = r() * w, cy = r() * h * 0.6, sz = 18 + r() * 40; crates += `<rect x="${f2(cx)}" y="${f2(cy)}" width="${f2(sz)}" height="${f2(sz)}" fill="none" stroke="${C.jadeHi}" stroke-opacity="${f2(0.06 + r() * 0.1)}" stroke-width="2" transform="rotate(${f2(r() * 20 - 10)} ${f2(cx)} ${f2(cy)})"/>`; }
  return `<rect width="${w}" height="${h}" fill="url(#bgPell)"/>${crates}${roofs}${sparkles(40, [0, 0, w, h * 0.7], { seed: 12, color: C.goldHi, rmax: 2 })}`;
}

// ------------------------------------------------------------------ ODRAN
export function odranPortrait({ sword = 'upright' } = {}) {
  const shape = { cheek: 80, jaw: 74, jawY: 70, chin: 122, chinW: 38 };
  const skin = '#e0ae88', shade = '#b98260';
  const hair = '#3a3836', gray = '#8d8a85';
  let s = '';
  // cloak behind
  s += ol('M-250 460 C-250 300 -230 220 -150 190 L150 190 C230 220 250 300 250 460 Z', '#4a3526');
  // torso: gambeson
  s += ol(torsoPath(200, { bottom: 460, shoulderY: 205, slope: 36 }), '#6e2a22');
  for (let x = -160; x <= 160; x += 32) s += `<path d="M${x} 240 L${x * 1.08} 460" stroke="#4c1c16" stroke-width="2.2" stroke-dasharray="7 5"/>`;
  s += `<path d="M70 196 L140 206 C190 226 202 320 200 460 L110 460 Z" fill="#4c1c16" opacity="0.65"/>`;
  // cloak over viewer's right shoulder
  s += ol('M70 186 C150 180 214 210 236 300 L250 460 L150 460 C150 360 130 260 70 186 Z', '#5a4030');
  s += `<path d="M120 220 C160 280 170 360 180 460 M150 210 C190 270 200 380 212 460" stroke="#3a2a1e" stroke-width="3" fill="none"/>`;
  // steel pauldron (viewer's left): stacked lames over the shoulder
  for (let k = 3; k >= 0; k--) {
    const dy = k * 26, sx = k * 6;
    s += ol(`M${-262 + sx} ${282 + dy} C${-262 + sx} ${214 + dy} ${-206} ${176 + dy} ${-132 - sx} ${182 + dy} C${-104 - sx} ${184 + dy} ${-92} ${198 + dy} ${-96} ${214 + dy} C${-150 - sx} ${208 + dy} ${-214 + sx} ${236 + dy} ${-262 + sx} ${282 + dy} Z`, k % 2 ? '#8a96a3' : '#a3afbb');
    s += `<path d="M${-246 + sx} ${256 + dy} C${-226 + sx} ${214 + dy} ${-180} ${196 + dy} ${-122 - sx} ${198 + dy}" stroke="#e8eef4" stroke-width="2.5" fill="none" opacity="0.75"/>`;
  }
  s += `<circle cx="-130" cy="196" r="6" fill="${C.bronze}" stroke="${INK}" stroke-width="2"/><circle cx="-226" cy="262" r="6" fill="${C.bronze}" stroke="${INK}" stroke-width="2"/>`;
  // neck & face
  s += neckEars(shape, { skin, shade, neckW: 40, neckBottom: 190 });
  s += faceFill(shape, { skin, shade });
  // short beard going grey
  s += ol('M-74 54 C-70 96 -40 126 0 130 C40 126 70 96 74 54 C60 76 40 92 22 96 Q0 88 -22 96 C-40 92 -60 76 -74 54 Z', '#3e3a36', 2.6);
  s += ol('M-30 76 Q0 64 30 76 Q16 84 0 82 Q-16 84 -30 76 Z', '#3e3a36', 2.2);
  s += `<path d="M-56 80 q8 16 4 30 M-30 100 q6 12 2 22 M44 84 q-6 14 -2 26 M14 104 q4 10 0 20" stroke="#9a948c" stroke-width="2.2" fill="none"/>`;
  // eyes, scar, brows
  s += eye(-34, 16, -1, { iris: '#5d7486', shape: 'heavy', lid: 0.38 }) + eye(34, 16, 1, { iris: '#5d7486', shape: 'heavy', lid: 0.38 });
  s += `<path d="M-30 32 Q-36 40 -48 38 M30 32 Q36 40 48 38" stroke="${shade}" stroke-width="2.4" fill="none"/>`;
  s += brow(-36, -12, -1, { color: '#2a2826', angle: 8, len: 46, arch: 3, thick: 9 }) + brow(36, -12, 1, { color: '#2a2826', angle: 8, len: 46, arch: 3, thick: 9 });
  s += `<path d="M22 -36 L34 -6 M40 32 L56 70" stroke="#f4cdbd" stroke-width="5" stroke-linecap="round"/><path d="M26 -26 l8 -3 M44 44 l8 -3 M50 58 l8 -3" stroke="#c98a78" stroke-width="2"/>`;
  s += nose({ x: 4, y: 52 }) + `<path d="M-14 90 L14 90" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  // hair: short crop with grey temples
  s += ol(clump([[-82, -46], [-88, -96], [-60, -134], [0, -148], [60, -134], [88, -96], [82, -46], [74, -60], [70, -78], [40, -86], [10, -80], [0, -70], [-10, -80], [-40, -86], [-70, -78], [-74, -60]], 0.06), hair);
  s += `<path d="M-82 -46 L-88 -96 L-74 -70 Z M82 -46 L88 -96 L74 -70 Z" fill="${gray}"/><path d="M-40 -120 Q0 -134 40 -120" stroke="${gray}" stroke-width="3" fill="none" opacity="0.7"/>`;
  if (sword === 'broken-lap') {
    // Day 1: half a sword across his knees, snapped a hand-span above the guard
    s += `<g transform="translate(0 360) rotate(-4)">`;
    s += ol('M-60 -20 L60 -20 L74 -26 L82 -14 L92 -22 L98 -8 L88 -2 L94 10 L60 20 L-60 20 Z', '#b8c2cc');
    s += `<path d="M-60 0 L80 0" stroke="#7d8996" stroke-width="5"/><path d="M-60 -12 L70 -12" stroke="#eef3f7" stroke-width="2.5" opacity="0.8"/>`;
    s += ol('M-74 -64 Q-66 -72 -58 -64 L-58 64 Q-66 72 -74 64 Z', C.bronze);
    s += rect(-176, -14, 104, 28, '#3a2416', 3) + `<path d="M-160 -14 L-152 14 M-140 -14 L-132 14 M-120 -14 L-112 14 M-100 -14 L-92 14" stroke="#5a3a24" stroke-width="3"/>`;
    s += `<circle cx="-186" cy="0" r="14" fill="${C.bronze}" stroke="${INK}" stroke-width="3"/>`;
    s += `</g>`;
    s += fist(-120, 330, { s: 1.1, rot: 90, skin, shade }) + fist(40, 336, { s: 1.1, rot: -80, skin, shade });
    return s;
  }
  // HEARTHWARD (seamed), held upright
  s += ol('M132 250 L132 -340 L152 -372 L172 -340 L172 250 Z', '#b8c2cc');
  s += `<path d="M152 -360 L152 250" stroke="#7d8996" stroke-width="5"/><path d="M164 -340 L164 250" stroke="#eef3f7" stroke-width="2.5" opacity="0.8"/>`;
  s += `<path d="M132 170 L142 162 L150 174 L160 160 L172 168" stroke="${C.urushi}" stroke-width="8" fill="none"/><path d="M132 170 L142 162 L150 174 L160 160 L172 168" stroke="${C.goldHi}" stroke-width="4" fill="none"/>`;
  s += `<circle cx="152" cy="168" r="18" fill="${C.goldHi}" opacity="0.35" filter="url(#glow)"/>`;
  s += ol('M84 250 L220 250 Q228 258 220 266 L84 266 Q76 258 84 250 Z', C.bronze);
  s += rect(140, 266, 24, 120, '#3a2416', 3) + `<path d="M140 284 L164 292 M140 304 L164 312 M140 324 L164 332 M140 344 L164 352" stroke="#5a3a24" stroke-width="3"/>`;
  s += fist(152, 296, { s: 1.15, glove: '#7c8794' }) + fist(152, 352, { s: 1.15, glove: '#6b7682' });
  return s;
}
export function odranBg(w, h) {
  const shield = `M${w / 2} 30 L${w - 60} 90 L${w - 80} ${h * 0.62} L${w / 2} ${h - 30} L80 ${h * 0.62} L60 90 Z`;
  return `<rect width="${w}" height="${h}" fill="url(#bgOdran)"/>
    <path d="${shield}" fill="none" stroke="${C.vermilionHi}" stroke-opacity="0.16" stroke-width="18"/>
    <path d="${shield}" fill="${C.vermilion}" opacity="0.05"/>
    ${sparkles(80, [0, 0, w, h], { seed: 41, color: '#ff9a4a', rmax: 2.4, opacity: 0.8 })}`;
}

// ------------------------------------------------------------------ ISEUL
export function iseulPortrait() {
  const shape = { cheek: 72, jaw: 56, jawY: 60, chin: 116, chinW: 18 };
  const skin = '#f3d6c0', shade = '#d0a68e';
  const hair = '#121218', hairHi = '#3a3f55';
  let s = '';
  // back hair
  s += ol('M-96 -90 C-140 40 -150 260 -170 460 L170 460 C150 260 140 40 96 -90 Z', hair);
  // coat
  s += ol(torsoPath(140, { bottom: 460, shoulderY: 200 }), '#24262d');
  s += `<path d="M40 190 L100 200 C134 214 142 300 140 460 L64 460 Z" fill="#17181d" opacity="0.8"/>`;
  s += `<path d="M0 230 V460" stroke="#111" stroke-width="3"/>`;
  for (const y of [270, 320, 370, 420]) s += `<circle cx="-36" cy="${y}" r="7" fill="${C.goldDeep}" stroke="${INK}" stroke-width="2"/><circle cx="36" cy="${y}" r="7" fill="${C.goldDeep}" stroke="${INK}" stroke-width="2"/>`;
  // high collar flaps with teal lining
  s += ol('M-40 172 L-110 196 L-112 70 L-76 54 L-58 120 Z', '#2c2f38');
  s += ol('M40 172 L110 196 L112 70 L76 54 L58 120 Z', '#1d1f26');
  s += `<path d="M-76 56 L-58 120 L-40 172 L-50 176 L-68 122 L-84 62 Z" fill="#1f6f73"/><path d="M76 56 L58 120 L40 172 L50 176 L68 122 L84 62 Z" fill="#185a5e"/>`;
  // neck + face
  s += neckEars(shape, { skin, shade, neckW: 26, neckBottom: 180 });
  s += faceFill(shape, { skin, shade, light: 'right' });
  // lantern underlight on face (viewer's left)
  const lid = nid('ll');
  s += `<clipPath id="${lid}"><path d="${facePath(shape)}"/></clipPath><g clip-path="url(#${lid})"><ellipse cx="-90" cy="110" rx="90" ry="80" fill="#ffd77a" opacity="0.28"/></g>`;
  s += eye(-32, 16, -1, { iris: '#3a2626', shape: 'narrow', look: [4, 0] }) + eye(32, 16, 1, { iris: '#3a2626', shape: 'narrow', look: [4, 0] });
  s += brow(-34, -8, -1, { color: hair, angle: 8, len: 38, arch: 2, thick: 4 }) + brow(34, -8, 1, { color: hair, angle: 8, len: 38, arch: 2, thick: 4 });
  s += `<circle cx="48" cy="40" r="2.2" fill="#3a2626"/>`;
  s += nose({ x: 2, y: 50 }) + mouth('neutral', { y: 86 });
  // side locks (hime cut) + blunt bangs
  s += ol('M-84 -70 L-70 -60 L-74 120 L-84 300 L-104 300 L-100 120 Z', hair);
  s += ol('M84 -70 L70 -60 L74 120 L84 300 L104 300 L100 120 Z', hair);
  s += ol('M-88 -40 C-96 -110 -60 -150 0 -152 C60 -150 96 -110 88 -40 L80 -38 L70 -32 L58 -38 L44 -32 L30 -38 L16 -32 L2 -38 L-12 -32 L-26 -38 L-40 -32 L-54 -38 L-68 -32 L-80 -38 Z', hair);
  s += shine(0, -30, 112, { color: hairHi, opacity: 0.9, spread: 0.5 });
  // lantern (12 panes, one dark) held in viewer's-left hand
  s += `<circle cx="-170" cy="300" r="140" fill="#ffd77a" opacity="0.22" filter="url(#glowSoft)"/>`;
  s += `<path d="M-170 196 L-170 226" stroke="${INK}" stroke-width="4"/><path d="M-196 214 Q-170 186 -144 214" stroke="${C.goldDeep}" stroke-width="5" fill="none"/>`;
  s += ol('M-212 226 L-128 226 L-140 210 L-200 210 Z', C.goldDeep);
  s += rect(-218, 226, 96, 116, '#2a2116', 6);
  const panes = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) panes.push([r, c]);
  panes.forEach(([r, c], i) => {
    const dark = i === 4;
    s += `<rect x="${-212 + c * 30}" y="${232 + r * 54}" width="26" height="50" rx="2" fill="${dark ? '#14141c' : 'url(#paneGlow)'}" stroke="${C.goldDeep}" stroke-width="2"/>`;
  });
  s += ol('M-218 342 L-122 342 L-132 360 L-208 360 Z', C.goldDeep);
  s += fist(-170, 196, { s: 0.9, rot: 90, skin, shade });
  return s;
}
export function iseulBg(w, h) {
  let bars = '';
  const r = rng(77);
  for (let i = 0; i < 12; i++) { const x = (i + 0.5) * (w / 12); bars += `<rect x="${f2(x - 14)}" y="0" width="28" height="${h}" fill="${i === 7 ? '#000' : '#9fb4ff'}" opacity="${i === 7 ? 0.35 : f2(0.03 + r() * 0.05)}"/>`; }
  return `<rect width="${w}" height="${h}" fill="url(#bgIseul)"/>${bars}${sparkles(60, [0, 0, w, h], { seed: 19, color: '#cfe0ff', rmax: 1.6 })}`;
}

// ------------------------------------------------------------------ CASSIAN
export function cassianPortrait({ rapier = true, bruised = false } = {}) {
  const shape = { cheek: 72, jaw: 54, jawY: 62, chin: 122, chinW: 14 };
  const skin = '#f6dcc6', shade = '#d8b098';
  const hair = '#e3c27a', hairS = '#b48a3e', hairHi = '#fff1c4';
  let s = '';
  // coat
  s += ol(torsoPath(140, { bottom: 460, shoulderY: 196, slope: 46 }), '#1c2238');
  s += `<path d="M40 186 L96 196 C132 210 142 300 140 460 L60 460 Z" fill="#121729" opacity="0.85"/>`;
  s += `<path d="M-40 190 L-10 330 L-30 460 M40 190 L10 330 L30 460" stroke="${C.gold}" stroke-width="3" fill="none"/>`;
  s += ol('M-140 206 L-96 192 L-84 214 L-130 230 Z', C.gold, 2) + ol('M140 206 L96 192 L84 214 L130 230 Z', C.goldDeep, 2);
  // high white collar + cravat
  s += ol('M-40 176 L-74 186 L-66 84 L-46 74 L-30 140 Z', '#f4f1ea') + ol('M40 176 L74 186 L66 84 L46 74 L30 140 Z', '#ddd8cc');
  s += ol('M-30 178 L30 178 L18 236 L0 250 L-18 236 Z', '#f4f1ea', 2.5);
  s += `<path d="M-14 200 l14 -10 l14 10 l-14 10 z" fill="${C.gold}" stroke="${INK}" stroke-width="2"/><circle cx="0" cy="200" r="4" fill="${C.vermilion}"/>`;
  // neck + face
  s += neckEars(shape, { skin, shade, neckW: 24, neckBottom: 172 });
  s += faceFill(shape, { skin, shade });
  s += eye(-32, 16, -1, { iris: '#4f86c6', shape: 'half', lid: 0.32, look: [-2, 1] }) + eye(32, 16, 1, { iris: '#4f86c6', shape: 'half', lid: 0.32, look: [-2, 1] });
  s += brow(-34, -12, -1, { color: hairS, angle: -6, len: 40, arch: 9, thick: 4 }) + brow(34, -16, 1, { color: hairS, angle: -10, len: 40, arch: 11, thick: 4 });
  s += nose({ x: 3, y: 50 }) + mouth('smirk', { y: 86 });
  // monocle (appraiser's lens) on viewer's left eye + chain
  s += `<circle cx="32" cy="16" r="25" fill="#cfe6ff" fill-opacity="0.22" stroke="${C.goldDeep}" stroke-width="7"/><circle cx="32" cy="16" r="25" fill="none" stroke="${C.goldHi}" stroke-width="3"/>
    <path d="M20 2 L42 -6" stroke="#fff" stroke-width="3" opacity="0.8"/>
    <path d="M52 34 C70 90 96 130 74 186" stroke="${C.gold}" stroke-width="2.4" fill="none" stroke-dasharray="4 3"/>`;
  // swept-back hair + forelock
  s += ol(clump([[-86, -30], [-96, -90], [-70, -146], [-10, -168], [56, -156], [94, -110], [96, -40], [84, -60], [78, -90], [50, -110], [10, -112], [-30, -108], [-66, -92], [-78, -60]], 0.09), hair);
  s += `<path d="M-60 -130 Q-20 -110 30 -116 M-40 -150 Q10 -130 70 -130 M-74 -100 Q-30 -92 20 -98" stroke="${hairS}" stroke-width="3" fill="none"/>`;
  s += ol(clump([[-18, -118], [10, -122], [34, -96], [40, -50], [30, -36], [26, -66], [6, -96]], 0.12), hair);
  s += shine(0, -36, 118, { color: hairHi, opacity: 0.7, spread: 0.55 });
  if (bruised) s += `<path d="M30 52 l14 -6 M34 60 l12 -5" stroke="#b5463a" stroke-width="2.4" stroke-linecap="round"/><path d="M-60 -30 q-6 10 2 18" stroke="#b5463a" stroke-width="2" fill="none"/>`;
  if (!rapier) return s;
  // rapier salute (viewer's right): blade etched with a scale of marks
  s += ol('M124 270 L124 -390 L130 -404 L136 -390 L136 270 Z', '#d7dde4', 2.5);
  for (let y = -370; y < 240; y += 22) s += `<path d="M126 ${y} h${y % 44 === 0 ? 8 : 5}" stroke="#7d8996" stroke-width="1.6"/>`;
  s += `<path d="M130 -396 V268" stroke="#fff" stroke-width="1.2" opacity="0.8"/>`;
  s += ol('M90 296 Q130 238 170 296 Z', C.gold) + `<path d="M100 290 Q130 250 160 290" stroke="${C.goldHi}" stroke-width="3" fill="none"/>`;
  s += ol('M76 300 Q130 286 184 300 L184 308 Q130 296 76 308 Z', C.goldDeep, 2.5);
  s += fist(130, 340, { s: 1, glove: '#f4f1ea' });
  return s;
}
export function cassianBg(w, h) {
  let lat = '';
  for (let x = -h; x < w + h; x += 46) lat += `<path d="M${x} 0 L${x + h} ${h} M${x} ${h} L${x + h} 0" stroke="#c9c2ff" stroke-opacity="0.07" stroke-width="2"/>`;
  return `<rect width="${w}" height="${h}" fill="url(#bgCassian)"/>${lat}
    <circle cx="${w * 0.25}" cy="${h * 0.3}" r="${w * 0.3}" fill="#ffffff" opacity="0.05"/>
    ${sparkles(50, [0, 0, w, h], { seed: 23, color: C.goldHi, rmax: 2.2 })}`;
}

// ------------------------------------------------------------------ HESPER
export function hesperPortrait() {
  const shape = { cheek: 76, jaw: 64, jawY: 60, chin: 112, chinW: 26 };
  const skin = '#efcfb6', shade = '#cfa58c';
  const hair = '#d2cdc4', hairS = '#a7a198';
  let s = '';
  // bun + pencil (behind)
  s += `<g transform="rotate(18 0 -150)">${ol('M-6 -230 L10 -230 L10 -80 L-6 -80 Z', '#e2b23a', 2.5)}<path d="M-6 -230 L2 -250 L10 -230 Z" fill="#f3d6a8" stroke="${INK}" stroke-width="2"/></g>`;
  s += ol(clump([[-56, -150], [-40, -196], [0, -212], [44, -196], [60, -150], [30, -126], [-30, -126]], 0.14), hair);
  s += `<path d="M-30 -180 Q0 -160 30 -186 M-40 -150 Q0 -136 46 -160" stroke="${hairS}" stroke-width="3" fill="none"/>`;
  // shawl + blouse
  s += ol(torsoPath(150, { bottom: 460 }), '#efe6d6');
  s += ol('M-160 460 C-170 330 -150 230 -96 196 Q-40 240 -24 300 L-60 460 Z', '#5b2f4a');
  s += ol('M160 460 C170 330 150 230 96 196 Q40 240 24 300 L60 460 Z', '#46233a');
  for (let i = 0; i < 9; i++) s += `<path d="M${-60 - i * 11} 460 l-3 -18 M${60 + i * 11} 460 l3 -18" stroke="#3a1a2e" stroke-width="2.5"/>`;
  s += `<circle cx="0" cy="214" r="15" fill="${C.jade}" stroke="${C.goldDeep}" stroke-width="5"/><circle cx="-4" cy="210" r="4" fill="#fff" opacity="0.6"/>`;
  // neck + face
  s += neckEars(shape, { skin, shade, neckW: 28, neckBottom: 196 });
  s += faceFill(shape, { skin, shade });
  s += eye(-33, 16, -1, { iris: '#6b5a3a', shape: 'soft', lid: 0.42 }) + eye(33, 16, 1, { iris: '#6b5a3a', shape: 'soft', lid: 0.2 });
  s += `<path d="M-58 8 l-10 -4 M-58 16 l-11 2 M58 8 l10 -4 M58 16 l11 2 M-26 70 Q-34 80 -28 92 M26 70 Q34 80 28 92" stroke="${shade}" stroke-width="2.2" fill="none"/>`;
  s += brow(-36, -14, -1, { color: hairS, angle: 4, len: 38, arch: 7 }) + brow(36, -18, 1, { color: hairS, angle: -10, len: 38, arch: 10 });
  s += nose({ x: 4, y: 50 }) + mouth('smirk', { y: 86 });
  // spectacles: viewer's-right lens cracked and mended with gold (seed S12)
  s += `<circle cx="-33" cy="16" r="23" fill="#e9f4ff" fill-opacity="0.15" stroke="${C.goldDeep}" stroke-width="3.5"/>
    <circle cx="33" cy="16" r="23" fill="#e9f4ff" fill-opacity="0.15" stroke="${C.goldDeep}" stroke-width="3.5"/>
    <path d="M-10 12 Q0 4 10 12 M-56 12 L-74 6 M56 12 L74 6" stroke="${C.goldDeep}" stroke-width="3" fill="none"/>
    <path d="M14 2 L26 14 L22 24 L36 34 L48 32" stroke="${C.goldHi}" stroke-width="2.6" fill="none"/><path d="M26 14 L40 8" stroke="${C.goldHi}" stroke-width="1.8"/>`;
  // front hair swept back, wisps
  s += ol(clump([[-82, -30], [-90, -96], [-50, -140], [10, -146], [66, -126], [90, -76], [84, -24], [74, -56], [50, -90], [10, -100], [-30, -96], [-66, -72]], 0.08), hair);
  s += `<path d="M-70 -60 Q-96 0 -84 40 M76 -50 Q96 0 86 30" stroke="${hair}" stroke-width="3" fill="none"/><path d="M-40 -116 Q0 -104 40 -116" stroke="${hairS}" stroke-width="3" fill="none"/>`;
  // pipe + smoke
  s += `<path d="M14 90 L150 128" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M14 90 L150 128" stroke="#3a2416" stroke-width="5" stroke-linecap="round"/>
    <path d="M136 118 L170 126 L166 106 L138 104 Z" fill="${C.goldDeep}" stroke="${INK}" stroke-width="2.5"/><path d="M14 90 L30 95" stroke="${C.goldDeep}" stroke-width="6" stroke-linecap="round"/>`;
  s += `<g fill="none" stroke="#efe6d6" stroke-linecap="round" opacity="0.55">
    <path d="M154 100 C140 60 190 40 170 0 C150 -40 200 -70 186 -120" stroke-width="7"/>
    <path d="M160 96 C176 60 150 30 176 -10 C196 -40 170 -80 196 -150" stroke-width="3"/></g>`;
  return s;
}
export function hesperBg(w, h) {
  return `<rect width="${w}" height="${h}" fill="url(#bgHesper)"/>
    <rect width="${w}" height="${h}" fill="url(#asanoha)" opacity="0.12"/>
    <g fill="none" stroke="#f3e3b0" opacity="0.08" stroke-width="30" stroke-linecap="round"><path d="M-40 ${h * 0.7} C${w * 0.3} ${h * 0.5} ${w * 0.5} ${h * 0.9} ${w + 40} ${h * 0.6}"/><path d="M-40 ${h * 0.3} C${w * 0.3} ${h * 0.1} ${w * 0.6} ${h * 0.4} ${w + 40} ${h * 0.2}"/></g>
    ${sparkles(40, [0, 0, w, h], { seed: 63, rmax: 2 })}`;
}

export const PANE_DEFS = `<linearGradient id="paneGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset="1" stop-color="#f0b84a"/></linearGradient>`;
