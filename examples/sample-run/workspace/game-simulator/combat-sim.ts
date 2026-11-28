#!/usr/bin/env node
/**
 * Combat and Fracture-Stress balance simulator for Star-Glass Regressor (Fixture).
 * Deterministic seeded PRNG in zero-dependency Node 22 native TypeScript.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface EncounterOutcome {
  won: boolean;
  shattered: boolean;
  turns: number;
  vents: number;
  over_refract_hits: number;
}

interface StrategyStats {
  trials: number;
  win_rate: number;
  shatter_rate: number;
  avg_turns: number;
}

interface SimulationReport {
  encounter: string;
  strategies: Record<string, StrategyStats>;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function simulateEncounter(seed: number, ventThreshold: number): EncounterOutcome {
  const rng = mulberry32(seed);
  let renHp = 100;
  let fracture = 12;
  let stalkerHp = 120;
  let turns = 0;
  let overRefractHits = 0;
  let vents = 0;

  while (renHp > 0 && stalkerHp > 0 && turns < 30) {
    turns += 1;
    if (fracture >= ventThreshold) {
      fracture = Math.max(0, fracture - 45);
      vents += 1;
    } else {
      const over = fracture >= 75;
      let dmg = randInt(rng, 18, 26);
      if (over) {
        dmg = Math.floor(dmg * 1.65);
        overRefractHits += 1;
      }
      stalkerHp -= dmg;
      fracture += randInt(rng, 14, 22);
    }

    if (stalkerHp <= 0) {
      break;
    }

    renHp -= randInt(rng, 10, 18);
    fracture += randInt(rng, 8, 15);
    if (fracture >= 100) {
      return {
        won: false,
        shattered: true,
        turns,
        vents,
        over_refract_hits: overRefractHits,
      };
    }
  }

  return {
    won: stalkerHp <= 0 && renHp > 0,
    shattered: false,
    turns,
    vents,
    over_refract_hits: overRefractHits,
  };
}

function runBatch(trials = 200): SimulationReport {
  const strategies: Record<string, StrategyStats> = {};
  const configs: Array<[string, number]> = [
    ["cautious_vent_65", 65],
    ["over_refract_80", 80],
    ["reckless_never_vent", 101],
  ];

  for (const [label, threshold] of configs) {
    const outcomes: EncounterOutcome[] = [];
    for (let i = 0; i < trials; i += 1) {
      outcomes.push(simulateEncounter(1000 + i, threshold));
    }
    const wins = outcomes.filter((r) => r.won).length;
    const shatters = outcomes.filter((r) => r.shattered).length;
    const avgTurns =
      Math.round(
        (outcomes.reduce((acc, r) => acc + r.turns, 0) / trials) * 100,
      ) / 100;
    strategies[label] = {
      trials,
      win_rate: Math.round((wins / trials) * 1000) / 1000,
      shatter_rate: Math.round((shatters / trials) * 1000) / 1000,
      avg_turns: avgTurns,
    };
  }

  return {
    encounter: "Ren Tachibana (Lv.1) vs Shard Stalker (Lv.3) — Solo Stress Test",
    strategies,
  };
}

const here = path.dirname(fileURLToPath(import.meta.url));
const report = runBatch(200);
const outPath = path.join(here, "sim-report.json");
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify(report, null, 2));
