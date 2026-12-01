// Canon loader: every number drawn by the art suite is derived from
// story-engine/data/*.json (the studio's single source of truth).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
const DATA = path.join(ROOT, 'story-engine', 'data');
const J = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));

export function loadCanon() {
  const system = J('system.json');
  const skills = J('skills.json').skills;
  const characters = J('characters.json').characters;
  const world = J('world.json');
  const items = J('items.json');
  const timeline = J('timeline.json');
  const sc = J('seeds_and_chapters.json');
  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const canon = {
    system, skills, skillById: byId(skills), characters, charById: byId(characters), world,
    locById: byId(world.locations), enemyById: byId(world.enemies), assessorById: byId(world.assessors),
    items, itemById: byId(items.items), timeline, events: timeline.events, eventById: byId(timeline.events),
    seeds: sc.seeds, chapters: sc.chapters,
  };
  canon.ledger = buildLedger(canon);
  return canon;
}

export function tierFor(system, value) {
  let t = system.tiers[0];
  for (const tier of system.tiers) if (tier.min_value != null && value >= tier.min_value) t = tier;
  return t;
}

// Running gilt / value after every event, plus derived tier and unlocked skills.
function buildLedger(canon) {
  let gilt = 0, value = 0;
  const unlocked = new Set(canon.skills.filter((s) => s.owner === 'tsugu' && s.unlock.type === 'start').map((s) => s.id));
  const rows = [];
  for (const e of canon.events) {
    const before = { gilt, value };
    if (e.gilt) gilt += e.gilt;
    if (e.value) value += e.value;
    for (const u of e.unlocks || []) unlocked.add(u);
    const tier = tierFor(canon.system, value);
    rows.push({ id: e.id, day: e.day, event: e, before, gilt, value, tier, unlocked: [...unlocked] });
  }
  return rows;
}

// Tsugu's appraised state immediately after a given event id.
export function tsuguAt(canon, eventId) {
  const row = canon.ledger.find((r) => r.id === eventId);
  if (!row) throw new Error('unknown event ' + eventId);
  const t = row.tier;
  const boon = canon.system.boons_at_copper.find((b) => b.canon_choice);
  const copperMin = canon.system.tiers.find((x) => x.id === 'copper').min_value;
  const hasBoon = row.value >= copperMin;
  // Tier stats are BASE values; the canon Copper boon (Steady Hands) is applied on top.
  const eff = (stat, key) => stat + (hasBoon && boon.effect[key] ? boon.effect[key] : 0);
  return {
    eventId, day: row.day, gilt: row.gilt, value: row.value, tier: t,
    vigor: eff(t.vigor, 'vigor'), power: eff(t.power, 'power'), guard: eff(t.guard, 'guard'),
    strainCap: eff(t.strain_cap, 'strain_cap'),
    boon: hasBoon ? boon : null,
    unlocked: row.unlocked,
    nextTier: canon.system.tiers.find((x) => x.min_value != null && x.min_value > row.value) || null,
  };
}

export function deltasFor(canon) {
  // Prose-style Delta-Window lines for every gilt/value event, derived from the ledger.
  return canon.ledger
    .filter((r) => r.event.gilt || r.event.value)
    .map((r) => ({ id: r.id, day: r.day, gilt: r.event.gilt || 0, value: r.event.value || 0, giltAfter: r.gilt, valueAfter: r.value, tier: r.tier, event: r.event }));
}
