#!/usr/bin/env node
/**
 * Continuity and stat-math validator for Star-Glass Regressor (Fixture).
 * Zero-dependency Node 22 native TypeScript (erasable syntax).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface LoreRules {
  over_refraction_threshold: number;
  shatter_threshold: number;
  base_hp_per_temper: number;
}

interface CharacterEntry {
  id: string;
  name: string;
  faction: string;
  constellation_id: string | null;
  stats: {
    resonance: number;
    temper: number;
    max_hp: number;
  };
}

interface ChapterSnapshot {
  chapter: number;
  title: string;
  character_id: string;
  hp: number;
  fracture_pct: number;
  star_coins: number;
  location: string;
}

interface LoreDatabase {
  rules: LoreRules;
  constellations: Array<{ id: string; modifier: string }>;
  factions: Array<{ id: string; name: string }>;
  characters: CharacterEntry[];
  chapter_snapshots: ChapterSnapshot[];
}

function validateLore(dbPath: string): string[] {
  const data = JSON.parse(fs.readFileSync(dbPath, "utf8")) as LoreDatabase;
  const errors: string[] = [];

  const hpPerTemper = data.rules.base_hp_per_temper;
  const shatterLimit = data.rules.shatter_threshold;

  const factions = new Set(data.factions.map((f) => f.id));
  const constellations = new Set(data.constellations.map((c) => c.id));
  const charMap = new Map<string, CharacterEntry>();

  for (const char of data.characters) {
    charMap.set(char.id, char);
    if (!factions.has(char.faction)) {
      errors.push(`${char.id}: unknown faction '${char.faction}'`);
    }
    if (char.constellation_id !== null && !constellations.has(char.constellation_id)) {
      errors.push(`${char.id}: unknown constellation '${char.constellation_id}'`);
    }
    const expectedHp = char.stats.temper * hpPerTemper;
    if (char.stats.max_hp !== expectedHp) {
      errors.push(
        `${char.id}: max_hp=${char.stats.max_hp} violates Temper*${hpPerTemper}=${expectedHp}`,
      );
    }
  }

  let prevChapter = 0;
  for (const snap of data.chapter_snapshots) {
    if (snap.chapter <= prevChapter) {
      errors.push(`chapter snapshot ${snap.chapter} out of chronological order`);
    }
    prevChapter = snap.chapter;

    const char = charMap.get(snap.character_id);
    if (!char) {
      errors.push(`chapter ${snap.chapter}: unknown character '${snap.character_id}'`);
      continue;
    }
    if (snap.hp < 0 || snap.hp > char.stats.max_hp) {
      errors.push(
        `chapter ${snap.chapter}: hp=${snap.hp} out of range [0, ${char.stats.max_hp}]`,
      );
    }
    if (snap.fracture_pct < 0 || snap.fracture_pct >= shatterLimit) {
      errors.push(
        `chapter ${snap.chapter}: fracture_pct=${snap.fracture_pct} reached/exceeded shatter limit ${shatterLimit}`,
      );
    }
    if (snap.star_coins < 0) {
      errors.push(`chapter ${snap.chapter}: negative star_coins=${snap.star_coins}`);
    }
  }

  return errors;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(here, "lore-db.json");
const errors = validateLore(dbPath);

if (errors.length > 0) {
  console.error("Continuity check FAILED:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Continuity check PASSED (${path.basename(dbPath)}): stats, factions, constellations, and chapter snapshots valid.`,
);
