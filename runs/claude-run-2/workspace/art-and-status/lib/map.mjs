// Assay Hall survey map of the Hollow Spire for Book 1: Lanthorn at the base,
// Floors 1-5 as floating shards joined by fissures, encounters, the party's route,
// and a day-by-day ledger generated from story-engine/data/timeline.json.
import { C, f2, svgDoc, crack, goldSeam, rng, poly, smooth, hankoKin, polyline, sparkles } from './svg.mjs';
import { textLine, textBlock, richLine, measure } from './text.mjs';
import { warden, wardenDefs } from './warden.mjs';

const INKC = '#2a2118';
const PAPER = '#efe4cc';

function island(cx, cy, rw, rh, seed, top) {
  const r = rng(seed);
  const n = 16;
  const rim = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rim.push([cx + Math.cos(a) * rw * (0.86 + r() * 0.18), cy + Math.sin(a) * rh * (0.8 + r() * 0.25)]);
  }
  // underside: jagged rock cone below the rim's lower half
  const under = [[cx - rw * 0.98, cy + 4]];
  const m = 9;
  for (let i = 1; i < m; i++) {
    const t = i / m;
    const depth = Math.sin(t * Math.PI) * rh * (1.6 + r() * 0.9);
    under.push([cx - rw + t * 2 * rw + (r() - 0.5) * 18, cy + rh * 0.4 + depth * (0.5 + r() * 0.6)]);
  }
  under.push([cx + rw * 0.98, cy + 4]);
  let s = `<path d="${poly(under)}" fill="#5f4e3e" stroke="${INKC}" stroke-width="2.2" stroke-linejoin="round"/>`;
  s += `<path d="${poly(under)}" fill="url(#hatchLight)" opacity="0.35"/>`;
  s += `<path d="${smooth(rim, true, 0.35)}" fill="${top}" stroke="${INKC}" stroke-width="2.6"/>`;
  s += `<path d="${smooth(rim, true, 0.35)}" fill="url(#paperTone)" opacity="0.5"/>`;
  return { svg: s, rim };
}

const GROUP_LABEL = {
  E00: 'The bowl’s crack takes light', E01: 'Appraised: [Mender], 0 Marks', E03: 'First Seam — Pell’s frame, four cups',
  E08: 'First Break · Iseul appears', E12: 'Cassian’s contract refused', E13: 'Hearthward mended · Copper',
  E16: 'Odran’s down payment', E17: 'First Urushi Bind', E20: 'Rent paid at Hesper’s desk', E21: 'Pell repaid, every grain',
  E22: 'Iseul watches the attic window', E23: 'Stair sabotaged · survived', E27: 'The Pawnbroker’s bid — declined',
  E28: 'Hearthward shatters', E31: 'Yobitsugi · the Warden yields · Bronze', E40: 'Bounty, debts, the pawn ticket',
};

export function ledgerGroups(canon) {
  const groups = [];
  let gilt = 0, value = 0;
  for (const e of canon.events) {
    const last = groups[groups.length - 1];
    const sameGroup = last && last.day === e.day && (last.loc === e.location || (['quill_attic', 'varga_room'].includes(last.loc) && ['quill_attic', 'varga_room'].includes(e.location) && e.type !== 'interlude' && e.type !== 'bid'));
    if (!sameGroup) groups.push({ day: e.day, loc: e.location, first: e.id, ids: [] });
    const g = groups[groups.length - 1];
    g.ids.push(e.id);
    gilt += e.gilt || 0; value += e.value || 0;
    g.gilt = gilt; g.value = value;
  }
  return groups.map((g) => ({ ...g, label: GROUP_LABEL[g.first] || canon.eventById[g.first].note || canon.eventById[g.first].type, place: canon.locById[g.loc].name.replace(/^Floor (\d) — /, 'F$1 · ') }));
}

