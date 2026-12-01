// Diegetic Appraisal windows: full status (Copper, Bronze), Delta-Window sheet,
// Assessor bid popup, skill cards, item/relic cards. All numbers from canon.
import { C, f2, svgDoc, sparkles, crack, goldSeam, hankoKin, rng, poly } from './svg.mjs';
import { textLine, textBlock, richLine, esc } from './text.mjs';
import { windowFrame, panelDefs, chip, badge, gauge, emblem, skillRow, nid } from './ui.mjs';
import { tsuguAt, deltasFor } from './canon.mjs';

const fmt = (n) => n.toLocaleString('en-US');

function backdrop(w, h, seed = 2) {
  const r = rng(seed);
  let bokeh = '';
  for (let i = 0; i < 18; i++) {
    const cx = r() * w, cy = r() * h, rr = 20 + r() * 70;
    bokeh += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(rr)}" fill="${r() < 0.7 ? C.gold : C.vermilion}" opacity="${f2(0.04 + r() * 0.08)}"/>`;
  }
  return `<rect width="${w}" height="${h}" fill="url(#bdGrad)"/>
    <rect width="${w}" height="${h}" fill="url(#asanoha)" opacity="0.07"/>
    <g filter="url(#glowSoft)">${bokeh}</g>
    ${sparkles(60, [0, 0, w, h], { seed: seed + 9, rmax: 1.6, opacity: 0.5 })}`;
}
const bdDefs = `<radialGradient id="bdGrad" cx="0.5" cy="0.35" r="0.85"><stop offset="0" stop-color="#26324f"/><stop offset="0.55" stop-color="#121524"/><stop offset="1" stop-color="#07070b"/></radialGradient>`;

function divider(x, y, w) {
  return `<rect x="${x}" y="${y - 0.6}" width="${w}" height="1.2" fill="url(#goldEdge)"/>
    <path d="M${x + w / 2 - 7} ${y} L${x + w / 2} ${y - 6} L${x + w / 2 + 7} ${y} L${x + w / 2} ${y + 6} Z" fill="${C.gold}"/>`;
}

function tierLadder(canon, value, x, y, w) {
  const tiers = canon.system.tiers.filter((t) => t.min_value != null).slice(0, 4);
  const n = tiers.length;
  const px = (i) => x + (w * i) / (n - 1);
  let pos = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = tiers[i].min_value, b = tiers[i + 1].min_value;
    if (value >= a && value < b) pos = i + (value - a) / (b - a);
    if (value >= b) pos = i + 1;
  }
  const cur = x + (w * pos) / (n - 1);
  let s = `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="#4a4038" stroke-width="4" stroke-linecap="round"/>
    <line x1="${x}" y1="${y}" x2="${f2(cur)}" y2="${y}" stroke="url(#barGold)" stroke-width="4" stroke-linecap="round"/>`;
  tiers.forEach((t, i) => {
    const reached = value >= t.min_value;
    s += `<circle cx="${f2(px(i))}" cy="${y}" r="7" fill="${reached ? C.gold : '#2a241f'}" stroke="${reached ? C.goldHi : '#6d655b'}" stroke-width="1.5"/>`;
    const lw = w / (n - 1) - 6;
    const al = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    const bx = al === 'start' ? px(i) - 6 : al === 'end' ? px(i) - lw + 6 : px(i) - lw / 2;
    s += textLine(t.name.toUpperCase(), [f2(bx), y + 14, f2(lw), 15], { size: 11, weight: 'bold', ls: 1.2, fill: reached ? C.goldHi : '#7d7468', align: al });
    s += textLine(fmt(t.min_value), [f2(bx), y + 31, f2(lw), 14], { size: 11, fill: reached ? C.gold : '#5f574d', align: al });
  });
  s += `<path d="M${f2(cur)} ${y - 9} l-7 -11 h14 z" fill="${C.vermilionHi}" stroke="${C.lacquer}" stroke-width="1"/>`;
  return s;
}

const skillIcon = {
  tap_test: (x, y) => emblem.hammer(x + 2, y - 2, 0.5),
  hairline_sight: (x, y) => emblem.eyeCrack(x, y, 0.42),
  gold_seam: (x, y) => emblem.bowlSeam(x, y - 3, 0.42),
  urushi_bind: (x, y) => emblem.drip(x, y - 2, 0.42),
  yobitsugi: (x, y) => emblem.shards(x, y, 0.46),
};

function skillCosts(s) {
  const out = [];
  if (s.gilt) out.push({ label: `−${s.gilt} GILT`, color: C.vermilion });
  if (s.strain) out.push({ label: `+${s.strain} STRAIN`, color: C.vermilion });
  if (s.strain_per_sec) out.push({ label: `+${s.strain_per_sec}/s STRAIN`, color: C.vermilion });
  if (s.fracture) out.push({ label: `FRAC +${s.fracture}`, color: C.indigoHi });
  if (s.root_seconds) out.push({ label: `ROOT ${s.root_seconds}s`, color: C.jade });
  if (s.cooldown) out.push({ label: `CD ${s.cooldown}s`, color: C.indigoHi });
  return out;
}
const skillKind = {
  tap_test: 'Active · fracture strike', hairline_sight: 'Toggle · reveals weak lines', gold_seam: 'Active · needs a Broken target',
  urushi_bind: 'Active · lacquer snare', yobitsugi: 'Hidden',
};

