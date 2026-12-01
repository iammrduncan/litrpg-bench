// Measured text-fit helpers. Every <text> we emit carries data-fit="x y w h":
// the safe box it must stay inside. verify.mjs re-measures the *output file*
// with the same font metrics and fails the build on any overflow or missing glyph.
import { loadMetrics } from './fontmetrics.mjs';

export const FONTS = {
  serif: "DejaVu Serif, Georgia, 'Times New Roman', serif",
  sans: 'DejaVu Sans, Verdana, Arial, sans-serif',
  mono: "DejaVu Sans Mono, Menlo, Consolas, monospace",
};

export function fontKeyFromFamily(fam = '') {
  if (/Mono|monospace/i.test(fam)) return 'mono';
  if (/Serif|Georgia|Times|serif/.test(fam) && !/sans-serif/.test(fam)) return 'serif';
  return 'sans';
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ASCENT = 0.76;
const DESCENT = 0.24;
const DESCENDERS = /[gjpqyQ,;()\[\]{}|$@_]/;

export function missingGlyphs(str, font = 'sans', weight = 'normal') {
  const m = loadMetrics().faces[`${font}:${weight === 'bold' ? 'bold' : 'normal'}`];
  const miss = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20) continue;
    if (m.widths[cp] === undefined) miss.push(ch);
  }
  return miss;
}

export function measure(str, { font = 'sans', weight = 'normal', size = 16, ls = 0 } = {}) {
  const m = loadMetrics().faces[`${font}:${weight === 'bold' ? 'bold' : 'normal'}`];
  let u = 0, n = 0;
  for (const ch of str) {
    const w = m.widths[ch.codePointAt(0)];
    u += w === undefined ? m.upem : w; // unknown glyph -> full em (tofu box) so overflow is caught
    n++;
  }
  return (u / m.upem) * size + ls * n;
}

export function textBBox(str, { x, y, anchor = 'start', font, weight, size, ls }) {
  const w = measure(str, { font, weight, size, ls });
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const top = y - ASCENT * size;
  const bottom = y + (DESCENDERS.test(str) ? DESCENT : 0.04) * size;
  return { left, right: left + w, top, bottom, width: w };
}

export function wrap(str, maxW, opts) {
  const paras = String(str).split('\n');
  const lines = [];
  for (const p of paras) {
    const words = p.split(/\s+/).filter(Boolean);
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (!cur || measure(t, opts) <= maxW) cur = t;
      else { lines.push(cur); cur = w; }
    }
    lines.push(cur);
  }
  return lines;
}

// Fit text into box: wraps + shrinks. Throws if impossible at minSize.
export function fit(str, box, o = {}) {
  const { font = 'sans', weight = 'normal', ls = 0, lineHeight = 1.25, maxLines = 99 } = o;
  let size = o.size ?? 16;
  const minSize = o.minSize ?? Math.max(6, size * 0.55);
  const [, , w, h] = box;
  while (size >= minSize - 1e-9) {
    const lines = o.nowrap ? String(str).split('\n') : wrap(str, w, { font, weight, size, ls });
    const widest = Math.max(...lines.map((l) => measure(l, { font, weight, size, ls })));
    const totalH = size * ASCENT + (lines.length - 1) * size * lineHeight + size * DESCENT;
    if (widest <= w && totalH <= h && lines.length <= maxLines) return { size, lines, lineH: size * lineHeight };
    size -= 0.5;
  }
  throw new Error(`text-fit failure: "${String(str).slice(0, 60)}" cannot fit box ${box.join(',')} at min size ${minSize}`);
}

function attrs(o) {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ');
}