export function spireMap(canon) {
  const W = 1400, H = 1900;
  const r = rng(404);
  let b = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  b += `<rect width="${W}" height="${H}" filter="url(#paper)"/>`;
  b += `<rect width="${W}" height="${H}" fill="url(#vignette)"/>`;
  // frame
  b += `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${INKC}" stroke-width="3"/><rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${INKC}" stroke-width="1"/>`;
  // title cartouche
  b += `<rect x="300" y="56" width="800" height="118" fill="${PAPER}" stroke="${INKC}" stroke-width="2.5"/><rect x="308" y="64" width="784" height="102" fill="none" stroke="${C.vermilionDeep}" stroke-width="1.2"/>`;
  b += textLine('THE HOLLOW SPIRE', [330, 74, 740, 50], { size: 44, weight: 'bold', font: 'serif', fill: INKC, ls: 6, align: 'middle' });
  b += textLine('Assay Hall survey of the Book 1 ascent · Lanthorn to the Belfry · Days 1–16', [330, 132, 740, 22], { size: 16, fill: '#5a4a38', align: 'middle' });
  b += hankoKin(1112, 70, 84);
  // elevation ladder (left)
  const floors = canon.world.locations.filter((l) => l.world === 'spire').sort((a, b2) => b2.floor - a.floor);
  const FY = { 5: 360, 4: 620, 3: 880, 2: 1140, 1: 1400 };
  const FX = { 5: 470, 4: 450, 3: 490, 2: 455, 1: 495 };
  const RW = (n) => 290 - n * 6;
  b += `<line x1="96" y1="300" x2="96" y2="1720" stroke="${INKC}" stroke-width="2"/>`;
  for (const fl of [0, 1, 2, 3, 4, 5]) {
    const y = fl === 0 ? 1700 : FY[fl];
    b += `<line x1="84" y1="${y}" x2="108" y2="${y}" stroke="${INKC}" stroke-width="2"/>`;
    b += textLine(fl === 0 ? 'F0' : `F${fl}`, [52, y - 30, 60, 22], { size: 18, weight: 'bold', font: 'serif', fill: INKC });
  }
  b += `<path d="M96 300 l-10 22 h20 z" fill="${INKC}"/>`;
  b += `<g transform="translate(70 1010) rotate(-90)">${textLine('ASCENT', [-80, -12, 160, 22], { size: 16, weight: 'bold', fill: '#5a4a38', ls: 8, align: 'middle' })}</g>`;
  // city of Lanthorn
  let city = '';
  const cityTop = 1640;
  for (let i = 0; i < 26; i++) {
    const bx = 190 + i * 32 + r() * 10, bw = 30 + r() * 22, bh = 40 + r() * 70;
    city += `<path d="M${f2(bx)} 1800 V${f2(cityTop + 120 - bh)} L${f2(bx + bw / 2)} ${f2(cityTop + 100 - bh - 14)} L${f2(bx + bw)} ${f2(cityTop + 120 - bh)} V1800 Z" fill="#d9c7a3" stroke="${INKC}" stroke-width="1.6"/>`;
    if (r() < 0.5) city += `<rect x="${f2(bx + bw * 0.35)}" y="${f2(cityTop + 130 - bh)}" width="7" height="9" fill="${C.gold}" stroke="${INKC}" stroke-width="0.8"/>`;
  }
  b += city;
  // spire stump rising from the city with the Breaking crack
  b += `<path d="M430 1760 L450 1500 L470 1470 L495 1490 L510 1460 L530 1500 L550 1760 Z" fill="#cdb896" stroke="${INKC}" stroke-width="2.4"/>`;
  b += `<path d="M470 1500 L485 1560 L476 1620 L492 1700" stroke="${INKC}" stroke-width="2" fill="none"/>`;
  b += textLine('the Breaking, forty years ago', [560, 1540, 300, 18], { size: 13, fill: '#6a5a44', font: 'serif' });
  b += `<path d="M556 1534 L536 1520" stroke="${INKC}" stroke-width="1.2"/>`;
  b += `<path d="M180 1800 H1000" stroke="${INKC}" stroke-width="2.5"/>`;
  b += textLine('LANTHORN', [200, 1812, 780, 40], { size: 32, weight: 'bold', font: 'serif', fill: INKC, ls: 14, align: 'middle' });
  // city landmarks (pins)
  const pins = [
    ['assay_hall', 330, 1700, 'Assay Hall'], ['lamp_and_ladle', 760, 1708, 'Lamp & Ladle · the attic'],
    ['concord_house', 900, 1650, 'Gilded Concord'], ['varga_room', 230, 1756, 'Saltstair'],
  ];
  const plate = (label, cx, y, size = 13) => {
    const w = measure(label, { weight: 'bold', size }) + 16;
    return `<rect x="${f2(cx - w / 2)}" y="${y}" width="${f2(w)}" height="${size + 9}" rx="4" fill="${PAPER}" stroke="${INKC}" stroke-width="1.3"/>`
      + textLine(label, [f2(cx - w / 2 + 6), y + 3, f2(w - 12), size + 3], { size, weight: 'bold', fill: INKC, align: 'middle', valign: 'middle' });
  };
  for (const [id, x, y, label] of pins) {
    b += `<path d="M${x} ${y} l-9 -20 a10 10 0 1 1 18 0 z" fill="${id === 'concord_house' ? C.gold : C.indigo2}" stroke="${INKC}" stroke-width="1.6"/><circle cx="${x}" cy="${y - 23}" r="3.5" fill="${PAPER}"/>`;
    b += plate(label, x, y + 4);
  }
  // floating floors
  const tops = { 1: '#e2cfa6', 2: '#d8c09a', 3: '#c9d2c4', 4: '#ddd0b4', 5: '#e6caa0' };
  const isl = {};
  for (const fl of floors) {
    const n = fl.floor;
    const I = island(FX[n], FY[n], RW(n), 66, 10 + n * 7, tops[n]);
    isl[n] = I;
    b += I.svg;
  }
  // per-floor details
  const cxy = (n) => [FX[n], FY[n]];
  { // F1 market stalls
    const [x, y] = cxy(1);
    for (let i = 0; i < 9; i++) { const sx = x - 230 + i * 52, sy = y - 20 + (i % 2) * 18; b += `<rect x="${sx}" y="${sy}" width="34" height="18" fill="#cbb48a" stroke="${INKC}" stroke-width="1.4"/><path d="M${sx - 3} ${sy} l20 -12 l20 12 z" fill="${i % 3 ? C.vermilion : C.indigo2}" stroke="${INKC}" stroke-width="1.2"/>`; }
  }
  { // F2 kilns + shards
    const [x, y] = cxy(2);
    for (let i = 0; i < 5; i++) { const kx = x - 210 + i * 100; b += `<path d="M${kx - 26} ${y + 14} Q${kx} ${y - 40} ${kx + 26} ${y + 14} Z" fill="#b9805a" stroke="${INKC}" stroke-width="1.6"/><rect x="${kx - 7}" y="${y}" width="14" height="14" fill="#3a2418"/>`; }
    for (let i = 0; i < 30; i++) b += `<path d="M${f2(x - 230 + r() * 460)} ${f2(y - 30 + r() * 60)} l6 -3 l3 6 z" fill="#8a6a4a"/>`;
  }
  { // F3 water + drowned kiln dome + collapsed stair
    const [x, y] = cxy(3);
    b += `<ellipse cx="${x - 40}" cy="${y + 4}" rx="190" ry="34" fill="#7fa7b2" stroke="${INKC}" stroke-width="1.6"/>`;
    for (let i = 0; i < 5; i++) b += `<path d="M${x - 180 + i * 70} ${y + 2 + (i % 2) * 8} q12 -6 24 0" stroke="#e8f2f4" stroke-width="2" fill="none"/>`;
    b += `<path d="M${x - 90} ${y + 6} Q${x - 40} ${y - 70} ${x + 10} ${y + 6} Z" fill="#a8704a" stroke="${INKC}" stroke-width="1.8"/>`;
    b += `<path d="M${x + 170} ${y - 30} l14 0 l0 12 l14 0 l0 12 l14 0" stroke="${INKC}" stroke-width="3" fill="none"/><path d="M${x + 198} ${y - 6} l10 8 l-6 10 l12 6" stroke="${C.vermilion}" stroke-width="3" fill="none"/>`;
  }
  { // F4 scaffold + clocks
    const [x, y] = cxy(4);
    for (let i = 0; i < 8; i++) b += `<line x1="${x - 220 + i * 60}" y1="${y - 46}" x2="${x - 220 + i * 60}" y2="${y + 20}" stroke="${INKC}" stroke-width="2"/>`;
    for (const yy of [y - 40, y - 12]) b += `<line x1="${x - 230}" y1="${yy}" x2="${x + 200}" y2="${yy}" stroke="${INKC}" stroke-width="2"/>`;
    for (const cx of [x - 130, x + 70]) b += `<circle cx="${cx}" cy="${y - 26}" r="22" fill="${PAPER}" stroke="${INKC}" stroke-width="2"/><path d="M${cx} ${y - 26} v-14 M${cx} ${y - 26} l10 6" stroke="${C.vermilionDeep}" stroke-width="2"/>`;
  }
  { // F5 belfry frame + the Warden
    const [x, y] = cxy(5);
    b += `<path d="M${x - 150} ${y + 10} L${x - 120} ${y - 150} L${x + 120} ${y - 150} L${x + 150} ${y + 10}" stroke="${INKC}" stroke-width="5" fill="none"/><line x1="${x - 140}" y1="${y - 150}" x2="${x + 140}" y2="${y - 150}" stroke="${INKC}" stroke-width="8"/>`;
    b += warden({ x, y: y - 8, W: 120, H: 120, crackGlow: 0.9, seed: 8, glowColor: C.vermilion }).svg;
  }
  // fissures between floors (and from the spire stump to F1)
  const fiss = [[[495, 1470], [510, 1345]], [[490, 1440], [470, 1185]], [[458, 1180], [495, 930]], [[510, 920], [455, 670]], [[460, 650], [475, 410]]];
  fiss.forEach(([a, c2], i) => {
    const k = crack(a, c2, { seed: 70 + i, segs: 10, rough: 0.12, branches: 1, branchLen: 0.2 });
    b += `<path d="${polyline(k.main)}" stroke="${INKC}" stroke-width="7" fill="none" stroke-linejoin="round" opacity="0.85"/>`;
    b += `<path d="${polyline(k.main)}" stroke="${C.gold}" stroke-width="2" fill="none" stroke-linejoin="round"/>`;
  });
  // route of the party (vermilion), with day markers
  const route = [[330, 1680], [420, 1620], [470, 1520], [510, 1420], [520, 1395], [510, 1300], [465, 1200], [455, 1150], [485, 1010], [500, 900], [510, 880], [480, 760], [450, 640], [455, 620], [465, 500], [470, 380]];
  b += `<path d="${smooth(route, false, 0.5)}" stroke="${C.vermilion}" stroke-width="4" fill="none" stroke-dasharray="12 9" stroke-linecap="round"/>`;
  // day markers derived from timeline.json: city landmarks list every day the party was there
  const daysAt = (locs) => [...new Set(canon.events.filter((e) => locs.includes(e.location) && e.day > 0).map((e) => e.day))].sort((a, c) => a - c);
  const firstDay = (loc) => daysAt([loc])[0];
  const marks = [
    [330, 1680, daysAt(['assay_hall']).join('·')], [760, 1688, daysAt(['lamp_and_ladle', 'quill_attic']).join('·')],
    [900, 1630, daysAt(['concord_house']).join('·')], [230, 1736, daysAt(['varga_room']).join('·')],
    [520, 1395, String(firstDay('f1_shard_market'))], [455, 1150, String(firstDay('f2_potters_field'))], [510, 880, String(firstDay('f3_drowned_kiln'))],
    [455, 620, String(firstDay('f4_scaffold'))], [470, 380, String(firstDay('f5_belfry'))],
  ];
  for (const [x, y, d] of marks) {
    const w = Math.max(34, measure(d, { weight: 'bold', size: 14 }) + 20);
    b += `<rect x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="15" fill="${C.vermilion}" stroke="${INKC}" stroke-width="1.8"/>`;
    b += textLine(d, [x - w / 2 + 4, y - 11, w - 8, 22], { size: 14, weight: 'bold', fill: '#fff', align: 'middle', valign: 'middle' });
  }
  // floor labels + encounters (from world.json)
  for (const fl of floors) {
    const n = fl.floor;
    const [x, y] = cxy(n);
    const lx = x + RW(n) - 20;
    const name = fl.name.replace(/^Floor \d — /, '');
    b += `<line x1="${lx - 30}" y1="${y - 52}" x2="${lx + 18}" y2="${y - 80}" stroke="${INKC}" stroke-width="1.2"/>`;
    b += textLine(`F${n} · ${name.toUpperCase()}`, [lx + 18, y - 104, 1006 - (lx + 18), 26], { size: 20, weight: 'bold', font: 'serif', fill: INKC });
    const foes = fl.enemies.map((id) => canon.enemyById[id].name).join(' · ');
    b += `<path d="M${lx + 26} ${y - 64} l7 -7 l7 7 l-7 7 z" fill="${C.vermilionDeep}"/>`;
    b += textLine(foes, [lx + 44, y - 74, 1006 - (lx + 44), 18], { size: 14, fill: '#6a2a1a', weight: 'bold' });
  }
  // right column: ledger of the ascent
  const gx = 1030, gw = 320;
  b += `<rect x="${gx - 10}" y="240" width="${gw + 20}" height="1160" fill="${PAPER}" stroke="${INKC}" stroke-width="2"/>`;
  b += textLine('LEDGER OF THE ASCENT', [gx, 254, gw, 26], { size: 19, weight: 'bold', font: 'serif', fill: INKC, ls: 2, align: 'middle' });
  b += textLine('day · place · deed · gilt / marks after', [gx, 284, gw, 16], { size: 12, fill: '#6a5a44', align: 'middle' });
  const groups = ledgerGroups(canon).filter((g) => g.loc !== 'kanazawa_workshop');
  const rowH = (1380 - 312) / groups.length;
  groups.forEach((g, i) => {
    const y = 312 + i * rowH;
    b += `<line x1="${gx}" y1="${f2(y)}" x2="${gx + gw}" y2="${f2(y)}" stroke="${INKC}" stroke-opacity="0.35"/>`;
    b += `<circle cx="${gx + 18}" cy="${f2(y + rowH / 2)}" r="15" fill="${g.loc.startsWith('f') ? C.vermilion : C.indigo2}" stroke="${INKC}" stroke-width="1.4"/>`;
    b += textLine(String(g.day), [gx + 5, f2(y + rowH / 2 - 9), 26, 18], { size: 13, weight: 'bold', fill: '#fff', align: 'middle', valign: 'middle' });
    b += textLine(g.place, [gx + 42, f2(y + 6), gw - 44, 16], { size: 12, weight: 'bold', fill: '#5a4a38' });
    b += textLine(g.label, [gx + 42, f2(y + 24), gw - 44, 18], { size: 14, font: 'serif', fill: INKC });
    b += textLine(`${g.gilt} grains · ${g.value} Marks`, [gx + 42, f2(y + 45), gw - 44, 15], { size: 11.5, fill: '#8a5a2a' });
  });
  // legend
  const ly = 1430;
  b += `<rect x="${gx - 10}" y="${ly}" width="${gw + 20}" height="290" fill="${PAPER}" stroke="${INKC}" stroke-width="2"/>`;
  b += textLine('LEGEND', [gx, ly + 14, gw, 22], { size: 17, weight: 'bold', font: 'serif', fill: INKC, ls: 3, align: 'middle' });
  const leg = [
    [`<path d="M${gx + 6} ${ly + 70} h44" stroke="${C.vermilion}" stroke-width="4" stroke-dasharray="10 7"/>`, 'Route of the party'],
    [`<rect x="${gx + 10}" y="${ly + 102}" width="34" height="24" rx="12" fill="${C.vermilion}" stroke="${INKC}"/>`, 'Day(s) of a canon event'],
    [`<path d="M${gx + 20} ${ly + 160} l7 -7 l7 7 l-7 7 z" fill="${C.vermilionDeep}"/>`, 'Encounters on the floor'],
    [`<path d="M${gx + 6} ${ly + 200} l12 -6 l10 8 l12 -8" stroke="${INKC}" stroke-width="6" fill="none"/><path d="M${gx + 6} ${ly + 200} l12 -6 l10 8 l12 -8" stroke="${C.gold}" stroke-width="2" fill="none"/>`, 'Fissure (climbable crack)'],
    [`<path d="M${gx + 27} ${ly + 256} l-8 -18 a9 9 0 1 1 16 0 z" fill="${C.indigo2}" stroke="${INKC}"/>`, 'Landmark in Lanthorn'],
  ];
  leg.forEach(([icon, label], i) => { b += icon + textLine(label, [gx + 64, ly + 56 + i * 46, gw - 70, 20], { size: 15, fill: INKC }); });
  // compass-ish seal + scale note
  b += textBlock('Not to scale. Floors drift; fissures move with the weather.', [gx, ly + 266 - 4, gw, 20], { size: 11.5, fill: '#6a5a44', align: 'middle', font: 'serif' });
  b += textLine('Surveyed for the Assay Hall of Lanthorn', [gx, 1742, gw, 18], { size: 14, font: 'serif', fill: '#5a4a38', align: 'middle' });
  b += textLine('Clerk H. Quill · Day 16', [gx, 1764, gw, 18], { size: 14, font: 'serif', fill: '#5a4a38', align: 'middle' });
  const defs = wardenDefs() + `<radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a2a14" stop-opacity="0.35"/></radialGradient>
    <linearGradient id="paperTone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.5"/><stop offset="1" stop-color="#000" stop-opacity="0.15"/></linearGradient>`;
  return [{ file: 'map/hollow-spire-book1.svg', kind: 'map', title: 'Map — The Hollow Spire, Book 1 ascent', svg: svgDoc({ w: W, h: H, title: 'The Hollow Spire — Book 1 survey map', desc: 'Lanthorn, Floors 1-5, fissures, encounters, route and ledger (from timeline.json)', defs, body: b }) }];
}

export const allMap = (canon) => spireMap(canon);
