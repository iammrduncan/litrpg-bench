// Minimal TrueType metrics reader (zero dependencies).
// Reads advance widths straight out of the installed DejaVu fonts (the faces
// rsvg-convert actually renders with) and caches them to lib/metrics.json so
// the generator and verifier still work on machines without those TTFs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const METRICS_PATH = path.join(HERE, 'metrics.json');

const FONT_DIRS = ['/usr/share/fonts/truetype/dejavu', '/usr/share/fonts/dejavu', '/usr/local/share/fonts'];
export const FACES = {
  'sans:normal': 'DejaVuSans.ttf',
  'sans:bold': 'DejaVuSans-Bold.ttf',
  'serif:normal': 'DejaVuSerif.ttf',
  'serif:bold': 'DejaVuSerif-Bold.ttf',
  'mono:normal': 'DejaVuSansMono.ttf',
  'mono:bold': 'DejaVuSansMono-Bold.ttf',
};

// Unicode ranges we care about (Latin, Greek, punctuation, arrows, math,
// geometric shapes, dingbats, CJK punctuation probe).
const RANGES = [[0x20, 0x24f], [0x370, 0x3ff], [0x2000, 0x2bff], [0x3000, 0x303f], [0xfb00, 0xfb06]];

export function parseTTF(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const numTables = dv.getUint16(4);
  const t = {};
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    const tag = String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
    t[tag] = { offset: dv.getUint32(o + 8), length: dv.getUint32(o + 12) };
  }
  const upem = dv.getUint16(t.head.offset + 18);
  const hh = t.hhea.offset;
  const ascender = dv.getInt16(hh + 4);
  const descender = dv.getInt16(hh + 6);
  const nHM = dv.getUint16(hh + 34);
  const numGlyphs = dv.getUint16(t.maxp.offset + 4);
  const adv = new Uint16Array(numGlyphs);
  let last = 0;
  for (let g = 0; g < numGlyphs; g++) {
    if (g < nHM) last = dv.getUint16(t.hmtx.offset + g * 4);
    adv[g] = last;
  }
  // cmap: prefer (3,10) format 12, else (3,1) format 4
  const cm = t.cmap.offset;
  const n = dv.getUint16(cm + 2);
  let sub = null, best = -1;
  for (let i = 0; i < n; i++) {
    const p = dv.getUint16(cm + 4 + i * 8), e = dv.getUint16(cm + 6 + i * 8), off = dv.getUint32(cm + 8 + i * 8);
    const fmt = dv.getUint16(cm + off);
    const score = p === 3 && e === 10 && fmt === 12 ? 4 : p === 0 && fmt === 12 ? 3 : p === 3 && e === 1 && fmt === 4 ? 2 : p === 0 && fmt === 4 ? 1 : -1;
    if (score > best) { best = score; sub = cm + off; }
  }
  const map = new Map();
  const fmt = dv.getUint16(sub);
  if (fmt === 4) {
    const segX2 = dv.getUint16(sub + 6), seg = segX2 / 2;
    const endO = sub + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
    for (let s = 0; s < seg; s++) {
      const end = dv.getUint16(endO + s * 2), start = dv.getUint16(startO + s * 2);
      const delta = dv.getInt16(deltaO + s * 2), ro = dv.getUint16(rangeO + s * 2);
      if (start === 0xffff) continue;
      for (let c = start; c <= end; c++) {
        let g;
        if (ro === 0) g = (c + delta) & 0xffff;
        else {
          g = dv.getUint16(rangeO + s * 2 + ro + (c - start) * 2);
          if (g !== 0) g = (g + delta) & 0xffff;
        }
        if (g !== 0) map.set(c, g);
      }
    }
  } else if (fmt === 12) {
    const ng = dv.getUint32(sub + 12);
    for (let i = 0; i < ng; i++) {
      const o = sub + 16 + i * 12;
      const sc = dv.getUint32(o), ec = dv.getUint32(o + 4), sg = dv.getUint32(o + 8);
      for (let c = sc; c <= ec; c++) map.set(c, sg + (c - sc));
    }
  }
  return { upem, ascender, descender, adv, map };
}

function findFont(file) {
  for (const d of FONT_DIRS) {
    const p = path.join(d, file);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function buildMetrics() {
  const out = { _doc: 'Advance widths (font units) extracted from DejaVu TTFs by lib/fontmetrics.mjs', faces: {} };
  for (const [key, file] of Object.entries(FACES)) {
    const p = findFont(file);
    if (!p) return null;
    const f = parseTTF(fs.readFileSync(p));
    const widths = {};
    for (const [a, b] of RANGES) for (let c = a; c <= b; c++) if (f.map.has(c)) widths[c] = f.adv[f.map.get(c)];
    out.faces[key] = { upem: f.upem, ascender: f.ascender, descender: f.descender, widths };
  }
  return out;
}

let cache = null;
export function loadMetrics() {
  if (cache) return cache;
  const built = buildMetrics();
  if (built) {
    const s = JSON.stringify(built);
    if (!fs.existsSync(METRICS_PATH) || fs.readFileSync(METRICS_PATH, 'utf8') !== s) fs.writeFileSync(METRICS_PATH, s);
    cache = built;
  } else if (fs.existsSync(METRICS_PATH)) {
    cache = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8'));
  } else {
    throw new Error('No DejaVu fonts found and no cached lib/metrics.json');
  }
  return cache;
}
