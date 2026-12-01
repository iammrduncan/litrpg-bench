// Gold in the Cracks — Floor 5: The Belfry.
// A playable climax of Book 1 of The Kintsugi Ledger. Rules come from
// story-engine/data via canon.js (see rules.js); everything else here is
// staging: camera, AI, VFX, audio and the HUD.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CANON } from './canon.js';
import * as Rules from './rules.js';
import { Sfx } from './audio.js';
import { bronzeTexture } from './materials.js';
import { buildHumanoid, buildHound, animateHound, buildWarden } from './actors.js';
import { buildWorld, ARENA_RADIUS } from './world.js';
import { Particles, Arcs, Telegraphs, Waves, Floaters, Shake } from './fx.js';
import { Hud, cjkAvailable } from './hud.js';

window.__belfryBooted = true;
const V3 = THREE.Vector3;
const Q = new URLSearchParams(location.search);
const DEBUG = Q.get('debug') || '';
const BOT = Q.get('bot') === '1';
const LOWFX = Q.get('lowfx') === '1';
const TIMESCALE = Math.max(0.1, Math.min(8, parseFloat(Q.get('timescale') || '1')));
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

/* ------------------------------------------------------------------ *
 *  Canon numbers (all from story-engine/data)                          *
 * ------------------------------------------------------------------ */
const SK = CANON.skills;
const WARDEN = CANON.enemies.cracked_warden;
const HOUND = CANON.enemies.clapper_hound;
const COMBAT = CANON.combat;
const PH = Object.fromEntries(WARDEN.phases.map((p) => [p.id, p]));
const PHASE_LABEL = { p1: 'I · ' + PH.p1.name, p2: 'II · ' + PH.p2.name, p3: 'III · ' + PH.p3.name };
const WARDEN_R = 4.55;      // collision radius of the bell's lip
const TAP_REACH = 1.55;
const SEAM_REACH = 3.0;
const RING_R = 9.5;         // Toll Slam danger radius
const SWEEP = { inner: 4.2, outer: 10.2, half: 1.08 };
const HANG_LIFT = 6.2;

/* ------------------------------------------------------------------ *
 *  Renderer, scene, post                                               *
 * ------------------------------------------------------------------ */
const canvas = document.getElementById('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  const fb = document.getElementById('fallback');
  fb.classList.add('on');
  document.getElementById('fallback-msg').textContent = 'WebGL is unavailable in this browser/iframe, so the 3D Belfry cannot start. (' + err.message + ')';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOWFX ? 1 : 1.5));
renderer.shadowMap.enabled = !LOWFX;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1400);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.45, 0.9);
if (!LOWFX) composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  particles.setScale(h * renderer.getPixelRatio());
}

/* ------------------------------------------------------------------ *
 *  World, actors, FX                                                   *
 * ------------------------------------------------------------------ */
const world = buildWorld(scene, renderer, { lowFx: LOWFX });
const particles = new Particles(scene);
const arcs = new Arcs(scene);
const teles = new Telegraphs(scene);
const waves = new Waves(scene);
const floaters = new Floaters(document.getElementById('floaters'), camera);
const shake = new Shake();
const hud = new Hud();
const sfx = new Sfx();
window.addEventListener('resize', resize);
resize();

const tsugu = buildHumanoid('tsugu');
scene.add(tsugu.root);
const wardenRig = buildWarden(scene.environment, bronzeTexture());
scene.add(wardenRig.root);

// Ally strikes use canon skills where they exist (odran_strike, cassian_thrust);
// Iseul's lamplighter's pole has no canon entry, so it uses a plain Tap-like
// strike (mult 1, Fracture 10). Swing intervals are staging, not canon.
const OS = SK.odran_strike || { power_mult: 1, fracture: 14 };
const CT = SK.cassian_thrust || { power_mult: 1, fracture: 12 };
const ALLY_DEFS = {
  odran: { color: '#d9b47a', name: 'Odran', off: 1.15, swing: 2.0, mult: OS.power_mult, frac: OS.fracture, hairline: false, power: CANON.allies.odran.power },
  iseul: { color: '#7fd6d0', name: 'Iseul', off: -1.25, swing: 1.7, mult: 1, frac: 10, hairline: false, power: CANON.allies.iseul.power },
  cassian: { color: '#f4e2a8', name: 'Cassian', off: 2.55, swing: 1.4, mult: CT.power_mult, frac: CT.fracture, hairline: true, power: CANON.allies.cassian.power },
  pell: { color: '#ffb27a', name: 'Pell' },
};
const allies = {};
for (const k of ['odran', 'iseul', 'cassian', 'pell']) {
  const a = buildHumanoid(k);
  scene.add(a.root);
  allies[k] = { kind: k, anim: a, pos: new V3(), yaw: 0, vel: new V3(), atkT: Math.random(), active: k !== 'cassian', def: ALLY_DEFS[k], hitLine: 0 };
}

/* ------------------------------------------------------------------ *
 *  Game state                                                          *
 * ------------------------------------------------------------------ */
const G = {
  mode: 'title',    // title | play | won | lost
  stage: 'hounds',  // hounds | awaken | boss
  t: 0, stageT: 0,
  hitstop: 0,
  storyMode: false,
  paused: false,
  stats: { hitsTaken: 0, seams: 0, giltSpent: 0, startT: 0, maxCombo: 0 },
  beats: {},
  queue: [],        // timed callbacks {at, fn}
};
let P, W, hounds = [], orbs = [];
const cam = { yaw: 0, userYaw: 0, pos: new V3(0, 9, 32), look: new V3(0, 6, 0), titleT: 0 };

function later(sec, fn) { G.queue.push({ at: G.t + sec, fn }); }
function say(who, text, delay = 0) {
  const color = (ALLY_DEFS[who] && ALLY_DEFS[who].color) || (who === 'tsugu' ? '#ff7a5a' : '#e3b24f');
  const name = who === 'tsugu' ? 'Tsugu' : (ALLY_DEFS[who]?.name || who);
  const f = () => hud.line(name, text, color);
  delay ? later(delay, f) : f();
}
function sys(html, opts = {}, delay = 0) {
  const f = () => { hud.popup(html, opts); sfx.chime(); };
  delay ? later(delay, f) : f();
}

function makePlayer() {
  const T = CANON.tsugu;
  return {
    pos: new V3(0, 0, 13.5), vel: new V3(), yaw: Math.PI,
    vigor: T.vigor, maxVigor: T.vigor, guard: T.guard, power: T.power,
    strain: 0, strainCap: T.strainCap, sightOpen: false, sinceSkill: 10, tremor: 0,
    gilt: CANON.belfry.startGilt, value: CANON.belfry.startValue, tierName: CANON.tiers.entry.name,
    cd: { tap: 0, sight: 0, seam: 0, bind: 0, roll: 0 },
    action: null, roll: null, iframes: 0, invuln: 0,
    yobi: { unlocked: false, used: false, t: 0 },
    dead: false, pellGift: false,
  };
}

function makeWarden() {
  return {
    pos: new V3(0, 0, 0), yaw: 0, hp: WARDEN.hp, maxHp: WARDEN.hp, armor: WARDEN.armor,
    frac: 0, fracBase: WARDEN.fracture_cap, fracCap: WARDEN.fracture_cap, breaks: 0,
    broken: 0, rooted: 0, sealed: 0, phase: 'p1', awake: false,
    atk: null, timers: {}, gcd: 1.5, hour: PH.p3.timer_seconds, hourRunning: false, seals: 0,
    lastPos: new V3(), lanternMark: null,
  };
}

function resetPhaseTimers(phase) {
  W.timers = {};
  for (const a of PH[phase].attacks) W.timers[a.id] = a.interval * (0.55 + Math.random() * 0.25);
}

function spawnHounds() {
  for (const h of hounds) scene.remove(h.rig.root);
  hounds = [];
  const spots = [[-15, -9], [14, -10], [-2, -16]];
  spots.forEach(([x, z], i) => {
    const rig = buildHound();
    scene.add(rig.root);
    hounds.push({
      rig, pos: new V3(x, 0, z), vel: new V3(), yaw: 0,
      hp: HOUND.hp, maxHp: HOUND.hp, armor: HOUND.armor, frac: 0, fracCap: HOUND.fracture_cap,
      broken: 0, rooted: 0, sealed: 0, atk: null, atkT: 1.5 + i * 0.7, alive: true, deadT: 0, delay: i * 0.6,
    });
  });
}

function resetAll(stage = 'hounds') {
  // clear transient FX
  for (const t of [...teles.list]) teles.remove(t);
  for (const w of waves.list) scene.remove(w.mesh);
  waves.list.length = 0;
  for (const a of arcs.list) scene.remove(a.mesh);
  arcs.list.length = 0;
  for (const o of orbs) scene.remove(o.mesh);
  orbs = [];
  G.queue = []; G.beats = {}; G.hitstop = 0;
  Object.assign(wardenRig.tongueTarget, { yaw: 0, base: 0, elbow: 0, stretch: 1 });
  Object.assign(wardenRig.tonguePose, { yaw: 0, base: 0, elbow: 0, stretch: 1 });
  wardenRig.shake = 0;
  G.stats = { hitsTaken: 0, seams: 0, giltSpent: 0, startT: G.t, maxCombo: 0 };
  G.staged = false; // true only when a ?debug= jump stages the fight mid-way (stats would be meaningless)
  hud.clear();
  P = makePlayer();
  W = makeWarden();
  tsugu.down = false; tsugu.action = null; tsugu.rollAngle = 0;
  tsugu.p.props.hammer.visible = true; tsugu.p.props.blade.visible = false;
  // warden visuals
  wardenRig.segs.forEach((s) => (s.material = wardenRig.crackHot));
  wardenRig.crackHot.color.setRGB(1.9, 0.7, 0.18);
  wardenRig.tiltTarget.set(0, 0, 0);
  wardenRig.root.position.set(0, 0, 0);
  wardenRig.root.rotation.y = 0;
  wardenRig.heart.color.set(0xff8a3a);
  // allies
  allies.odran.pos.set(-2.2, 0, 15); allies.iseul.pos.set(2.4, 0, 15.2); allies.pell.pos.copy(world.stairs).multiplyScalar(0.86);
  allies.cassian.pos.set(0, 0, 30); allies.cassian.active = false; allies.cassian.anim.root.visible = false;
  for (const a of Object.values(allies)) { a.anim.down = false; a.anim.action = null; a.yaw = Math.PI; }
  allies.iseul.anim.p.props.lanternGlow.visible = true;
  allies.cassian.anim.p.props.weapon.scale.set(1, 1, 1);
  allies.pell.anim.p.props.frame.rotation.set(0, 0, 0);
  G.stage = stage; G.stageT = 0;
  if (stage === 'hounds') {
    W.awake = false;
    wardenRig.folded = 1; wardenRig.liftTarget = HANG_LIFT; wardenRig.lift = HANG_LIFT;
    for (const c of world.chains) c.visible = true;
    spawnHounds();
  } else {
    for (const h of hounds) scene.remove(h.rig.root);
    hounds = [];
    wakeWardenInstant();
    P.pos.set(0, 0, 13);
    allies.odran.pos.set(-6, 0, 10); allies.iseul.pos.set(6, 0, 10);
  }
  wardenRig.update(0.016, new V3());
  wardenRig.plantFeet();
}

function wakeWardenInstant() {
  W.awake = true;
  wardenRig.folded = 0; wardenRig.lift = 2.6; wardenRig.liftTarget = 2.6;
  for (const c of world.chains) c.visible = false;
  W.phase = 'p1'; resetPhaseTimers('p1');
  G.stage = 'boss';
}

/* ------------------------------------------------------------------ *
 *  Input                                                               *
 * ------------------------------------------------------------------ */
