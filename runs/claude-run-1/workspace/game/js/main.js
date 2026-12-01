// Entry point: story flow, input, fixed-step loop, renderer selection (Three.js → Canvas2D fallback).
import { CANON } from './canon-data.js';
import { createGame, step, summary, derivedStats, fmtTowerClock } from './logic.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
const sound = new Sound();
const hud = new Hud($('hud'));

// ---------------------------------------------------------------- renderer selection
function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
let R = null;
async function pickRenderer() {
  if (webglAvailable()) {
    try { const m = await import('./render3d.js'); R = m.createRenderer3D(stage); }
    catch (err) { console.warn('[Bell Court] WebGL renderer failed, using Canvas2D fallback:', err); R = null; stage.innerHTML = ''; }
  }
  if (!R) { const m = await import('./render2d.js'); R = m.createRenderer2D(stage); }
  $('engineNote').textContent = `Renderer: ${R.name} · Three.js vendored locally (no network) · Canon rules v${CANON.rules.version}`;
}

// ---------------------------------------------------------------- story beats
const INTRO = [
  ['', 'Hour 71:56:00. The seventy-first bell is still humming in the rafters. Two hundred and eighty-seven people in the gallery are doing arithmetic they already know the answer to.'],
  ['Kagami Ren', "I can't step back. So don't make me."],
  ['Seo Ha-yun', 'Clause one. Definitions. I skipped it.'],
  ['Seo Ha-yun', '"…the Climbers, jointly and severally." One of us can rescind for all of us. I need a witness, a lectern, and one page of vellum.'],
  ['Oh Geum-ja', "Six rice balls. Don't waste them on being brave."],
  ['〈The Moth Who Reads by Candlelight〉', '[has underlined this passage.]'],
];
let dlgIdx = 0, mode = 'title', paused = false;

function showDialogue(i) {
  const [sp, line] = INTRO[i];
  $('dlgSpeaker').textContent = sp || 'THE BELL COURT';
  $('dlgLine').textContent = line;
}
function advanceDialogue() {
  dlgIdx++;
  if (dlgIdx >= INTRO.length) { $('dialogue').hidden = true; beginFight(); return; }
  showDialogue(dlgIdx);
}

// ---------------------------------------------------------------- game lifecycle
let g = null, seed = (Date.now() & 0xffff) | 1;
function newGame() {
  g = createGame(CANON, seed++);
  hud.reset(); R && R.reset && R.reset();
}
function beginFight() {
  mode = 'playing'; $('hud').hidden = false;
  hud.notice('[TERMS OF ASCENSION · Clause 28] Settlement at 72:00:00, in the Bell Court, executed by the Bailiff.', 'system');
  hud.notice('[〈The Moth Who Reads by Candlelight〉 has underlined: "witnessed by a Registrar."]', 'moth');
}
function startFromTitle() {
  sound.start();
  $('title').hidden = true; mode = 'dialogue'; dlgIdx = 0; $('dialogue').hidden = false; showDialogue(0);
}
function restart() {
  $('end').hidden = true; $('pause').hidden = true; paused = false;
  newGame(); mode = 'playing'; $('hud').hidden = false;
  beginFight();
}
function showEnd() {
  const s = summary(g);
  $('end').hidden = false;
  const win = s.outcome === 'win';
  $('endHead').textContent = win ? 'SETTLEMENT · NOTHING TO COLLECT' : 'SETTLEMENT EXECUTED';
  $('endTitle').textContent = win ? 'The seventy-second bell did not ring.' : 'Repossession.';
  $('endLine').textContent = win ? `Notice of rescission filed at ${s.filedAt}, witnessed by Wren of the Third Ledger. Every climber is restored to their prior position — including you.` : s.line;
  const stats = `Tower clock ${s.clock} · filed ${s.filedAt || '—'} · vellum left ${s.vellumLeft} · Defaults ${s.defaults} · Ren ${s.renAlive ? 'standing' : 'down'} · clauses written ${s.clauses}`;
  $('endStats').textContent = stats;
  if (win) {
    const a4 = CANON.hayun_l4.attributes, a5 = CANON.hayun_l5.attributes;
    const d4 = derivedStats(CANON.rules, a4), d5 = derivedStats(CANON.rules, a5);
    const row = (k, x, y) => `${k.padEnd(10, ' ')} ${x} → <span class="up">${y}</span>`;
    const lines = [];
    for (const k of ['might', 'grace', 'wit', 'resolve']) if (a4[k] !== a5[k]) lines.push(row(k.toUpperCase(), a4[k], a5[k]));
    lines.push(row('MAX HP', d4.maxHp, d5.maxHp), row('MAX INK', d4.maxInk, d5.maxInk), row('LIAB DECAY', d4.liabDecay.toFixed(1) + '/s', d5.liabDecay.toFixed(1) + '/s'));
    $('endDelta').innerHTML = `<div class="delta"><div class="hd">[LEDGER · LEVEL 4 → 5 · CLAUSE 15]</div>${lines.join('<br>')}<br>TITLE      <span class="up">The One Who Read the Definitions</span><div class="moth">[〈The Moth Who Reads by Candlelight〉 has pressed a flower between these pages.]</div></div>`;
  } else {
    $('endDelta').innerHTML = `<div class="delta" style="border-color:rgba(210,71,90,.6)"><div class="hd" style="color:#ff9aa6">[CLAUSE 27 · REPOSSESSION]</div>287 names entered in the Registry.<div class="moth">[〈The Moth Who Reads by Candlelight〉 turns back a page. Read it again.]</div></div>`;
  }
}

