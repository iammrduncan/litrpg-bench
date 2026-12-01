// Diegetic HUD: glass-contract windows over the scene. Reads game state; never mutates it.
import { SKILL_KEYS, fmtTowerClock, towerClock, ARENA } from './logic.js';

const SKILL_SHORT = {
  read_the_fine_print: 'Read the Fine Print', footnote: 'Footnote', mutual_clause: 'Stay of Proceedings', strike_through: 'Strike-Through',
};
const SKILL_CLAUSE = { read_the_fine_print: 'S-1', footnote: 'S-2', mutual_clause: 'S-3', strike_through: 'S-4' };
const WHY = { cooldown: '', ink: 'NO INK', 'no vellum': 'NO VELLUM', 'no Lien to void': 'NO LIEN', stunned: 'GARNISHED' };

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="glass clock"><div class="clauseno">CLAUSE 28 · SETTLEMENT</div><div class="time" id="hClock">71:56:00</div><div class="sub" id="hClockSub">Settlement at 72:00:00</div></div>
      <div class="glass bossbar"><div class="row"><span class="name">The Bailiff Who Counts in Bells</span><span class="phase" id="hPhase">I · SUMMONS</span></div>
        <div class="bar"><i id="hBoss"></i><span class="mark" style="left:60%"></span><span class="mark" style="left:25%"></span></div>
        <div class="chips" id="hBossChips"></div></div>
      <div class="glass status"><div class="clauseno">SCHEDULE S · PARTY WITH RESERVATIONS</div>
        <div class="who"><b>Seo Ha-yun</b><span>SCRIVENER · LV 4</span></div>
        <div class="gauge hp"><div class="lbl"><span>VITALITY</span><span id="hHpT"></span></div><div class="bar"><i id="hHp"></i></div></div>
        <div class="gauge ink"><div class="lbl"><span>INK</span><span id="hInkT"></span></div><div class="bar"><i id="hInk"></i></div></div>
        <div class="gauge liab" id="hLiabG"><div class="lbl"><span>LIABILITY · CL.29</span><span id="hLiabT"></span></div><div class="bar"><i id="hLiab"></i></div></div>
        <div class="pages" id="hPages"></div>
        <div class="selfchips" id="hSelfChips"></div></div>
      <div class="skills" id="hSkills"></div>
      <div class="glass allies">
        <div class="clauseno">CO-PARTIES</div>
        <div class="ally ren"><div class="nm">Kagami Ren <span id="hRenTag">OATHBLADE · CL.7</span></div><div class="bar"><i id="hRen"></i></div><div class="pips" id="hPips"></div></div>
        <div class="ally gj"><div class="nm">Oh Geum-ja <span>HEARTH-WARDEN</span></div><div class="bar"><i id="hGj" style="background:linear-gradient(90deg,#8a6b2e,#f1d38c)"></i></div><div class="balls" id="hBalls"></div></div>
        <div class="ally wr"><div class="nm">Wren <span id="hWren">REGISTRAR · IN GALLERY</span></div></div>
      </div>
      <div class="feed" id="hFeed"></div>
      <div class="glass tutorial" id="hTut"></div>
      <div class="glass channel" id="hChan" hidden><div class="t">WRITING NOTICE OF RESCISSION · CL.31</div><div class="bar"><i id="hChanB"></i></div></div>
      <div id="hFloat"></div>`;
    const $ = id => root.querySelector('#' + id);
    this.el = new Proxy({}, { get: (_, k) => $(k) });
    this.skillEls = {};
    const sk = this.el.hSkills;
    SKILL_KEYS.forEach((k, i) => {
      const d = document.createElement('div');
      d.className = 'glass skill';
      d.innerHTML = `<div class="clauseno">${SKILL_CLAUSE[k]}</div><span class="key">${i + 1}</span><div class="nm">${SKILL_SHORT[k]}</div><div class="cost"></div><div class="sweep"></div><div class="why"></div>`;
      sk.appendChild(d); this.skillEls[k] = d;
    });
    const f = document.createElement('div');
    f.className = 'glass skill file'; f.hidden = true;
    f.innerHTML = `<div class="clauseno">CL.31</div><span class="key">F</span><div class="nm">File Notice of Rescission</div><div class="cost">1 vellum · 6s · at lectern</div><div class="why"></div>`;
    sk.appendChild(f); this.fileEl = f;
    this.floaters = [];
    this.feedN = 0;
  }

  reset() { this.el.hFeed.innerHTML = ''; this.el.hFloat.innerHTML = ''; this.floaters = []; }

  notice(text, kind) {
    const feed = this.el.hFeed;
    const n = document.createElement('div');
    n.className = 'note ' + (kind || 'system');
    n.textContent = text;
    feed.prepend(n);
    [...feed.children].forEach((c, i) => { if (i > 0) c.classList.add('old'); if (i > 5) c.remove(); });
  }

  floater(text, cls, sx, sy) {
    const d = document.createElement('div');
    d.className = 'floater ' + cls; d.textContent = text;
    this.el.hFloat.appendChild(d);
    this.floaters.push({ d, x: sx + (Math.random() - .5) * 30, y: sy, life: 1.0 });
  }

  update(g, dtReal, project) {
    const E = this.el, hy = g.hy, b = g.boss, cap = g.R.liability.cap;
    // clock
    const tc = towerClock(g), left = g.clockLen - (g.clockStopped ? g.clockAt : g.t);
    E.hClock.textContent = fmtTowerClock(tc);
    E.hClock.className = 'time' + (g.clockStopped ? ' stopped' : left < 30 ? ' urgent' : '');
    E.hClockSub.textContent = g.clockStopped ? `RESCINDED · CLOCK STOPPED (${Math.ceil(left)}s spare)` : `Settlement at 72:00:00 · ${Math.ceil(left)}s`;
    // boss
    E.hBoss.style.width = (100 * b.hp / b.maxHp) + '%';
    const ph = b.insolvent ? ['insolvent', '✕ INSOLVENT'] : g.phase === 'summons' ? ['summons', 'I · SUMMONS'] : g.phase === 'lien' ? ['lien', 'II · LIEN'] : ['foreclosure', 'III · FORECLOSURE'];
    E.hPhase.className = 'phase ' + ph[0]; E.hPhase.textContent = ph[1];
    const chips = [];
    if (g.t < b.disclosedUntil) chips.push(['c', 'DISCLOSED +10%']);
    if (g.t < b.footnoteUntil) chips.push(['g', '✱ FOOTNOTED ×1.5']);
    if (g.t < b.cannotStrikeUntil) chips.push(['c', `STAYED ${(b.cannotStrikeUntil - g.t).toFixed(1)}s`]);
    if (b.lien) chips.push(['r', 'LIEN +ARMOUR']);
    if (g.phase === 'foreclosure' && !b.insolvent) chips.push(['r', 'COLLATERAL +ARMOUR']);
    if (b.insolvent) chips.push(['c', 'ARMOUR 0 · ×1.5']);
    this.chips(E.hBossChips, chips);
    // self
    E.hHp.style.width = (100 * hy.hp / hy.maxHp) + '%'; E.hHpT.textContent = `${Math.ceil(hy.hp)} / ${Math.round(hy.maxHp)}`;
    E.hInk.style.width = (100 * hy.ink / hy.maxInk) + '%'; E.hInkT.textContent = `${Math.floor(hy.ink)} / ${hy.maxInk} · +${hy.inkRegen}/s`;
    E.hLiab.style.width = Math.min(100, 100 * hy.liab / cap) + '%'; E.hLiabT.textContent = `${Math.ceil(hy.liab)} / ${cap} · −${hy.liabDecay.toFixed(1)}/s`;
    E.hLiabG.classList.toggle('hot', hy.liab > cap * 0.65);
    // pages
    let ph2 = '';
    for (let i = 0; i < 3; i++) {
      const spent = i >= g.vellum, last = i === 0 && g.filedAt === null;
      ph2 += `<div class="page${spent ? ' spent' : ''}${last && !spent ? ' last' : ''}"></div>`;
    }
    const pnote = g.filedAt !== null ? 'Filed. Restitution done.' : g.vellum === 1 ? 'LAST PAGE — keep it for Clause 31' : g.vellum === 0 ? 'No pages. Nothing can be filed.' : `${g.vellum} pages · 1 is the filing`;
    E.hPages.innerHTML = ph2 + `<span class="note${g.vellum <= 1 && g.filedAt === null ? ' warn' : ''}">${pnote}</span>`;
    const sc = [];
    if (g.t < hy.footnoteUntil) sc.push(['g', '✱ YOU ARE FOOTNOTED']);
    if (g.t < hy.cannotStrikeUntil) sc.push(['c', 'STAYED · PEN LOCKED']);
    if (g.t < hy.chainedUntil) sc.push(['r', 'ROOTED BY LIEN']);
    if (g.t < hy.stunnedUntil) sc.push(['r', 'DEFAULT · STUNNED']);
    else if (g.t < hy.inkFrozenUntil) sc.push(['r', 'INK GARNISHED']);
    if (g.t < hy.iframeUntil) sc.push(['v', 'DASH']);
    this.chips(E.hSelfChips, sc);
    // skills
    for (const k of SKILL_KEYS) {
      const st = g.R.skills[k], el = this.skillEls[k];
      const cdLeft = Math.max(0, hy.cds[k] - g.t);
      const p = cdLeft > 0 ? (100 * cdLeft / st.cooldown) : 0;
      el.querySelector('.sweep').style.setProperty('--p', p + '%');
      el.querySelector('.cost').innerHTML = `<span class="i">${st.ink} ink</span> · <span class="l">+${st.liability} liab</span>${k === 'strike_through' ? ' · 1 pg' : ''}`;
      let why = cdLeft > 0 ? cdLeft.toFixed(1) + 's' : '';
      if (!why && hy.ink < st.ink) why = WHY.ink;
      if (!why && k === 'strike_through' && g.vellum < 1) why = WHY['no vellum'];
      if (!why && k === 'strike_through' && !b.lien) why = g.phase === 'summons' ? 'PHASE II' : WHY['no Lien to void'];
      if (g.t < hy.stunnedUntil) why = WHY.stunned;
      const risk = hy.liab + st.liability >= cap;
      if (!why && risk) why = '⚠ DEFAULT';
      el.querySelector('.why').textContent = why;
      el.classList.toggle('ready', !why && g.t >= hy.gcdUntil);
      el.classList.toggle('risk', risk);
    }
    this.fileEl.hidden = !g.wren.present || g.filedAt !== null;
    if (!this.fileEl.hidden) {
      const d = Math.hypot(hy.x - ARENA.lectern.x, hy.z - ARENA.lectern.z);
      this.fileEl.querySelector('.why').textContent = d > ARENA.lectern.r ? 'GO TO LECTERN' : g.channel ? 'WRITING…' : 'PRESS F';
      this.fileEl.classList.toggle('ready', d <= ARENA.lectern.r);
    }
    // allies
    E.hRen.style.width = (100 * g.ren.hp / g.ren.maxHp) + '%';
    E.hRenTag.textContent = !g.ren.alive ? 'DOWN' : g.t < g.ren.chainedUntil ? 'CHAINED' : g.t < g.ren.guardUntil ? 'UNBROKEN LINE' : 'ENGAGED · CL.7';
    let pips = '';
    for (let i = 0; i < g.R.skills.vow_edge.engagement_max_stacks; i++) pips += `<i class="${i < g.ren.stacks ? 'on' : ''}"></i>`;
    E.hPips.innerHTML = pips;
    E.hGj.style.width = (100 * g.gj.hp / g.gj.maxHp) + '%';
    E.hBalls.textContent = (g.t < g.gj.chainedUntil ? 'CHAINED · ' : '') + '🍙'.repeat(g.gj.riceBalls) + ` ${g.gj.riceBalls} rice ball${g.gj.riceBalls === 1 ? '' : 's'}`;
    E.hWren.textContent = g.filedAt !== null ? 'WITNESSED · BREACH' : g.wren.present ? 'AT THE LECTERN' : g.wren.arriving ? 'COMING DOWN' : 'REGISTRAR · IN GALLERY';
    // channel
    E.hChan.hidden = !g.channel;
    if (g.channel) E.hChanB.style.width = (100 * (g.t - g.channel.start) / (g.channel.until - g.channel.start)) + '%';
    // tutorial
    E.hTut.innerHTML = this.tutorial(g);
    E.hTut.hidden = !E.hTut.innerHTML;
    // floaters
    for (const f of this.floaters) {
      f.life -= dtReal; f.y -= 38 * dtReal;
      f.d.style.left = f.x + 'px'; f.d.style.top = f.y + 'px'; f.d.style.opacity = Math.max(0, Math.min(1, f.life * 1.6));
      if (f.life <= 0) f.d.remove();
    }
    this.floaters = this.floaters.filter(f => f.life > 0);
  }

  tutorial(g) {
    const t = g.t, b = g.boss;
    if (g.filedAt !== null) return b.alive ? 'The Bailiff has no authority left. <b>Finish it.</b>' : '';
    if (g.wren.present) return '<b>Go to the lectern</b> (gold page, left of the bench) and press <b>F</b>. Cast <b>3 · Stay</b> first — a hit breaks the six-second filing.';
    if (g.phase === 'foreclosure') return 'Foreclosure. <b>Keep Ren standing</b> with Stays. The Registrar is coming. Do <b>not</b> kill the Bailiff before you file.';
    if (b.lien) return 'A <b>Lien</b> holds someone and armours the Bailiff. <b>4 · Strike-Through</b> voids it — but keep one page for the filing.';
    if (t < 7) return '<b>1</b> · Read the Fine Print to disclose the Bailiff. Hold <b>LMB</b> to write with the Signet Pen.';
    if (t < 16) return 'When the bells swing, a <b>Toll</b> fills the court. <b>Space</b>: dash <b>through</b> the wave as it reaches you.';
    if (t < 26) return '<b>2 · Footnote</b> makes Ren\'s next cut hit ×1.5 — and yours. Don\'t footnote yourself into a Toll.';
    if (t < 36) return '<b>3 · Stay of Proceedings</b>: the Bailiff can\'t strike Ren for 5s. Neither can you. Watch Liability.';
    return '';
  }

  chips(el, list) {
    const html = list.map(([c, t]) => `<span class="chip ${c}">${t}</span>`).join('');
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
  }

  onEvent(e, g, project) {
    if (e.type === 'notice') this.notice(e.text, e.kind);
    if (e.type === 'damage' || e.type === 'heal') {
      const p = project(e.x, 2.6, e.z); if (!p) return;
      if (e.type === 'heal') this.floater('+' + e.amount, 'heal', p.x, p.y);
      else if (e.who === 'boss') this.floater(String(e.amount), e.footnote ? 'fn' : 'boss', p.x, p.y - 30);
      else this.floater('−' + e.amount, 'ally', p.x, p.y);
    }
    if (e.type === 'evade') { const p = project(e.x, 2.2, e.z); if (p) this.floater('EVADED', 'txt', p.x, p.y); }
    if (e.type === 'castFail' && e.why === 'stay') { const p = project(g.hy.x, 2.6, g.hy.z); if (p) this.floater('STAYED — YOU CANNOT STRIKE', 'txt', p.x, p.y); }
  }
}
