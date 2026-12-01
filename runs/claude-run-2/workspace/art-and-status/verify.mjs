#!/usr/bin/env node
// Pillar 4a verifier: parses every generated SVG, re-measures every <text> against
// its declared safe box with real DejaVu metrics, checks glyph coverage, resolves
// internal references, checks the required artifact set, rasterizes with
// rsvg-convert (if installed) and rejects blank renders. Exit code != 0 on failure.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseXML, walk, textOf } from './lib/xml.mjs';
import { textBBox, missingGlyphs, fontKeyFromFamily } from './lib/text.mjs';
import { decodePNG, rasterStats } from './lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const PNG = path.join(OUT, 'png');
const args = new Set(process.argv.slice(2));
const TOL = 0.75; // px tolerance

const failures = [];
const warn = [];
const fail = (f, m) => failures.push(`${f}: ${m}`);

const manifestPath = path.join(OUT, 'manifest.json');
if (!fs.existsSync(manifestPath)) { console.error('out/manifest.json missing — run generate.mjs first'); process.exit(2); }
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

let textCount = 0;
const rows = [];
for (const a of manifest.artifacts) {
  const file = path.join(OUT, a.file);
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) { fail(a.file, 'missing or empty'); continue; }
  if (!a.file.endsWith('.svg')) continue;
  const src = fs.readFileSync(file, 'utf8');
  let doc;
  try { doc = parseXML(src); } catch (e) { fail(a.file, e.message); continue; }
  const svg = doc.children.find((c) => c.name);
  if (!svg || svg.name !== 'svg') { fail(a.file, 'root is not <svg>'); continue; }
  for (const k of ['width', 'height', 'viewBox']) if (!svg.attrs[k]) fail(a.file, `root missing ${k}`);
  const ids = new Set();
  const refs = [];
  let panels = 0, texts = 0, worst = 0;
  for (const el of walk(doc)) {
    if (el.attrs.id) { if (ids.has(el.attrs.id)) fail(a.file, `duplicate id ${el.attrs.id}`); ids.add(el.attrs.id); }
    for (const v of Object.values(el.attrs)) for (const m of v.matchAll(/url\(#([^)]+)\)/g)) refs.push(m[1]);
    const href = el.attrs.href || el.attrs['xlink:href'];
    if (href && href.startsWith('#')) refs.push(href.slice(1));
    if (el.attrs['data-panel'] !== undefined) panels++;
    if (el.name === 'text') {
      texts++;
      const str = textOf(el);
      const fitAttr = el.attrs['data-fit'];
      if (!fitAttr) { fail(a.file, `<text> without data-fit: "${str.slice(0, 40)}"`); continue; }
      const [bx, by, bw, bh] = fitAttr.split(/\s+/).map(Number);
      const font = fontKeyFromFamily(el.attrs['font-family']);
      const weight = el.attrs['font-weight'] === 'bold' ? 'bold' : 'normal';
      const size = parseFloat(el.attrs['font-size']);
      const ls = parseFloat(el.attrs['letter-spacing'] || '0');
      const bb = textBBox(str, { x: parseFloat(el.attrs.x), y: parseFloat(el.attrs.y), anchor: el.attrs['text-anchor'] || 'start', font, weight, size, ls });
      const over = Math.max(bx - bb.left, bb.right - (bx + bw), by - bb.top, bb.bottom - (by + bh));
      worst = Math.max(worst, over);
      if (over > TOL) fail(a.file, `text overflows safe box by ${over.toFixed(1)}px: "${str.slice(0, 50)}"`);
      const miss = missingGlyphs(str, font, weight);
      if (miss.length) fail(a.file, `glyphs missing from ${font}:${weight}: ${JSON.stringify(miss.join(''))} in "${str.slice(0, 40)}"`);
    }
  }
  for (const r of refs) if (!ids.has(r)) fail(a.file, `unresolved reference #${r}`);
  textCount += texts;
  if (a.minPanels && panels < a.minPanels) fail(a.file, `expected >= ${a.minPanels} panels, found ${panels}`);
  rows.push({ file: a.file, kind: a.kind, texts, panels, worst: worst.toFixed(1) });
}

// Required set
const need = { cover: 1, 'character-card': 5, 'status-window': 2, 'delta-window': 1, 'assessor-bid': 1, 'skill-card': 5, 'item-card': 2, map: 1, manhwa: 1, plate: 2, gallery: 1 };
for (const [k, n] of Object.entries(need)) {
  const have = manifest.artifacts.filter((a) => a.kind === k).length;
  if (have < n) fail('manifest', `need ${n} × ${k}, have ${have}`);
}

// Raster pass
const hasRsvg = spawnSync('rsvg-convert', ['--version']).status === 0;
if (!args.has('--no-raster') && hasRsvg) {
  fs.mkdirSync(PNG, { recursive: true });
  for (const a of manifest.artifacts.filter((x) => x.file.endsWith('.svg'))) {
    const src = path.join(OUT, a.file);
    const dst = path.join(PNG, path.basename(a.file).replace(/\.svg$/, '.png'));
    const r = spawnSync('rsvg-convert', ['-o', dst, src], { encoding: 'utf8' });
    if (r.status !== 0) { fail(a.file, 'rsvg-convert failed: ' + (r.stderr || '').trim()); continue; }
    try {
      const st = rasterStats(decodePNG(fs.readFileSync(dst)));
      const row = rows.find((x) => x.file === a.file);
      if (row) row.raster = `std ${st.std.toFixed(0)} · ${st.colors} cols`;
      if (st.std < 8 || st.colors < 12) fail(a.file, `raster looks blank (std ${st.std.toFixed(1)}, colours ${st.colors})`);
    } catch (e) { fail(a.file, 'png decode: ' + e.message); }
  }
} else if (!hasRsvg) warn.push('rsvg-convert not found: raster pass skipped');

// Gallery links must resolve
const gal = manifest.artifacts.find((a) => a.kind === 'gallery');
if (gal) {
  const html = fs.readFileSync(path.join(OUT, gal.file), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) if (!fs.existsSync(path.join(OUT, m[1]))) fail(gal.file, `broken link ${m[1]}`);
}

console.log('Pillar 4a — art & status verification');
console.log('─'.repeat(92));
for (const r of rows) console.log(`${r.kind.padEnd(15)} ${r.file.padEnd(42)} texts ${String(r.texts).padStart(3)}  worst-fit ${r.worst.padStart(5)}px  ${r.panels ? 'panels ' + r.panels : ''} ${r.raster || ''}`);
console.log('─'.repeat(92));
console.log(`${rows.length} SVGs · ${textCount} text elements measured against safe boxes`);
for (const w of warn) console.log('WARN ' + w);
if (failures.length) {
  console.log(`\nFAILED (${failures.length}):`);
  for (const f of failures) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log('ALL CHECKS PASSED ✓');