const keys = new Set();
const pressed = new Set();
let rmb = false, lastMX = 0;
window.addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Tab'].includes(e.key)) e.preventDefault();
  if (!keys.has(k)) pressed.add(k);
  keys.add(k);
  if (k === 'Escape' && G.mode === 'play') togglePause();
  if (k === 'm') sfx.setMuted(!sfx.muted);
  if (k === 'c') cam.userYaw = 0;
  if (G.mode === 'title' && (k === 'Enter')) startGame(e);
  if ((G.mode === 'won' || G.mode === 'lost') && k === 'Enter') restart('hounds');
});
// audio may only start inside a real user gesture
for (const evt of ['pointerdown', 'keydown']) window.addEventListener(evt, () => { if (G.mode !== 'title') { sfx.init(true); sfx.startAmbience(); } }, true);
window.addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  if (e.button === 0) pressed.add('mouse0');
  if (e.button === 2) { rmb = true; lastMX = e.clientX; }
});
window.addEventListener('pointerup', (e) => { if (e.button === 2) rmb = false; });
window.addEventListener('pointermove', (e) => {
  if (rmb) { cam.userYaw -= (e.clientX - lastMX) * 0.006; lastMX = e.clientX; }
});

document.getElementById('start').addEventListener('click', startGame);
document.getElementById('again').addEventListener('click', () => restart('hounds'));
document.getElementById('retry').addEventListener('click', () => restart('boss'));
document.getElementById('resume').addEventListener('click', togglePause);

function togglePause() {
  G.paused = !G.paused;
  document.getElementById('pause').hidden = !G.paused;
}

function startGame(ev) {
  if (G.mode !== 'title') return;
  if (ev && ev.type) { sfx.init(true); sfx.startAmbience(); }
  G.storyMode = document.getElementById('opt-story').checked;
  shake.enabled = !document.getElementById('opt-shake').checked;
  document.getElementById('title').hidden = true;
  hud.show(true);
  G.mode = 'play';
  canvas.focus();
  resetAll('hounds');
  introBeats();
}

function restart(stage) {
  document.getElementById('end').hidden = true;
  G.mode = 'play';
  hud.show(true);
  resetAll(stage);
  if (stage === 'hounds') introBeats();
  else { sys('The Cracked Warden turns its crack toward you.<br><b>Break it. Then mend it.</b>'); say('iseul', 'Again. Count the tolls.', 0.8); }
  canvas.focus();
}

function introBeats() {
  sys('<b>Floor 5 — The Belfry</b><br>Clapper Hounds have climbed the scaffold.', { big: true });
  say('pell', 'Hounds on the scaffold! They came up the outside!', 0.6);
  say('odran', 'Three. Mind the lunge.', 2.2);
  later(3.4, () => hud.prompt('<kbd>J</kbd> Tap Test &nbsp; <kbd>Q</kbd> Hairline Sight &nbsp; <kbd>Space</kbd> roll'));
  later(8, () => hud.prompt(null));
}

/* ------------------------------------------------------------------ *
 *  Helpers                                                             *
 * ------------------------------------------------------------------ */
const tmp = new V3(), tmp2 = new V3();
function flatDist(a, b) { const dx = a.x - b.x, dz = a.z - b.z; return Math.hypot(dx, dz); }
function yawTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function dampAngle(a, b, k, dt) { return a + angDiff(b, a) * (1 - Math.exp(-k * dt)); }
function giltDelta(n, reason) {
  P.gilt += n;
  if (n < 0) G.stats.giltSpent -= n;
  const at = P.pos.clone(); at.y += 2.0;
  floaters.add(at, (n > 0 ? '+' : '−') + Math.abs(n) + ' gilt', 'pick', 1.1);
}
function hitstop(s) { G.hitstop = Math.max(G.hitstop, s); }

function wardenSurfacePoint(towards, y = 3.6) {
  const d = tmp2.subVectors(towards, W.pos); d.y = 0; d.normalize();
  return new V3(W.pos.x + d.x * (WARDEN_R - 0.2), y, W.pos.z + d.z * (WARDEN_R - 0.2));
}

function collide(pos, radius, self) {
  // arena edge
  const r = Math.hypot(pos.x, pos.z);
  if (r > ARENA_RADIUS) { pos.x *= ARENA_RADIUS / r; pos.z *= ARENA_RADIUS / r; }
  for (const c of world.colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + radius;
    if (d < m && d > 1e-4) { pos.x = c.x + dx / d * m; pos.z = c.z + dz / d * m; }
  }
  if (W && W.awake && self !== 'warden') {
    const dx = pos.x - W.pos.x, dz = pos.z - W.pos.z, d = Math.hypot(dx, dz), m = WARDEN_R + radius;
    if (d < m) { const k = d > 1e-4 ? m / d : 0; pos.x = W.pos.x + (d > 1e-4 ? dx * k : m); pos.z = W.pos.z + (d > 1e-4 ? dz * k : 0); }
  }
}

/* ------------------------------------------------------------------ *
 *  Player actions                                                      *
 * ------------------------------------------------------------------ */
function targets() {
  const list = [];
  for (const h of hounds) if (h.alive && h.delay <= 0) list.push({ kind: 'hound', ref: h, pos: h.pos, r: 0.7 });
  if (W.awake) list.push({ kind: 'warden', ref: W, pos: W.pos, r: WARDEN_R });
  return list;
}
function edgeDist(t) { return flatDist(P.pos, t.pos) - t.r; }
function nearestTarget(maxEdge = 99, pred = null) {
  let best = null, bd = maxEdge;
  for (const t of targets()) { if (pred && !pred(t)) continue; const d = edgeDist(t); if (d < bd) { bd = d; best = t; } }
  return best;
}
function canAct() { return !P.dead && !P.roll && G.mode === 'play' && G.stage !== 'awaken'; }

function doTap() {
  if (!canAct() || P.cd.tap > 0 || (P.action && P.action.t < P.action.dur * 0.8)) return;
  const yobi = P.yobi.t > 0;
  P.cd.tap = SK.tap_test.cooldown;
  P.action = { type: 'tap', t: 0, dur: yobi ? 0.34 : 0.28, hit: false };
  tsugu.play(yobi ? 'slash' : 'tap', P.action.dur);
  const near = nearestTarget(5);
  if (near) P.yaw = yawTo(P.pos, near.pos);
  P.sinceSkill = 0;
}

function resolveTap() {
  const yobi = P.yobi.t > 0;
  const reach = TAP_REACH + (yobi ? 0.8 : 0);
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const origin = P.pos.clone().add(new V3(fx * 0.6, 1.1, fz * 0.6));
  arcs.spawn(origin, P.yaw, yobi
    ? { radius: 1.6, width: 0.9, color: 0xffd36a, life: 0.24, tilt: 0.25, sweep: 2.8, intensity: 3.2 }
    : { radius: 0.95, width: 0.35, color: 0xfff1c9, life: 0.14, tilt: 0.9, sweep: 1.8, intensity: 2.0 });
  let any = false;
  const hair = P.sightOpen;
  for (const t of targets()) {
    const d = edgeDist(t);
    if (d > reach) continue;
    const ang = Math.abs(angDiff(yawTo(P.pos, t.pos), P.yaw));
    if (ang > 1.35 && d > 0.4) continue;
    any = true;
    const e = t.ref;
    const broken = e.broken > 0;
    const mult = SK.tap_test.power_mult * (yobi ? SK.yobitsugi.power_mult : 1);
    const dmg = Rules.hitDamage({ power: P.power, mult, armor: e.armor, hairline: hair, broken });
    const frac = Rules.hitFracture({ fracture: SK.tap_test.fracture, hairline: hair, fractureMult: yobi ? SK.yobitsugi.fracture_mult : 1 });
    const at = t.kind === 'warden' ? wardenSurfacePoint(P.pos, 2.4 + Math.random() * 2.2) : e.pos.clone().add(new V3(0, 0.9, 0));
    damageEnemy(t.kind, e, dmg, frac, at, hair ? 'hair' : 'dmg');
    // sparks: gold for hairline hits, white otherwise
    particles.emit(at, yobi ? 26 : (hair ? 14 : 8), { speed: yobi ? 7 : 5, color: hair || yobi ? 0xffc85a : 0xfff4e0, life: 0.45, size: 0.18, gravity: -9, spread: 1.2 });
    sfx.tap(true, hair);
  }
  if (any) { hitstop(yobi ? 0.07 : 0.045); shake.add(yobi ? 0.22 : 0.1); }
  else sfx.whiff();
}

function damageEnemy(kind, e, dmg, frac, at, cls = 'dmg', fromAlly = false) {
  if (kind === 'warden') {
    if (W.phase === 'p3') e.hp = Math.max(1, e.hp - dmg);
    else e.hp = Math.max(0, e.hp - dmg);
  } else e.hp -= dmg;
  floaters.add(at, String(Math.max(1, Math.round(dmg))), fromAlly ? 'ally' : cls, 0.8);
  if (e.broken <= 0 && frac > 0) {
    e.frac += frac;
    if (e.frac >= (kind === 'warden' ? e.fracCap : e.fracCap)) breakEnemy(kind, e, at);
  }
  if (kind === 'warden') checkPhase();
  if (kind === 'hound' && e.hp <= 0 && e.alive) killHound(e);
}

function breakEnemy(kind, e, at) {
  e.broken = COMBAT.broken_seconds;
  e.frac = 0;
  floaters.add(at.clone().add(new V3(0, 0.8, 0)), 'BREAK!', 'callout break', 1.1);
  sfx.breakSfx();
  hitstop(0.08); shake.add(0.35);
  particles.emit(at, 30, { speed: 8, color: 0xffb04a, life: 0.7, size: 0.22, spread: 1.4 });
  if (kind === 'warden') {
    e.breaks++;
    e.fracCap = Rules.fractureCapAfter(e.fracBase, e.breaks, e.phase === 'p3');
    cancelWardenAttack();
    wardenRig.tiltTarget.set(0.18, 0, 0); // bell-local: the crown dips toward its crack (and you)
    wardenRig.liftTarget = 1.9;
    wardenRig.shake = 1;
    sfx.toll(98, { amp: 0.25, crack: 1, length: 0.5 });
    if (!G.beats.firstBreak) {
      G.beats.firstBreak = true;
      sys(`<b>BREAK</b> — the Warden staggers for ${COMBAT.broken_seconds}s.<br>[E] <b>Gold Seam</b> lays gold in the crack · ${CANON.tsugu.goldSeamCost} grains`);
    }
    // the crack sheds gilt: 50% in phases I–II, always in phase III
    if (e.phase === 'p3' || Math.random() < 0.5) dropOrb(wardenSurfacePoint(P.pos, 0).setY(0), e.phase === 'p3' ? 2 : 1 + (Math.random() < 0.5 ? 1 : 0));
    if (e.phase === 'p3' && P.gilt < CANON.tsugu.goldSeamCost && !P.pellGift) {
      P.pellGift = true;
      say('pell', 'Take it — four grains! I am charging interest!');
      later(0.4, () => giltDelta(4, 'pell'));
    }
  }
}

