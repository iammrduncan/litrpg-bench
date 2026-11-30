/**
 * Scaffold a new litrpg-bench candidate model run directory.
 */

import fs from "node:fs";
import path from "node:path";

import {
  RESEARCH_MODES,
  RUN_ID_PATTERN,
  SCHEMA_VERSION,
  TIER_TARGETS,
  TIERS,
  findRepoRoot,
  utcNowIso,
} from "./config.ts";
import { initFreshWorkspaceGitRepo } from "./isolation.ts";
import { validateRunConfig } from "./schemas.ts";
import { defaultScorecard, saveScorecard } from "./scoring.ts";
import type {
  FxProviderProtocol,
  IsolationMode,
  ResearchMode,
  RunConfig,
  RunManifest,
  Tier,
} from "./types.ts";

export function manifestTemplate(runId: string): RunManifest {
  return {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    title: "REPLACE_WITH_VOLUME_1_OR_BOOK_1_TITLE",
    series_title: "REPLACE_WITH_20_BOOK_SERIES_TITLE",
    logline: "REPLACE_WITH_1_TO_3_SENTENCE_LOGLINE",
    subgenre_tags: ["isekai-light-novel", "korean-webnovel", "manhwa"],
    artifacts: {
      research: "research/genre-study.md",
      idea_pitch: "writing/idea-pitch.md",
      webnovel_dir: "writing/webnovel",
      novel_dir: "writing/novel",
      series_outline: "writing/series-outline-20-books.md",
      character_dossiers: "writing/character-dossiers.md",
      book1_entrypoint: "writing/book1.md",
      story_engine_dir: "story-engine",
      art_and_status_dir: "art-and-status",
      game_simulator_dir: "game-simulator",
      playable_game_html: "game/index.html",
    },
    playable_game_notes: "Controls, engine used, and offline/CDN notes.",
    self_test_commands: [],
    notes:
      "Copy this file to manifest.json and update paths to match your chosen workspace layout.",
  };
}

function fallbackBrief(tier: Tier, researchMode: ResearchMode): string {
  const target = TIER_TARGETS[tier].summary;
  return (
    "# litrpg-bench Candidate Brief (Fallback)\n\n" +
    `Source brief file was not found in \`prompts/\`. Selected tier: \`${tier}\`, ` +
    `research mode: \`${researchMode}\`.\n\n` +
    `Target scale: ${target}\n\n` +
    "Complete all 6 pillars inside this `workspace/` directory and write " +
    "`manifest.json` following `manifest.template.json`.\n"
  );
}

export interface RenderedBrief {
  content: string;
  briefFileRel: string;
}

export function renderBriefContent(
  runId: string,
  tier: Tier,
  researchMode: ResearchMode,
  promptsDir?: string,
): RenderedBrief {
  const briefFilename = TIER_TARGETS[tier].brief_filename;
  const basePrompts = promptsDir ?? path.join(findRepoRoot(), "prompts");
  const sourcePath = path.join(basePrompts, briefFilename);
  const briefFileRel = `prompts/${briefFilename}`;

  const body = fs.existsSync(sourcePath)
    ? fs.readFileSync(sourcePath, "utf8")
    : fallbackBrief(tier, researchMode);

  const header =
    "<!-- litrpg-bench run context -->\n" +
    "> **Run Context** — " +
    `Run ID: \`${runId}\` | ` +
    `Tier: \`${tier}\` | ` +
    `Research Mode: \`${researchMode}\` | ` +
    "Manifest Contract: write `manifest.json` in this workspace (see `manifest.template.json`)\n" +
    `> **Tier Scale Target (\`${tier}\`)**: ${TIER_TARGETS[tier].summary}\n\n` +
    "---\n\n";

  return { content: header + body, briefFileRel };
}

export interface InitRunOptions {
  runId: string;
  model: string;
  reasoningEffort?: string;
  provider?: string;
  agentHarness?: string;
  tier?: Tier;
  researchMode?: ResearchMode;
  runsDir?: string;
  notes?: string;
  force?: boolean;
  initGit?: boolean;
  isolationMode?: IsolationMode;
  endpoint?: string;
  protocol?: FxProviderProtocol;
  promptsDir?: string;
}

export function initRun(options: InitRunOptions): string {
  const {
    runId,
    model,
    reasoningEffort = "",
    provider = "",
    agentHarness = "",
    tier = "standard",
    researchMode = "web",
    runsDir = "runs",
    notes = "",
    force = false,
    initGit = true,
    isolationMode,
    endpoint,
    protocol,
    promptsDir,
  } = options;

  if (!RUN_ID_PATTERN.test(runId)) {
    throw new Error(
      `Invalid run_id ${JSON.stringify(runId)}: must match ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`,
    );
  }
  if (!model || !model.trim()) {
    throw new Error("model must be a non-empty string");
  }
  if (!TIERS.includes(tier)) {
    throw new Error(
      `Invalid tier ${JSON.stringify(tier)}: expected one of [${TIERS.join(", ")}]`,
    );
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    throw new Error(
      `Invalid research_mode ${JSON.stringify(researchMode)}: expected one of [${RESEARCH_MODES.join(", ")}]`,
    );
  }

  const runDir = path.join(runsDir, runId);
  if (fs.existsSync(runDir) && !force) {
    throw new Error(
      `Run directory already exists: ${runDir} (pass --force to overwrite)`,
    );
  }

  const workspaceDir = path.join(runDir, "workspace");
  fs.mkdirSync(workspaceDir, { recursive: true });

  const { content: briefContent, briefFileRel } = renderBriefContent(
    runId,
    tier,
    researchMode,
    promptsDir,
  );

  const runConfig: RunConfig = {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    model: model.trim(),
    reasoning_effort: reasoningEffort.trim(),
    provider: provider.trim(),
    agent_harness: agentHarness.trim(),
    tier,
    research_mode: researchMode,
    brief_file: briefFileRel,
    created_at: utcNowIso(),
    notes,
    extra: {},
  };

  if (isolationMode) {
    runConfig.isolation_mode = isolationMode;
  }
  if (endpoint) {
    runConfig.endpoint = endpoint;
  }
  if (protocol) {
    runConfig.protocol = protocol;
  }

  const cfgValidation = validateRunConfig(runConfig);
  if (!cfgValidation.valid) {
    throw new Error(
      `Generated run-config failed validation: ${cfgValidation.errors.join("; ")}`,
    );
  }

  fs.writeFileSync(
    path.join(runDir, "run-config.json"),
    `${JSON.stringify(runConfig, null, 2)}\n`,
    "utf8",
  );

  saveScorecard(runDir, defaultScorecard(runId));

  fs.writeFileSync(path.join(workspaceDir, "BRIEF.md"), briefContent, "utf8");

  fs.writeFileSync(
    path.join(workspaceDir, "manifest.template.json"),
    `${JSON.stringify(manifestTemplate(runId), null, 2)}\n`,
    "utf8",
  );

  if (initGit) {
    const gitDir = path.join(workspaceDir, ".git");
    if (!fs.existsSync(gitDir)) {
      initFreshWorkspaceGitRepo(workspaceDir);
    }
  }

  return runDir;
}
