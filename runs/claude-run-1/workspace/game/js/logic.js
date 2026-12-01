// READ BEFORE CLIMBING — The Bell Court. Renderer-independent game logic.
// Every combat number is read from CANON.rules (generated from story-engine/data/system_rules.json).
// No DOM access here: used by the Three.js renderer, the Canvas2D fallback, and tests/smoke.mjs.

// ---------------------------------------------------------------- tiny safe formula evaluator
// Canon formulas are strings like "60 + 10*might + 5*resolve". We parse rather than eval().
export function evalFormula(expr, vars) {
  const toks = expr.match(/\d+\.?\d*|[A-Za-z_]\w*|[()+\-*/]/g) || [];
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];
  function factor() {
    const t = next();
    if (t === '(') { const v = sum(); next(); return v; }
    if (t === '-') return -factor();
    if (/^\d/.test(t)) return parseFloat(t);
    if (t in vars) return vars[t];
    throw new Error(`unknown symbol ${t} in formula "${expr}"`);
  }
  function product() {
    let v = factor();
    while (peek() === '*' || peek() === '/') { const op = next(); const r = factor(); v = op === '*' ? v * r : v / r; }
    return v;
  }
  function sum() {
    let v = product();
    while (peek() === '+' || peek() === '-') { const op = next(); const r = product(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  return sum();
}

// ---------------------------------------------------------------- seeded RNG (mulberry32)
export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- arena geometry (presentation constants, not System rules)
export const ARENA = {
  radius: 18,            // court floor walkable radius
  galleryRadius: 23,     // where the 287 climbers stand
  boss: { x: 0, z: -3, r: 3.0 },
  bench: { x: 0, z: -13 },
  lectern: { x: -4.5, z: -9.5, r: 2.6 },
  renPost: { x: 0, z: 1.6 },
  geumja: { x: 15.5, z: 15.5 },
  bada: { x: 17.5, z: 13.0 },
  wrenGallery: { x: -16, z: 16 },
  playerStart: { x: 0, z: 10 },
  tollMaxRadius: 19,     // the toll covers the whole court: survive it by dodge-step timing, or by a Stay
};

const PLAYER_SPEED = 7.5;
const DODGE = { distance: 4.2, duration: 0.18, iframes: 0.35, cooldown: 1.2 };
const BOLT_SPEED = 34;
const CLAUSE_GCD = 1.0;    // same global cooldown the balance simulator uses between clauses
const GAVEL_WINDUP = 0.65; // telegraph lead-in for the gavel
const TOLL_WARN = 1.6;     // bells swing before the toll

export const SKILL_KEYS = ['read_the_fine_print', 'footnote', 'mutual_clause', 'strike_through'];

function clockToSeconds(hms) {
  const [h, m, s] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
}
export function fmtTowerClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function derivedStats(rules, attrs) {
  const d = rules.derived;
  return {
    maxHp: evalFormula(d.max_hp, attrs),
    maxInk: evalFormula(d.max_ink, attrs),
    inkRegen: evalFormula(d.ink_regen, attrs),
    liabDecay: evalFormula(d.liability_decay, attrs),
    penPower: evalFormula(d.scrivener_basic_power, attrs),
    oathPower: evalFormula(d.oathblade_basic_power, attrs),
  };
}

// ---------------------------------------------------------------- game construction
export function createGame(CANON, seed = 72) {
  const R = CANON.rules;
  const B = R.enemies.bailiff;
  const P = R.party_book1_climax;
  const meal = P.meal_ticket_max_hp_mult;
  const hyS = derivedStats(R, CANON.hayun_l4.attributes);
  const renS = derivedStats(R, P.kagami_ren.attributes);
  const gjS = derivedStats(R, P.oh_geumja.attributes);
  const fc = B.phases[2].mods;
  const g = {
    CANON, R, B, rng: makeRng(seed), seed,
    t: 0, clockLen: B.fight_clock.duration_seconds, clockStart: clockToSeconds(B.fight_clock.start_hour),
    clockStopped: false, clockAt: 0,
    state: 'playing', outcome: null, outcomeLine: '',
    phase: 'summons', phase3At: null, lienStartedAt: null,
    hy: {
      x: ARENA.playerStart.x, z: ARENA.playerStart.z, face: -Math.PI / 2,
      maxHp: hyS.maxHp * meal, hp: hyS.maxHp * meal, armor: P.seo_hayun.armor ?? R.class_traits.scrivener.armor,
      maxInk: hyS.maxInk, ink: hyS.maxInk, inkRegen: hyS.inkRegen,
      liab: 0, liabDecay: hyS.liabDecay, penPower: hyS.penPower,
      alive: true, stunnedUntil: -1, inkFrozenUntil: -1, cannotStrikeUntil: -1,
      footnoteMult: 1, footnoteUntil: -1, chainedUntil: -1,
      dodgeUntil: -1, iframeUntil: -1, dodgeReady: 0, dodgeDir: { x: 0, z: 0 },
      gcdUntil: 0, cds: { signet_pen: 0, read_the_fine_print: 0, footnote: 0, mutual_clause: 0, strike_through: 0 },
      hitFlash: 0, defaults: 0, castLog: [],
    },
    ren: {
      x: ARENA.renPost.x, z: ARENA.renPost.z,
      maxHp: renS.maxHp * meal, hp: renS.maxHp * meal, armor: P.kagami_ren.armor ?? R.class_traits.oathblade.armor,
      power: renS.oathPower, alive: true, next: 0.4, stacks: 0, guardUntil: -1, guardReady: 0, guardMult: 1,
      footnoteMult: 1, footnoteUntil: -1, chainedUntil: -1, hitFlash: 0, swing: 0,
    },
    gj: {
      x: ARENA.geumja.x, z: ARENA.geumja.z,
      maxHp: gjS.maxHp * meal, hp: gjS.maxHp * meal, armor: R.class_traits.hearth_warden.armor,
      alive: true, riceBalls: 6, next: 0, chainedUntil: -1, footnoteMult: 1, footnoteUntil: -1, hitFlash: 0,
    },
    boss: {
      x: ARENA.boss.x, z: ARENA.boss.z, maxHp: B.hp, hp: B.hp, baseArmor: B.armor, alive: true,
      cannotStrikeUntil: -1, footnoteMult: 1, footnoteUntil: -1, disclosedUntil: -1,
      insolvent: false, hitFlash: 0,
      nextGavel: B.attacks.gavel.interval, gavelWindup: false, gavelTarget: 'ren',
      nextToll: B.attacks.bell_toll.interval, tollWarned: false,
      lien: null, nextLien: null,
    },
    wren: { present: false, x: ARENA.wrenGallery.x, z: ARENA.wrenGallery.z, arriving: false },
    vellum: 3,
    channel: null,          // {start, until}
    filedAt: null,
    rings: [],              // active toll shockwaves
    bolts: [],              // ink-bolts in flight
    riceFlights: [],        // rice balls in flight
    events: [],             // consumed by renderer/HUD each frame
    stLastPagePrompt: -9,
    stats: { penHits: 0, clauses: 0, tollsDodged: 0 },
  };
  g.hyStats = hyS;
  return g;
}

function emit(g, type, data = {}) { g.events.push({ type, t: g.t, ...data }); }
function notice(g, text, kind = 'system') { emit(g, 'notice', { text, kind }); }

export function towerClock(g) { return g.clockStart + (g.clockStopped ? g.clockAt : g.t); }

function rollDamage(g, power, armor, mult) {
  const d = g.R.damage;
  const v = d.variance_min + (d.variance_max - d.variance_min) * g.rng();
  const raw = power * mult * v * d.armor_constant / (d.armor_constant + Math.max(0, armor));
  return Math.max(d.min_damage, Math.round(raw));
}

function bossArmor(g) {
  const b = g.boss;
  if (b.insolvent) return g.B.insolvent.armor;
  let a = b.baseArmor;
  if (b.lien) a += g.B.phases[1].mods.lien.armor_bonus;
  if (g.phase === 'foreclosure') a += g.B.phases[2].mods.collateral_armor;
  return a;
}
function bossTakenMult(g) {
  let m = 1;
  if (g.t < g.boss.disclosedUntil) m *= g.R.skills.read_the_fine_print.effect.damage_taken_mult;
  if (g.boss.insolvent) m *= g.B.insolvent.damage_taken_mult;
  return m;
}

function hitActor(g, who, power, mult, source) {
  const a = g[who];
  if (!a.alive) return 0;
  if (who === 'hy' && g.t < a.iframeUntil) { emit(g, 'evade', { x: a.x, z: a.z }); return 0; }
  let m = mult;
  if (g.t < a.footnoteUntil && a.footnoteMult !== 1) {
    m *= a.footnoteMult; a.footnoteMult = 1; a.footnoteUntil = -1;
    emit(g, 'footnoteConsumed', { who });
  }
  if (who === 'ren' && g.t < a.guardUntil) m *= a.guardMult;
  const dmg = rollDamage(g, power, a.armor, m);
  a.hp -= dmg; a.hitFlash = 0.18;
  emit(g, 'damage', { who, amount: dmg, x: a.x, z: a.z, source, ally: true });
  if (who === 'hy' && g.channel) {
    g.channel = null;
    notice(g, '[Clause 31] Filing interrupted. The notice is unwritten — the page is not spent.', 'warn');
    emit(g, 'channelBroken');
  }
  if (a.hp <= 0) {
    a.hp = 0; a.alive = false;
    emit(g, 'down', { who });
    if (who === 'ren') notice(g, 'Kagami Ren is down. With no Vanguard engaged, the gavel turns to you.', 'danger');
  }
  return dmg;
}

function hitBoss(g, power, mult, source) {
  const b = g.boss;
  if (!b.alive) return 0;
  let m = mult * bossTakenMult(g);
  let fn = false;
  if (g.t < b.footnoteUntil && b.footnoteMult !== 1) { m *= b.footnoteMult; b.footnoteMult = 1; b.footnoteUntil = -1; fn = true; }
  const dmg = rollDamage(g, power, bossArmor(g), m);
  b.hp -= dmg; b.hitFlash = 0.12;
  emit(g, 'damage', { who: 'boss', amount: dmg, x: b.x, z: b.z, source, footnote: fn });
  if (fn) emit(g, 'footnoteConsumed', { who: 'boss' });
  if (b.hp <= 0) { b.hp = 0; b.alive = false; emit(g, 'down', { who: 'boss' }); }
  return dmg;
}

function doDefault(g) {
  const hy = g.hy, dd = g.R.liability.default;
  hy.defaults++;
  hy.stunnedUntil = g.t + dd.stun_seconds;
  hy.inkFrozenUntil = g.t + dd.ink_regen_frozen_seconds;
  hy.liab = dd.liability_after_default;
  g.boss.cannotStrikeUntil = -1; hy.cannotStrikeUntil = -1;
  g.boss.footnoteUntil = -1; g.boss.footnoteMult = 1;
  hy.footnoteUntil = -1; hy.footnoteMult = 1;
  g.boss.disclosedUntil = -1;
  if (g.channel) g.channel = null;
  notice(g, '[Clause 29 · Default] All clauses void. Your Ink is garnished.', 'danger');
  emit(g, 'default');
}

// ---------------------------------------------------------------- skills
export function skillState(g, key) {
  const s = g.R.skills[key], hy = g.hy;
  const cdLeft = Math.max(0, hy.cds[key] - g.t);
  let ok = hy.alive && g.state === 'playing' && g.t >= hy.stunnedUntil && !g.channel && g.t >= hy.gcdUntil && cdLeft <= 0 && hy.ink >= (s.ink || 0);
  let why = '';
  if (cdLeft > 0) why = 'cooldown';
  else if (hy.ink < (s.ink || 0)) why = 'ink';
  if (key === 'strike_through') {
    if (g.vellum < 1) { ok = false; why = 'no vellum'; }
    else if (!g.boss.lien) { ok = false; why = why || 'no Lien to void'; }
  }
  if (g.t < hy.stunnedUntil) why = 'stunned';
  const wouldDefault = hy.liab + (s.liability || 0) >= g.R.liability.cap;
  return { ok, why, cdLeft, cd: s.cooldown, ink: s.ink || 0, liab: s.liability || 0, wouldDefault };
}

export function castSkill(g, key) {
  const st = skillState(g, key);
  if (!st.ok) { emit(g, 'castFail', { key, why: st.why }); return false; }
  const s = g.R.skills[key], hy = g.hy, b = g.boss;
  if (key === 'strike_through' && g.vellum === 1 && g.filedAt === null) {
    // the last page is the filing. Require a confirming second press.
    if (g.t - g.stLastPagePrompt > 1.5) {
      g.stLastPagePrompt = g.t;
      notice(g, '[Vellum] This is your LAST page — Clause 31 needs it to file. Press 4 again to spend it anyway.', 'warn');
      return false;
    }
  }
  hy.ink -= s.ink || 0;
  hy.liab += s.liability || 0;
  hy.cds[key] = g.t + s.cooldown;
  hy.gcdUntil = g.t + CLAUSE_GCD;
  hy.castLog.push({ t: g.t, key });
  g.stats.clauses++;
  if (key === 'read_the_fine_print') {
    b.disclosedUntil = g.t + s.effect.duration;
    notice(g, '[Read the Fine Print] Hidden clause disclosed: "The Bailiff may collect only on a valid instrument." Bailiff takes +10% from all sources.', 'clause');
  } else if (key === 'footnote') {
    b.footnoteMult = s.effect.next_hit_taken_mult; b.footnoteUntil = g.t + s.effect.duration;
    hy.footnoteMult = s.mutual_effect.next_hit_taken_mult; hy.footnoteUntil = g.t + s.mutual_effect.duration;
    notice(g, '[Footnote] *The party so noted shall take half again the next blow.* Mutual: so shall you.', 'clause');
  } else if (key === 'mutual_clause') {
    b.cannotStrikeUntil = g.t + s.effect.duration; hy.cannotStrikeUntil = g.t + s.mutual_effect.duration;
    notice(g, `[Mutual Clause · Stay of Proceedings] Neither party may strike for ${s.effect.duration} seconds. Third parties are not bound.`, 'clause');
  } else if (key === 'strike_through') {
    g.vellum--;
    const tgt = b.lien.target;
    g[tgt].chainedUntil = -1;
    b.lien = null; b.nextLien = g.t + g.B.phases[1].mods.lien.interval;
    notice(g, `[Strike-Through] The Lien is struck from the record. ${g.vellum} page${g.vellum === 1 ? '' : 's'} of vellum left.`, 'clause');
    emit(g, 'strikeThrough', { target: tgt });
  }
  emit(g, 'cast', { key });
  if (hy.liab >= g.R.liability.cap) doDefault(g);
  return true;
}

function tryPen(g, aim) {
  const hy = g.hy;
  if (!hy.alive || g.t < hy.stunnedUntil || g.channel) return;
  if (g.t < hy.cannotStrikeUntil) { if (g.t - (g._lastStayWarn || -9) > 1.2) { g._lastStayWarn = g.t; emit(g, 'castFail', { key: 'signet_pen', why: 'stay' }); } return; }
  if (g.t < hy.cds.signet_pen) return;
  hy.cds.signet_pen = g.t + g.R.skills.signet_pen.cooldown;
  let dx = aim.x - hy.x, dz = aim.z - hy.z;
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  g.bolts.push({ x: hy.x + dx * 0.8, z: hy.z + dz * 0.8, vx: dx * BOLT_SPEED, vz: dz * BOLT_SPEED, life: 1.1 });
  emit(g, 'pen', { x: hy.x, z: hy.z, dx, dz });
}

function tryFile(g) {
  const hy = g.hy;
  if (g.filedAt !== null || g.channel) return;
  const d = Math.hypot(hy.x - ARENA.lectern.x, hy.z - ARENA.lectern.z);
  if (!g.wren.present) { notice(g, '[Clause 31] A notice of rescission must be witnessed by a Registrar. Wren is not here.', 'warn'); return; }
  if (d > ARENA.lectern.r) { notice(g, '[Clause 31] Notice must be filed in the Bell Court — at the lectern.', 'warn'); return; }
  if (g.vellum < 1) { notice(g, '[Clause 31] There is no page left to write on.', 'danger'); return; }
  if (g.t < hy.stunnedUntil) return;
  g.channel = { start: g.t, until: g.t + g.R.skills.cooling_off_period.channel_seconds };
  notice(g, '"Write it. I\'ll witness." — Wren', 'dialogue');
  emit(g, 'channelStart');
}

// ---------------------------------------------------------------- main step
// input: {move:{x,z}, aim:{x,z}, fire:bool, cast:[keys], file:bool, dodge:bool}
export function step(g, dt, input = {}) {
  if (g.state !== 'playing') return;
  const R = g.R, B = g.B, S = R.skills, hy = g.hy, ren = g.ren, gj = g.gj, b = g.boss;
  const fc = B.phases[2].mods, lm = B.phases[1].mods.lien;
  g.t += dt;
  for (const a of [hy, ren, gj, b]) a.hitFlash = Math.max(0, a.hitFlash - dt);
  ren.swing = Math.max(0, ren.swing - dt);

  // ---- end conditions
  if (!b.alive) {
    if (g.filedAt !== null) return finish(g, 'win', 'The seventy-second bell did not ring.');
    return finish(g, 'loss', 'The seventy-second bell rings anyway. Clause 28.');
  }
  if (!hy.alive) return finish(g, 'loss', 'Seo Ha-yun is down. At 72:00:00 the Bailiff collects from everyone.');
  if (g.filedAt === null && g.t >= g.clockLen) return finish(g, 'loss', 'SEVENTY-TWO. Settlement executes. Clause 27: the unpaid are Repossessed.');

  // ---- phases
  const frac = b.hp / b.maxHp;
  if (g.phase === 'summons' && frac <= B.phases[0].hp_above) {
    g.phase = 'lien'; b.nextLien = g.t + 2; g.lienStartedAt = g.t;
    emit(g, 'phase', { phase: 'lien' });
    notice(g, 'PHASE II — LIEN. Chains rise from the dock.', 'phase');
    notice(g, '[Skill Evolution] Strike-Through (Charter-read) now applies to: LIEN. Press 4 while a chain holds anyone.', 'evolve');
  }
  if (g.phase === 'lien' && frac <= B.phases[1].hp_above) {
    g.phase = 'foreclosure'; g.phase3At = g.t;
    if (b.lien) { g[b.lien.target].chainedUntil = -1; b.lien = null; }
    emit(g, 'phase', { phase: 'foreclosure' });
    notice(g, 'PHASE III — FORECLOSURE. The bells quicken. Collateral armour +' + fc.collateral_armor + '.', 'phase');
    notice(g, '[〈The Moth Who Reads by Candlelight〉 has underlined: "Killing the clerk does not void the contract."]', 'moth');
  }
  if (g.phase === 'foreclosure' && !g.wren.present && !g.wren.arriving && g.t >= g.phase3At + fc.registrar_arrives_after - 3) {
    g.wren.arriving = true; emit(g, 'wrenComing');
    notice(g, 'Someone is coming down from the gallery — a Floorborn in Registry grey.', 'dialogue');
  }
  if (g.wren.arriving && !g.wren.present) {
    const tx = ARENA.lectern.x - 1.6, tz = ARENA.lectern.z + 0.4;
    const dx = tx - g.wren.x, dz = tz - g.wren.z, L = Math.hypot(dx, dz);
    const sp = 9 * dt;
    if (L <= sp || g.t >= g.phase3At + fc.registrar_arrives_after) { g.wren.x = tx; g.wren.z = tz; g.wren.present = true; emit(g, 'wrenHere');
      notice(g, 'Wren of the Third Ledger stands at the lectern. "Write it. I\'ll witness." — press F at the lectern.', 'dialogue'); }
    else { g.wren.x += dx / L * sp; g.wren.z += dz / L * sp; }
  }

  // ---- regen / decay
  if (g.t >= hy.inkFrozenUntil) hy.ink = Math.min(hy.maxInk, hy.ink + hy.inkRegen * dt);
  hy.liab = Math.max(0, hy.liab - hy.liabDecay * dt);

  // ---- player movement / dodge
  const rooted = g.t < hy.chainedUntil;
  const stunned = g.t < hy.stunnedUntil;
  const mv = input.move || { x: 0, z: 0 };
  const mL = Math.hypot(mv.x, mv.z);
  if (input.dodge && !rooted && !stunned && g.t >= hy.dodgeReady && hy.alive) {
    let dx = mv.x, dz = mv.z;
    if (mL < 0.01) { dx = Math.cos(hy.face); dz = Math.sin(hy.face); } else { dx /= mL; dz /= mL; }
    hy.dodgeDir = { x: dx, z: dz }; hy.dodgeUntil = g.t + DODGE.duration; hy.iframeUntil = g.t + DODGE.iframes;
    hy.dodgeReady = g.t + DODGE.cooldown; emit(g, 'dodge', { x: hy.x, z: hy.z });
    if (g.channel) { g.channel = null; notice(g, '[Clause 31] You stepped away from the lectern. Filing abandoned.', 'warn'); }
  }
  if (g.t < hy.dodgeUntil) {
    const sp = DODGE.distance / DODGE.duration;
    hy.x += hy.dodgeDir.x * sp * dt; hy.z += hy.dodgeDir.z * sp * dt;
  } else if (!rooted && !stunned && mL > 0.01 && hy.alive) {
    if (g.channel) { g.channel = null; notice(g, '[Clause 31] You stepped away from the lectern. Filing abandoned.', 'warn'); }
    hy.x += mv.x / mL * PLAYER_SPEED * dt; hy.z += mv.z / mL * PLAYER_SPEED * dt;
  }
  // collide: arena edge and boss body
  const rr = Math.hypot(hy.x, hy.z);
  if (rr > ARENA.radius) { hy.x *= ARENA.radius / rr; hy.z *= ARENA.radius / rr; }
  const bx = hy.x - b.x, bz = hy.z - b.z, bd = Math.hypot(bx, bz);
  if (bd < ARENA.boss.r + 0.6) { const k = (ARENA.boss.r + 0.6) / (bd || 1); hy.x = b.x + bx * k; hy.z = b.z + bz * k; }
  if (input.aim) hy.face = Math.atan2(input.aim.z - hy.z, input.aim.x - hy.x);

  // ---- player actions
  if (input.cast) for (const k of input.cast) castSkill(g, k);
  if (input.file) tryFile(g);
  if (input.fire && input.aim) tryPen(g, input.aim);

  // ---- bolts
  for (const bo of g.bolts) {
    bo.x += bo.vx * dt; bo.z += bo.vz * dt; bo.life -= dt;
    if (Math.hypot(bo.x - b.x, bo.z - b.z) < ARENA.boss.r + 0.3 && b.alive) {
      bo.life = 0; g.stats.penHits++;
      hitBoss(g, hy.penPower, 1, 'pen');
      emit(g, 'spark', { x: bo.x, z: bo.z });
    }
  }
  g.bolts = g.bolts.filter(bo => bo.life > 0);

  // ---- channel completion
  if (g.channel && g.t >= g.channel.until) {
    g.channel = null; g.vellum--; g.filedAt = g.t; b.insolvent = true;
    g.clockStopped = true; g.clockAt = g.t;
    if (b.lien) { g[b.lien.target].chainedUntil = -1; b.lien = null; }
    hy.castLog.push({ t: g.t, key: 'cooling_off_period' });
    emit(g, 'filed');
    notice(g, `[Clause 31 · Cooling-Off Period] Notice of rescission of Clause 27, for the Climbers jointly and severally — FILED at ${fmtTowerClock(towerClock(g))}.`, 'evolve');
    notice(g, '"Witnessed." — Wren', 'dialogue');
    notice(g, '[Restitution] The parties are restored to their prior positions. The Bailiff is INSOLVENT: armour 0, damage taken ×' + B.insolvent.damage_taken_mult + '. The clock stops.', 'clause');
    notice(g, '"Bad debt is bad debt." — Baek Do-hyun, from the gallery', 'dialogue');
  }

  // ---- Lien
  if (g.phase === 'lien' && !b.insolvent) {
    if (!b.lien && b.nextLien !== null && g.t >= b.nextLien) {
      const pool = ['hy', 'ren', 'gj'].filter(k => g[k].alive);
      const tgt = pool[Math.floor(g.rng() * pool.length)];
      b.lien = { target: tgt, until: g.t + lm.duration };
      g[tgt].chainedUntil = g.t + lm.duration;
      emit(g, 'lien', { target: tgt });
      const nm = { hy: 'you', ren: 'Ren', gj: 'Geum-ja' }[tgt];
      notice(g, `[Lien] Chains bind ${nm}. Bailiff armour +${lm.armor_bonus} while the Lien holds. (4: Strike-Through)`, 'danger');
    }
    if (b.lien) {
      const a = g[b.lien.target];
      a.hp -= lm.dot * dt;
      if (a.hp <= 0) { a.hp = 0; a.alive = false; emit(g, 'down', { who: b.lien.target }); }
      if (g.t >= b.lien.until || !a.alive) { a.chainedUntil = -1; b.lien = null; b.nextLien = g.t + lm.interval; }
    }
  }

  // ---- Bailiff attacks
  const stayed = g.t < b.cannotStrikeUntil;
  const fcOn = g.phase === 'foreclosure' && !b.insolvent;
  const gInt = B.attacks.gavel.interval * (fcOn ? fc.gavel_interval_mult : 1);
  const gPow = B.attacks.gavel.power * (fcOn ? fc.gavel_power_mult : 1);
  if (!b.gavelWindup && g.t >= b.nextGavel - GAVEL_WINDUP) {
    b.gavelWindup = true; b.gavelTarget = ren.alive ? 'ren' : 'hy';
    b.gavelAt = b.gavelTarget === 'hy' ? { x: hy.x, z: hy.z } : { x: ren.x, z: ren.z };
    emit(g, 'gavelWindup', { target: b.gavelTarget, x: b.gavelAt.x, z: b.gavelAt.z, lead: GAVEL_WINDUP });
  }
  if (g.t >= b.nextGavel) {
    b.nextGavel = g.t + gInt; b.gavelWindup = false;
    if (g.t >= b.cannotStrikeUntil) {
      if (b.gavelTarget === 'ren' && ren.alive) { hitActor(g, 'ren', gPow, 1, 'gavel'); emit(g, 'gavel', { x: ren.x, z: ren.z }); }
      else {
        // slam where Ha-yun stood at windup: dodgeable
        const d = Math.hypot(hy.x - b.gavelAt.x, hy.z - b.gavelAt.z);
        emit(g, 'gavel', { x: b.gavelAt.x, z: b.gavelAt.z });
        if (d < 2.6) hitActor(g, 'hy', gPow, 1, 'gavel');
      }
    } else emit(g, 'stayHeld', { what: 'gavel' });
  }
  const bt = B.attacks.bell_toll;
  if (!b.tollWarned && g.t >= b.nextToll - TOLL_WARN) { b.tollWarned = true; emit(g, 'tollWarn', { lead: TOLL_WARN }); }
  if (g.t >= b.nextToll) {
    b.nextToll = g.t + bt.interval; b.tollWarned = false;
    if (g.t >= b.cannotStrikeUntil) {
      g.rings.push({ start: g.t, r: 0, hit: { hy: false, ren: false } });
      emit(g, 'toll');
    } else { emit(g, 'stayHeld', { what: 'toll' }); notice(g, 'The bells lean — and hold. Stay of Proceedings.', 'clause'); }
  }
  for (const ring of g.rings) {
    const prev = ring.r;
    ring.r = Math.min(ARENA.tollMaxRadius, ((g.t - ring.start) / bt.dodge_window) * ARENA.tollMaxRadius);
    for (const who of ['hy', 'ren']) {
      const a = g[who];
      if (ring.hit[who] || !a.alive) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d >= prev - 0.5 && d <= ring.r + 0.5 && d <= ARENA.tollMaxRadius) {
        ring.hit[who] = true;
        const dodged = who === 'hy' && g.t < a.iframeUntil && g.t >= a.chainedUntil;
        if (dodged) { g.stats.tollsDodged++; emit(g, 'evade', { x: a.x, z: a.z }); }
        else hitActor(g, who, bt.power, 1, 'toll');
      }
    }
  }
  g.rings = g.rings.filter(r => g.t - r.start < bt.dodge_window + 0.6);

  // ---- Ren (Clause 7: never retreats from an engaged foe)
  if (ren.alive && g.t >= ren.next) {
    ren.next = g.t + S.vow_edge.cooldown;
    if (g.t >= ren.chainedUntil) {
      const mult = 1 + S.vow_edge.engagement_bonus_per_stack * ren.stacks;
      hitBoss(g, ren.power, mult, 'ren');
      ren.stacks = Math.min(S.vow_edge.engagement_max_stacks, ren.stacks + 1);
      ren.swing = 0.25;
    }
  }
  if (ren.alive && g.t >= ren.guardReady && g.t >= b.cannotStrikeUntil) {
    ren.guardUntil = g.t + S.unbroken_line.effect.duration;
    ren.guardMult = S.unbroken_line.effect.damage_taken_mult;
    ren.guardReady = g.t + S.unbroken_line.cooldown;
    emit(g, 'guard');
  }

  // ---- Geum-ja (gallery)
  const rb = S.rice_ball;
  if (gj.alive && gj.riceBalls > 0 && g.t >= gj.next && g.t >= gj.chainedUntil) {
    const hurt = ['hy', 'ren'].filter(k => g[k].alive && g[k].hp < (rb.ai_threshold ?? 0.5) * g[k].maxHp);
    if (hurt.length) {
      const tgt = hurt.sort((a, c) => g[a].hp / g[a].maxHp - g[c].hp / g[c].maxHp)[0];
      gj.riceBalls--; gj.next = g.t + rb.cooldown;
      g.riceFlights.push({ to: tgt, start: g.t, dur: 0.7, from: { x: gj.x, z: gj.z } });
      notice(g, `Geum-ja throws a rice ball to ${tgt === 'hy' ? 'you' : 'Ren'}. "Eat. Argue later." (${gj.riceBalls} left)`, 'ally');
    }
  }
  for (const f of g.riceFlights) {
    if (!f.done && g.t >= f.start + f.dur) {
      f.done = true; const a = g[f.to];
      if (a.alive) { a.hp = Math.min(a.maxHp, a.hp + rb.heal); emit(g, 'heal', { who: f.to, amount: rb.heal, x: a.x, z: a.z }); }
    }
  }
  g.riceFlights = g.riceFlights.filter(f => !f.done);
}

function finish(g, outcome, line) {
  g.state = 'over'; g.outcome = outcome; g.outcomeLine = line;
  emit(g, 'over', { outcome, line });
}

export function summary(g) {
  return {
    outcome: g.outcome, line: g.outcomeLine,
    filedAt: g.filedAt === null ? null : fmtTowerClock(g.clockStart + g.filedAt),
    clock: fmtTowerClock(towerClock(g)),
    vellumLeft: g.vellum, defaults: g.hy.defaults, renAlive: g.ren.alive,
    seconds: Math.round(g.t), clauses: g.stats.clauses,
  };
}