function doSeam() {
  if (!canAct() || P.cd.seam > 0) return;
  if (P.tremor > 0) { hud.prompt('<kbd>TREMOR</kbd> your hands won\'t hold a seam'); later(1.2, () => hud.prompt(null)); return; }
  const cost = CANON.tsugu.goldSeamCost;
  const t = nearestTarget(SEAM_REACH, (t) => t.ref.broken > 0);
  if (!t) {
    const any = nearestTarget(99, (t) => t.ref.broken > 0);
    hud.prompt(any ? 'Get closer to the break' : 'Nothing is broken yet — <kbd>J</kbd> Tap to build Fracture');
    later(1.1, () => hud.prompt(null));
    return;
  }
  if (P.gilt < cost) { hud.prompt(`Not enough gilt — a seam costs ${cost} grains`); later(1.2, () => hud.prompt(null)); return; }
  if (t.kind === 'warden' && W.phase === 'p3' && PH.p3.seal_requires === 'hairline_sight' && !P.sightOpen) {
    hud.prompt('Open <kbd>Q</kbd> Hairline Sight — the seam must follow the crack');
    G.beats.sealNeedsSight = true;
    later(1.4, () => hud.prompt(null));
    return;
  }
  giltDelta(-cost, 'seam');
  P.cd.seam = SK.gold_seam.cooldown;
  P.strain += SK.gold_seam.strain;
  P.sinceSkill = 0;
  P.yaw = yawTo(P.pos, t.pos);
  P.action = { type: 'cast', t: 0, dur: 0.55, hit: false, target: t };
  tsugu.play('cast', 0.55);
  G.stats.seams++;
}

function resolveSeam(t) {
  const e = t.ref;
  const burst = Rules.seamBurst(P.power, e.armor);
  const at = t.kind === 'warden' ? wardenSurfacePoint(P.pos, 3.4) : e.pos.clone().add(new V3(0, 0.9, 0));
  sfx.seam();
  hud.screenFlash(0.45, 220);
  hitstop(0.11); shake.add(0.5);
  // gold ribbon + dust
  for (let k = 0; k < 3; k++) waves.add({ x: at.x, z: at.z, r0: 0.3, r1: 4 + k * 2, speed: 9 + k * 3, width: 0.25, color: 0xffd36a, intensity: 3, y: 0.1 + k * 0.02 });
  particles.emit(at, 60, { speed: 6, color: 0xffd36a, life: 1.1, size: 0.24, gravity: -2, spread: 1.2, up: 1.5, intensity: 2.6 });
  particles.emit(P.pos.clone().add(new V3(0, 1.1, 0)), 20, { speed: 3, color: 0xffe9a8, life: 0.6, size: 0.16, dir: tmp.subVectors(at, P.pos).normalize().multiplyScalar(2) });
  e.sealed = 8;
  if (t.kind === 'warden') {
    floaters.add(at.clone().add(new V3(0, 1.2, 0)), 'SEALED', 'callout seal', 1.2);
    if (W.phase === 'p3' && PH.p3.seal_requires === 'hairline_sight' && !P.sightOpen) {
      // canon: the seal only counts if the Sight is open when the gold lands
      floaters.add(at.clone().add(new V3(0, 2.0, 0)), 'OFF THE CRACK', 'callout', 1.2);
      hud.prompt('The gold wandered off the crack — keep <kbd>Q</kbd> Hairline Sight open');
      later(1.6, () => hud.prompt(null));
      damageEnemy('warden', W, burst, 0, at, 'big');
    } else if (W.phase === 'p3') {
      W.seals++;
      wardenRig.segs[W.seals - 1].material = wardenRig.goldSeam;
      W.broken = 0; W.frac = 0;
      wardenRig.tiltTarget.set(0, 0, 0); wardenRig.liftTarget = 2.6;
      sys(`Seal <b>${W.seals} / ${PH.p3.requires_seals}</b> — the crack takes gold.`, {}, 0.1);
      damageEnemy('warden', W, burst, 0, at, 'big');
      if (W.seals >= PH.p3.requires_seals) win();
      else { W.gcd = 1.0; }
    } else {
      damageEnemy('warden', W, burst, 0, at, 'big');
    }
  } else {
    damageEnemy('hound', e, burst, 0, at, 'big');
  }
}

function doBind() {
  if (!canAct() || P.cd.bind > 0) return;
  if (P.tremor > 0) return;
  const t = nearestTarget(8);
  if (!t) { hud.prompt('Nothing in reach to bind'); later(1, () => hud.prompt(null)); return; }
  P.cd.bind = SK.urushi_bind.cooldown;
  P.strain += SK.urushi_bind.strain;
  P.sinceSkill = 0;
  P.yaw = yawTo(P.pos, t.pos);
  tsugu.play('bind', 0.4);
  sfx.bind();
  const e = t.ref;
  e.rooted = SK.urushi_bind.root_seconds;
  const base = t.pos.clone();
  // lacquer strands erupting around the target's feet
  const n = t.kind === 'warden' ? 4 : 1;
  for (let k = 0; k < n; k++) {
    const p = t.kind === 'warden' ? wardenRig.legs[k].planted.clone() : base.clone();
    particles.emit(p.setY(0.2), 26, { speed: 3.5, color: 0x5a0c06, life: 1.3, size: 0.3, gravity: -4, up: 2.5, spread: 0.5, intensity: 1.0 });
    particles.emit(p, 8, { speed: 2, color: 0xffc85a, life: 0.8, size: 0.12, up: 2, intensity: 2.2 });
    waves.add({ x: p.x, z: p.z, r0: 0.2, r1: 2.2, speed: 6, width: 0.4, color: 0x8a1a0a, intensity: 1.6 });
  }
  if (e.atk && e.atk.state === 'wind') {
    cancelAttackOf(t.kind, e);
    floaters.add(t.kind === 'warden' ? wardenSurfacePoint(P.pos, 4.5) : base.clone().setY(1.6), 'SWING BOUND', 'callout seal', 1.1);
    if (!G.beats.bindTip) { G.beats.bindTip = true; sys('<b>Urushi Bind</b> — lacquer cancels a wind-up and roots the target.'); }
  } else floaters.add(t.kind === 'warden' ? wardenSurfacePoint(P.pos, 4) : base.clone().setY(1.6), 'BOUND', 'callout', 0.9);
}

function doSight() {
  if (P.dead || P.cd.sight > 0 || P.tremor > 0 || G.mode !== 'play') return;
  P.sightOpen = !P.sightOpen;
  P.cd.sight = SK.hairline_sight.cooldown;
  sfx.tap(true, true);
}

function doYobi() {
  if (!canAct()) return;
  if (!P.yobi.unlocked) { hud.prompt('Locked — a hidden condition has not been met'); later(1.2, () => hud.prompt(null)); return; }
  if (P.yobi.used) return;
  if (P.gilt < SK.yobitsugi.gilt) { hud.prompt(`Yobitsugi needs ${SK.yobitsugi.gilt} grains`); later(1.2, () => hud.prompt(null)); return; }
  if (P.tremor > 0) return;
  P.yobi.used = true;
  P.yobi.t = SK.yobitsugi.duration;
  giltDelta(-SK.yobitsugi.gilt, 'yobi');
  P.strain += SK.yobitsugi.strain;
  P.sinceSkill = 0;
  tsugu.play('cast', 0.8);
  P.action = { type: 'yobi', t: 0, dur: 0.8 };
  hud.prompt(null);
  sfx.seam(); later(0.25, () => sfx.seam());
  hud.screenFlash(0.8, 500);
  hitstop(0.18); shake.add(0.6);
  // five vessels fly to her hands
  const hands = P.pos.clone().add(new V3(0, 1.1, 0));
  const sources = [allies.odran.pos, allies.pell.pos, allies.iseul.pos, allies.cassian.pos, P.pos];
  const cols = [0xb8c4d0, 0xe0b070, 0x4a7a86, 0xf4f8ff, 0x8fae6a];
  sources.forEach((s, i) => {
    const from = s.clone().add(new V3(0, 1.2, 0));
    const dir = hands.clone().sub(from);
    particles.emit(from, 34, { speed: dir.length() * 1.6, dir: dir.normalize().multiplyScalar(3), spread: 0.15, up: 0.1, gravity: 0, drag: 0.4, color: cols[i], life: 0.6, size: 0.22, intensity: 2.4 });
  });
  particles.emit(hands, 90, { speed: 7, color: 0xffd36a, life: 1.2, size: 0.25, gravity: -1, spread: 1.4, up: 1.2, intensity: 3 });
  waves.add({ x: P.pos.x, z: P.pos.z, r0: 0.5, r1: 14, speed: 16, width: 0.6, color: 0xffd36a, intensity: 3 });
  later(0.3, () => { tsugu.p.props.hammer.visible = false; tsugu.p.props.blade.visible = true; });
  sys(`<b>YOBITSUGI</b> — five vessels, one blade<br>×${SK.yobitsugi.power_mult} power · ×${SK.yobitsugi.fracture_mult} fracture · ${SK.yobitsugi.duration}s`, { big: true, ms: 3000 });
  say('tsugu', 'Hearthward. Pell\'s strut. The Lantern\'s dark pane. Assay\'s tip. Jii-chan\'s shard.', 0.2);
  say('tsugu', 'No one\'s original. Everyone\'s.', 2.4);
}

function doRoll(dir) {
  if (P.dead || P.roll || P.cd.roll > 0 || G.mode !== 'play' || G.stage === 'awaken') return;
  const d = dir.lengthSq() > 0.01 ? dir.clone().normalize() : new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  P.roll = { t: 0, dur: 0.42, dir: d };
  P.iframes = 0.34;
  P.cd.roll = 0.72;
  P.yaw = Math.atan2(d.x, d.z);
  P.action = null;
  tsugu.play('roll', 0.42);
  sfx.roll();
  particles.emit(P.pos.clone().setY(0.1), 10, { speed: 2, color: 0x9a8a7a, life: 0.5, size: 0.3, gravity: 1, up: 0.3, intensity: 0.6 });
}

function hurtPlayer(raw, from, label) {
  if (P.dead || P.iframes > 0 || P.invuln > 0 || G.mode !== 'play') return false;
  const dmg = Rules.damageTaken(raw, P.guard, G.storyMode);
  P.vigor -= dmg;
  P.invuln = 0.5;
  G.stats.hitsTaken++;
  tsugu.hit();
  hud.hurtFlash();
  sfx.hurt();
  shake.add(0.45); hitstop(0.06);
  floaters.add(P.pos.clone().add(new V3(0, 2.0, 0)), '−' + Math.round(dmg), 'hurt', 0.9);
  if (from) { const k = tmp.subVectors(P.pos, from).setY(0).normalize(); P.vel.addScaledVector(k, 9); }
  if (label) floaters.add(P.pos.clone().add(new V3(0, 2.6, 0)), label, 'small', 1.0);
  if (P.vigor <= 0) { P.vigor = 0; lose('fall'); }
  return true;
}

/* ------------------------------------------------------------------ *
 *  Hounds                                                              *
 * ------------------------------------------------------------------ */
