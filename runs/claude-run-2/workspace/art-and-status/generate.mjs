#!/usr/bin/env node
// Pillar 4a generator — The Kintsugi Ledger, Vol. 1 "Gold in the Cracks".
// Reads canon from story-engine/data/*.json and writes SVG/HTML into art-and-status/out/.
//   node art-and-status/generate.mjs [--only=status,cards,...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCanon } from './lib/canon.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

const MODULES = [
  ['status', './lib/status.mjs', 'allStatus'],
  ['cards', './lib/cards.mjs', 'allCards'],
  ['cover', './lib/cover.mjs', 'allCover'],
  ['map', './lib/map.mjs', 'allMap'],
  ['manhwa', './lib/manhwa.mjs', 'allManhwa'],
  ['plates', './lib/plates.mjs', 'allPlates'],
];

const canon = loadCanon();
const artifacts = [];
for (const [key, mod, fn] of MODULES) {
  if (!fs.existsSync(path.join(HERE, mod))) continue;
  const m = await import(mod);
  const list = m[fn](canon);
  if (only.length && !only.includes(key)) { artifacts.push(...list.map(({ svg, ...rest }) => rest)); continue; }
  for (const a of list) {
    const dst = path.join(OUT, a.file);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, a.svg);
    const { svg, ...rest } = a;
    artifacts.push(rest);
    console.log(`  wrote ${a.file.padEnd(44)} ${(svg.length / 1024).toFixed(1).padStart(7)} KB  ${a.title}`);
  }
}
const { buildGallery } = await import('./lib/gallery.mjs');
const gal = buildGallery(canon, artifacts);
fs.writeFileSync(path.join(OUT, gal.file), gal.html);
artifacts.push({ file: gal.file, kind: 'gallery', title: gal.title });
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ generated_by: 'art-and-status/generate.mjs', canon_source: 'story-engine/data', artifacts }, null, 2));
console.log(`\n${artifacts.length} artifacts → art-and-status/out (manifest.json, index.html)`);