// ---------- Full status window ----------
export function statusWindow(canon, { eventId, file, title, place, headline, appraisal, newSkills = [] }) {
  const st = tsuguAt(canon, eventId);
  const ts = canon.charById.tsugu;
  const W = 880, H = 1200, x = 40, y = 40, w = 800, h = 1120;
  const tsSkills = canon.skills.filter((s) => s.owner === 'tsugu');
  let b = backdrop(W, H, eventId.length + st.value);
  b += windowFrame({ x, y, w, h, seamSeed: st.value });
  // header
  b += emblem.scale(x + 46, y + 48, 1.1);
  b += textLine('THE APPRAISAL', [x + 76, y + 30, 300, 20], { size: 15, weight: 'bold', fill: C.gold, ls: 4 });
  b += textLine(headline, [x + 76, y + 52, 330, 16], { size: 11, fill: C.indigoPale, ls: 2.4 });
  b += textLine(`DAY ${st.day} · ${place}`, [x + w - 470, y + 36, 330, 18], { size: 12, fill: C.indigoPale, ls: 1.5, align: 'end' });
  b += divider(x + 30, y + 86, w - 60);
  // identity
  b += textLine(ts.name.toUpperCase(), [x + 40, y + 104, w - 220, 52], { size: 44, weight: 'bold', font: 'serif', fill: 'url(#goldText)', ls: 1 });
  b += chip(`CLASS · ${ts.class.toUpperCase()}`, x + 40, y + 166, { color: C.jade, w: 170 });
  b += chip(`ORIGIN · ${ts.origin.split(',')[0].toUpperCase()}`, x + 222, y + 166, { color: C.indigoHi, w: 190 });
  b += chip(`ASSESSED DAY ${st.day}`, x + 424, y + 166, { color: '#9a8f80', w: 150 });
  b += badge(st.tier.name, x + w - 96, y + 140, 1.45);
  b += textLine('TIER', [x + w - 146, y + 196, 100, 16], { size: 11, fill: C.indigoPale, ls: 3, align: 'middle' });
  // value
  b += `<rect x="${x + 30}" y="${y + 222}" width="${w - 60}" height="150" rx="10" fill="#000" opacity="0.35" stroke="${C.gold}" stroke-opacity="0.25"/>`;
  b += textLine('APPRAISED VALUE', [x + 50, y + 236, 260, 16], { size: 12, weight: 'bold', fill: C.gold, ls: 3 });
  b += richLine([{ t: fmt(st.value), font: 'serif', weight: 'bold', size: 76, fill: 'url(#goldText)' }, { t: '  MARKS', size: 18, weight: 'bold', fill: C.gold, ls: 3 }], [x + 46, y + 256, 300, 90]);
  b += tierLadder(canon, st.value, x + 370, y + 296, w - 430);
  b += textLine(st.nextTier ? `${fmt(st.nextTier.min_value - st.value)} Marks to ${st.nextTier.name}` : 'Ceiling of Book 1 ladder', [x + 370, y + 244, w - 430, 16], { size: 12, fill: C.indigoPale, align: 'end' });
  // gauges
  const gy = y + 400, gw = (w - 60 - 60) / 3;
  b += gauge({ x: x + 30, y: gy, w: gw, label: 'VIGOR', valueText: `${st.vigor} / ${st.vigor}`, frac: 1, grad: 'barJade', color: C.jadeHi, note: 'Full after rest' });
  b += gauge({ x: x + 60 + gw, y: gy, w: gw, label: 'STRAIN', valueText: `0 / ${st.strainCap}`, frac: 0, grad: 'barVerm', color: C.vermilionHi, note: `Decays ${canon.system.combat.strain_decay_per_sec}/s · Tremor at cap` });
  b += gauge({ x: x + 90 + gw * 2, y: gy, w: gw, label: 'GILT', valueText: `${st.gilt} grains`, frac: Math.min(1, st.gilt / 40), grad: 'barGold', color: st.gilt === 0 ? C.vermilionHi : C.goldHi, note: `Rent ${canon.system.currency.rent_per_week} grains / week` });
  // attributes
  const ay = y + 480;
  const attr = (label, val, ax, aw, col) => `<rect x="${ax}" y="${ay}" width="${aw}" height="58" rx="8" fill="#fff" opacity="0.04" stroke="${col}" stroke-opacity="0.35"/>
    ${textLine(label, [ax + 14, ay + 9, aw - 28, 14], { size: 11, weight: 'bold', fill: col, ls: 2 })}
    ${textLine(String(val), [ax + 14, ay + 25, aw - 28, 26], { size: 22, weight: 'bold', font: 'serif', fill: '#fff' })}`;
  b += attr('POWER', st.power, x + 30, 150, C.indigoHi);
  b += attr('GUARD', st.guard, x + 192, 150, C.indigoHi);
  const boonText = st.boon ? `${st.boon.name} · Strain cap +${st.boon.effect.strain_cap} (applied)` : 'None — boons open at Copper';
  b += `<rect x="${x + 354}" y="${ay}" width="${w - 384}" height="58" rx="8" fill="${C.gold}" opacity="0.07" stroke="${C.gold}" stroke-opacity="0.45"/>`;
  b += textLine('BOON', [x + 368, ay + 9, 200, 14], { size: 11, weight: 'bold', fill: C.gold, ls: 2 });
  b += textLine(boonText, [x + 368, ay + 26, w - 412, 24], { size: 17, weight: 'bold', font: 'serif', fill: C.goldPale });
  // skills
  const sy = y + 566;
  b += textLine('ARTS', [x + 30, sy, 200, 16], { size: 12, weight: 'bold', fill: C.gold, ls: 4 });
  b += textLine('tap · see · seam · bind · borrow', [x + w - 330, sy, 300, 16], { size: 11, fill: '#7d7468', align: 'end', ls: 1 });
  tsSkills.forEach((s, i) => {
    const unlocked = st.unlocked.includes(s.id);
    const ry = sy + 24 + i * 54;
    b += skillRow({
      x: x + 30, y: ry, w: w - 60, icon: unlocked ? skillIcon[s.id](x + 56, ry + 23) : emblem.lock(x + 56, ry + 24, 0.85),
      name: unlocked ? s.name : '▒▒▒▒▒▒▒▒ — Hidden', kind: unlocked ? skillKind[s.id] : 'Condition not yet witnessed',
      costs: unlocked ? skillCosts(s) : [{ label: 'LOCKED', color: '#6d655b' }], locked: !unlocked, isNew: newSkills.includes(s.id),
    });
  });
  // latest appraisal
  const ly = y + 870;
  b += `<rect x="${x + 30}" y="${ly}" width="${w - 60}" height="150" rx="10" fill="${C.gold}" opacity="0.06" stroke="${C.gold}" stroke-opacity="0.5"/>`;
  b += textLine('LATEST APPRAISAL', [x + 50, ly + 16, 260, 16], { size: 12, weight: 'bold', fill: C.gold, ls: 3 });
  b += `<path d="M${x + 58} ${ly + 56} l8 -8 l8 8 l-8 8 z" fill="${C.goldHi}"/>`;
  b += textLine(appraisal.assessor, [x + 80, ly + 40, w - 300, 26], { size: 20, weight: 'bold', font: 'serif', fill: C.goldPale });
  b += textLine(`appraised the deed “${appraisal.deed}”`, [x + 80, ly + 72, w - 300, 20], { size: 15, fill: '#e9dcc0' });
  b += textBlock(appraisal.consequence, [x + 80, ly + 100, w - 300, 40], { size: 13, fill: C.jadeHi, lineHeight: 1.3 });
  b += richLine([{ t: `+${appraisal.delta}`, font: 'serif', weight: 'bold', size: 54, fill: 'url(#goldText)' }, { t: ' MARKS', size: 14, weight: 'bold', fill: C.gold, ls: 2 }], [x + w - 230, ly + 40, 180, 70], { align: 'end' });
  // footer
  b += divider(x + 30, y + h - 66, w - 60);
  b += textLine(`Sealed by the Assay Hall of Lanthorn · ${title}`, [x + 40, y + h - 50, w - 160, 18], { size: 12, fill: '#8c8170', ls: 1 });
  b += hankoKin(x + w - 92, y + h - 106, 54);
  return { file, kind: 'status-window', title: `Status — ${title}`, svg: svgDoc({ w: W, h: H, title: `Appraisal status window — ${ts.name} — ${title}`, desc: `Canon state after ${eventId}`, defs: panelDefs() + bdDefs, body: b }) };
}

