// Headless smoke test for the Bell Court logic (no DOM, no WebGL).
// Run from the workspace root:  node game/tests/smoke.mjs
import { CANON } from '../js/canon-data.js';
import { createGame, step, castSkill, summary, ARENA, fmtTowerClock } from '../js/logic.js';

const DT = 1 / 60;
let failures = 0;
function assert(cond, msg) {
  if (cond) console.log('  ok   ' + msg);
  else { console.log('  FAIL ' + msg); failures++; }
}

// Shared helper: the next toll ring's arrival time at the player's distance.
function ringArrivalSoon(g) {
  const b = g.boss, hy = g.hy, bt = g.R.enemies.bailiff.attacks.bell_toll;
  const d = Math.hypot(hy.x - b.x, hy.z - b.z);
  for (const ring of g.rings) {
    if (ring.hit.hy) continue;
    const arrive = ring.start + (d / ARENA.tollMaxRadius) * bt.dodge_window;
    if (arrive - g.t < 0.16 && arrive - g.t > -0.05) return true;
  }
  return false;
}

// (a) tactical bot: the canon policy the balance simulator calls "tactical".
function tacticalBot(g, rngDodge) {
  const S = g.R.skills, hy = g.hy, b = g.boss, cap = g.R.liability.cap;
  const input = { move: { x: 0, z: 0 }, aim: { x: b.x, z: b.z }, fire: true, cast: [], file: false, dodge: false };
  const wantLectern = g.wren.present && g.filedAt === null && g.vellum >= 1;
  const home = wantLectern ? { x: ARENA.lectern.x, z: ARENA.lectern.z } : { x: 0, z: 9 };
  const dx = home.x - hy.x, dz = home.z - hy.z;
  if (Math.hypot(dx, dz) > (wantLectern ? 1.2 : 0.8) && !g.channel) input.move = { x: dx, z: dz };
  if (ringArrivalSoon(g) && !g.channel && rngDodge() < 0.8) { input.dodge = true; input.move = { x: b.x - hy.x, z: b.z - hy.z }; } // dash THROUGH the wave
  const ok = k => { const st = g.R.skills[k]; return g.t >= hy.cds[k] && hy.ink >= (st.ink || 0) && g.t >= hy.gcdUntil; };
  const liabOk = k => hy.liab + (S[k].liability || 0) < cap;
  const reserve = g.filedAt === null ? 1 : 0;
  if (wantLectern && Math.hypot(hy.x - ARENA.lectern.x, hy.z - ARENA.lectern.z) < ARENA.lectern.r - 0.3 && !g.channel) {
    if (ok('mutual_clause') && liabOk('mutual_clause') && g.t >= b.cannotStrikeUntil) input.cast.push('mutual_clause');
    else if (g.t < b.cannotStrikeUntil || !ok('mutual_clause')) input.file = true;
    return input;
  }
  if (b.lien && g.vellum > reserve && ok('strike_through') && liabOk('strike_through')) input.cast.push('strike_through');
  else if (g.phase !== 'summons' && g.ren.alive && g.ren.hp < 0.8 * g.ren.maxHp && ok('mutual_clause') && liabOk('mutual_clause') && g.t >= b.cannotStrikeUntil) input.cast.push('mutual_clause');
  else if (g.ren.alive && g.ren.hp < 0.45 * g.ren.maxHp && ok('mutual_clause') && liabOk('mutual_clause') && g.t >= b.cannotStrikeUntil) input.cast.push('mutual_clause');
  else if (g.t >= b.disclosedUntil && ok('read_the_fine_print')) input.cast.push('read_the_fine_print');
  else if (g.ren.stacks >= 6 && ok('footnote') && hy.liab + S.footnote.liability < cap - (g.phase === 'summons' ? 25 : 55)
    && g.t >= b.footnoteUntil && (b.nextToll - g.t) > S.footnote.mutual_effect.duration) input.cast.push('footnote');
  return input;
}

function mashBot(g) {
  // presses everything, never reads, never files, stands still in the middle of the court
  return { move: { x: 0, z: 0 }, aim: { x: g.boss.x, z: g.boss.z }, fire: true,
    cast: ['strike_through', 'mutual_clause', 'footnote', 'read_the_fine_print', 'strike_through'], file: false, dodge: false };
}