// Block of text fitted into box = [x, y, w, h]. align: start|middle|end ; valign: top|middle|bottom
export function textBlock(str, box, o = {}) {
  const { font = 'sans', weight = 'normal', ls = 0, fill = '#fff', align = 'start', valign = 'top', extra = {}, cls } = o;
  const r = fit(str, box, o);
  const [bx, by, bw, bh] = box;
  const blockH = r.size * ASCENT + (r.lines.length - 1) * r.lineH + r.size * DESCENT;
  let y0 = by + r.size * ASCENT;
  if (valign === 'middle') y0 = by + (bh - blockH) / 2 + r.size * ASCENT;
  if (valign === 'bottom') y0 = by + bh - blockH + r.size * ASCENT;
  const x = align === 'middle' ? bx + bw / 2 : align === 'end' ? bx + bw : bx;
  return r.lines
    .map((line, i) => `<text ${attrs({
      x: +x.toFixed(2), y: +(y0 + i * r.lineH).toFixed(2), 'font-family': FONTS[font], 'font-size': r.size,
      'font-weight': weight === 'bold' ? 'bold' : undefined, 'letter-spacing': ls || undefined,
      'text-anchor': align === 'start' ? undefined : align, fill, class: cls,
      'data-fit': box.map((v) => +v.toFixed(2)).join(' '), ...extra,
    })}>${esc(nbspEdges(line))}</text>`)
    .join('\n');
}

// Single line, shrink-to-fit inside a box.
export function textLine(str, box, o = {}) {
  return textBlock(str, box, { ...o, nowrap: true, maxLines: 1 });
}

// Raw positioned text with an explicit safe box (used for SFX / rotated lettering).
// SVG collapses leading/trailing spaces: protect them as NBSP so layout matches measurement.
const nbspEdges = (str) => String(str).replace(/^ +| +$/g, (m) => '\u00a0'.repeat(m.length));

export function textAt(str, x, y, box, o = {}) {
  str = nbspEdges(str);
  const { font = 'sans', weight = 'normal', size = 16, ls = 0, fill = '#fff', anchor = 'start', extra = {} } = o;
  return `<text ${attrs({
    x, y, 'font-family': FONTS[font], 'font-size': size, 'font-weight': weight === 'bold' ? 'bold' : undefined,
    'letter-spacing': ls || undefined, 'text-anchor': anchor === 'start' ? undefined : anchor, fill,
    'data-fit': box.join(' '), ...extra,
  })}>${esc(str)}</text>`;
}

// Inline run of differently-styled segments on one baseline, shrunk uniformly to fit box.
// segs: [{t, fill, font, weight, size, ls}] ; o.align start|middle|end ; o.valign middle|baseline
export function richLine(segs, box, o = {}) {
  const [bx, by, bw, bh] = box;
  let k = 1;
  const widthAt = (k) => segs.reduce((a, s) => a + measure(s.t, { font: s.font || 'sans', weight: s.weight, size: s.size * k, ls: s.ls || 0 }), 0);
  const maxSize = Math.max(...segs.map((s) => s.size));
  while ((widthAt(k) > bw || maxSize * k * (ASCENT + DESCENT) > bh) && k > 0.4) k -= 0.02;
  if (widthAt(k) > bw) throw new Error('richLine cannot fit: ' + segs.map((s) => s.t).join(''));
  const total = widthAt(k);
  let x = o.align === 'middle' ? bx + (bw - total) / 2 : o.align === 'end' ? bx + bw - total : bx;
  const base = by + (bh - maxSize * k * (ASCENT + DESCENT)) / 2 + maxSize * k * ASCENT;
  let out = '';
  for (const s of segs) {
    const size = +(s.size * k).toFixed(2);
    const o = { font: s.font || 'sans', weight: s.weight, size, ls: s.ls || 0 };
    // renderers drop edge whitespace (even NBSP) at run boundaries: advance by measured gaps instead
    const lead = (/^ */.exec(s.t) || [''])[0], trail = (/ *$/.exec(s.t) || [''])[0];
    const core = s.t.trim();
    x += lead ? measure(lead, o) : 0;
    if (core) out += textAt(core, +x.toFixed(2), +base.toFixed(2), box.map((v) => +v.toFixed(2)), { ...o, fill: s.fill || '#fff' });
    x += (core ? measure(core, o) : 0) + (trail ? measure(trail, o) : 0);
  }
  return out;
}
