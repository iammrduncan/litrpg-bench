// Diegetic HUD: the Appraisal's lacquer-and-gold windows. DOM, not canvas,
// so text stays crisp at any size; every element is pointer-events:none.
const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.root = $('hud');
    this.el = {
      boss: $('boss'), bossPhase: $('boss-phase'), bossHp: $('boss-hp'), bossGhost: $('boss-hp-ghost'),
      bossFrac: $('boss-frac'), bossState: $('boss-state'), hour: $('hour'), hourN: $('hour-n'),
      seals: [...document.querySelectorAll('#hour .seals b')],
      me: $('me'), tier: $('me-tier'), vig: $('vig'), vigN: $('vig-n'), str: $('str'), strN: $('str-n'),
      gilt: $('gilt'), giltN: $('gilt-n'), sight: $('sight-ind'),
      popups: $('popups'), lines: $('lines'), prompt: $('prompt'),
      slots: { tap: $('sk-tap'), sight: $('sk-sight'), seam: $('sk-seam'), bind: $('sk-bind'), yobi: $('sk-yobi') },
      sightTint: $('sight-tint'), hurt: $('hurt'), flash: $('flash'),
    };
    this.ghost = 1;
    this.lastGilt = null;
    this.popQueue = [];
    this.popActive = 0;
    this.jp = true;
    this.timed = []; // {el, left, fade} — expiry driven by the game loop, not wall-clock
  }

  /** Advance popup/line lifetimes; called every frame with the (capped) frame dt. */
  tick(dt) {
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      t.left -= dt;
      if (t.left <= 0 && !t.out) { t.out = true; t.el.classList.add('out'); t.left = t.fade; }
      else if (t.out && t.left <= 0) { t.el.remove(); this.timed.splice(i, 1); }
    }
  }
  _timed(el, ms, fadeMs) { this.timed.push({ el, left: ms / 1000, fade: fadeMs / 1000, out: false }); }

  show(v) { this.root.hidden = !v; }
  setJapanese(ok) {
    this.jp = ok;
    if (!ok) {
      // no CJK glyphs available: swap kanji for Latin monograms
      const map = { tap: 'T', sight: 'H', seam: 'G', bind: 'U', yobi: 'Y' };
      for (const [k, el] of Object.entries(this.el.slots)) el.querySelector('.g').textContent = map[k];
      $('crest').textContent = 'T';
    }
  }

  update(s) {
    const e = this.el;
    // player
    const p = s.player;
    e.vig.style.transform = `scaleX(${Math.max(0, p.vigor / p.maxVigor)})`;
    e.vigN.textContent = Math.ceil(p.vigor);
    e.str.style.transform = `scaleX(${Math.min(1, p.strain / p.strainCap)})`;
    e.str.classList.toggle('hot', p.strain / p.strainCap > 0.75);
    e.strN.textContent = Math.round(p.strain);
    e.me.classList.toggle('tremor', p.tremor > 0);
    if (this.lastGilt !== p.gilt) {
      if (this.lastGilt !== null) { e.gilt.classList.remove('flash'); void e.gilt.offsetWidth; e.gilt.classList.add('flash'); }
      this.lastGilt = p.gilt;
      e.giltN.textContent = p.gilt;
    }
    e.tier.textContent = `MENDER · ${p.tierName.toUpperCase()} · ${p.value} MARKS`;
    e.sight.classList.toggle('on', p.sightOpen);
    e.sight.textContent = p.tremor > 0 ? 'TREMOR' : 'SIGHT';
    e.sightTint.style.opacity = p.sightOpen ? '1' : '0';

    // skills
    const sk = s.skills;
    for (const [k, el] of Object.entries(e.slots)) {
      const st = sk[k];
      const pct = st.cdMax > 0 ? Math.max(0, st.cd / st.cdMax) * 100 : 0;
      el.querySelector('.cd').style.setProperty('--p', pct.toFixed(1) + '%');
      el.classList.toggle('locked', !!st.locked);
      el.classList.toggle('ready', !st.locked && st.cd <= 0 && st.usable);
      el.classList.toggle('active', !!st.active);
      el.classList.toggle('unaff', !st.locked && !st.affordable);
    }

    // boss
    const b = s.boss;
    e.boss.hidden = !b;
    if (b) {
      const f = Math.max(0, b.hp / b.maxHp);
      this.ghost = Math.max(f, this.ghost - 0.25 * s.dt);
      if (this.ghost < f) this.ghost = f;
      e.bossHp.style.transform = `scaleX(${f})`;
      e.bossGhost.style.transform = `scaleX(${this.ghost})`;
      e.bossFrac.style.transform = `scaleX(${b.broken ? 1 : Math.min(1, b.fracture / b.fractureCap)})`;
      e.boss.classList.toggle('broken', b.broken);
      e.bossPhase.textContent = b.phaseLabel;
      e.bossState.textContent = b.broken ? 'BROKEN — MEND IT [E]' : (b.rooted ? 'BOUND IN LACQUER' : `FRACTURE ${Math.floor(b.fracture)} / ${b.fractureCap}`);
      e.bossState.classList.toggle('broken', b.broken);
      e.hour.classList.toggle('on', b.p3);
      if (b.p3) {
        e.hourN.textContent = Math.max(0, b.hour).toFixed(1);
        e.seals.forEach((el, i) => el.classList.toggle('on', i < b.seals));
      }
    }
  }

  popup(html, { big = false, ms = 2600 } = {}) {
    const d = document.createElement('div');
    d.className = 'pop' + (big ? ' big' : '') + (this.jp ? '' : ' no-jp');
    d.innerHTML = `<div class="t">${html}</div>`;
    this.el.popups.appendChild(d);
    // keep at most two System windows; a new one hurries the oldest out
    const live = this.timed.filter((t) => t.el.parentNode === this.el.popups && !t.out);
    if (live.length >= 2) { live[0].left = Math.min(live[0].left, 0.05); }
    while (this.el.popups.children.length > 3) this.el.popups.firstChild.remove();
    this._timed(d, ms, 320);
  }

  line(who, text, color = '#e3b24f', ms = 3600) {
    const d = document.createElement('div');
    d.className = 'line';
    d.style.setProperty('--who', color);
    d.innerHTML = `<b>${who}</b>${text}`;
    this.el.lines.appendChild(d);
    while (this.el.lines.children.length > 2) this.el.lines.firstChild.remove();
    this._timed(d, ms, 420);
  }

  prompt(html) {
    const p = this.el.prompt;
    if (html) { if (p.innerHTML !== html) p.innerHTML = html; p.classList.add('on'); } else p.classList.remove('on');
  }

  flashSlot(k) { const el = this.el.slots[k]; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }

  screenFlash(strength = 0.6, ms = 160) {
    const f = this.el.flash;
    f.style.transition = 'none'; f.style.opacity = String(strength);
    requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = '0'; });
  }
  hurtFlash() {
    const f = this.el.hurt;
    f.style.transition = 'none'; f.style.opacity = '1';
    requestAnimationFrame(() => { f.style.transition = 'opacity 450ms ease-out'; f.style.opacity = '0'; });
  }
  clear() { this.el.popups.innerHTML = ''; this.el.lines.innerHTML = ''; this.timed = []; this.prompt(null); }
}

/** True if the bundled CJK subset actually renders (not tofu). */
export async function cjkAvailable() {
  try {
    await Promise.race([document.fonts.load('700 32px KintsugiJP', '継'), new Promise((r) => setTimeout(r, 1500))]);
    const c = document.createElement('canvas'); c.width = 40; c.height = 40;
    const g = c.getContext('2d');
    const draw = (ch, font) => { g.clearRect(0, 0, 40, 40); g.font = font; g.fillStyle = '#000'; g.fillText(ch, 2, 32); return g.getImageData(0, 0, 40, 40).data.join(','); };
    const a = draw('継', '700 32px KintsugiJP');
    const tofu = draw('￿', '700 32px KintsugiJP');
    return a !== tofu;
  } catch { return false; }
}