// ---------- Delta-Window sheet ----------
const DELTA_LABEL = {
  E02: ['LOAN', 'Hesper Quill advances ten grains', 'Assay Hall'],
  E05: ['APPRAISAL', 'First Seam', 'Lamp & Ladle'],
  E08: ['GOLD SEAM', 'A Broken Sherd, seamed', 'Floor 1'],
  E14: ['MEND · HEARTHWARD', 'A bonded greatsword restored', 'Assay Hall'],
  E15: ['TIER ASCENSION', 'Restored a Bonded Arm', 'Assay Hall'],
  E20: ['RENT', 'Second week’s rent, one day late', 'Assay Hall'],
  E29: ['SEAM REFUSED', 'Hearthward will not take the gold', 'Floor 4'],
  E34: ['GIFT', 'Cassian Reyl’s purse — “an investment”', 'Floor 5'],
  E35: ['YOBITSUGI', 'Five vessels, one seam', 'Floor 5'],
  E39: ['TIER ASCENSION', 'Mended a Warden', 'Floor 5'],
};

const SHORT_PLACE = { assay_hall: 'Assay Hall', lamp_and_ladle: 'Lamp & Ladle', quill_attic: 'The attic', varga_room: 'Saltstair', concord_house: 'Concord house', f1_shard_market: 'Floor 1', f2_potters_field: 'Floor 2', f3_drowned_kiln: 'Floor 3', f4_scaffold: 'Floor 4', f5_belfry: 'Floor 5' };

