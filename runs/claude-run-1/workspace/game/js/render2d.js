// Canvas2D top-down fallback renderer (used if WebGL is unavailable). Same API as render3d.js.
import { ARENA } from './logic.js';

export function createRenderer2D(container) {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const x = canvas.getContext('2d');
  let W = 1, H = 1, S = 20, ox = 0, oz = 0, shake = 0;
  const parts = [];
  const tel = [];

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = container.clientWidth || innerWidth; H = container.clientHeight || innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.min(W, H) / ((ARENA.galleryRadius + 3) * 2);
    ox = W / 2; oz = H / 2 + S * 2;
  }
  resize();
  const P = (px, pz) => [ox + px * S, oz + pz * S];

  function circle(px, pz, r, fill, stroke, lw = 1) {
    const [a, b] = P(px, pz); x.beginPath(); x.arc(a, b, r * S, 0, Math.PI * 2);
    if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); }
  }
  function label(px, pz, text, color, size = 11) {
    const [a, b] = P(px, pz); x.fillStyle = color; x.font = `600 ${size}px Menlo, monospace`; x.textAlign = 'center'; x.fillText(text, a, b);
  }

  function render(g, dt) {
    const t = performance.now() / 1000;
    x.save();
    if (shake > 0) { x.translate((Math.random() - .5) * shake * 14, (Math.random() - .5) * shake * 14); shake = Math.max(0, shake - dt * 2.4); }
    x.fillStyle = '#07080D'; x.fillRect(-20, -20, W + 40, H + 40);
    // gallery and floor
    circle(0, 0, ARENA.galleryRadius + 2, '#0f0e15');
    for (let i = 0; i < 287; i++) { const a = i / 287 * Math.PI * 2, r = ARENA.radius + 3.6 + (i % 4) * 1.4; circle(Math.cos(a) * r, Math.sin(a) * r, 0.32, g.filedAt !== null && Math.sin(t * 6 + i) > 0 ? '#3a3528' : '#1b1a22'); }
    const [cx, cz] = P(0, 0);
    const grd = x.createRadialGradient(cx, cz, 10, cx, cz, ARENA.radius * S); grd.addColorStop(0, '#2a2416'); grd.addColorStop(1, '#121117');
    circle(0, 0, ARENA.radius + 0.5, grd, 'rgba(232,198,106,.6)', 2);
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; const [p1, q1] = P(Math.cos(a) * 15, Math.sin(a) * 15); const [p2, q2] = P(Math.cos(a) * 17.5, Math.sin(a) * 17.5); x.strokeStyle = 'rgba(232,198,106,.25)'; x.beginPath(); x.moveTo(p1, q1); x.lineTo(p2, q2); x.stroke(); }
    // bench, lectern
    const [bx, bz] = P(ARENA.bench.x - 7, ARENA.bench.z - 1.5); x.fillStyle = '#26232e'; x.fillRect(bx, bz, 14 * S, 3 * S); x.strokeStyle = '#E8C66A'; x.strokeRect(bx, bz, 14 * S, 3 * S);
    const showL = g.wren.present && g.filedAt === null;
    circle(ARENA.lectern.x, ARENA.lectern.z, ARENA.lectern.r, showL ? 'rgba(111,211,224,.12)' : null, showL ? '#6FD3E0' : 'rgba(232,198,106,.3)', showL ? 2 : 1);
    circle(ARENA.lectern.x, ARENA.lectern.z, 0.5, '#F3E9D2');
    if (showL) label(ARENA.lectern.x, ARENA.lectern.z - 3, 'LECTERN · F', '#6FD3E0');
    if (g.channel) { circle(ARENA.lectern.x, ARENA.lectern.z, 1 + Math.sin(t * 20) * 0.2, 'rgba(232,198,106,.5)'); }
    // rings
    for (const r of g.rings) circle(g.boss.x, g.boss.z, Math.max(0.1, r.r), null, `rgba(232,198,106,${0.9 - r.r / 30})`, 4);
    for (const tg of tel) { tg.life -= dt; circle(tg.x, tg.z, 2.6, `rgba(210,71,90,${0.4 * (1 - tg.life / tg.max)})`); }
    for (let i = tel.length - 1; i >= 0; i--) if (tel[i].life <= 0) tel.splice(i, 1);
    // boss
    const b = g.boss;
    const col = b.insolvent ? '#5b5a60' : g.phase === 'foreclosure' ? '#a0452e' : '#8c6630';
    circle(b.x, b.z, ARENA.boss.r + 0.6, 'rgba(232,198,106,.08)');
    circle(b.x, b.z, ARENA.boss.r, b.hitFlash > 0 ? '#ffe0a0' : col, '#E8C66A', 2);
    if (g.t < b.cannotStrikeUntil) circle(b.x, b.z, ARENA.boss.r + 1.2, null, '#6FD3E0', 3);
    if (g.t < b.disclosedUntil) label(b.x, b.z - ARENA.boss.r - 1.6, 'DISCLOSED', '#6FD3E0');
    if (g.t < b.footnoteUntil) label(b.x + 3.4, b.z - 2.4, '✱', '#FFF2B8', 22);
    if (b.insolvent) label(b.x, b.z + 0.3, 'INSOLVENT', '#6FD3E0', 13);
    if (b.lien) { const tg = g[b.lien.target]; const [a1, b1] = P(b.x, b.z), [a2, b2] = P(tg.x, tg.z); x.strokeStyle = '#D2475A'; x.lineWidth = 3; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); x.setLineDash([]); }
    // people
    const hy = g.hy, ren = g.ren;
    if (ren.alive) { circle(ren.x, ren.z, 0.7, ren.hitFlash > 0 ? '#ff9aa6' : '#33507e', '#6FD3E0', 2); if (g.t < ren.guardUntil) circle(ren.x, ren.z, 1.2, null, 'rgba(111,211,224,.7)', 2); label(ren.x, ren.z + 2, 'REN', '#9cc2ff'); }
    circle(g.gj.x, g.gj.z, 0.6, '#6b3f3a', '#f1d38c'); label(g.gj.x, g.gj.z + 1.8, 'GEUM-JA', '#f1d38c', 9);
    circle(ARENA.bada.x, ARENA.bada.z, 1.4 + Math.sin(t * 7) * 0.1, 'rgba(255,179,92,.25)'); circle(ARENA.bada.x, ARENA.bada.z, 0.5, '#2b3b2b');
    circle(g.wren.x, g.wren.z, 0.6, '#6f737f', '#F3E9D2'); if (g.wren.present || g.wren.arriving) label(g.wren.x, g.wren.z + 1.8, 'WREN', '#F3E9D2', 9);
    for (const f of g.riceFlights) { const k = Math.min(1, (g.t - f.start) / f.dur), tg = g[f.to]; circle(f.from.x + (tg.x - f.from.x) * k, f.from.z + (tg.z - f.from.z) * k, 0.3, '#f6f1e4'); }
    for (const bo of g.bolts) circle(bo.x, bo.z, 0.35, '#E8C66A');
    if (hy.alive) {
      circle(hy.x, hy.z, 1.3, g.t < hy.stunnedUntil ? 'rgba(210,71,90,.25)' : 'rgba(232,198,106,.18)');
      circle(hy.x, hy.z, 0.65, hy.hitFlash > 0 ? '#ff9aa6' : '#c8b08a', '#E8C66A', 2);
      const [a, c] = P(hy.x, hy.z); x.strokeStyle = 'rgba(232,198,106,.5)'; x.beginPath(); x.moveTo(a, c); x.lineTo(a + Math.cos(hy.face) * 3 * S, c + Math.sin(hy.face) * 3 * S); x.stroke();
      if (g.t < hy.footnoteUntil) label(hy.x, hy.z - 1.5, '✱', '#FFF2B8', 16);
    }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.z += p.vz * dt; circle(p.x, p.z, 0.18, `${p.c}${Math.max(0, p.life / p.max).toFixed(2)})`); if (p.life <= 0) parts.splice(i, 1); }
    x.restore();
    x.fillStyle = 'rgba(243,233,210,.35)'; x.font = '10px Menlo, monospace'; x.textAlign = 'left'; x.fillText('Canvas2D fallback renderer (WebGL unavailable)', 12, H - 8);
  }

  function burst(px, pz, c, n = 10) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 6; parts.push({ x: px, z: pz, vx: Math.cos(a) * s, vz: Math.sin(a) * s, life: 0.6, max: 0.6, c }); } }
  function fx(e, g) {
    if (e.type === 'damage') { burst(e.x, e.z, e.who === 'boss' ? 'rgba(232,198,106,' : 'rgba(210,71,90,', e.footnote ? 24 : 6); if (e.who === 'hy') shake = 0.7; if (e.footnote) shake = 0.5; }
    if (e.type === 'heal') burst(e.x, e.z, 'rgba(184,240,154,', 10);
    if (e.type === 'gavelWindup') tel.push({ x: e.x, z: e.z, life: e.lead, max: e.lead });
    if (e.type === 'gavel' || e.type === 'toll') shake = Math.max(shake, 0.5);
    if (e.type === 'filed') { burst(ARENA.lectern.x, ARENA.lectern.z, 'rgba(232,198,106,', 60); shake = 1; }
    if (e.type === 'cast') burst(g.boss.x, g.boss.z, 'rgba(111,211,224,', 20);
    if (e.type === 'default') { burst(g.hy.x, g.hy.z, 'rgba(210,71,90,', 30); shake = 1; }
  }
  function project(px, py, pz) { const [a, b] = P(px, pz); const r = canvas.getBoundingClientRect(); return { x: r.left + a, y: r.top + b - py * S * 0.4 }; }
  function screenToGround(mx, my) { const r = canvas.getBoundingClientRect(); return { x: (mx - r.left - ox) / S, z: (my - r.top - oz) / S }; }
  function reset() { parts.length = 0; tel.length = 0; }
  return { name: 'Canvas2D fallback', render, fx, project, screenToGround, resize, reset, canvas };
}