function run(bot, seed, maxT = 400) {
  const g = createGame(CANON, seed);
  let s = seed * 7 + 1;
  const rngDodge = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  while (g.state === 'playing' && g.t < maxT) { step(g, DT, bot(g, rngDodge)); g.events.length = 0; }
  return { g, sum: summary(g) };
}

console.log('[a] tactical bot');
const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const tac = seeds.map(sd => run(tacticalBot, sd).sum);
const wins = tac.filter(r => r.outcome === 'win');
console.log('    outcomes:', tac.map(r => `${r.outcome}${r.filedAt ? '@' + r.filedAt : ''}`).join(' '));
const seed1 = tac[0];
assert(seed1.outcome === 'win', `seed 1 tactical run wins (${seed1.line})`);
assert(seed1.filedAt !== null && seed1.filedAt < '72:00:00', `filed before 72:00:00 (filed ${seed1.filedAt})`);
assert(wins.length / tac.length >= 0.6, `tactical win rate across ${tac.length} seeds >= 60% (got ${(100 * wins.length / tac.length).toFixed(0)}%)`);

console.log('[b] mash-only bot');
const mash = seeds.slice(0, 6).map(sd => run(mashBot, sd).sum);
console.log('    outcomes:', mash.map(r => `${r.outcome}(${r.line.slice(0, 28)}…)`).join(' '));
assert(mash.every(r => r.outcome === 'loss'), 'mash-only bot always loses');
assert(mash.some(r => r.defaults > 0), 'mash-only bot Defaults at least once (Clause 29)');

console.log('[b2] brute bot: perfect dodging, Signet Pen only, never reads, never files');
function bruteBot(g, rngDodge) {
  const hy = g.hy, b = g.boss;
  const input = { move: { x: 0 - hy.x, z: 9 - hy.z }, aim: { x: b.x, z: b.z }, fire: true, cast: [], file: false, dodge: false };
  if (ringArrivalSoon(g)) { input.dodge = true; input.move = { x: b.x - hy.x, z: b.z - hy.z }; }
  return input;
}
const brute = seeds.slice(0, 6).map(sd => run(bruteBot, sd).sum);
console.log('    outcomes:', brute.map(r => `${r.outcome}(${r.line.slice(0, 30)}…)`).join(' '));
assert(brute.every(r => r.outcome === 'loss'), 'stat-stacking pen play without reading or filing always loses');

console.log('[c] Default at Liability cap');
{
  const g = createGame(CANON, 3);
  step(g, DT, {});
  g.hy.liab = CANON.rules.liability.cap - CANON.rules.skills.footnote.liability + 0.5;
  const before = g.hy.defaults;
  castSkill(g, 'footnote');
  assert(g.hy.defaults === before + 1, 'casting into the cap triggers Default');
  assert(g.hy.liab === CANON.rules.liability.default.liability_after_default, 'Liability resets to canon value after Default');
  assert(g.hy.stunnedUntil > g.t && g.hy.inkFrozenUntil > g.t, 'Default stuns and garnishes Ink');
  assert(g.boss.footnoteUntil < 0, 'Default voids the Footnote just written');
}

console.log('[d] killing the Bailiff without filing loses (Clause 28)');
{
  const g = createGame(CANON, 4);
  g.boss.hp = 1; step(g, DT, { aim: { x: g.boss.x, z: g.boss.z }, fire: true });
  for (let i = 0; i < 200 && g.state === 'playing'; i++) step(g, DT, { aim: { x: g.boss.x, z: g.boss.z }, fire: true });
  assert(g.outcome === 'loss' && /Clause 28/.test(g.outcomeLine), 'unrescinded kill → "The seventy-second bell rings anyway."');
}

console.log(`\nclock check: fight starts ${fmtTowerClock(createGame(CANON, 1).clockStart)}`);
if (failures) { console.log(`\n${failures} FAILURE(S)`); process.exit(1); }
console.log('\nALL SMOKE TESTS PASSED');