function updateHounds(dt) {
  for (const h of hounds) {
    if (!h.alive) {
      h.deadT += dt;
      h.rig.root.position.y = -h.deadT * 0.6;
      h.rig.root.rotation.z += dt * 2;
      if (h.deadT > 1.2) h.rig.root.visible = false;
      continue;
    }
    if (h.delay > 0) { h.delay -= dt; h.rig.root.visible = h.delay < 0.4; h.pos.y = Math.min(0, -h.delay * 2); }
    else h.pos.y = 0;
    h.broken = Math.max(0, h.broken - dt);
    h.rooted = Math.max(0, h.rooted - dt);
    h.sealed = Math.max(0, h.sealed - dt);
    let speed = 0;
    const toP = tmp.subVectors(P.pos, h.pos).setY(0);
    const d = toP.length();
    if (h.atk) {
      h.atk.t += dt;
      if (h.atk.state === 'wind') {
        if (h.atk.t >= 0.55) { h.atk.state = 'lunge'; h.atk.t = 0; teles.remove(h.atk.tele); sfx.bark(); }
      } else if (h.atk.state === 'lunge') {
        const f = new V3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
        if (!h.rooted) h.pos.addScaledVector(f, dt * 11);
        speed = 8;
        if (h.atk.t >= 0.18) {
          h.atk.state = 'rec'; h.atk.t = 0;
          // hit test: inside the lunge sector
          const dd = flatDist(h.pos, P.pos);
          const ang = Math.abs(angDiff(yawTo(h.pos, P.pos), h.yaw));
          if (dd < 1.9 && ang < 0.9) hurtPlayer(HOUND.attack * (h.sealed > 0 ? 0.75 : 1), h.pos);
        }
      } else if (h.atk.t >= 0.4) { h.atk = null; h.atkT = HOUND.attack_interval + Math.random() * 0.6; }
    } else if (h.delay <= 0 && h.broken <= 0 && !P.dead) {
      h.atkT -= dt;
      const want = yawTo(h.pos, P.pos);
      if (!h.rooted) h.yaw = dampAngle(h.yaw, want, 8, dt);
      if (d > 1.7 && !h.rooted) {
        toP.normalize();
        h.pos.addScaledVector(toP, dt * 4.6);
        speed = 4.6;
      }
      if (d < 2.4 && h.atkT <= 0) {
        h.atk = { state: 'wind', t: 0, tele: teles.add({ x: h.pos.x, z: h.pos.z, inner: 0.4, outer: 2.6, yaw: h.yaw, arc: 0.6, dur: 0.55, color: 0xff3b1f }) };
      }
    }
    // separation
    for (const o of hounds) if (o !== h && o.alive) {
      const dx = h.pos.x - o.pos.x, dz = h.pos.z - o.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 1.3 && dd > 1e-3) { h.pos.x += dx / dd * (1.3 - dd) * 0.5; h.pos.z += dz / dd * (1.3 - dd) * 0.5; }
    }
    collide(h.pos, 0.6, 'hound');
    h.rig.root.position.copy(h.pos);
    h.rig.root.rotation.y = h.yaw;
    const ak = h.atk && h.atk.state === 'wind' ? -0.5 * (h.atk.t / 0.55) : (h.atk && h.atk.state === 'lunge' ? h.atk.t / 0.18 : 0);
    animateHound(h.rig, dt, speed, ak, h.broken > 0, G.t);
    h.rig.hairMat.opacity = P.sightOpen ? 0.9 : 0;
    const fl = h.broken > 0 ? 0.6 + Math.sin(G.t * 30) * 0.3 : 0;
    for (const m of h.rig.mats) m.emissive.setRGB(fl * 0.8, fl * 0.4, fl * 0.1);
  }
  if (G.stage === 'hounds' && hounds.length && hounds.every((h) => !h.alive) && !G.beats.houndsDone) {
    G.beats.houndsDone = true;
    say('iseul', 'Too easy. That means the bell is listening.', 0.4);
    later(1.6, beginAwakening);
  }
}

function killHound(h) {
  h.alive = false;
  h.deadT = 0;
  if (h.atk && h.atk.tele) teles.remove(h.atk.tele);
  const at = h.pos.clone().setY(0.8);
  particles.emit(at, 40, { speed: 7, color: 0xb07a3c, life: 0.9, size: 0.22, spread: 1.3, intensity: 1.6 });
  particles.emit(at, 16, { speed: 5, color: 0xffb04a, life: 0.6, size: 0.18 });
  sfx.breakSfx();
  shake.add(0.2);
  if (Math.random() < 0.6) dropOrb(h.pos.clone(), 1 + (Math.random() < 0.5 ? 1 : 0));
}

function cancelAttackOf(kind, e) {
  if (kind === 'warden') cancelWardenAttack(1.5);
  else if (e.atk) { if (e.atk.tele) teles.remove(e.atk.tele); e.atk = null; e.atkT = 1.2; }
}

/* ------------------------------------------------------------------ *
 *  Gilt orbs                                                           *
 * ------------------------------------------------------------------ */
