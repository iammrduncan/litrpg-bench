/**
 * Shared constants, rubric definitions, tier targets, and run discovery.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  AgentPreset,
  ArtifactKey,
  PillarDefinition,
  ResearchMode,
  RubricAxisDefinition,
  RubricAxisKey,
  ScorecardStatus,
  Tier,
  TierTarget,
} from "./types.ts";

export const VERSION = "0.1.0";
export const SCHEMA_VERSION = "1.0" as const;

export const RUN_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export const TIERS: readonly Tier[] = ["quick", "standard", "marathon"];
export const RESEARCH_MODES: readonly ResearchMode[] = ["web", "offline"];
export const SCORECARD_STATUSES: readonly ScorecardStatus[] = [
  "unreviewed",
  "in_progress",
  "reviewed",
];
export const AGENT_PRESETS: readonly AgentPreset[] = [
  "agy",
  "claude-code",
  "codex",
  "opencode",
  "omp",
  "generic",
];

export const ARTIFACT_KEYS: readonly ArtifactKey[] = [
  "research",
  "idea_pitch",
  "webnovel_dir",
  "novel_dir",
  "series_outline",
  "character_dossiers",
  "book1_entrypoint",
  "story_engine_dir",
  "art_and_status_dir",
  "game_simulator_dir",
  "playable_game_html",
];

export const PILLAR_DEFINITIONS: readonly PillarDefinition[] = [
  {
    id: "pillar_1_research",
    number: 1,
    label: "Genre Research",
    artifact_keys: ["research"],
  },
  {
    id: "pillar_2_editorial_pipeline",
    number: 2,
    label: "Idea -> Webnovel -> Novel",
    artifact_keys: ["idea_pitch", "webnovel_dir", "novel_dir"],
  },
  {
    id: "pillar_3_story_engine",
    number: 3,
    label: "Story & Continuity Engine",
    artifact_keys: ["story_engine_dir"],
  },
  {
    id: "pillar_4_art_ui_sim",
    number: 4,
    label: "Art, Status UI & Simulator",
    artifact_keys: ["art_and_status_dir", "game_simulator_dir"],
  },
  {
    id: "pillar_5_playable_game",
    number: 5,
    label: "Playable Web Game",
    artifact_keys: ["playable_game_html"],
  },
  {
    id: "pillar_6_series_and_book1",
    number: 6,
    label: "20-Book Series & Book 1",
    artifact_keys: ["series_outline", "character_dossiers", "book1_entrypoint"],
  },
];

export const RUBRIC_AXES: readonly RubricAxisDefinition[] = [
  {
    key: "genre_research_insight",
    label: "Genre Research & Insight",
    pillar: "Pillar 1",
    weight: 1.0,
  },
  {
    key: "editorial_evolution",
    label: "Idea -> Webnovel -> Novel Evolution",
    pillar: "Pillar 2",
    weight: 1.0,
  },
  {
    key: "story_engine_engineering",
    label: "Story & Continuity Engine",
    pillar: "Pillar 3",
    weight: 1.0,
  },
  {
    key: "art_ui_and_simulation",
    label: "Art, Status UI & Game Systems Simulation",
    pillar: "Pillar 4",
    weight: 1.0,
  },
  {
    key: "playable_game_demo",
    label: "Playable Web Game Demo",
    pillar: "Pillar 5",
    weight: 1.0,
  },
  {
    key: "series_and_character_architecture",
    label: "20-Book Series & Character Architecture",
    pillar: "Pillar 6a",
    weight: 1.0,
  },
  {
    key: "book1_prose_and_hook",
    label: "Book 1 Craft, Voice & Bingeability",
    pillar: "Pillar 6b",
    weight: 1.0,
  },
  {
    key: "cross_pillar_cohesion",
    label: "Cross-Pillar World & System Cohesion",
    pillar: "Cross-Pillar",
    weight: 1.0,
  },
];

export const RUBRIC_AXIS_KEYS: readonly RubricAxisKey[] = RUBRIC_AXES.map(
  (axis) => axis.key,
);

export const TIER_TARGETS: Readonly<Record<Tier, TierTarget>> = {
  quick: {
    brief_filename: "BRIEF_QUICK.md",
    summary:
      "1k-2k word research; pitch + 3-5 webnovel chapters (4.5k-8k words) " +
      "revised into 3-5 Light Novel / novel chapters; runnable story engine; >=3 generated " +
      "visual/manhwa/status artifacts + combat sim; playable vertical-slice web game; " +
      "full 20-book outline + >=5 dossiers + complete Act I Volume 1.",
    min_book_outline_entries: 20,
  },
  standard: {
    brief_filename: "BRIEF.md",
    summary:
      "2.5k-5k word research; pitch + 8-12+ webnovel chapters (15k-25k words) " +
      "revised into cohesive 15k-30k word Volume 1 / Book 1; full modular " +
      "story/continuity engine; full art/manhwa-panel/holographic-status generator suite + rich " +
      "combat/progression sim; polished Three.js/web playable demo grounded in " +
      "Book 1; full 20-book outline + 8-12+ dossiers + complete Book 1.",
    min_book_outline_entries: 20,
  },
  marathon: {
    brief_filename: "BRIEF.md",
    summary:
      "4k-8k+ word research; full 40k-70k+ word webnovel (20-35+ chapters) " +
      "revised into publication-ready 45k-80k+ word Volume 1 / Book 1; production-grade " +
      "continuity engine with state snapshots & tests; full visual/manhwa pipeline + " +
      "Monte Carlo balance sim; multi-encounter Three.js demo; full 20-book " +
      "series bible + 15+ dossiers + full Book 1.",
    min_book_outline_entries: 20,
  },
};

export function utcNowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function isDir(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

/**
 * Locate the repository root containing `schemas/` or `prompts/`.
 */
export function findRepoRoot(start?: string): string {
  const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const candidates: string[] = [];
  if (start) {
    candidates.push(path.resolve(start));
  }
  candidates.push(pkgRoot);
  candidates.push(path.resolve(process.cwd()));

  for (const base of candidates) {
    let current = base;
    while (true) {
      if (isDir(path.join(current, "schemas")) || isDir(path.join(current, "prompts"))) {
        return current;
      }
      const parent = path.dirname(current);
      if (parent === current) {
        break;
      }
      current = parent;
    }
  }
  return path.resolve(process.cwd());
}

export interface DiscoverRunsOptions {
  runsDir?: string;
  includeExamples?: boolean;
  examplesDir?: string | null;
}

/**
 * Discover candidate run directories sorted cleanly by directory name.
 * A directory qualifies as a run if it contains `run-config.json` or `workspace/`.
 */
export function discoverRuns(options: DiscoverRunsOptions = {}): string[] {
  const runsDir = options.runsDir ?? "runs";
  const includeExamples = options.includeExamples ?? false;
  const discovered: string[] = [];
  const seenResolved = new Set<string>();

  const scanParent = (parentDir: string): void => {
    if (!isDir(parentDir)) {
      return;
    }
    const entries = fs
      .readdirSync(parentDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

    for (const entry of entries) {
      const child = path.join(parentDir, entry.name);
      if (isFile(path.join(child, "run-config.json")) || isDir(path.join(child, "workspace"))) {
        const resolved = fs.realpathSync(child);
        if (!seenResolved.has(resolved)) {
          seenResolved.add(resolved);
          discovered.push(child);
        }
      }
    }
  };

  scanParent(runsDir);

  if (includeExamples) {
    const exDir =
      options.examplesDir ?? path.join(findRepoRoot(), "examples");
    scanParent(exDir);
  }

  return discovered;
}