export function deltaSheet(canon) {
  const ds = deltasFor(canon).filter((d) => DELTA_LABEL[d.id]);
  const W = 900, rowH = 92, H = 150 + ds.length * rowH + 40;
  let b = backdrop(W, H, 41);
  b += textLine('DELTA-WINDOWS', [40, 40, 500, 30], { size: 24, weight: 'bold', fill: C.gold, ls: 6 });
  b += textLine('Compact in-prose notifications · Book 1 canon ledger (running totals computed from story-engine/data/timeline.json)', [40, 78, 820, 18], { size: 12, fill: C.indigoPale });
  ds.forEach((d, i) => {
    const y = 120 + i * rowH, x = 40, w = 820, h = 72;
    const [kind, sub] = DELTA_LABEL[d.id];
    const place = SHORT_PLACE[d.event.location] || canon.locById[d.event.location].name;
    const isTier = !!d.event.tier_up;
    const neg = d.gilt < 0;
    const accent = isTier ? C.goldHi : d.event.type === 'failed_mend' ? C.vermilion : neg ? C.vermilion : d.gilt > 0 ? C.jade : C.gold;
    b += `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="14" fill="none" stroke="${accent}" stroke-width="6" opacity="0.28" filter="url(#glow)"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11" fill="url(#lacquerPanel)" stroke="url(#goldEdge)" stroke-width="1.4"/>
      <rect x="${x}" y="${y}" width="6" height="${h}" rx="3" fill="${accent}"/>
      <rect x="${x + 18}" y="${y + 12}" width="48" height="48" rx="8" fill="#000" stroke="${accent}" stroke-opacity="0.7"/>`;
    const icon = d.event.type === 'appraisal' ? `<path d="M${x + 42} ${y + 22} l14 14 l-14 14 l-14 -14 z" fill="${C.goldHi}" stroke="${C.lacquer}"/>`
      : d.id === 'E35' ? emblem.shards(x + 42, y + 36, 0.55)
      : d.event.type === 'mend' || d.event.type === 'failed_mend' || d.event.type === 'combat' ? emblem.bowlSeam(x + 42, y + 34, 0.5)
      : emblem.grains(x + 42, y + 30, 0.9);
    b += icon;
    b += textLine(`${kind}`, [x + 82, y + 12, 330, 16], { size: 12, weight: 'bold', fill: accent === C.goldHi ? C.gold : accent, ls: 2.4 });
    b += textLine(sub, [x + 82, y + 34, 330, 22], { size: 15, fill: '#efe3c8', font: 'serif' });
    const segs = [];
    if (d.gilt) segs.push({ t: 'Gilt ', size: 16, fill: '#cfc2a6' }, { t: `${d.gilt > 0 ? '+' : '−'}${Math.abs(d.gilt)}`, size: 26, weight: 'bold', fill: d.gilt > 0 ? C.jadeHi : C.vermilionHi }, { t: '  →  ', size: 18, fill: '#8c8170' }, { t: `${d.giltAfter}`, size: 26, weight: 'bold', font: 'serif', fill: C.goldHi }, { t: ' grains', size: 14, fill: '#cfc2a6' });
    if (d.value) segs.push({ t: 'Value ', size: 16, fill: '#cfc2a6' }, { t: `+${d.value}`, size: 26, weight: 'bold', fill: C.goldHi }, { t: '  →  ', size: 18, fill: '#8c8170' }, { t: `${fmt(d.valueAfter)}`, size: 26, weight: 'bold', font: 'serif', fill: C.goldHi }, { t: isTier ? `  · ${d.tier.name}` : ' Marks', size: isTier ? 18 : 14, weight: isTier ? 'bold' : undefined, fill: isTier ? C.goldPale : '#cfc2a6' });
    b += richLine(segs, [x + 420, y + 10, 270, 36], { align: 'end' });
    b += textLine(`Day ${d.day} · ${place} · ${d.id}`, [x + 420, y + 48, 270, 15], { size: 11, fill: '#7d7468', align: 'end', ls: 0.6 });
    if (d.event.type === 'failed_mend') b += chip('NOT TAKEN', x + w - 112, y + 22, { color: C.vermilion, w: 96, h: 26, size: 11 });
    else if (isTier) b += chip(d.tier.name.toUpperCase(), x + w - 112, y + 22, { color: C.goldHi, w: 96, h: 26, size: 12 });
    else b += chip(d.gilt < 0 ? 'SPENT' : d.gilt > 0 ? 'RECEIVED' : 'WITNESSED', x + w - 112, y + 22, { color: accent, w: 96, h: 26, size: 11 });
  });
  return { file: 'status/delta-windows.svg', kind: 'delta-window', title: 'Delta-Windows (Book 1 ledger)', svg: svgDoc({ w: W, h: H, title: 'Delta-Windows — Book 1 ledger', defs: panelDefs() + bdDefs, body: b }) };
}