const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.5), toneMapped: false });
function dropOrb(pos, amount) {
  const mesh = new THREE.Mesh(orbGeo, orbMat);
  mesh.scale.setScalar(0.8 + amount * 0.35);
  scene.add(mesh);
  const p = pos.clone(); p.y = 0;
  const r = Math.hypot(p.x, p.z); if (r > ARENA_RADIUS - 1) p.multiplyScalar((ARENA_RADIUS - 1) / r);
  orbs.push({ mesh, pos: p, amount, t: 0 });
}
function updateOrbs(dt) {
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.t += dt;
    const d = flatDist(o.pos, P.pos);
    if (d < 3.2 && !P.dead) { const k = tmp.subVectors(P.pos, o.pos).setY(0).normalize(); o.pos.addScaledVector(k, dt * (9 - d * 2)); }
    o.mesh.position.set(o.pos.x, 0.55 + Math.sin(o.t * 4) * 0.12, o.pos.z);
    o.mesh.rotation.y += dt * 3;
    if (Math.random() < dt * 8) particles.emit(o.mesh.position, 1, { speed: 0.6, color: 0xffd36a, life: 0.6, size: 0.1, gravity: 1.5, up: 1 });
    if (d < 1.1 && !P.dead) {
      giltDelta(o.amount, 'orb');
      sfx.pickup();
      particles.emit(o.mesh.position, 14, { speed: 3, color: 0xffe08a, life: 0.5, size: 0.14 });
      scene.remove(o.mesh); orbs.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ *
 *  The Cracked Warden                                                  *
 * ------------------------------------------------------------------ */
function beginAwakening() {
  G.stage = 'awaken'; G.stageT = 0;
  hud.prompt(null);
  sys('[Floor Guardian] <b>THE CRACKED WARDEN</b> has woken.', { big: true, ms: 3200 });
  sfx.toll(55, { amp: 0.5, crack: 0.9, length: 1.3 });
  world.ringBells(1.5);
  shake.add(0.4);
  say('iseul', 'This is where it ends. Every time.', 0.9);
  say('tsugu', 'Then let\'s hear what it sounds like when it doesn\'t.', 2.6);
}

function updateAwakening(dt) {
  const k = Math.min(1, G.stageT / 3.2);
  if (G.stageT > 0.6 && !G.beats.chainsSnap) {
    G.beats.chainsSnap = true;
    for (const c of world.chains) { particles.emit(c.position.clone().setY(c.position.y - 1.5), 20, { speed: 5, color: 0xffb060, life: 0.8, size: 0.16 }); c.visible = false; }
    sfx.breakSfx();
  }
  if (G.stageT > 0.6) {
    wardenRig.liftTarget = 2.6;
    wardenRig.folded = Math.max(0, 1 - (G.stageT - 0.6) / 1.4);
  }
  if (G.stageT > 2.0 && !G.beats.landed) {
    G.beats.landed = true;
    W.awake = true;
    wardenRig.plantFeet();
    sfx.toll(61, { amp: 0.7, crack: 0.8, length: 1.2 });
    shake.add(0.8); hitstop(0.08);
    waves.add({ x: 0, z: 0, r0: 4.5, r1: 24, speed: 22, width: 0.8, color: 0xffd9a0, intensity: 2.2 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; particles.emit(new V3(Math.sin(a) * 5, 0.2, Math.cos(a) * 5), 8, { speed: 5, color: 0xb8a490, life: 1.2, size: 0.45, gravity: 0.5, up: 0.6, intensity: 0.7 }); }
    world.ringBells(2);
  }
  if (k >= 1) {
    G.stage = 'boss'; G.stageT = 0;
    W.phase = 'p1'; resetPhaseTimers('p1'); W.gcd = 1.2;
    hud.prompt('Tap the bronze <kbd>J</kbd> · open <kbd>Q</kbd> to hit the hairlines · roll <kbd>Space</kbd> out of red');
    later(6, () => hud.prompt(null));
    say('odran', 'Ring means out. Arc means behind it.', 1.0);
  }
}

function checkPhase() {
  const f = W.hp / W.maxHp;
  if (W.phase === 'p1' && f <= PH.p1.hp_above) enterPhase('p2');
  else if (W.phase === 'p2' && f <= PH.p2.hp_above) enterPhase('p3');
  if (W.phase === 'p2' && f <= 0.45 && !allies.cassian.active) cassianArrives();
}

function enterPhase(ph) {
  W.phase = ph;
  cancelWardenAttack(0);
  resetPhaseTimers(ph);
  W.gcd = 2.2;
  sfx.toll(ph === 'p3' ? 49 : 58, { amp: 0.7, crack: 1.0, length: 1.4 });
  world.ringBells(2.5);
  shake.add(0.7);
  if (ph === 'p2') {
    sys(`Phase II — <b>${PH.p2.name.toUpperCase()}</b><br>Its toll now breaks what it touches. Roll <i>through</i> the ring.`, { big: true, ms: 3400 });
    later(1.6, () => {
      // Pell's pack frame — seamed in chapter two — shatters (canon E32)
      const fr = allies.pell.anim.p.props.frame;
      fr.rotation.set(0.5, 0.3, -0.4);
      particles.emit(allies.pell.pos.clone().setY(1.3), 18, { speed: 4, color: 0xc49a62, life: 0.8, size: 0.16, intensity: 1.2 });
      say('pell', 'My frame — the seam went! It\'s in pieces!');
    });
    say('odran', 'Through the ring. Not away.', 3.4);
  }
  if (ph === 'p3') {
    W.hp = Math.max(1, W.hp);
    W.broken = 0; W.frac = 0; W.fracCap = W.fracBase;
    wardenRig.tiltTarget.set(0, 0, 0); wardenRig.liftTarget = 3.4;
    wardenRig.crackHot.color.setRGB(4, 2.2, 0.8);
    wardenRig.heart.color.set(0xffc070);
    W.hour = PH.p3.timer_seconds; W.hourRunning = false;
    if (!allies.cassian.active) cassianArrives(true);
    sys(`<b>THE UNRUNG HOUR</b> — ${PH.p3.requires_seals} seals in ${PH.p3.timer_seconds}s${PH.p3.seal_requires === 'hairline_sight' ? '<br>Seal the crack with your Sight open' : ''}`, { big: true, ms: 3200 });
    later(1.3, () => {
      say('cassian', 'Ishiyama! Catch. Consider it an investment.');
      const from = allies.cassian.pos.clone().setY(1.6);
      particles.emit(from, 30, { speed: 6, dir: tmp.subVectors(P.pos, from).normalize().multiplyScalar(3), color: 0xffd36a, life: 0.6, size: 0.2, gravity: -2 });
      later(0.45, () => giltDelta(CANON.belfry.purseGilt, 'purse'));
    });
    later(2.7, () => {
      P.yobi.unlocked = true;
      hud.flashSlot('yobi');
      sys('Hidden condition: <b>FIVE VESSELS, ONE SEAM</b><br>[Yobitsugi — Borrowed Shards] unlocked', { big: true, ms: 3400 });
      hud.prompt('<kbd>F</kbd> Yobitsugi — join the five broken vessels');
      say('tsugu', 'Jii-chan... borrowed shards. Of course.', 0.8);
      W.hourRunning = true;
    });
  }
}

function cassianArrives(instant = false) {
  const c = allies.cassian;
  c.active = true;
  c.anim.root.visible = true;
  c.pos.copy(world.stairs).add(new V3(1.8, 0, -1.5));
  if (!instant) {
    say('cassian', 'You\'re spending rent money on a bell, Ishiyama. How very you.');
    say('iseul', 'Reyl. You\'re late.', 2.0);
    say('cassian', 'I\'m never late. I\'m priced in.', 3.4);
  }
  // the next Dissonant Toll breaks the lantern and Assay (canon E33)
  G.beats.vesselsPending = true;
}

function cancelWardenAttack(retry = 1.0) {
  const a = W.atk;
  if (!a) return;
  if (a.tele) teles.remove(a.tele);
  if (a.ghost) teles.remove(a.ghost);
  W.timers[a.id] = retry;
  W.atk = null;
  Object.assign(wardenRig.tongueTarget, { yaw: 0, base: 0, elbow: 0, stretch: 1 }); wardenRig.tongueRate = 6;
  if (!W.broken) { wardenRig.liftTarget = W.phase === 'p3' ? 3.0 : 2.6; wardenRig.tiltTarget.set(0, 0, 0); }
}

function startWardenAttack(def) {
  const tele = def.telegraph;
  const a = { id: def.id, def, t: 0, state: 'wind', dur: tele, yaw: W.yaw };
  if (def.id === 'toll_slam') {
    a.tele = teles.add({ x: W.pos.x, z: W.pos.z, inner: 0, outer: RING_R, dur: tele, color: 0xff3b1f });
    wardenRig.liftTarget = 4.4;
  } else if (def.id === 'tongue_sweep') {
    a.tele = teles.add({ x: W.pos.x, z: W.pos.z, inner: SWEEP.inner, outer: SWEEP.outer, yaw: W.yaw, arc: SWEEP.half, dur: tele, color: 0xff5a1f });
    // rear the telescoping tongue out to one side, fully extended
    Object.assign(wardenRig.tongueTarget, { yaw: -1.2, base: -1.0, elbow: -0.15, stretch: 4.8 }); wardenRig.tongueRate = 5;
    wardenRig.liftTarget = 3.0;
  } else if (def.id === 'dissonant_toll') {
    a.tele = teles.add({ x: W.pos.x, z: W.pos.z, inner: WARDEN_R, outer: WARDEN_R + 2.2, dur: tele, color: 0xb98cff });
    wardenRig.shake = 1.2;
    Object.assign(wardenRig.tongueTarget, { yaw: 0, base: 0.9, elbow: -2.5, stretch: 1.3 }); wardenRig.tongueRate = 5;
  }
  if (W.lanternMark) { teles.remove(W.lanternMark); W.lanternMark = null; }
  W.atk = a;
}

function wardenImpact(a) {
  const def = a.def;
  const sealedK = W.sealed > 0 ? 0.75 : 1;
  if (a.tele) teles.remove(a.tele);
  if (def.id === 'toll_slam') {
    wardenRig.liftTarget = 1.7;
    later(0.25, () => { if (!W.broken) wardenRig.liftTarget = W.phase === 'p3' ? 3.0 : 2.6; });
    sfx.toll(W.phase === 'p3' ? 52 : 65, { amp: 0.65, crack: 0.7, length: 0.9 });
    shake.add(0.65); hitstop(0.05);
    world.ringBells(1);
    waves.add({ x: W.pos.x, z: W.pos.z, r0: WARDEN_R, r1: RING_R + 1.5, speed: 26, width: 1.2, color: 0xffd9a0, intensity: 2.0 });
    for (let i = 0; i < 16; i++) { const an = i / 16 * Math.PI * 2; particles.emit(new V3(W.pos.x + Math.sin(an) * 5.5, 0.2, W.pos.z + Math.cos(an) * 5.5), 4, { speed: 6, dir: new V3(Math.sin(an) * 3, 0.5, Math.cos(an) * 3), color: 0xb8a490, life: 0.9, size: 0.45, gravity: 1, intensity: 0.7 }); }
    if (flatDist(P.pos, W.pos) < RING_R) hurtPlayer(def.damage * sealedK, W.pos);
    allyHitCheck((p) => flatDist(p, W.pos) < RING_R);
  } else if (def.id === 'tongue_sweep') {
    wardenRig.tongueTarget.yaw = 1.25; wardenRig.tongueRate = 16;
    later(0.4, () => { Object.assign(wardenRig.tongueTarget, { yaw: 0, base: 0, elbow: 0, stretch: 1 }); wardenRig.tongueRate = 4; if (!W.broken) wardenRig.liftTarget = W.phase === 'p3' ? 3.0 : 2.6; });
    sfx.whiff(); sfx.toll(130, { amp: 0.2, crack: 0.4, length: 0.3 });
    shake.add(0.35);
    arcs.spawn(new V3(W.pos.x, 1.0, W.pos.z), a.yaw, { radius: 8, width: 6.5, color: 0xffb070, life: 0.3, tilt: 0.0, sweep: SWEEP.half * 2, intensity: 1.4 });
    const inSweep = (p) => {
      const d = flatDist(p, W.pos);
      return d > SWEEP.inner - 0.6 && d < SWEEP.outer && Math.abs(angDiff(yawTo(W.pos, p), a.yaw)) < SWEEP.half;
    };
    if (inSweep(P.pos)) hurtPlayer(def.damage * sealedK, W.pos);
    allyHitCheck(inSweep);
  } else if (def.id === 'dissonant_toll') {
    Object.assign(wardenRig.tongueTarget, { base: -0.3, elbow: -1.6 }); wardenRig.tongueRate = 22;
    later(0.3, () => { Object.assign(wardenRig.tongueTarget, { yaw: 0, base: 0, elbow: 0, stretch: 1 }); wardenRig.tongueRate = 4; });
    sfx.toll(87, { amp: 0.7, crack: 1.0, length: 1.0 });
    sfx.toll(131, { amp: 0.3, crack: 1.0, length: 0.6 });
    shake.add(0.5);
    world.ringBells(3);
    let hit = false;
    const allyHit = new Set();
    waves.add({
      x: W.pos.x, z: W.pos.z, r0: WARDEN_R, r1: 26, speed: 10, width: 1.0, color: 0xc9a8ff, intensity: 2.6,
      onRadius: (r) => {
        const d = flatDist(P.pos, W.pos);
        if (!hit && Math.abs(d - r) < 0.65) {
          if (hurtPlayer(def.damage * sealedK, W.pos, 'YOUR HANDS RING')) { hit = true; P.strain += def.equipment_fracture; }
          else if (P.iframes > 0) { hit = true; floaters.add(P.pos.clone().setY(2.3), 'THROUGH', 'callout seal', 0.8); }
        }
        for (const k of ['odran', 'iseul', 'cassian']) {
          const al = allies[k]; if (!al.active || allyHit.has(k)) continue;
          if (Math.abs(flatDist(al.pos, W.pos) - r) < 0.65) { allyHit.add(k); al.anim.hit(); }
        }
      },
    });
    if (G.beats.vesselsPending) {
      G.beats.vesselsPending = false;
      later(1.0, () => {
        allies.iseul.anim.p.props.lanternGlow.visible = false;
        particles.emit(allies.iseul.pos.clone().setY(1.0), 24, { speed: 4, color: 0x8fe0d4, life: 0.7, size: 0.14 });
        say('iseul', '— the Lantern. It stopped counting.');
      });
      later(2.4, () => {
        allies.cassian.anim.p.props.weapon.scale.set(1, 0.55, 1);
        G.beats.assayBroken = true;
        particles.emit(allies.cassian.pos.clone().setY(1.2), 20, { speed: 5, color: 0xeef4ff, life: 0.6, size: 0.12 });
        say('cassian', 'Assay — ! That was an extremely expensive sentence.');
      });
    }
  }
}

function allyHitCheck(pred) {
  for (const k of ['odran', 'iseul', 'cassian']) {
    const a = allies[k];
    if (a.active && pred(a.pos)) { a.anim.hit(); if (G.t - a.hitLine > 12 && Math.random() < 0.5) { a.hitLine = G.t; say(k, k === 'odran' ? 'Hn. Still standing.' : (k === 'iseul' ? 'Noted.' : 'My coat.')); } }
  }
}

function updateWarden(dt) {
  if (!W.awake) {
    // hanging: sway, groan
    const t = G.t;
    wardenRig.root.position.set(Math.sin(t * 0.4) * 0.15, 0, Math.cos(t * 0.33) * 0.1);
    wardenRig.tiltTarget.set(Math.sin(t * 0.5) * 0.05, 0, Math.cos(t * 0.37) * 0.05);
    if (G.mode === 'play' && G.stage === 'hounds' && Math.floor(t / 7) !== Math.floor((t - dt) / 7)) sfx.toll(55, { amp: 0.12, crack: 0.8, length: 0.6 });
    wardenRig.hairMat.opacity = P && P.sightOpen ? 0.85 : 0;
    wardenRig.update(dt, new V3());
    return;
  }
  W.broken = Math.max(0, W.broken - dt);
  W.rooted = Math.max(0, W.rooted - dt);
  W.sealed = Math.max(0, W.sealed - dt);
  if (W.broken <= 0 && wardenRig.liftTarget < 2.0) { wardenRig.liftTarget = W.phase === 'p3' ? 3.0 : 2.6; wardenRig.tiltTarget.set(0, 0, 0); }
  const vel = new V3();
  if (G.mode === 'play' && G.stage === 'boss' && !P.dead) {
    // p3 clock
    if (W.phase === 'p3' && W.hourRunning) {
      W.hour -= dt;
      if (Math.floor(W.hour) !== Math.floor(W.hour + dt) && W.hour < 10 && W.hour > 0) sfx.tap(true, true);
      if (W.hour <= 0) { lose('bell'); return; }
    }
    if (W.broken <= 0) {
      // face + approach
      const want = yawTo(W.pos, P.pos);
      const turn = (W.phase === 'p1' ? 0.75 : 1.0) * dt;
      if (W.rooted <= 0 && (!W.atk || W.atk.state !== 'wind' || W.atk.id !== 'tongue_sweep')) {
        const da = angDiff(want, W.yaw);
        W.yaw += Math.max(-turn, Math.min(turn, da));
      }
      const d = flatDist(W.pos, P.pos);
      if (W.rooted <= 0 && !W.atk && d > 8.5) {
        const sp = W.phase === 'p1' ? 1.5 : 2.0;
        vel.set(Math.sin(W.yaw) * sp, 0, Math.cos(W.yaw) * sp);
        W.pos.addScaledVector(vel, dt);
        const r = Math.hypot(W.pos.x, W.pos.z);
        if (r > 12) W.pos.multiplyScalar(12 / r);
      }
      // attacks
      for (const id in W.timers) W.timers[id] -= dt * (W.rooted > 0 ? 0 : 1);
      if (W.atk) {
        W.atk.t += dt;
        if (W.atk.state === 'wind' && W.atk.t >= W.atk.dur) { W.atk.state = 'rec'; W.atk.t = 0; wardenImpact(W.atk); }
        else if (W.atk.state === 'rec' && W.atk.t >= 0.7) { W.timers[W.atk.id] = W.atk.def.interval; W.atk = null; W.gcd = W.phase === 'p1' ? 0.9 : 0.6; }
      } else {
        W.gcd -= dt;
        if (W.gcd <= 0 && W.rooted <= 0) {
          const defs = PH[W.phase].attacks;
          const ready = (id) => defs.find((x) => x.id === id && W.timers[id] <= 0);
          const inFront = Math.abs(angDiff(yawTo(W.pos, P.pos), W.yaw)) < SWEEP.half * 0.9 && d < SWEEP.outer && d > SWEEP.inner - 1;
          let pick = ready('dissonant_toll');
          if (!pick && d < RING_R + 0.5) pick = ready('toll_slam');
          if (!pick && inFront && W.sealed <= 0) pick = ready('tongue_sweep');
          if (pick) startWardenAttack(pick);
        }
        // Counting Lantern (Iseul): marks the next ring 1.5s early while it still burns
        const lanternLit = allies.iseul.anim.p.props.lanternGlow.visible;
        const slam = PH[W.phase].attacks.find((x) => x.id === 'toll_slam');
        if (lanternLit && slam && !W.lanternMark && W.timers.toll_slam > 0 && W.timers.toll_slam < 1.5 && d < RING_R + 2) {
          W.lanternMark = teles.add({ x: W.pos.x, z: W.pos.z, inner: RING_R - 0.35, outer: RING_R, dur: 1.5, color: 0x7fd6d0 });
          if (!G.beats.lanternTip) { G.beats.lanternTip = true; say('iseul', 'Ring in one and a half. Count it.'); }
        }
      }
    }
  }
  if (W.lanternMark && !W.atk && (W.timers.toll_slam > 1.6 || flatDist(W.pos, P.pos) > RING_R + 3 || W.broken > 0)) { teles.remove(W.lanternMark); W.lanternMark = null; }
  wardenRig.root.position.copy(W.pos);
  wardenRig.root.rotation.y = W.yaw;
  // visuals: crack heat, hairlines, rooted lacquer
  const heat = W.broken > 0 ? 1.7 + Math.sin(G.t * 30) * 0.45 : (W.phase === 'p3' ? 1.35 + Math.sin(G.t * 6) * 0.3 : 0.85 + Math.sin(G.t * 2.2) * 0.12);
  const sealedTint = W.sealed > 0 && W.phase !== 'p3';
  // ember-orange crack; gold-tinted for a few seconds after a seam
  wardenRig.crackHot.color.setRGB((sealedTint ? 2.2 : 1.9) * heat, (sealedTint ? 1.5 : 0.7) * heat, (sealedTint ? 0.45 : 0.18) * heat);
  wardenRig.heart.intensity = 30 + (W.broken > 0 ? 60 : 0) + (W.phase === 'p3' ? 40 + Math.sin(G.t * 8) * 20 : 0);
  wardenRig.innerGlowMat.opacity = 0.6 + (W.broken > 0 ? 0.4 : 0);
  wardenRig.hairMat.opacity = P.sightOpen ? 0.85 : 0;
  wardenRig.update(dt, vel);
  // footfalls
  for (const l of wardenRig.legs) if (l.justLanded) {
    l.justLanded = false;
    particles.emit(l.planted.clone().setY(0.2), 6, { speed: 3, color: 0xb8a490, life: 0.8, size: 0.4, gravity: 1, up: 0.4, intensity: 0.6 });
    if (flatDist(l.planted, P.pos) < 14) shake.add(0.06);
  }
}

/* ------------------------------------------------------------------ *
 *  Allies                                                              *
 * ------------------------------------------------------------------ */
function updateAllies(dt) {
  for (const k of ['odran', 'iseul', 'cassian', 'pell']) {
    const a = allies[k];
    const an = a.anim;
    if (!a.active) { an.root.visible = false; continue; }
    an.root.visible = true;
    let goal = null, face = null, speed = 0;
    if (k === 'pell') {
      goal = world.stairs.clone().add(tmp2.copy(world.stairs).setY(0).normalize().multiplyScalar(-2.6)).add(new V3(1.2, 0, 0));
      face = W.awake ? W.pos : P.pos;
    } else if (G.stage === 'hounds') {
      const tgt = hounds.filter((h) => h.alive && h.delay <= 0).sort((x, y) => flatDist(x.pos, a.pos) - flatDist(y.pos, a.pos))[0];
      if (tgt) {
        goal = tgt.pos.clone().add(tmp.subVectors(a.pos, tgt.pos).setY(0).normalize().multiplyScalar(1.6));
        face = tgt.pos;
        a.atkT -= dt;
        if (flatDist(a.pos, tgt.pos) < 2.1 && a.atkT <= 0) {
          a.atkT = a.def.swing * 1.3;
          an.play('tap', 0.32);
          later(0.12, () => { if (tgt.alive) { const dmg = Rules.hitDamage({ power: a.def.power, mult: a.def.mult, armor: tgt.armor, broken: tgt.broken > 0 }) * 0.5; damageEnemy('hound', tgt, dmg, a.def.frac * 0.5, tgt.pos.clone().setY(1), 'ally', true); sfx.tap(false); } });
        }
      } else { goal = P.pos.clone().add(new V3(k === 'odran' ? -2 : 2, 0, 1.5)); face = W.pos; }
    } else if (W.awake) {
      // flank the Warden relative to Tsugu; step out of any live telegraph
      const pAng = Math.atan2(P.pos.x - W.pos.x, P.pos.z - W.pos.z);
      const ang = pAng + a.def.off;
      let rad = W.broken > 0 ? WARDEN_R + 0.9 : 6.0;
      const a2 = W.atk;
      if (a2 && a2.state === 'wind') {
        if (a2.id === 'toll_slam') rad = RING_R + 1.4;
        if (a2.id === 'tongue_sweep' && Math.abs(angDiff(ang, a2.yaw)) < SWEEP.half + 0.2) rad = Math.max(rad, 4.0);
      }
      goal = new V3(W.pos.x + Math.sin(ang) * rad, 0, W.pos.z + Math.cos(ang) * rad);
      face = W.pos;
      a.atkT -= dt;
      const edge = flatDist(a.pos, W.pos) - WARDEN_R;
      if (edge < 1.8 && a.atkT <= 0 && G.stage === 'boss' && (!a2 || a2.state !== 'wind')) {
        a.atkT = a.def.swing * (W.broken > 0 ? 0.7 : 1);
        an.play('tap', 0.32);
        later(0.12, () => {
          if (!W.awake || G.mode !== 'play') return;
          const d = a.def;
          // Cassian's Assay loses half its power once its tip breaks (canon E33)
          const power = d.power * (k === 'cassian' && G.beats.assayBroken ? 0.5 : 1);
          const dmg = Rules.hitDamage({ power, mult: d.mult, armor: W.armor, hairline: d.hairline, broken: W.broken > 0 });
          const frac = Rules.hitFracture({ fracture: d.frac, hairline: d.hairline });
          const at = wardenSurfacePoint(a.pos, 2.2 + Math.random() * 2);
          damageEnemy('warden', W, dmg, frac, at, 'ally', true);
          particles.emit(at, 5, { speed: 4, color: 0xfff0d0, life: 0.3, size: 0.12 });
          sfx.tap(true, false);
        });
      }
    }
    if (goal) {
      const to = tmp.subVectors(goal, a.pos).setY(0);
      const dist = to.length();
      if (dist > 0.3) { to.normalize(); const sp = Math.min(5.5, dist * 3); a.pos.addScaledVector(to, sp * dt); speed = sp; }
    }
    collide(a.pos, 0.45, k);
    if (face) a.yaw = dampAngle(a.yaw, yawTo(a.pos, face), 8, dt);
    an.speed = speed;
    an.guard = k === 'odran' && W.atk && W.atk.state === 'wind';
    an.root.position.copy(a.pos);
    an.root.rotation.y = a.yaw;
    an.update(dt);
  }
}

/* ------------------------------------------------------------------ *
 *  Win / lose                                                          *
 * ------------------------------------------------------------------ */
function win() {
  G.mode = 'won';
  W.hourRunning = false;
  cancelWardenAttack(99);
  for (const t of [...teles.list]) teles.remove(t);
  hitstop(0.3);
  hud.screenFlash(1, 900);
  shake.add(0.9);
  sfx.toll(65, { amp: 0.6, crack: 0, length: 1.8 }); // no beat: the crack is mended
  world.ringBells(1.2);
  wardenRig.liftTarget = 1.5; wardenRig.tiltTarget.set(0.12, 0, 0);
  wardenRig.heart.color.set(0xffe2a0);
  wardenRig.crackHot.color.setRGB(3, 2.3, 0.9);
  wardenRig.segs.forEach((s) => (s.material = wardenRig.goldSeam));
  particles.emit(new V3(W.pos.x, 5, W.pos.z), 160, { speed: 9, color: 0xffd36a, life: 2, size: 0.3, gravity: -1.5, spread: 1.5, up: 1.5, intensity: 3 });
  tsugu.play('cheer', 3);
  for (const k of ['pell', 'odran', 'cassian']) allies[k].anim.play('cheer', 3);
  const T = CANON.tiers.bronze;
  sys('<b>The Cracked Warden yields.</b> It does not die — it listens.<br>Re-appraised: <b>HEIRLOOM</b>', { big: true, ms: 3400 }, 0.4);
  later(2.0, () => {
    P.value = CANON.belfry.endValue; P.tierName = CANON.belfry.endTier;
    P.maxVigor = T.vigor; P.vigor = Math.min(T.vigor, P.vigor + 20); P.strainCap = T.strain_cap + (CANON.boon.effect.strain_cap || 0); P.power = T.power; P.guard = T.guard;
    hud.popup(`Value <b>+${CANON.belfry.wardenValue} → ${CANON.belfry.endValue} Marks</b> · Tier ascended: <b>${CANON.belfry.endTier.toUpperCase()}</b>`, { big: true, ms: 3200 });
    sfx.seam();
  });
  say('iseul', 'Four times. And this is the one where it stops.', 3.2);
  later(5.0, () => showEnd(true));
}

function lose(kind) {
  if (G.mode !== 'play') return;
  G.mode = 'lost';
  P.dead = kind === 'fall';
  cancelWardenAttack(99);
  for (const t of [...teles.list]) teles.remove(t);
  if (kind === 'bell') {
    sfx.toll(41, { amp: 0.9, crack: 1, length: 2 }); sfx.toll(46, { amp: 0.6, crack: 1, length: 2 });
    hud.screenFlash(1, 1400); shake.add(1);
    world.ringBells(4);
    waves.add({ x: W.pos.x, z: W.pos.z, r0: WARDEN_R, r1: 40, speed: 30, width: 2, color: 0xffffff, intensity: 3 });
    tsugu.down = true;
  } else {
    tsugu.down = true;
    sfx.toll(55, { amp: 0.4, crack: 0.9, length: 1 });
  }
  later(2.4, () => showEnd(false, kind));
}

function showEnd(won, kind) {
  const el = (id) => document.getElementById(id);
  const time = Math.max(0, G.t - G.stats.startT);
  const mm = Math.floor(time / 60), ss = Math.floor(time % 60).toString().padStart(2, '0');
  el('end-kicker').textContent = won ? '鑑定 · THE APPRAISAL' : 'THE LEDGER CLOSES';
  if (!hud.jp) el('end-kicker').textContent = won ? 'THE APPRAISAL' : 'THE LEDGER CLOSES';
  el('end-title').textContent = won ? 'THE WARDEN YIELDS' : (kind === 'bell' ? 'THE FIFTH BELL RINGS' : 'TSUGU FALLS');
  el('end-sub').textContent = won
    ? 'Three seams of gold close the crack mouth-to-crown. The bell is not destroyed — it is mended, and it is worth more broken-and-mended than it ever was whole.'
    : (kind === 'bell' ? 'The Unrung Hour runs out. In this timeline, as in Iseul\'s other three, the floor comes down.' : 'The bronze keeps its note. Break it, then mend it — and roll out of the red.');
  el('end-tier').innerHTML = won ? `<span class="tierup">BRONZE</span>` : '';
  const rows = won ? [
    ['Re-appraisal', '<span class="hl">Heirloom</span>'],
    ['Value', `+${CANON.belfry.wardenValue} → ${CANON.belfry.endValue} Marks`],
    ['Gilt remaining', `${P.gilt} grains`],
    ...(G.staged ? [] : [
      ['Gilt spent', `${G.stats.giltSpent} grains`],
      ['Gold Seams laid', G.stats.seams],
      ['Hits taken', G.stats.hitsTaken],
      ['Time', `${mm}:${ss}`],
    ]),
  ] : [
    ['Warden', `${Math.round(W.hp)} / ${W.maxHp}`],
    ['Seals', `${W.seals} / ${PH.p3.requires_seals}`],
    ['Gilt remaining', `${P.gilt} grains`],
    ['Time', `${mm}:${ss}`],
  ];
  el('end-ledger').innerHTML = rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('');
  el('again').textContent = won ? 'Ring it again' : 'Climb again';
  el('retry').hidden = G.stage !== 'boss' && !won ? true : false;
  el('end').hidden = false;
  hud.prompt(null);
}

/* ------------------------------------------------------------------ *
 *  Player update                                                       *
 * ------------------------------------------------------------------ */
const inputDir = new V3();
function updatePlayer(dt) {
  // timers
  for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - dt);
  P.iframes = Math.max(0, P.iframes - dt);
  P.invuln = Math.max(0, P.invuln - dt);
  P.sinceSkill += dt;
  if (P.tremor > 0) { P.tremor -= dt; P.sightOpen = false; }
  P.strain = Rules.stepStrain(P, dt);
  // a restorer finishes the line before her hands shake: Tremor waits for a seam in progress
  const midSeam = P.action && P.action.type === 'cast' && !P.action.hit;
  if (P.strain >= P.strainCap && P.tremor <= 0 && !midSeam) {
    P.tremor = COMBAT.tremor_seconds; P.sightOpen = false; P.strain = P.strainCap;
    sys(`<b>TREMOR</b> — your hands shake. No skills for ${COMBAT.tremor_seconds}s.`);
    shake.add(0.2);
  }
  if (P.yobi.t > 0) {
    P.yobi.t -= dt;
    if (Math.random() < dt * 30) particles.emit(tsugu.p.props.blade.getWorldPosition(tmp), 1, { speed: 1, color: 0xffd36a, life: 0.5, size: 0.12, gravity: 1 });
    if (P.yobi.t <= 0) { sys('The borrowed strength is spent. The blade holds.'); }
  }

  // movement input (camera-relative)
  inputDir.set(0, 0, 0);
  if (G.mode === 'play' && G.stage !== 'awaken' && !P.dead) {
    const fwd = new V3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    const right = new V3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    if (keys.has('w')) inputDir.add(fwd);
    if (keys.has('s')) inputDir.sub(fwd);
    if (keys.has('d')) inputDir.add(right);
    if (keys.has('a')) inputDir.sub(right);
    if (BOT) inputDir.copy(bot.move);
    if (inputDir.lengthSq() > 0) inputDir.normalize();
  }

  // actions
  if (G.mode === 'play' && G.stage !== 'awaken') {
    const want = (k) => pressed.has(k) || (BOT && bot.act.has(k));
    if (want('j') || want('mouse0')) doTap();
    if (want('q')) doSight();
    if (want('e')) doSeam();
    if (want('r')) doBind();
    if (want('f')) doYobi();
    if (want(' ')) doRoll(inputDir);
  }

  // action timeline
  if (P.action) {
    P.action.t += dt;
    if (P.action.type === 'tap' && !P.action.hit && P.action.t >= (P.yobi.t > 0 ? 0.14 : 0.11)) { P.action.hit = true; resolveTap(); }
    if (P.action.type === 'cast' && !P.action.hit && P.action.t >= 0.24) { P.action.hit = true; resolveSeam(P.action.target); }
    if (P.action && P.action.t >= P.action.dur) P.action = null;
  }

  // locomotion
  let speed = 0;
  if (P.roll) {
    P.roll.t += dt;
    const k = P.roll.t / P.roll.dur;
    const sp = 13 * (1 - k * 0.7);
    P.pos.addScaledVector(P.roll.dir, sp * dt);
    speed = sp;
    if (k >= 1) P.roll = null;
  } else if (!P.dead) {
    const slow = P.action ? (P.action.type === 'tap' ? 0.45 : 0.2) : 1;
    const target = inputDir.clone().multiplyScalar(6.4 * slow * (P.tremor > 0 ? 0.8 : 1));
    P.vel.x += (target.x - P.vel.x) * (1 - Math.exp(-dt * 14));
    P.vel.z += (target.z - P.vel.z) * (1 - Math.exp(-dt * 14));
    P.pos.addScaledVector(P.vel, dt);
    speed = Math.hypot(P.vel.x, P.vel.z);
    if (inputDir.lengthSq() > 0 && !P.action) P.yaw = dampAngle(P.yaw, Math.atan2(inputDir.x, inputDir.z), 14, dt);
  }
  collide(P.pos, 0.38, 'player');
  tsugu.speed = speed;
  tsugu.root.position.copy(P.pos);
  tsugu.root.rotation.y = P.yaw;
  tsugu.update(dt);
  pressed.clear();
  if (BOT) bot.act.clear();

  // contextual prompts
  if (G.mode === 'play' && G.stage === 'boss' && W.broken > 0 && !P.dead) {
    const close = flatDist(P.pos, W.pos) - WARDEN_R < SEAM_REACH;
    const needSight = W.phase === 'p3' && PH.p3.seal_requires === 'hairline_sight' && !P.sightOpen;
    hud.prompt(P.gilt < CANON.tsugu.goldSeamCost ? 'BROKEN — but you have no gilt. Find the gold it shed.'
      : needSight ? 'BROKEN — open <kbd>Q</kbd> Hairline Sight, then <kbd>E</kbd> seam along the crack'
      : (close ? '<kbd>E</kbd> GOLD SEAM — mend the break' : 'BROKEN — get close and <kbd>E</kbd> seam it'));
    G.beats.promptOwned = true;
  } else if (G.beats.promptOwned) { G.beats.promptOwned = false; hud.prompt(null); }
}

/* ------------------------------------------------------------------ *
 *  Bot (autopilot used by headless tests; ?bot=1)                      *
 * ------------------------------------------------------------------ */
const bot = { move: new V3(), act: new Set(), rollCd: 0 };
function updateBot(dt) {
  bot.move.set(0, 0, 0);
  bot.rollCd -= dt;
  if (G.mode !== 'play' || P.dead) return;
  const tgt = nearestTarget(99);
  // dangers
  let flee = null;
  if (W.awake && W.atk && W.atk.state === 'wind') {
    const d = flatDist(P.pos, W.pos);
    const left = W.atk.dur - W.atk.t;
    if (W.atk.id === 'toll_slam' && d < RING_R + 0.8) {
      flee = tmp.subVectors(P.pos, W.pos).setY(0).normalize();
      if (left < 0.25 && d < RING_R && bot.rollCd <= 0) { bot.act.add(' '); bot.rollCd = 0.6; }
    }
    if (W.atk.id === 'tongue_sweep') {
      const inS = Math.abs(angDiff(yawTo(W.pos, P.pos), W.atk.yaw)) < SWEEP.half + 0.1 && d < SWEEP.outer + 0.5;
      if (inS) {
        const side = angDiff(yawTo(W.pos, P.pos), W.atk.yaw) > 0 ? 1 : -1;
        const tang = new V3(Math.cos(yawTo(W.pos, P.pos)) * side, 0, -Math.sin(yawTo(W.pos, P.pos)) * side);
        flee = tang;
        if (left < 0.3 && bot.rollCd <= 0) { bot.act.add(' '); bot.rollCd = 0.6; }
      }
    }
  }
  for (const w of waves.list) if (w.onRadius) {
    const d = flatDist(P.pos, W.pos);
    if (w.r < d && d - w.r < 1.6 && bot.rollCd <= 0) { bot.move.copy(tmp.subVectors(W.pos, P.pos).setY(0).normalize()); bot.act.add(' '); bot.rollCd = 0.7; return; }
  }
  for (const h of hounds) if (h.alive && h.atk && h.atk.state === 'wind' && flatDist(h.pos, P.pos) < 2.4 && bot.rollCd <= 0 && Math.random() < 0.5) {
    flee = tmp.subVectors(P.pos, h.pos).setY(0).normalize(); bot.act.add(' '); bot.rollCd = 0.8;
  }
  if (flee) { bot.move.copy(flee); return; }
  // pick up nearby gilt when poor or when it's close
  const orb = orbs.slice().sort((a, b) => flatDist(a.pos, P.pos) - flatDist(b.pos, P.pos))[0];
  if (orb && (flatDist(orb.pos, P.pos) < 5 || P.gilt < 8) && !(W.broken > 0)) { bot.move.copy(tmp.subVectors(orb.pos, P.pos).setY(0).normalize()); return; }
  if (!tgt) return;
  const ed = edgeDist(tgt);
  if (ed > 0.9) bot.move.copy(tmp.subVectors(tgt.pos, P.pos).setY(0).normalize());
  // sight management
  const sr = P.strain / P.strainCap;
  if (!P.sightOpen && sr < 0.45 && P.tremor <= 0 && P.cd.sight <= 0) bot.act.add('q');
  if (P.sightOpen && sr > 0.72 && P.cd.sight <= 0 && !(W.phase === 'p3' && sr < 0.9)) bot.act.add('q');
  if (P.yobi.unlocked && !P.yobi.used && P.gilt >= SK.yobitsugi.gilt + 4) bot.act.add('f');
  if (tgt.kind === 'warden' && W.phase === 'p3' && W.broken > 0 && !P.sightOpen && P.tremor <= 0 && P.cd.sight <= 0) bot.act.add('q');
  if (tgt.ref.broken > 0 && ed < SEAM_REACH) {
    const isW = tgt.kind === 'warden';
    const budget = isW ? (W.phase === 'p3' ? 0 : 16) : 999;
    if (P.gilt - CANON.tsugu.goldSeamCost >= budget - 0.01 && (isW || false)) bot.act.add('e');
  }
  if (W.awake && W.atk && W.atk.state === 'wind' && P.cd.bind <= 0 && sr < 0.6 && W.atk.id === 'tongue_sweep') bot.act.add('r');
  if (ed < TAP_REACH) bot.act.add('j');
}

/* ------------------------------------------------------------------ *
 *  Camera                                                              *
 * ------------------------------------------------------------------ */
function updateCamera(rdt) {
  if (keys.has('ArrowLeft')) cam.userYaw += rdt * 1.8;
  if (keys.has('ArrowRight')) cam.userYaw -= rdt * 1.8;
  shake.update(rdt);
  if (G.mode === 'title') {
    cam.titleT += rdt;
    const a = 0.35 + cam.titleT * 0.045;
    cam.pos.set(Math.sin(a) * 24, 6.5 + Math.sin(cam.titleT * 0.2) * 0.8, Math.cos(a) * 24);
    // keep the hanging Warden in the right half of the frame (title panel sits left)
    const right = new V3(Math.cos(a), 0, -Math.sin(a));
    const k = Math.min(1, camera.aspect / 1.4);
    cam.look.set(0, 8.4, 0).addScaledVector(right, -6.5 * k);
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    return;
  }
  let focus = null, boss = false;
  if (W.awake || G.stage === 'awaken') { focus = W.pos; boss = true; }
  else {
    const h = hounds.filter((x) => x.alive && x.delay <= 0).sort((x, y) => flatDist(x.pos, P.pos) - flatDist(y.pos, P.pos))[0];
    if (h && flatDist(h.pos, P.pos) > 2.5) focus = h.pos;
  }
  if (focus && flatDist(focus, P.pos) > 1.5) {
    const desired = Math.atan2(P.pos.x - focus.x, P.pos.z - focus.z) + cam.userYaw;
    cam.yaw = dampAngle(cam.yaw, desired, boss ? 3.2 : 1.6, rdt);
  } else if (!focus) cam.yaw = dampAngle(cam.yaw, cam.yaw + cam.userYaw * 0, 1, rdt);
  const dist = boss ? 12.4 : 7.4, height = boss ? 4.6 : 3.3;
  const want = new V3(P.pos.x + Math.sin(cam.yaw) * dist, height, P.pos.z + Math.cos(cam.yaw) * dist);
  // keep the camera off the boss
  if (W.awake) {
    const d = flatDist(want, W.pos);
    if (d < WARDEN_R + 2) { const k = tmp.subVectors(want, W.pos).setY(0).normalize(); want.x = W.pos.x + k.x * (WARDEN_R + 2); want.z = W.pos.z + k.z * (WARDEN_R + 2); }
  }
  // stay inside the parapet ring: slide in toward the player and rise instead
  const maxR = 22.6, wr = Math.hypot(want.x, want.z);
  if (wr > maxR) {
    const dx = want.x - P.pos.x, dz = want.z - P.pos.z;
    const a = dx * dx + dz * dz, b = 2 * (P.pos.x * dx + P.pos.z * dz), c = P.pos.x * P.pos.x + P.pos.z * P.pos.z - maxR * maxR;
    const t = Math.max(0, Math.min(1, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)));
    const lost = (1 - t) * dist;
    want.x = P.pos.x + dx * t; want.z = P.pos.z + dz * t;
    want.y += lost * 0.55;
  }
  cam.pos.lerp(want, 1 - Math.exp(-rdt * 8));
  const look = new V3(P.pos.x, 1.4, P.pos.z);
  if (boss) look.lerp(new V3(W.pos.x, G.stage === 'awaken' ? 7 : 7.6, W.pos.z), G.stage === 'awaken' ? 0.75 : 0.38);
  else if (focus) look.lerp(new V3(focus.x, 0.8, focus.z), 0.3);
  cam.look.lerp(look, 1 - Math.exp(-rdt * 10));
  camera.position.copy(cam.pos).add(shake.offset);
  camera.lookAt(cam.look);
  camera.rotateZ(shake.roll);
}

/* ------------------------------------------------------------------ *
 *  HUD model                                                           *
 * ------------------------------------------------------------------ */
function hudModel(dt) {
  const cost = CANON.tsugu.goldSeamCost;
  return {
    dt,
    player: P,
    skills: {
      tap: { cd: P.cd.tap, cdMax: SK.tap_test.cooldown, usable: true, affordable: true },
      sight: { cd: P.cd.sight, cdMax: SK.hairline_sight.cooldown, usable: P.tremor <= 0, affordable: true, active: P.sightOpen },
      seam: { cd: P.cd.seam, cdMax: SK.gold_seam.cooldown, usable: P.tremor <= 0, affordable: P.gilt >= cost, active: W.awake && W.broken > 0 },
      bind: { cd: P.cd.bind, cdMax: SK.urushi_bind.cooldown, usable: P.tremor <= 0, affordable: true },
      yobi: { cd: P.yobi.used ? 1 : 0, cdMax: 1, usable: !P.yobi.used, affordable: P.gilt >= SK.yobitsugi.gilt, locked: !P.yobi.unlocked, active: P.yobi.t > 0 },
    },
    boss: W.awake && G.stage === 'boss' ? {
      hp: W.hp, maxHp: W.maxHp, fracture: W.frac, fractureCap: W.fracCap, broken: W.broken > 0, rooted: W.rooted > 0,
      phaseLabel: PHASE_LABEL[W.phase], p3: W.phase === 'p3', hour: W.hour, seals: W.seals,
    } : null,
  };
}

/* ------------------------------------------------------------------ *
 *  Main loop                                                           *
 * ------------------------------------------------------------------ */
function step(dt) {
  G.t += dt;
  G.stageT += dt;
  for (let i = G.queue.length - 1; i >= 0; i--) if (G.queue[i].at <= G.t) { const q = G.queue[i]; G.queue.splice(i, 1); q.fn(); }
  if (G.mode === 'title') { updateWarden(dt); return; }
  if (BOT) updateBot(dt);
  updatePlayer(dt);
  if (G.stage === 'awaken') updateAwakening(dt);
  updateHounds(dt);
  updateWarden(dt);
  updateAllies(dt);
  updateOrbs(dt);
  teles.update(dt, G.t);
  waves.update(dt);
  arcs.update(dt);
  particles.update(dt);
}

let last = performance.now();
let fpsAcc = 0, fpsN = 0, fps = 0;
// adaptive quality: if a real machine can't hold ~30 fps, shed cost in steps
const quality = { level: LOWFX ? 2 : 0, lowSecs: 0, locked: Q.has('quality') || Q.get('debug') || BOT };
function adaptQuality(realDt) {
  if (quality.locked || quality.level >= 2 || G.mode === 'title') return;
  if (fps > 0 && fps < 28) quality.lowSecs += realDt; else quality.lowSecs = Math.max(0, quality.lowSecs - realDt);
  if (quality.lowSecs > 3) {
    quality.lowSecs = 0;
    quality.level++;
    if (quality.level === 1) { renderer.setPixelRatio(1); resize(); world.key.shadow.mapSize.set(1024, 1024); world.key.shadow.map?.dispose(); world.key.shadow.map = null; }
    if (quality.level === 2) { bloom.enabled = false; renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
}
const perf = { step: 0, render: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.max(0, (now - last) / 1000);
  const rdt = Math.min(0.05, realDt);
  last = now;
  fpsAcc += realDt; fpsN++;
  if (fpsAcc > 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  adaptQuality(realDt);
  if (!G.paused) {
    if (G.hitstop > 0) { G.hitstop -= rdt; }
    else {
      let rem = rdt * TIMESCALE;
      const t0 = performance.now();
      while (rem > 1e-6) { const d = Math.min(rem, 1 / 30); step(d); rem -= d; }
      perf.step = perf.step * 0.9 + (performance.now() - t0) * 0.1;
    }
  }
  world.update(G.t, rdt);
  // ally/idle anims while in title
  if (G.mode === 'title') {
    for (const k of ['odran', 'iseul', 'pell']) { const a = allies[k]; a.anim.root.position.copy(a.pos); a.anim.root.rotation.y = a.yaw; a.anim.update(rdt); }
    tsugu.root.position.copy(P.pos); tsugu.root.rotation.y = P.yaw; tsugu.update(rdt);
  }
  updateCamera(rdt);
  floaters.update(rdt, window.innerWidth, window.innerHeight);
  if (G.mode !== 'title') hud.update(hudModel(rdt));
  if (!G.paused && G.hitstop <= 0) hud.tick(rdt * TIMESCALE);
  const r0 = performance.now();
  renderer.info.reset();
  composer.render(rdt);
  perf.render = perf.render * 0.9 + (performance.now() - r0) * 0.1;
}

/* ------------------------------------------------------------------ *
 *  Boot                                                                *
 * ------------------------------------------------------------------ */
async function boot() {
  const jp = await cjkAvailable();
  hud.setJapanese(jp);
  resetAll('hounds');
  P.pos.set(0, 0, 13.5);
  allies.odran.pos.set(-2.4, 0, 15); allies.iseul.pos.set(2.5, 0, 15.3);
  for (const h of hounds) h.rig.root.visible = false;
  // pre-compile every material the fight will use, so the first Gold Seam
  // doesn't stall on shader compilation (notably on Windows/ANGLE)
  const warm = [
    teles.add({ x: 0, z: 40, inner: 0, outer: 1, dur: 1 }),
    teles.add({ x: 0, z: 40, inner: 1, outer: 2, arc: 0.5, dur: 1 }),
  ];
  waves.add({ x: 0, z: 40, r0: 0.5, r1: 0.51, speed: 0.05 });
  arcs.spawn(new V3(0, -50, 0), 0, { life: 0.01 });
  allies.cassian.anim.root.visible = true;
  tsugu.p.props.blade.visible = true;
  dropOrb(new V3(0, 0, 40), 1);
  particles.emit(new V3(0, -50, 0), 1, { life: 0.01 });
  try { await renderer.compileAsync(scene, camera); } catch { /* older drivers: compile lazily */ }
  for (const t of warm) teles.remove(t);
  for (const o of orbs) scene.remove(o.mesh);
  orbs = [];
  tsugu.p.props.blade.visible = false;
  allies.cassian.anim.root.visible = false;
  document.getElementById('loading').remove();
  G.mode = 'title';
  document.getElementById('title').hidden = false;
  requestAnimationFrame(frame);
  applyDebug();
  window.__belfry = {
    G, get P() { return P; }, get W() { return W; }, get hounds() { return hounds; }, errors, canon: CANON,
    fps: () => fps,
    quality: () => quality.level,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, progs: renderer.info.programs?.length }),
    timing: () => ({ ...perf }),
    state: () => ({ mode: G.mode, stage: G.stage, phase: W.phase, hp: Math.round(W.hp), gilt: P.gilt, vigor: Math.round(P.vigor), seals: W.seals, strain: Math.round(P.strain), yobi: P.yobi, broken: W.broken > 0, value: P.value, tier: P.tierName, houndsAlive: hounds.filter((h) => h.alive).length }),
    start: startGame,
    restart,
    debug: applyDebug,
  };
}

function applyDebug(which = DEBUG) {
  if (!which || which === 'title') return;
  startGame();
  if (which === 'hounds') return;
  resetAll('boss');
  hud.clear();
  G.staged = which !== 'warden';
  if (which === 'warden') { W.gcd = 3; return; }
  if (which === 'combat') {
    // mid-fight, a slam telegraph live, sight open
    P.pos.set(2, 0, 8.5); P.yaw = Math.PI; P.sightOpen = true; W.hp = WARDEN.hp * 0.8; W.frac = 120;
    W.timers.toll_slam = 0; W.gcd = 0; cam.yaw = Math.atan2(P.pos.x, P.pos.z);
    return;
  }
  if (which === 'seam') {
    P.pos.set(0.6, 0, 6.0); P.yaw = Math.PI; P.sightOpen = true; W.hp = WARDEN.hp * 0.7;
    cam.yaw = Math.atan2(P.pos.x, P.pos.z);
    breakEnemy('warden', W, wardenSurfacePoint(P.pos, 3));
    W.broken = 30; W.gcd = 30;
    later(0.6, () => { P.cd.seam = 0; doSeam(); });
    return;
  }
  if (which === 'p2') { W.hp = WARDEN.hp * 0.55; enterPhase('p2'); cassianArrives(true); return; }
  if (which === 'sweep') {
    P.pos.set(-1.5, 0, 7.6); P.yaw = Math.PI; W.yaw = yawTo(W.pos, P.pos); cam.yaw = Math.atan2(P.pos.x, P.pos.z) + 0.5;
    W.timers = { toll_slam: 99, tongue_sweep: 0 }; W.gcd = 0.2;
    return;
  }
  if (which === 'dissonant') {
    W.hp = WARDEN.hp * 0.5; enterPhase('p2'); cassianArrives(true); hud.clear();
    P.pos.set(1.2, 0, 11.5); P.yaw = Math.PI; W.yaw = yawTo(W.pos, P.pos); cam.yaw = Math.atan2(P.pos.x, P.pos.z);
    W.timers = { toll_slam: 99, tongue_sweep: 99, dissonant_toll: 0 }; W.gcd = 0.1;
    return;
  }
  if (which === 'p3' || which === 'yobi') {
    P.gilt = 18; allies.cassian.active = true; cassianArrives(true);
    W.hp = WARDEN.hp * 0.26; W.phase = 'p2'; damageEnemy('warden', W, WARDEN.hp * 0.02, 0, wardenSurfacePoint(P.pos), 'dmg');
    P.pos.set(0.5, 0, 6.2); P.yaw = Math.PI; cam.yaw = Math.atan2(P.pos.x, P.pos.z);
    if (which === 'yobi') later(3.2, () => { P.sightOpen = true; doYobi(); W.gcd = 6; W.timers.toll_slam = 6; later(1.2, () => { for (let i = 0; i < 2; i++) later(i * 0.4, () => { P.cd.tap = 0; doTap(); }); }); });
    return;
  }
  if (which === 'win') { W.phase = 'p3'; W.seals = 2; wardenRig.segs[0].material = wardenRig.goldSeam; wardenRig.segs[1].material = wardenRig.goldSeam; later(0.3, () => { W.seals = 3; wardenRig.segs[2].material = wardenRig.goldSeam; win(); }); return; }
  if (which === 'lose') { W.phase = 'p3'; W.hour = 0.5; W.hourRunning = true; return; }
}

boot().catch((e) => { errors.push(String(e)); console.error(e); });