// ---------------------------------------------------------------- input
const keys = new Set();
const pressed = [];
let mouse = { x: innerWidth / 2, y: innerHeight / 2 }, mouseDown = false;
const SKILL_BY_KEY = { Digit1: 'read_the_fine_print', Digit2: 'footnote', Digit3: 'mutual_clause', Digit4: 'strike_through', Numpad1: 'read_the_fine_print', Numpad2: 'footnote', Numpad3: 'mutual_clause', Numpad4: 'strike_through' };
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat && e.code !== 'KeyJ') return;
  sound.start();
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) { startFromTitle(); return; }
  if (mode === 'dialogue' && (e.code === 'Enter' || e.code === 'Space')) { advanceDialogue(); return; }
  if (e.code === 'KeyM') { const m = sound.toggleMute(); hud.notice(m ? 'Sound muted (M).' : 'Sound on (M).', 'system'); return; }
  if (e.code === 'KeyR' && (mode === 'playing' || mode === 'over')) { restart(); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && mode === 'playing') { paused = !paused; $('pause').hidden = !paused; return; }
  keys.add(e.code);
  if (mode === 'playing' && !paused) pressed.push(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouseDown = false; if (mode === 'playing' && !paused) { paused = true; $('pause').hidden = false; } });
addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; });
stage.addEventListener('mousedown', e => { if (e.button === 0) mouseDown = true; sound.start(); });
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
stage.addEventListener('contextmenu', e => e.preventDefault());
$('startBtn').addEventListener('click', startFromTitle);
$('dialogue').addEventListener('click', advanceDialogue);
$('restartBtn').addEventListener('click', restart);
addEventListener('resize', () => R && R.resize());

function readInput() {
  const k = c => keys.has(c);
  const mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  const mz = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
  const aim = R.screenToGround(mouse.x, mouse.y) || { x: g.boss.x, z: g.boss.z };
  const cast = [], frame = pressed.splice(0);
  let file = false, dodge = false;
  for (const c of frame) {
    if (SKILL_BY_KEY[c]) cast.push(SKILL_BY_KEY[c]);
    if (c === 'KeyF') file = true;
    if (c === 'Space' || c === 'ShiftLeft') dodge = true;
  }
  return { move: { x: mx, z: mz }, aim, fire: mouseDown || k('KeyJ'), cast, file, dodge };
}

// ---------------------------------------------------------------- loop
const FIXED = 1 / 120;
let last = performance.now(), acc = 0;
function dispatch() {
  for (const e of g.events) {
    hud.onEvent(e, g, R.project); R.fx(e, g); sound.onEvent(e);
    if (e.type === 'default') flash('rgba(210,71,90,.35)');
    if (e.type === 'filed') flash('rgba(243,233,210,.55)');
    if (e.type === 'damage' && e.who === 'hy') flash('rgba(210,71,90,.18)');
  }
  g.events.length = 0;
}
function flash(color) { const f = $('flash'); f.style.background = color; f.style.transition = 'none'; f.style.opacity = '1'; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = '0'; }); }

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (mode === 'playing' && !paused) {
    acc += dt;
    let first = true;
    const input = readInput();
    while (acc >= FIXED) {
      step(g, FIXED, first ? input : { ...input, cast: [], file: false, dodge: false });
      first = false; acc -= FIXED;
      dispatch();
      if (g.state === 'over') { mode = 'over'; const which = g; setTimeout(() => { if (g === which && mode === 'over') showEnd(); }, 1400); break; }
    }
  } else acc = 0;
  if (g) { R.render(g, (mode === 'playing' && !paused) || mode === 'over' ? dt : 0.0001); if (mode !== 'title') hud.update(g, dt, R.project); }
  requestAnimationFrame(frame);
}

await pickRenderer();
newGame();
requestAnimationFrame(frame);
window.__bellCourt = { get game() { return g; }, renderer: () => R && R.name, fmtTowerClock };