// ---------- Assessor bid popup ----------
export function bidPopup(canon) {
  const pb = canon.assessorById.pawnbroker;
  const e = canon.eventById.E27;
  const W = 920, H = 660, x = 60, y = 60, w = 800, h = 540;
  let b = backdrop(W, H, 27);
  // pawn-ticket body with perforated left edge
  const teeth = [];
  for (let i = 0; i <= 27; i++) teeth.push([x + (i % 2 ? 12 : 0), y + (h * i) / 27]);
  const body = `M${x + 12} ${y} H${x + w - 16} Q${x + w} ${y} ${x + w} ${y + 16} V${y + h - 16} Q${x + w} ${y + h} ${x + w - 16} ${y + h} H${x + 12} ` + teeth.slice().reverse().map(([px, py]) => `L${f2(px)} ${f2(py)}`).join(' ') + ' Z';
  b += `<path d="${body}" fill="none" stroke="${C.vermilion}" stroke-width="12" opacity="0.3" filter="url(#glowSoft)"/>
    <path d="${body}" fill="url(#pawnGrad)" stroke="#b9b2c9" stroke-width="2"/>
    <path d="${body}" fill="url(#scan)"/>
    <line x1="${x + 150}" y1="${y + 18}" x2="${x + 150}" y2="${y + h - 18}" stroke="#b9b2c9" stroke-dasharray="3 6" stroke-width="1.5" opacity="0.6"/>`;
  // stub
  b += emblem.pawnballs(x + 82, y + 110, 1.5);
  b += textLine('PLEDGE', [x + 26, y + 190, 112, 16], { size: 12, weight: 'bold', fill: '#b9b2c9', ls: 3, align: 'middle' });
  b += textLine('No. 0', [x + 26, y + 210, 112, 30], { size: 24, weight: 'bold', font: 'serif', fill: C.goldPale, align: 'middle' });
  b += textBlock('Unredeemed things are kept forever.', [x + 30, y + 400, 104, 90], { size: 12, fill: '#9d95ad', align: 'middle', lineHeight: 1.3 });
  // main
  const mx = x + 176, mw = w - 210;
  b += textLine('ASSESSOR BID', [mx, y + 34, 300, 20], { size: 15, weight: 'bold', fill: C.vermilionHi, ls: 5 });
  b += textLine(`Day ${e.day} · night · the attic over the Lamp & Ladle`, [mx + mw - 330, y + 38, 330, 16], { size: 11, fill: '#9d95ad', align: 'end' });
  b += `<line x1="${mx}" y1="${y + 66}" x2="${mx + mw}" y2="${y + 66}" stroke="#b9b2c9" stroke-opacity="0.4"/>`;
  b += textBlock(`${pb.name} has placed a bid on you.`, [mx, y + 84, mw, 70], { size: 26, weight: 'bold', font: 'serif', fill: '#f1ecf8', lineHeight: 1.2 });
  const row = (label, val, col, yy, sub) => `${textLine(label, [mx, yy, 150, 16], { size: 12, weight: 'bold', fill: '#9d95ad', ls: 3 })}
    ${textLine(val, [mx + 160, yy - 8, mw - 160, 30], { size: 24, weight: 'bold', font: 'serif', fill: col })}
    ${sub ? textLine(sub, [mx + 160, yy + 24, label === 'OFFER' ? mw - 400 : mw - 160, 16], { size: 12, fill: '#9d95ad' }) : ''}`;
  b += row('OFFER', '∞ grains of gilt', C.goldHi, y + 186, 'Advanced at once. No seam unpaid again.');
  b += row('COLLATERAL', 'Your memory of Ishiyama Sōken', C.vermilionHi, y + 250, 'His hands, his voice, the smell of the workshop. All of it.');
  b += row('TERMS', 'Interest compounds hourly', '#e3dcef', y + 314, 'Redemption window: none on record.');
  // buttons
  const by = y + 400;
  b += `<rect x="${mx}" y="${by}" width="250" height="56" rx="10" fill="#000" stroke="#6d6580" stroke-width="1.5" opacity="0.8"/>`;
  b += textLine('PLEDGE', [mx, by + 12, 250, 32], { size: 18, weight: 'bold', fill: '#6d6580', ls: 6, align: 'middle', valign: 'middle' });
  b += `<rect x="${mx + 280}" y="${by - 4}" width="${mw - 280}" height="64" rx="12" fill="${C.jade}" opacity="0.18" stroke="${C.jadeHi}" stroke-width="2.4"/>
    <rect x="${mx + 276}" y="${by - 8}" width="${mw - 272}" height="72" rx="14" fill="none" stroke="${C.jadeHi}" stroke-width="6" opacity="0.35" filter="url(#glow)"/>`;
  b += textLine('DECLINE', [mx + 280, by + 12, mw - 280, 32], { size: 20, weight: 'bold', fill: C.jadeHi, ls: 7, align: 'middle', valign: 'middle' });
  b += textLine('“Not for sale. Not him.”', [mx, by + 76, mw, 22], { size: 16, font: 'serif', fill: '#e9dcc0', align: 'middle' });
  // DECLINED stamp
  b += `<g transform="translate(${x + w - 118} ${y + 176}) rotate(-12) scale(0.8)" opacity="0.9">
    <rect x="-118" y="-36" width="236" height="72" rx="6" fill="none" stroke="${C.vermilion}" stroke-width="5"/>
    <rect x="-108" y="-26" width="216" height="52" rx="3" fill="none" stroke="${C.vermilion}" stroke-width="1.6"/>
    ${textLine('DECLINED', [-100, -20, 200, 40], { size: 32, weight: 'bold', font: 'serif', fill: C.vermilion, ls: 5, align: 'middle', valign: 'middle' })}</g>`;
  const defs = `<linearGradient id="pawnGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#251a2e"/><stop offset="1" stop-color="#0f0a14"/></linearGradient>`;
  return { file: 'status/assessor-bid-pawnbroker.svg', kind: 'assessor-bid', title: 'Assessor bid — The Pawnbroker', svg: svgDoc({ w: W, h: H, title: 'Assessor bid — The Pawnbroker of Unredeemed Things', desc: 'Canon event E27 (Day 11): bid refused', defs: panelDefs() + bdDefs + defs, body: b }) };
}

