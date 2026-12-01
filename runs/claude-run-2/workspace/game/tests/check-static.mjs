#!/usr/bin/env node
// Zero-dependency static checks for the Belfry demo:
//  1. every import-map target and every relative/bare import in game/js resolves to a real file
//  2. no network dependency: no http(s) URLs in index.html <script>/<link> tags or JS imports
//  3. canon.js is up to date with story-engine/data (same bytes as a fresh build)
//  4. the game's rule functions reproduce the canon formulas and Book 1 numbers
//  Run: node game/tests/check-static.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, '..');
const data = resolve(game, '..', 'story-engine', 'data');
let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; } else { fails++; console.log('FAIL ' + msg); } };
const eq = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, `${msg}: got ${a}, expected ${b}`);

// ---------- 1 & 2: module graph ----------
const html = readFileSync(join(game, 'index.html'), 'utf8');
const mapMatch = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
ok(!!mapMatch, 'index.html has an import map');
const imap = JSON.parse(mapMatch[1]).imports;
for (const [k, v] of Object.entries(imap)) {
  ok(!/^https?:/.test(v), `import map "${k}" is local (got ${v})`);
  const p = join(game, v);
  ok(existsSync(p), `import map target exists: ${v}`);
}
for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) {
  const u = m[1];
  if (u.startsWith('data:')) continue;
  ok(!/^https?:|^\/\//.test(u), `no remote asset in index.html: ${u}`);
  ok(existsSync(join(game, u)), `index.html asset exists: ${u}`);
}
for (const m of html.matchAll(/url\('([^']+)'\)/g)) ok(existsSync(join(game, m[1])), `CSS url exists: ${m[1]}`);

function resolveSpec(fromFile, spec) {
  if (spec.startsWith('./') || spec.startsWith('../')) return resolve(dirname(fromFile), spec);
  for (const [k, v] of Object.entries(imap)) {
    if (k.endsWith('/') && spec.startsWith(k)) return join(game, v, spec.slice(k.length));
    if (spec === k) return join(game, v);
  }
  return null;
}
const seen = new Set();
function walk(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const src = readFileSync(file, 'utf8');
  const specs = [...src.matchAll(/(?:^|\n)\s*import\s[^'"]*?from\s*['"]([^'"]+)['"]/g), ...src.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g), ...src.matchAll(/from\s*"([^"]+)"/g)].map((m) => m[1]);
  for (const spec of specs) {
    ok(!/^https?:/.test(spec), `no remote import in ${file}: ${spec}`);
    const r = resolveSpec(file, spec);
    ok(r && existsSync(r), `import resolves: ${spec} (from ${file.replace(game + '/', '')})`);
    if (r && existsSync(r) && r.endsWith('.js')) walk(r);
  }
}
walk(join(game, 'js', 'main.js'));
ok(seen.size >= 15, `module graph walked (${seen.size} files)`);
ok(existsSync(join(game, 'vendor', 'three', 'LICENSE')), 'three.js MIT license vendored');
ok(existsSync(join(game, 'vendor', 'fonts', 'OFL.txt')), 'font OFL license vendored');

// ---------- 3: canon freshness ----------
const { renderCanon } = await import(pathToFileURL(join(game, 'tools', 'build-canon.mjs')).href);
ok(renderCanon() === readFileSync(join(game, 'js', 'canon.js'), 'utf8'), 'game/js/canon.js matches story-engine/data (run node game/tools/build-canon.mjs)');

// ---------- 4: rules == canon ----------
const sys = JSON.parse(readFileSync(join(data, 'system.json'), 'utf8'));
const skills = JSON.parse(readFileSync(join(data, 'skills.json'), 'utf8')).skills;
const world = JSON.parse(readFileSync(join(data, 'world.json'), 'utf8'));
const chars = JSON.parse(readFileSync(join(data, 'characters.json'), 'utf8')).characters;
const timeline = JSON.parse(readFileSync(join(data, 'timeline.json'), 'utf8')).events;
const { CANON } = await import(pathToFileURL(join(game, 'js', 'canon.js')).href);
const R = await import(pathToFileURL(join(game, 'js', 'rules.js')).href);

const copper = sys.tiers.find((t) => t.id === 'copper');
const bronze = sys.tiers.find((t) => t.id === 'bronze');
const boon = sys.boons_at_copper.find((b) => b.id === chars.find((c) => c.id === 'tsugu').boon);
eq(CANON.tsugu.strainCap, copper.strain_cap + (boon.effect.strain_cap || 0), 'Copper strain cap = tier base + boon');
eq(CANON.tsugu.vigor, copper.vigor, 'Copper vigor');
eq(CANON.tsugu.power, copper.power, 'Copper power');
eq(CANON.tsugu.guard, copper.guard, 'Copper guard');
const seam = skills.find((s) => s.id === 'gold_seam');
eq(CANON.tsugu.goldSeamCost, seam.gilt + (boon.effect.gold_seam_cost || 0), 'Gold Seam cost');

// damage formula, sampled against the formula string in system.json
const c = sys.combat;
const formula = (p, m, a, h, b) => Math.max(1, p * m - a) * (h ? c.hairline_damage_mult : 1) * (b ? c.broken_damage_mult : 1);
for (const [p, m, a, h, b] of [[9, 1, 6, false, false], [9, 1, 6, true, false], [9, 1, 6, true, true], [9, 3, 6, true, true], [14, 1, 6, false, true], [9, 1, 1, true, false], [2, 1, 6, false, false]]) {
  eq(R.hitDamage({ power: p, mult: m, armor: a, hairline: h, broken: b }), formula(p, m, a, h, b), `hitDamage(${p},${m},${a},${h},${b})`);
}
const tap = skills.find((s) => s.id === 'tap_test');
const yobi = skills.find((s) => s.id === 'yobitsugi');
eq(R.hitFracture({ fracture: tap.fracture, hairline: true }), tap.fracture * c.hairline_fracture_mult, 'hairline fracture');
eq(R.hitFracture({ fracture: tap.fracture, hairline: true, fractureMult: yobi.fracture_mult }), tap.fracture * c.hairline_fracture_mult * yobi.fracture_mult, 'Yobitsugi fracture');
const warden = world.enemies.find((e) => e.id === 'cracked_warden');
const flatBurst = (seam.burst_base + seam.burst_power_mult * copper.power) * (seam.burst_broken_mult ?? 1);
eq(R.seamBurst(copper.power, warden.armor), seam.burst_ignores_armor === false ? flatBurst - warden.armor : flatBurst, 'Gold Seam burst at Copper vs Warden (canon burst flags)');
if (seam.burst_ignores_armor !== false && (seam.burst_broken_mult ?? 1) === 1) eq(R.seamBurst(copper.power, warden.armor), 58, 'Gold Seam burst is the flat 58 printed in the manuscripts');
eq(R.fractureCapAfter(warden.fracture_cap, 2), warden.fracture_cap + 2 * c.fracture_cap_growth_per_break, 'fracture cap growth');
eq(R.fractureCapAfter(warden.fracture_cap, 5, true), warden.fracture_cap, 'p3 pins fracture cap');
ok(R.wardenPhaseFor(0.9).id === 'p1' && R.wardenPhaseFor(0.5).id === 'p2' && R.wardenPhaseFor(0.1).id === 'p3', 'phase thresholds from world.json');
eq(CANON.enemies.cracked_warden.hp, warden.hp, 'Warden HP');
eq(CANON.enemies.cracked_warden.phases[2].timer_seconds, warden.phases[2].timer_seconds, 'Unrung Hour timer');
// strain: Sight builds, rest decays
eq(R.stepStrain({ strain: 10, sightOpen: true, sinceSkill: 5 }, 1), 10 + skills.find((s) => s.id === 'hairline_sight').strain_per_sec, 'Sight strain per second');
eq(R.stepStrain({ strain: 50, sightOpen: false, sinceSkill: 5 }, 1), 50 - c.strain_decay_per_sec, 'strain decay per second');
eq(R.stepStrain({ strain: 50, sightOpen: true }, 1), 50 + skills.find((s) => s.id === 'hairline_sight').strain_per_sec - (c.strain_decay_while_hairline_open ? c.strain_decay_per_sec : 0), 'no decay while Sight open (system.json flag)');
const p3 = warden.phases.find((p) => p.id === 'p3');
ok(CANON.enemies.cracked_warden.phases[2].seal_requires === p3.seal_requires, 'p3 seal requirement mirrored');
const mainSrc = readFileSync(join(game, 'js', 'main.js'), 'utf8');
ok(!p3.seal_requires || mainSrc.includes("seal_requires === 'hairline_sight'"), 'game enforces p3 seal_requires');
for (const id of ['odran_strike', 'cassian_thrust']) if (skills.find((s) => s.id === id)) ok(mainSrc.includes('SK.' + id), `game uses canon ${id}`);

// ledger: Belfry entry gilt is what the timeline says, and the canon path is affordable
const firstBelfry = timeline.findIndex((e) => e.location === 'f5_belfry');
const entryGilt = timeline.slice(0, firstBelfry).reduce((s, e) => s + (e.gilt || 0), 0);
eq(CANON.belfry.startGilt, entryGilt, 'Belfry entry gilt from ledger');
let g = entryGilt, minG = g;
for (const e of timeline.slice(firstBelfry).filter((e) => e.location === 'f5_belfry')) { g += e.gilt || 0; minG = Math.min(minG, g); }
ok(minG >= 0, `canonical Belfry spend never goes negative (min ${minG})`);
eq(CANON.belfry.endValue, timeline.filter((e) => e.location !== undefined).slice(0, timeline.findIndex((e) => e.tier_up === 'bronze') + 1).reduce((s, e) => s + (e.value || 0), 0), 'Value at Bronze from ledger');
ok(CANON.belfry.endValue >= bronze.min_value, 'end value crosses Bronze threshold');
ok(CANON.belfry.yobitsugiVessels.length === yobi.unlock.requires_broken_vessels, 'five vessels consumed by Yobitsugi');

// screenshots exist (produced by smoke.mjs)
const shots = existsSync(join(game, 'screenshots')) ? readdirSync(join(game, 'screenshots')).filter((f) => f.endsWith('.png')) : [];
ok(shots.length >= 4, `verification screenshots present (${shots.length})`);
for (const f of shots) ok(statSync(join(game, 'screenshots', f)).size > 10000, `screenshot non-trivial: ${f}`);

console.log(`${fails ? 'FAILED' : 'OK'}: ${passes} checks passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
