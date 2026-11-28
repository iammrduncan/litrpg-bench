#!/usr/bin/env node
/**
 * Generate a sleek Korean Holographic System & Constellation Status Window SVG
 * directly from story-engine/lore-db.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface CharacterEntry {
  name: string;
  class: string;
  level: number;
  stats: { resonance: number; temper: number; max_hp: number };
}

interface SnapshotEntry {
  chapter: number;
  hp: number;
  fracture_pct: number;
  star_coins: number;
}

interface LoreDb {
  constellations: Array<{ modifier: string }>;
  characters: CharacterEntry[];
  chapter_snapshots: SnapshotEntry[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderStatusSvg(
  char: CharacterEntry,
  snap: SnapshotEntry,
  constellationName: string,
): string {
  const name = escapeXml(char.name);
  const cls = escapeXml(char.class);
  const sponsor = escapeXml(constellationName);
  const hpW = Math.max(0, Math.min(410, Math.floor(410 * (snap.hp / char.stats.max_hp))));
  const frW = Math.max(0, Math.min(410, Math.floor(410 * (snap.fracture_pct / 100))));
  const overActive = snap.fracture_pct >= 75;
  const frColor = overActive ? "#fbbf24" : "#38bdf8";
  const frLabel = overActive ? "OVER-REFRACTION ACTIVE" : "NOMINAL";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 410" width="660" height="410" role="img" aria-label="Holographic System Status Window for ${name}">
  <defs>
    <linearGradient id="holoBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070d1d"/>
      <stop offset="55%" stop-color="#0d1730"/>
      <stop offset="100%" stop-color="#131630"/>
    </linearGradient>
    <linearGradient id="holoBorder" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#818cf8"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </linearGradient>
    <linearGradient id="hpGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <linearGradient id="fracGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="72%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#f43f5e"/>
    </linearGradient>
  </defs>

  <rect x="6" y="6" width="648" height="398" rx="14" fill="url(#holoBg)" stroke="url(#holoBorder)" stroke-width="2"/>
  <rect x="15" y="15" width="630" height="380" rx="9" fill="none" stroke="#38bdf8" stroke-opacity="0.18" stroke-width="1"/>
  <path d="M 28 36 L 28 24 L 48 24 M 632 36 L 632 24 L 612 24 M 28 374 L 28 386 L 48 386 M 632 374 L 632 386 L 612 386" fill="none" stroke="#38bdf8" stroke-width="2" stroke-opacity="0.75"/>

  <text x="36" y="48" fill="#38bdf8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="3">[ SYSTEM // STAR-GLASS LEDGER ]</text>
  <text x="624" y="48" text-anchor="end" fill="#fbbf24" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="1.5">RANK 0 · UNLISTED</text>
  <line x1="36" y1="60" x2="624" y2="60" stroke="#38bdf8" stroke-opacity="0.3"/>

  <text x="36" y="96" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="27" font-weight="700">${name}</text>
  <text x="36" y="119" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12.5">${cls}  |  Lv. ${char.level}  |  Vol. 1 Ch. ${snap.chapter}</text>
  <text x="624" y="94" text-anchor="end" fill="#fbbf24" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700">★ ${snap.star_coins} COINS</text>
  <text x="624" y="114" text-anchor="end" fill="#a5b4fc" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">FLOOR 1 // VAULT NINE</text>

  <text x="36" y="158" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">VITALITY (HP)</text>
  <text x="446" y="158" text-anchor="end" fill="#f8fafc" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">${snap.hp} / ${char.stats.max_hp}</text>
  <rect x="36" y="168" width="410" height="13" rx="4" fill="#1e293b"/>
  <rect x="36" y="168" width="${hpW}" height="13" rx="4" fill="url(#hpGrad)"/>

  <text x="36" y="212" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">FRACTURE LOAD</text>
  <text x="446" y="212" text-anchor="end" fill="${frColor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">${snap.fracture_pct}% (${frLabel})</text>
  <rect x="36" y="222" width="410" height="13" rx="4" fill="#1e293b"/>
  <rect x="36" y="222" width="${frW}" height="13" rx="4" fill="url(#fracGrad)"/>
  <line x1="343" y1="218" x2="343" y2="239" stroke="#f8fafc" stroke-width="1.5" stroke-dasharray="3,2"/>

  <rect x="472" y="146" width="152" height="94" rx="8" fill="#0b1224" stroke="#334155"/>
  <text x="488" y="172" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">RESONANCE</text>
  <text x="608" y="172" text-anchor="end" fill="#38bdf8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="19" font-weight="700">${char.stats.resonance}</text>
  <text x="488" y="206" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">TEMPER</text>
  <text x="608" y="206" text-anchor="end" fill="#a78bfa" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="19" font-weight="700">${char.stats.temper}</text>
  <text x="488" y="229" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10">75% = 1.65x OVER-REFRACT</text>

  <line x1="36" y1="262" x2="624" y2="262" stroke="#1e293b"/>
  <text x="36" y="286" fill="#38bdf8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="1.5">ACTIVE SKILL &amp; RELIC</text>
  <text x="36" y="310" fill="#e2e8f0" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12.5">• Audit Sight (Rank I) — Highlights structural stress seams in chiaroscuro</text>
  <text x="36" y="332" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12.5">• Equipped: Cracked Prism Ledger (Bound) | Apprentice Prism Awl</text>

  <rect x="36" y="348" width="588" height="36" rx="6" fill="#161b33" stroke="#818cf8" stroke-opacity="0.55"/>
  <text x="50" y="370" fill="#fde68a" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5">[Constellation '${sponsor}'] sponsors 25 Coins for composure under audit.</text>
</svg>
`;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const ws = path.resolve(here, "..");
const db = JSON.parse(
  fs.readFileSync(path.join(ws, "story-engine", "lore-db.json"), "utf8"),
) as LoreDb;
const ren = db.characters[0];
const snap = db.chapter_snapshots[db.chapter_snapshots.length - 1];
const sponsor = db.constellations[0].modifier;
const outSvg = path.join(here, "status_card.svg");

fs.writeFileSync(outSvg, renderStatusSvg(ren, snap, sponsor), "utf8");
console.log(
  `Rendered ${path.basename(outSvg)} for ${ren.name} (Ch.${snap.chapter}, Fracture ${snap.fracture_pct}%)`,
);