// ---------- Card frame (skills + items) ----------
function cardFrame(W, H, accent, seed) {
  return `<rect width="${W}" height="${H}" fill="url(#bdGrad)"/>
    ${windowFrame({ x: 20, y: 20, w: W - 40, h: H - 40, accent, seamSeed: seed, r: 18 })}`;
}

function emblemWindow(x, y, w, h, inner, tint = C.gold) {
  const id = nid('ew');
  return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath>
    <g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#emblemBg)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#seigaiha)" opacity="0.25"/>
    <circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.36}" fill="${tint}" opacity="0.16" filter="url(#glowSoft)"/>
    ${inner}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="none" stroke="${C.gold}" stroke-opacity="0.6"/>`;
}

const SKILL_EFFECT = {
  tap_test: (s) => `Strike for ${s.power_mult}× Power. Fracture +${s.fracture} (×2 on a Hairline). Listen for the dull note: reveals Hairlines on the target.`,
  hairline_sight: (s) => `Toggle. While open, ${s.effect}. Costs +${s.strain_per_sec} Strain every second — hands shake as the cap nears.`,
  gold_seam: (s) => `Needs a Broken target. Seam Burst ${s.burst_base} + ${s.burst_power_mult}× Power and Sealed (${s.sealed_effect}). On an item: restores it at ×1.6 value — fragile forever at the seam.`,
  urushi_bind: (s) => `Lacquer snare: roots the target for ${s.root_seconds}s. +${s.strain} Strain. Opens at Copper tier.`,
  yobitsugi: (s) => `Join ${s.unlock.requires_broken_vessels} broken vessels into one Patchwork Blade for ${s.duration}s: ${s.power_mult}× Power, ${s.fracture_mult}× Fracture. ${s.uses_per_climb} use per climb.`,
};
const UNLOCK_TEXT = (s) => s.unlock.type === 'start' ? 'Known on arrival' : s.unlock.type === 'tier' ? `Unlocks at ${s.unlock.tier[0].toUpperCase() + s.unlock.tier.slice(1)} tier` : 'Hidden condition · “Five Vessels, One Seam”';
const SKILL_TINT = { tap_test: C.indigoHi, hairline_sight: C.indigoHi, gold_seam: C.gold, urushi_bind: C.vermilion, yobitsugi: C.jade };

export function skillCard(canon, id) {
  const s = canon.skillById[id];
  const W = 460, H = 680;
  let b = cardFrame(W, H, SKILL_TINT[id], id.length * 7);
  const big = { tap_test: emblem.hammer(W / 2 + 6, 150, 2.6), hairline_sight: emblem.eyeCrack(W / 2, 170, 3.2), gold_seam: emblem.bowlSeam(W / 2, 158, 3.0), urushi_bind: emblem.drip(W / 2, 164, 3.1), yobitsugi: emblem.shards(W / 2, 168, 3.4) }[id];
  const extra = id === 'tap_test' ? `<g fill="none" stroke="${C.goldHi}" stroke-width="3" opacity="0.8">${[40, 62, 84].map((r) => `<path d="M${W / 2 + 40} ${170 - r * 0.6} A${r} ${r} 0 0 1 ${W / 2 + 40} ${170 + r * 0.6}" transform="translate(30 0)"/>`).join('')}</g>` : '';
  b += emblemWindow(44, 50, W - 88, 250, big + extra + sparkles(26, [44, 50, W - 88, 250], { seed: id.length, rmax: 1.8 }), SKILL_TINT[id]);
  b += textLine(s.kind.toUpperCase() + ' ART', [44, 318, 200, 16], { size: 12, weight: 'bold', fill: SKILL_TINT[id], ls: 3 });
  b += textLine('ISHIYAMA TSUGU · MENDER', [W - 264, 318, 220, 16], { size: 11, fill: '#8c8170', align: 'end', ls: 1 });
  b += textLine(s.name, [44, 338, W - 88, 44], { size: 34, weight: 'bold', font: 'serif', fill: 'url(#goldText)' });
  // costs
  let cx = 44;
  for (const c of skillCosts(s)) {
    const cw = Math.max(64, c.label.length * 7.4 + 22);
    if (cx + cw > W - 44) break;
    b += chip(c.label, cx, 392, { color: c.color, w: cw, h: 26, size: 11 });
    cx += cw + 8;
  }
  b += `<rect x="44" y="431.4" width="${W - 88}" height="1.2" fill="url(#goldEdge)" opacity="0.6"/>`;
  b += textBlock(SKILL_EFFECT[id](s), [44, 446, W - 88, 104], { size: 15, fill: '#efe3c8', lineHeight: 1.38, minSize: 11 });
  b += `<rect x="44" y="556" width="${W - 88}" height="56" rx="8" fill="#000" opacity="0.35"/>`;
  b += textBlock(`“${s.flavor}”`, [56, 562, W - 112, 46], { size: 13, font: 'serif', fill: C.goldPale, lineHeight: 1.3, minSize: 9.5, valign: 'middle' });
  b += textLine(UNLOCK_TEXT(s), [44, 624, W - 88, 18], { size: 12, weight: 'bold', fill: s.kind === 'hidden' ? C.jadeHi : C.indigoPale, ls: 1, align: 'middle' });
  return { file: `status/skill-${id.replace(/_/g, '-')}.svg`, kind: 'skill-card', title: `Skill — ${s.name}`, svg: svgDoc({ w: W, h: H, title: `Skill card — ${s.name}`, defs: panelDefs() + bdDefs, body: b }) };
}

// ---------- Item / relic cards ----------
function patchworkBlade(cx, cy, s) {
  // five vessels -> one blade: segments coloured by source, joined by gold
  const segs = [
    { pts: [[-10, -150], [0, -172], [10, -150], [8, -112], [-9, -104]], fill: '#d7d0c4' },  // rapier tip (Assay)
    { pts: [[-9, -104], [8, -112], [10, -64], [-10, -58]], fill: '#bfe4ee', op: 0.85 },        // lantern glass
    { pts: [[-10, -58], [10, -64], [11, -14], [-11, -6]], fill: '#7c8f86' },                    // Oribe bowl shard
    { pts: [[-11, -6], [11, -14], [11, 40], [-11, 40]], fill: '#b8c2cc' },                      // Hearthward steel
  ];
  let g = `<g transform="translate(${cx} ${cy}) scale(${s})">`;
  for (const p of segs) g += `<path d="${poly(p.pts)}" fill="${p.fill}" fill-opacity="${p.op || 1}" stroke="${C.lacquer}" stroke-width="2"/>`;
  g += `<path d="M-9 -104 L8 -112 M-10 -58 L10 -64 M-11 -6 L11 -14" stroke="${C.goldHi}" stroke-width="3.4" fill="none"/>
    <path d="M0 -168 V36" stroke="#fff" stroke-opacity="0.35" stroke-width="1.5"/>
    <path d="M-4 -30 L2 -38 L-2 -46" stroke="${C.goldDeep}" stroke-width="1.2" fill="none"/>
    <rect x="-34" y="40" width="68" height="12" rx="3" fill="#c9a27a" stroke="${C.lacquer}" stroke-width="2"/>
    <path d="M-34 46 H34" stroke="${C.goldHi}" stroke-width="2"/>
    <rect x="-6" y="52" width="12" height="44" fill="#4a2f1d" stroke="${C.lacquer}" stroke-width="2"/>
    <path d="M-6 62 L6 66 M-6 74 L6 78 M-6 86 L6 90" stroke="${C.vermilion}" stroke-width="2.4"/>
    <circle cy="102" r="9" fill="${C.bronze}" stroke="${C.lacquer}" stroke-width="2"/></g>`;
  return g;
}

export function itemCard(canon, id) {
  const it = canon.itemById[id];
  const W = 460, H = 680;
  const seamed = id === 'hearthward';
  let b = cardFrame(W, H, seamed ? C.gold : C.jade, id.length * 13);
  const art = seamed
    ? `<g transform="rotate(-28 ${W / 2} 176)">${emblem.sword(W / 2, 182, 2.15)}</g>${sparkles(30, [44, 50, W - 88, 250], { seed: 9, rmax: 1.8 })}`
    : `<g transform="rotate(-28 ${W / 2} 176)">${patchworkBlade(W / 2, 200, 1.05)}</g>${sparkles(30, [44, 50, W - 88, 250], { seed: 10, rmax: 1.8 })}`;
  b += emblemWindow(44, 50, W - 88, 250, art, seamed ? C.gold : C.jade);
  b += textLine(seamed ? 'BONDED ARM · RELIC' : 'JOINED RELIC · YOBITSUGI', [44, 318, 300, 16], { size: 12, weight: 'bold', fill: seamed ? C.gold : C.jadeHi, ls: 2.4 });
  b += textLine(seamed ? 'Owner · Odran Kesh' : 'Forged · Day 15', [W - 244, 318, 200, 16], { size: 11, fill: '#8c8170', align: 'end' });
  b += textLine(it.name, [44, 338, W - 88, 44], { size: 32, weight: 'bold', font: 'serif', fill: 'url(#goldText)' });
  if (seamed) {
    const e14 = canon.eventById.E14;
    b += chip('STATE · SEAMED', 44, 392, { color: C.goldHi, w: 150 });
    b += chip('FRAGILE AT THE SEAM', 202, 392, { color: C.vermilion, w: 214 });
    b += `<rect x="44" y="431.4" width="${W - 88}" height="1.2" fill="url(#goldEdge)" opacity="0.6"/>`;
    const rows = [
      ['BONDED SKILL', canon.skillById[it.bonded_skill].name + ' — restored', C.jadeHi],
      ['MEND COST', `${it.mend_cost} grains · Day ${e14.day} (${e14.id})`, C.vermilionHi],
      ['APPRAISED', 'Value ×1.6 over the unbroken blade', C.goldHi],
      ['WARNING', 'A second break will shatter it', C.vermilionHi],
    ];
    rows.forEach(([k, v, col], i) => {
      b += textLine(k, [44, 448 + i * 40, 130, 15], { size: 11, weight: 'bold', fill: '#8c8170', ls: 1.6 });
      b += textLine(v, [176, 444 + i * 40, W - 220, 22], { size: 15, fill: col, weight: 'bold' });
    });
    b += textBlock(`“${it.desc[0].toUpperCase() + it.desc.slice(1)} — and then, a seam of gold.”`, [52, 606, W - 104, 40], { size: 13, font: 'serif', fill: C.goldPale, align: 'middle', lineHeight: 1.3, valign: 'middle' });
  } else {
    const e35 = canon.eventById.E35;
    b += chip('STATE · JOINED', 44, 392, { color: C.jadeHi, w: 150 });
    b += chip(`${e35.consumes_vessels.length} VESSELS`, 202, 392, { color: C.goldHi, w: 120 });
    b += `<rect x="44" y="431.4" width="${W - 88}" height="1.2" fill="url(#goldEdge)" opacity="0.6"/>`;
    const sw = { hearthward: '#b8c2cc', pack_frame: '#c9a27a', counting_lantern: '#bfe4ee', assay_rapier: '#d7d0c4', bowl_shard: '#7c8f86' };
    const role = { hearthward: 'the steel', pack_frame: 'the guard', counting_lantern: 'the glass', assay_rapier: 'the point', bowl_shard: 'the heart' };
    e35.consumes_vessels.forEach((v, i) => {
      const yy = 446 + i * 30;
      b += `<rect x="44" y="${yy}" width="20" height="20" rx="4" fill="${sw[v]}" stroke="${C.goldHi}" stroke-width="1.5"/>`;
      b += textLine(canon.itemById[v].name, [74, yy + 1, 270, 20], { size: 14, fill: '#efe3c8', weight: 'bold' });
      b += textLine(role[v], [W - 160, yy + 2, 116, 18], { size: 13, fill: C.jadeHi, align: 'end', font: 'serif' });
    });
    b += textBlock('“No one’s original. Everyone’s.”', [52, 606, W - 104, 40], { size: 15, font: 'serif', fill: C.goldPale, align: 'middle', valign: 'middle' });
  }
  return { file: `status/item-${id.replace(/_/g, '-')}.svg`, kind: 'item-card', title: `Relic — ${it.name}`, svg: svgDoc({ w: W, h: H, title: `Item card — ${it.name}`, defs: panelDefs() + bdDefs, body: b }) };
}

export function allStatus(canon) {
  return [
    statusWindow(canon, {
      eventId: 'E15', file: 'status/status-tsugu-copper.svg', title: 'Copper (Day 6)', place: 'ASSAY HALL OF LANTHORN', headline: 'STATUS · TIER ASCENSION',
      appraisal: { assessor: canon.assessorById.never_paid.name, deed: canon.eventById.E15.deed, delta: canon.eventById.E15.value, consequence: 'Tier reached: Copper. Boon chosen: Steady Hands. New art unlocked: Urushi Bind.' },
      newSkills: canon.eventById.E15.unlocks,
    }),
    statusWindow(canon, {
      eventId: 'E39', file: 'status/status-tsugu-bronze.svg', title: 'Bronze (Day 15)', place: 'FLOOR 5 · THE BELFRY', headline: 'STATUS · MILESTONE',
      appraisal: { assessor: canon.assessorById.never_paid.name, deed: canon.eventById.E39.deed, delta: canon.eventById.E39.value, consequence: 'Tier reached: Bronze. The Cracked Warden yields and is re-appraised: Heirloom.' },
      newSkills: ['yobitsugi'],
    }),
    deltaSheet(canon),
    bidPopup(canon),
    ...canon.skills.filter((s) => s.owner === 'tsugu').map((s) => skillCard(canon, s.id)),
    itemCard(canon, 'hearthward'),
    itemCard(canon, 'yobitsugi_blade'),
  ];
}
