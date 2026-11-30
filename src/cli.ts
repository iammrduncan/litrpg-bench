#!/usr/bin/env node
/**
 * Command-line interface for litrpg-bench (Node 22+ zero-dependency native TypeScript).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { AGENT_PRESETS, RESEARCH_MODES, TIERS, VERSION } from "./config.ts";
import { buildSandboxImage, runWithFx } from "./fx-runner.ts";
import { initRun } from "./init-run.ts";
import { inspectRun } from "./inspector.ts";
import { DEFAULT_SANDBOX_IMAGE } from "./isolation.ts";
import {
  enterInteractiveSandbox,
  exportInteractiveSandbox,
  formatSandboxListTable,
  formatSandboxStartGuide,
  formatSandboxStopSummary,
  listSandboxContainers,
  loadSandboxSession,
  resolveManualRunDir,
  startInteractiveSandbox,
  stopSandboxContainers,
} from "./manual-sandbox.ts";
import { validateJsonFile, validateScorecard } from "./schemas.ts";
import {
  computeScorecardSummary,
  defaultScorecard,
  saveScorecard,
  writeReviewMarkdown,
} from "./scoring.ts";
import { harvestAgentTraces } from "./trace-harvester.ts";
import type {
  AgentPreset,
  BuildGalleryOptions,
  BuildGalleryResult,
  ContainerRuntimeSelection,
  FxAuthType,
  FxPermissionMode,
  FxProviderProtocol,
  InspectionReport,
  IsolationMode,
  ResearchMode,
  RunConfig,
  RunUiMode,
  Scorecard,
  ServeGalleryOptions,
  Tier,
  WatchOptions,
} from "./types.ts";

interface GalleryModule {
  buildGallery: (options?: BuildGalleryOptions) => BuildGalleryResult;
  serveGallery: (options?: ServeGalleryOptions) => Promise<void> | void;
}

interface TuiModule {
  watchRun: (runDir: string, options?: WatchOptions) => Promise<void>;
}

export interface CliIO {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const DEFAULT_IO: CliIO = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
};

function rootHelp(): string {
  return [
    "litrpg-bench — Open-ended taste benchmark for Japanese Light Novel, Korean Webnovel/Manhwa & LitRPG AI agents",
    "",
    "Usage:",
    "  node src/cli.ts <command> [options]",
    "  litrpg-bench <command> [options]",
    "",
    "Commands:",
    "  init-run <run-id>         Scaffold a candidate run folder with BRIEF.md, fresh git repo & scorecard.json",
    "  run <run-id>              Track A: run an OpenAI-compatible model via fx.sh in an isolated sandbox + live TUI",
    "  sandbox-start <run-id>    Track B: start a ToS-compliant interactive sandbox for agy/claude-code/codex/opencode",
    "  sandbox-enter <run>       Enter a guarded shell (container or local) for an active interactive sandbox",
    "  sandbox-export <run>      Audit & export an interactive sandbox back into runs/<run-id>/ + inspect",
    "  sandbox-list              List running benchmark containers and active interactive sandbox sessions",
    "  sandbox-stop [target]     Stop running benchmark containers by run ID, container ID, or --all",
    "  harvest-traces <run>      Harvest sanitized agent session traces & compute token/time telemetry",
    "  watch <run-dir>           Watch a running or completed run live via the ANSI split-pane TUI",
    "  sandbox-build             Build the reproducible podman/docker fx.sh isolation image",
    "  inspect <run-dir>         Validate run artifacts and compute static objective telemetry",
    "  score <run-dir>           Initialize, validate, inspect, or render a run's human taste scorecard",
    "  build-gallery             Build the static Taste Review Gallery for side-by-side inspection",
    "  serve                     Build (unless --no-build) and serve the interactive Taste Review Gallery",
    "",
    "Global Options:",
    "  -h, --help          Show help message",
    "  -v, --version       Show version",
  ].join("\n");
}

function cmdHelp(cmd: string): string {
  switch (cmd) {
    case "init-run":
      return [
        "Usage: litrpg-bench init-run <run-id> --model <model> [options]",
        "",
        "Options:",
        "  --model <name>             Evaluated model identifier (required)",
        "  --effort <level>           Optional reasoning/thinking effort (e.g., low, medium, high, xhigh, max, auto)",
        "  --reasoning-effort <level> Alias for --effort",
        "  --provider <name>          Model provider (default: \"\")",
        "  --agent <harness>          Agent harness name (default: \"\")",
        `  --tier <tier>              Benchmark tier: ${TIERS.join(" | ")} (default: standard)`,
        `  --research-mode <mode>     Research mode: ${RESEARCH_MODES.join(" | ")} (default: web)`,
        "  --runs-dir <dir>           Parent runs directory (default: runs)",
        "  --notes <text>             Optional operator notes",
        "  --no-git                   Skip initializing a fresh standalone git repo in workspace/",
        "  --force                    Overwrite existing run directory",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "run":
      return [
        "Usage: litrpg-bench run <run-id> --model <model> --base-url <url> [options]",
        "",
        "Options:",
        "  --model <id>               Evaluated model identifier (required)",
        "  --base-url <url>           OpenAI-compatible API base URL (required)",
        "  --protocol <proto>         openai-chat-completions | openai-responses (default: openai-chat-completions)",
        "  --auth <type>              bearer | none (default: auto-detected from --api-key-env / endpoint)",
        "  --api-key-env <VAR>        Host env var holding bearer token (default: LITRPG_BENCH_API_KEY)",
        "  --provider <name>          Optional provider label for run-config.json",
        "  --context-window <n>       Model context window metadata (default: 128000)",
        "  --max-output-tokens <n>    Model max output tokens metadata (default: 8192)",
        `  --tier <tier>              Benchmark tier: ${TIERS.join(" | ")} (default: standard)`,
        `  --research-mode <mode>     Egress policy: offline | web (default: offline)`,
        "  --isolation <mode>         container | auto | local (default: container; fails closed if image missing)",
        "  --require-container        Explicitly require container isolation (fail closed)",
        "  --auto-build               Automatically build the sandbox container image if missing",
        `  --sandbox-image <image>    Container image tag (default: ${DEFAULT_SANDBOX_IMAGE})`,
        "  --sandbox-root <dir>       Base directory outside litrpg-bench for sandboxes (default: <tmpdir>/litrpg-bench-sandboxes)",
        "  --runs-dir <dir>           Parent runs directory (default: runs)",
        "  --block-domain <domain>    Extra domain to block in web mode (repeatable)",
        "  --block-repo <owner/repo>  Extra repo slug blocked strictly at the host gateway (repeatable)",
        "  --ui <mode>                tui | fx | plain (default: tui)",
        "  --interactive              Launch interactive fx session instead of streaming `fx ask`",
        "  --effort <level>           Reasoning/thinking effort passed to fx (--effort) & recorded in run-config.json",
        "  --reasoning-effort <level> Alias for --effort",
        "  --max-steps <n>            Max agent steps (FX_MAX_AGENT_STEPS)",
        "  --command-timeout <secs>   Per-shell-command timeout passed to fx ask (--timeout)",
        "  --permission-mode <mode>   auto | full-access (default: auto; full-access requires container)",
        "  --allow-host-full-access   Explicit override permitting full-access in local sandbox mode",
        "  --memory <limit>           Container memory limit (default: 4g)",
        "  --cpus <limit>             Container CPU limit (default: 2)",
        "  --pids-limit <n>           Container PID limit (default: 512)",
        "  --notes <text>             Optional operator notes",
        "  --force                    Overwrite existing run & sandbox directory",
        "  --dry-run                  Provision sandbox, run fx doctor --json & verify isolation without calling LLM",
        "  --keep-sandbox             Preserve standalone sandbox directory after harvest",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "watch":
      return [
        "Usage: litrpg-bench watch <run-dir> [options]",
        "",
        "Options:",
        "  --sandbox-dir <dir>        Live sandbox workspace directory to poll (auto-detected from run-config if omitted)",
        "  --interval <ms>            Telemetry refresh interval in ms (default: 1500)",
        "  --once                     Render one snapshot and exit",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-start":
      return [
        "Usage: litrpg-bench sandbox-start <run-id> --agent <preset> --model <model> [options]",
        "",
        "Options:",
        `  --agent <preset>           First-party agent preset: ${AGENT_PRESETS.join(" | ")} (required)`,
        "  --model <model>            Evaluated model identifier (required)",
        "  --effort <level>           Optional reasoning/thinking effort (e.g., low, medium, high, xhigh, max, auto)",
        "  --reasoning-effort <level> Alias for --effort",
        "  --provider <name>          Optional provider label for run-config.json",
        `  --tier <tier>              Benchmark tier: ${TIERS.join(" | ")} (default: standard)`,
        `  --research-mode <mode>     Research mode: ${RESEARCH_MODES.join(" | ")} (default: web)`,
        "  --isolation <mode>         local | container (default: local)",
        `  --sandbox-image <image>    Container image tag when using --isolation container (default: ${DEFAULT_SANDBOX_IMAGE})`,
        "  --sandbox-root <dir>       Base directory outside litrpg-bench for sandboxes (default: <tmpdir>/litrpg-bench-sandboxes)",
        "  --runs-dir <dir>           Parent runs directory (default: runs)",
        "  --prompt-prefix <text>     Override the agent-tailored kickoff command prefix (e.g. '/swarm /goal')",
        "  --enter                    Immediately enter the interactive sandbox shell after provisioning",
        "  --notes <text>             Optional operator notes",
        "  --force                    Overwrite existing run & sandbox directory",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-enter":
      return [
        "Usage: litrpg-bench sandbox-enter <run-id-or-dir> [options]",
        "",
        "Options:",
        "  --runs-dir <dir>           Parent runs directory when passing a run-id (default: runs)",
        "  --isolation <mode>         Override session isolation mode: container | local",
        `  --sandbox-image <image>    Container image tag (default: ${DEFAULT_SANDBOX_IMAGE})`,
        "  --block-domain <domain>    Extra domain to block in container egress proxy (repeatable)",
        "  --block-repo <owner/repo>  Extra repo slug blocked strictly at the host gateway (repeatable)",
        "  --print-prompt             Print KICKOFF_PROMPT.txt before opening the shell",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-export":
      return [
        "Usage: litrpg-bench sandbox-export <run-id-or-dir> [options]",
        "",
        "Options:",
        "  --runs-dir <dir>           Parent runs directory when passing a run-id (default: runs)",
        "  --keep-sandbox             Preserve standalone sandbox directory after harvest",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-list":
      return [
        "Usage: litrpg-bench sandbox-list [options]",
        "",
        "Options:",
        "  --all                      Include stopped/exited containers and exported sandbox sessions",
        "  --json                     Print raw machine-readable JSON to stdout",
        "  --runs-dir <dir>           Parent runs directory to scan for sandbox sessions (default: runs)",
        "  --runtime <rt>             Container runtime: auto | podman | docker (default: auto)",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-stop":
      return [
        "Usage: litrpg-bench sandbox-stop [<run-id-or-container-id>] [options]",
        "",
        "Options:",
        "  --all                      Stop all running litrpg-bench containers",
        "  --force                    Force kill containers immediately (`kill` instead of `stop`)",
        "  --runtime <rt>             Container runtime: auto | podman | docker (default: auto)",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "harvest-traces":
      return [
        "Usage: litrpg-bench harvest-traces <run-id-or-dir> [options]",
        "",
        "Options:",
        "  --sandbox-home <dir>       Sandbox $HOME directory to scan (auto-detected from audit/sandbox-session.json if omitted)",
        "  --runs-dir <dir>           Parent runs directory when passing a run-id (default: runs)",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "sandbox-build":
      return [
        "Usage: litrpg-bench sandbox-build [options]",
        "",
        "Options:",
        "  --runtime <rt>             auto | podman | docker (default: auto)",
        `  --tag <name>               Image tag (default: ${DEFAULT_SANDBOX_IMAGE})`,
        "  --no-cache                 Disable container build cache to pull latest fx.sh release",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "inspect":
      return [
        "Usage: litrpg-bench inspect <run-dir> [options]",
        "",
        "Options:",
        "  --write                    Write computed telemetry to <run-dir>/inspection.json",
        "  --json                     Print raw inspection telemetry JSON to stdout",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "score":
      return [
        "Usage: litrpg-bench score <run-dir> [options]",
        "",
        "Options:",
        "  --init                     Create a fresh starter scorecard.json in <run-dir>",
        "  --validate                 Validate <run-dir>/scorecard.json against scorecard.schema.json",
        "  --render-md                Render Markdown review summary to <run-dir>/REVIEW.md",
        "  --force                    Allow --init to overwrite an existing scorecard.json",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "build-gallery":
      return [
        "Usage: litrpg-bench build-gallery [options]",
        "",
        "Options:",
        "  --runs-dir <dir>           Directory containing candidate runs (default: runs)",
        "  --include-examples         Include synthetic reference fixtures from examples/",
        "  --out-dir <dir>            Output directory for static gallery (default: site)",
        "  -h, --help                 Show this help message",
      ].join("\n");
    case "serve":
      return [
        "Usage: litrpg-bench serve [options]",
        "",
        "Options:",
        "  --runs-dir <dir>           Directory containing candidate runs (default: runs)",
        "  --include-examples         Include synthetic reference fixtures from examples/",
        "  --out-dir <dir>            Directory to build and serve gallery from (default: site)",
        "  --host <host>              Bind host (default: 127.0.0.1)",
        "  --port <port>              Bind port (default: 8765)",
        "  --no-build                 Skip rebuilding gallery before starting server",
        "  -h, --help                 Show this help message",
      ].join("\n");
    default:
      return rootHelp();
  }
}

function formatCompactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function formatDurationSeconds(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "n/a";
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

function formatInspectionSummary(report: InspectionReport): string {
  const lines: string[] = [];
  const cfg = report.run_config;
  const manifest = report.manifest;
  const cov = report.pillar_coverage;
  const prose = report.prose_metrics;
  const evo = report.editorial_evolution;
  const series = report.series_outline_check;
  const code = report.code_and_systems.totals;
  const game = report.playable_game;
  const slop = report.anti_slop;

  lines.push(`=== litrpg-bench Inspection: ${report.run_id} ===`);
  if (manifest?.title) {
    lines.push(`Title:   ${manifest.title}`);
  }
  if (cfg?.model) {
    const effortPart = cfg.reasoning_effort?.trim()
      ? ` | Effort: ${cfg.reasoning_effort.trim()}`
      : "";
    lines.push(
      `Model:   ${cfg.model}${effortPart} | Tier: ${cfg.tier ?? "?"} | Research: ${cfg.research_mode ?? "?"}`,
    );
  }

  if (report.isolation) {
    const iso = report.isolation;
    const modeBadge = iso.container_enforced
      ? `CONTAINER:${iso.backend}`
      : `LOCAL-SANDBOX`;
    const execPrefix =
      iso.execution_mode === "manual-interactive"
        ? `INTERACTIVE (${iso.agent_preset ?? "manual"}) · `
        : iso.execution_mode === "fx-automated"
          ? `FX · `
          : "";
    lines.push(
      `Isolation: ${execPrefix}${modeBadge} | Integrity: ${iso.integrity_passed ? "PASS" : "FAILED"} | ` +
        `Fresh Git: ${iso.root_commit_intact ? "OK" : "TAMPERED"} (${iso.commit_count} commits, remotes=${iso.remotes_found.length}) | ` +
        `Egress: ${iso.egress_allowed_count} allow / ${iso.egress_blocked_count} block | ` +
        `Blocked Cmds: ${iso.blocked_commands_count}` +
        (iso.dry_run ? " [DRY-RUN]" : ""),
    );
  }

  lines.push(`Pillars: ${cov.covered}/${cov.total} covered`);
  for (const pdata of Object.values(report.pillars)) {
    const mark = (pdata.present ? "[OK]" : "[MISSING]").padEnd(9, " ");
    const missing =
      pdata.missing_keys.length > 0
        ? ` (missing: ${pdata.missing_keys.join(", ")})`
        : "";
    lines.push(`  ${mark} P${pdata.number} ${pdata.label}${missing}`);
  }

  lines.push("");
  lines.push("Prose & Editorial Pipeline:");
  lines.push(
    `  Research:     ${prose.research.words.toLocaleString("en-US")} words (${prose.research.files} files)`,
  );
  lines.push(
    `  Idea Pitch:   ${prose.idea_pitch.words.toLocaleString("en-US")} words`,
  );
  lines.push(
    `  Webnovel:     ${prose.webnovel.words.toLocaleString("en-US")} words (${prose.webnovel.files} chapters)`,
  );
  lines.push(
    `  Novel:        ${prose.novel.words.toLocaleString("en-US")} words (${prose.novel.files} chapters)`,
  );
  lines.push(
    `  Book 1 Entry: ${prose.book1.words.toLocaleString("en-US")} words`,
  );
  lines.push(
    `  20-Book Plan: ${series.detected_book_count} books detected ` +
      `(${series.has_20_books ? "OK" : "INCOMPLETE"}, ${series.word_count.toLocaleString("en-US")} words)`,
  );
  lines.push(
    `  Dossiers:     ${prose.character_dossiers.words.toLocaleString("en-US")} words`,
  );
  lines.push(
    `  Total Prose:  ${prose.total_prose_words.toLocaleString("en-US")} unique words`,
  );

  if (evo.available) {
    const sign = (evo.word_delta ?? 0) >= 0 ? "+" : "";
    lines.push(
      `  Webnovel->Novel: ${sign}${evo.word_delta} words ` +
        `(${sign}${evo.word_delta_pct}%), ` +
        `revision_ratio=${(evo.revision_ratio ?? 0).toFixed(2)}, ` +
        `jaccard=${(evo.token_jaccard_similarity ?? 0).toFixed(2)} [${evo.verdict}]`,
    );
  } else {
    lines.push("  Webnovel->Novel: unavailable (missing webnovel or novel chapters)");
  }

  lines.push("");
  lines.push("Code, Visuals & Playable Game:");
  const langs =
    Object.entries(code.languages)
      .map(([k, v]) => `${k}(${v})`)
      .join(", ") || "none";
  lines.push(
    `  Code/Systems: ${code.file_count} files, ${code.code_files} code files, ` +
      `${code.loc} LOC [${langs}], ${code.visual_assets} visual assets`,
  );
  const hints = game.engine_hints.join(", ") || "none";
  lines.push(
    `  Playable Game: ${game.ready ? "READY" : "NOT READY"} ` +
      `(canvas=${game.has_canvas}, script=${game.has_script}, ` +
      `engines=[${hints}], broken_links=${game.broken_local_links.length})`,
  );

  if (report.traces && report.traces.trace_files_count > 0) {
    const tr = report.traces;
    const tk = tr.tokens;
    lines.push("");
    lines.push("Session Traces, Tokens & Time:");
    lines.push(
      `  Tokens:       ${formatCompactTokens(tk.total_tokens)} total ` +
        `(out: ${formatCompactTokens(tk.output_tokens)}, think: ${formatCompactTokens(tk.thinking_tokens)}, ` +
        `cache_r: ${formatCompactTokens(tk.cache_read_tokens)}, cache_w: ${formatCompactTokens(tk.cache_creation_tokens)}, ` +
        `in: ${formatCompactTokens(tk.input_tokens)})`,
    );
    if (tr.subagent_count > 0) {
      lines.push(
        `  Main/Sub:     main=${formatCompactTokens(tr.main_agent_tokens.total_tokens)} (out: ${formatCompactTokens(tr.main_agent_tokens.output_tokens)}) | ` +
          `subagents=${formatCompactTokens(tr.subagent_tokens.total_tokens)} (out: ${formatCompactTokens(tr.subagent_tokens.output_tokens)})`,
      );
    }
    lines.push(
      `  Duration:     active=${formatDurationSeconds(tr.active_duration_seconds)} | ` +
        `wall=${formatDurationSeconds(tr.wall_clock_seconds)} | ` +
        `sessions=${tr.session_count} | subagents=${tr.subagent_count}`,
    );
    const topTools = Object.entries(tr.tool_calls_by_name)
      .slice(0, 5)
      .map(([name, count]) => `${name}(${count})`)
      .join(", ");
    lines.push(
      `  Activity:     user_turns=${tr.user_turns} | assistant_turns=${tr.assistant_turns} | ` +
        `tool_calls=${tr.tool_call_count}` +
        (topTools ? ` [${topTools}]` : ""),
    );
    if (tr.reported_cost_usd !== null) {
      lines.push(`  Reported Cost: $${tr.reported_cost_usd.toFixed(4)} USD`);
    }
  }

  lines.push("");
  lines.push(
    `Anti-Slop Scanner: ${slop.status.toUpperCase()} ` +
      `(${slop.total_hits} hit(s) across ${slop.scanned_files} prose files)`,
  );
  for (const hit of slop.hits.slice(0, 10)) {
    lines.push(
      `  - ${hit.path}:${hit.line} [${hit.category}:${hit.marker}] ${hit.excerpt}`,
    );
  }

  if (report.warnings.length > 0) {
    lines.push("");
    lines.push("Warnings:");
    for (const w of report.warnings) {
      lines.push(`  ! ${w}`);
    }
  }

  return lines.join("\n");
}

function handleInitRun(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      model: { type: "string" },
      effort: { type: "string" },
      "reasoning-effort": { type: "string" },
      provider: { type: "string", default: "" },
      agent: { type: "string", default: "" },
      tier: { type: "string", default: "standard" },
      "research-mode": { type: "string", default: "web" },
      "runs-dir": { type: "string", default: "runs" },
      notes: { type: "string", default: "" },
      "no-git": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("init-run"));
    return 0;
  }

  const runId = parsed.positionals[0];
  if (!runId) {
    io.stderr("Error: missing required positional argument <run-id>");
    return 2;
  }
  const model = parsed.values.model;
  if (!model) {
    io.stderr("Error: missing required option --model <model>");
    return 2;
  }

  const tier = parsed.values.tier as Tier;
  const researchMode = parsed.values["research-mode"] as ResearchMode;
  if (!TIERS.includes(tier)) {
    io.stderr(
      `Error: invalid --tier ${JSON.stringify(tier)} (expected ${TIERS.join(" | ")})`,
    );
    return 2;
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    io.stderr(
      `Error: invalid --research-mode ${JSON.stringify(researchMode)} (expected ${RESEARCH_MODES.join(" | ")})`,
    );
    return 2;
  }

  try {
    const reasoningEffort = (
      parsed.values["reasoning-effort"] ??
      parsed.values.effort ??
      ""
    ).trim();
    const runDir = initRun({
      runId,
      model,
      reasoningEffort,
      provider: parsed.values.provider,
      agentHarness: parsed.values.agent,
      tier,
      researchMode,
      runsDir: parsed.values["runs-dir"],
      notes: parsed.values.notes,
      initGit: !parsed.values["no-git"],
      force: parsed.values.force,
    });
    io.stdout(`Initialized litrpg-bench run: ${runDir}`);
    io.stdout(`  - Config:    ${path.join(runDir, "run-config.json")}`);
    io.stdout(`  - Scorecard: ${path.join(runDir, "scorecard.json")}`);
    io.stdout(`  - Brief:     ${path.join(runDir, "workspace", "BRIEF.md")}`);
    io.stdout(
      `  - Template:  ${path.join(runDir, "workspace", "manifest.template.json")}`,
    );
    if (!parsed.values["no-git"]) {
      io.stdout(`  - Git Repo:  ${path.join(runDir, "workspace", ".git")} (fresh standalone main)`);
    }
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

async function handleRun(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      model: { type: "string" },
      "base-url": { type: "string" },
      protocol: { type: "string", default: "openai-chat-completions" },
      auth: { type: "string" },
      "api-key-env": { type: "string" },
      provider: { type: "string", default: "" },
      "context-window": { type: "string", default: "128000" },
      "max-output-tokens": { type: "string", default: "8192" },
      tier: { type: "string", default: "standard" },
      "research-mode": { type: "string", default: "offline" },
      isolation: { type: "string", default: "container" },
      "require-container": { type: "boolean", default: false },
      "auto-build": { type: "boolean", default: false },
      "sandbox-image": { type: "string", default: DEFAULT_SANDBOX_IMAGE },
      "sandbox-root": { type: "string" },
      "runs-dir": { type: "string", default: "runs" },
      "block-domain": { type: "string", multiple: true },
      "block-repo": { type: "string", multiple: true },
      ui: { type: "string", default: "tui" },
      interactive: { type: "boolean", default: false },
      effort: { type: "string" },
      "reasoning-effort": { type: "string" },
      "max-steps": { type: "string" },
      "command-timeout": { type: "string" },
      "permission-mode": { type: "string", default: "auto" },
      "allow-host-full-access": { type: "boolean", default: false },
      memory: { type: "string", default: "4g" },
      cpus: { type: "string", default: "2" },
      "pids-limit": { type: "string", default: "512" },
      notes: { type: "string", default: "" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "keep-sandbox": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("run"));
    return 0;
  }

  const runId = parsed.positionals[0];
  if (!runId) {
    io.stderr("Error: missing required positional argument <run-id>");
    return 2;
  }
  const model = parsed.values.model;
  if (!model) {
    io.stderr("Error: missing required option --model <id>");
    return 2;
  }
  const baseUrl = parsed.values["base-url"];
  if (!baseUrl) {
    io.stderr("Error: missing required option --base-url <url>");
    return 2;
  }

  const protocol = parsed.values.protocol as FxProviderProtocol;
  if (
    protocol !== "openai-chat-completions" &&
    protocol !== "openai-responses"
  ) {
    io.stderr(`Error: invalid --protocol ${JSON.stringify(protocol)}`);
    return 2;
  }

  const auth = parsed.values.auth as FxAuthType | undefined;
  if (auth !== undefined && auth !== "bearer" && auth !== "none") {
    io.stderr(`Error: invalid --auth ${JSON.stringify(auth)} (expected bearer | none)`);
    return 2;
  }

  const tier = parsed.values.tier as Tier;
  const researchMode = parsed.values["research-mode"] as ResearchMode;
  const isolation = parsed.values.isolation as IsolationMode;
  const ui = parsed.values.ui as RunUiMode;
  const permissionMode = parsed.values["permission-mode"] as FxPermissionMode;

  if (!TIERS.includes(tier)) {
    io.stderr(`Error: invalid --tier ${JSON.stringify(tier)}`);
    return 2;
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    io.stderr(`Error: invalid --research-mode ${JSON.stringify(researchMode)}`);
    return 2;
  }
  if (isolation !== "auto" && isolation !== "container" && isolation !== "local") {
    io.stderr(`Error: invalid --isolation ${JSON.stringify(isolation)}`);
    return 2;
  }
  if (ui !== "tui" && ui !== "fx" && ui !== "plain") {
    io.stderr(`Error: invalid --ui ${JSON.stringify(ui)} (expected tui | fx | plain)`);
    return 2;
  }
  if (permissionMode !== "auto" && permissionMode !== "full-access") {
    io.stderr(`Error: invalid --permission-mode ${JSON.stringify(permissionMode)}`);
    return 2;
  }

  const contextWindow = Number(parsed.values["context-window"]);
  const maxOutputTokens = Number(parsed.values["max-output-tokens"]);
  const pidsLimit = Number(parsed.values["pids-limit"]);
  const maxSteps = parsed.values["max-steps"]
    ? Number(parsed.values["max-steps"])
    : undefined;
  const commandTimeoutSeconds = parsed.values["command-timeout"]
    ? Number(parsed.values["command-timeout"])
    : undefined;

  if (!Number.isInteger(contextWindow) || contextWindow <= 0) {
    io.stderr("Error: --context-window must be a positive integer");
    return 2;
  }
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens <= 0) {
    io.stderr("Error: --max-output-tokens must be a positive integer");
    return 2;
  }
  if (!Number.isInteger(pidsLimit) || pidsLimit <= 0) {
    io.stderr("Error: --pids-limit must be a positive integer");
    return 2;
  }
  if (maxSteps !== undefined && (!Number.isInteger(maxSteps) || maxSteps <= 0)) {
    io.stderr("Error: --max-steps must be a positive integer");
    return 2;
  }
  if (
    commandTimeoutSeconds !== undefined &&
    (!Number.isInteger(commandTimeoutSeconds) || commandTimeoutSeconds <= 0)
  ) {
    io.stderr("Error: --command-timeout must be a positive integer");
    return 2;
  }

  try {
    const res = await runWithFx({
      runId,
      model,
      baseUrl,
      protocol,
      auth,
      apiKeyEnv: parsed.values["api-key-env"],
      provider: parsed.values.provider,
      contextWindow,
      maxOutputTokens,
      tier,
      researchMode,
      isolation,
      requireContainer: parsed.values["require-container"] || isolation === "container",
      autoBuild: parsed.values["auto-build"],
      sandboxImage: parsed.values["sandbox-image"],
      sandboxRoot: parsed.values["sandbox-root"],
      runsDir: parsed.values["runs-dir"],
      blockDomains: parsed.values["block-domain"] ?? [],
      blockRepos: parsed.values["block-repo"] ?? [],
      ui,
      interactive: parsed.values.interactive,
      effort:
        (parsed.values["reasoning-effort"] ?? parsed.values.effort ?? "").trim() ||
        undefined,
      maxSteps,
      commandTimeoutSeconds,
      permissionMode,
      allowHostFullAccess: parsed.values["allow-host-full-access"],
      containerMemory: parsed.values.memory,
      containerCpus: parsed.values.cpus,
      containerPidsLimit: pidsLimit,
      notes: parsed.values.notes,
      force: parsed.values.force,
      dryRun: parsed.values["dry-run"],
      keepSandbox: parsed.values["keep-sandbox"],
    });

    const iso = res.isolation_report;
    io.stdout(
      `${res.dry_run ? "[DRY-RUN] " : ""}Run ${res.run_id} finished (exit=${res.exit_code})`,
    );
    io.stdout(`  - Run Dir:     ${res.run_dir}`);
    io.stdout(`  - Sandbox:     ${res.sandbox_root}`);
    io.stdout(
      `  - Isolation:   ${iso.container_enforced ? `CONTAINER (${iso.backend})` : "LOCAL-SANDBOX"} | ` +
        `integrity=${iso.integrity_passed ? "PASS" : "FAILED"}`,
    );
    io.stdout(
      `  - Fresh Git:   root=${iso.initial_commit_sha.slice(0, 12)} intact=${iso.root_commit_intact} ` +
        `commits=${iso.commit_count} remotes=${iso.remotes_found.length}`,
    );
    if (iso.fx_doctor) {
      const verTxt = iso.fx_doctor.version ? `v${iso.fx_doctor.version} ` : "";
      io.stdout(
        `  - fx doctor:   ${verTxt}ok=${iso.fx_doctor.pass_count} warn=${iso.fx_doctor.warn_count} fail=${iso.fx_doctor.fail_count}`,
      );
    }
    io.stdout(
      `  - Egress/Cmds: allow=${iso.egress_allowed_count} block=${iso.egress_blocked_count} | ` +
        `blocked_cmds=${iso.blocked_commands_count}`,
    );
    io.stdout(
      `  - Audit JSON:  ${path.join(res.run_dir, "audit", "isolation-report.json")}`,
    );
    for (const w of iso.warnings) {
      io.stdout(`  ! ${w}`);
    }
    for (const issue of iso.integrity_issues) {
      io.stderr(`  [INTEGRITY] ${issue}`);
    }
    return res.exit_code === 0 && iso.integrity_passed ? 0 : 1;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

async function handleWatch(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "sandbox-dir": { type: "string" },
      interval: { type: "string", default: "1500" },
      once: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("watch"));
    return 0;
  }

  const runDir = parsed.positionals[0];
  if (!runDir) {
    io.stderr("Error: missing required positional argument <run-dir>");
    return 2;
  }
  const pollIntervalMs = Number(parsed.values.interval);
  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 100) {
    io.stderr("Error: --interval must be an integer >= 100");
    return 2;
  }

  let tuiMod: TuiModule;
  try {
    tuiMod = (await import("./tui.ts")) as TuiModule;
  } catch (err) {
    io.stderr(
      `Error: TUI module is unavailable (${err instanceof Error ? err.message : String(err)})`,
    );
    return 1;
  }

  try {
    await tuiMod.watchRun(runDir, {
      sandboxDir: parsed.values["sandbox-dir"],
      pollIntervalMs,
      once: parsed.values.once,
    });
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

async function handleSandboxStart(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      agent: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      "reasoning-effort": { type: "string" },
      provider: { type: "string", default: "" },
      tier: { type: "string", default: "standard" },
      "research-mode": { type: "string", default: "web" },
      isolation: { type: "string", default: "local" },
      "sandbox-image": { type: "string", default: DEFAULT_SANDBOX_IMAGE },
      "sandbox-root": { type: "string" },
      "runs-dir": { type: "string", default: "runs" },
      "prompt-prefix": { type: "string" },
      enter: { type: "boolean", default: false },
      notes: { type: "string", default: "" },
      force: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-start"));
    return 0;
  }

  const runId = parsed.positionals[0];
  if (!runId) {
    io.stderr("Error: missing required positional argument <run-id>");
    return 2;
  }
  const agent = parsed.values.agent as AgentPreset | undefined;
  if (!agent) {
    io.stderr(`Error: missing required option --agent <${AGENT_PRESETS.join("|")}>`);
    return 2;
  }
  if (!AGENT_PRESETS.includes(agent)) {
    io.stderr(`Error: invalid --agent ${JSON.stringify(agent)} (expected ${AGENT_PRESETS.join(" | ")})`);
    return 2;
  }
  const model = parsed.values.model;
  if (!model) {
    io.stderr("Error: missing required option --model <model>");
    return 2;
  }

  const tier = parsed.values.tier as Tier;
  const researchMode = parsed.values["research-mode"] as ResearchMode;
  const isolation = parsed.values.isolation;
  if (!TIERS.includes(tier)) {
    io.stderr(`Error: invalid --tier ${JSON.stringify(tier)}`);
    return 2;
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    io.stderr(`Error: invalid --research-mode ${JSON.stringify(researchMode)}`);
    return 2;
  }
  if (isolation !== "container" && isolation !== "local") {
    io.stderr(`Error: invalid --isolation ${JSON.stringify(isolation)} (expected container | local)`);
    return 2;
  }

  try {
    const reasoningEffort = (
      parsed.values["reasoning-effort"] ??
      parsed.values.effort ??
      ""
    ).trim();
    const res = await startInteractiveSandbox({
      runId,
      agent,
      model,
      reasoningEffort,
      provider: parsed.values.provider,
      tier,
      researchMode,
      isolation,
      sandboxImage: parsed.values["sandbox-image"],
      sandboxRoot: parsed.values["sandbox-root"],
      runsDir: parsed.values["runs-dir"],
      promptPrefix: parsed.values["prompt-prefix"],
      enter: false,
      notes: parsed.values.notes,
      force: parsed.values.force,
    });
    // Always display guide & KICKOFF_PROMPT.txt BEFORE launching an interactive shell
    io.stdout(formatSandboxStartGuide(res));
    if (parsed.values.enter) {
      return await enterInteractiveSandbox(res.run_dir, {
        isolation,
        sandboxImage: parsed.values["sandbox-image"],
        printPrompt: false,
      });
    }
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

async function handleSandboxEnter(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "runs-dir": { type: "string", default: "runs" },
      isolation: { type: "string" },
      "sandbox-image": { type: "string" },
      "block-domain": { type: "string", multiple: true },
      "block-repo": { type: "string", multiple: true },
      "print-prompt": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-enter"));
    return 0;
  }

  const runTarget = parsed.positionals[0];
  if (!runTarget) {
    io.stderr("Error: missing required positional argument <run-id-or-dir>");
    return 2;
  }

  const isolation = parsed.values.isolation;
  if (
    isolation !== undefined &&
    isolation !== "container" &&
    isolation !== "local"
  ) {
    io.stderr(`Error: invalid --isolation ${JSON.stringify(isolation)} (expected container | local)`);
    return 2;
  }

  try {
    return await enterInteractiveSandbox(runTarget, {
      runsDir: parsed.values["runs-dir"],
      isolation,
      sandboxImage: parsed.values["sandbox-image"],
      blockDomains: parsed.values["block-domain"] ?? [],
      blockRepos: parsed.values["block-repo"] ?? [],
      printPrompt: parsed.values["print-prompt"],
    });
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleSandboxExport(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "runs-dir": { type: "string", default: "runs" },
      "keep-sandbox": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-export"));
    return 0;
  }

  const runTarget = parsed.positionals[0];
  if (!runTarget) {
    io.stderr("Error: missing required positional argument <run-id-or-dir>");
    return 2;
  }

  try {
    const res = exportInteractiveSandbox(runTarget, {
      runsDir: parsed.values["runs-dir"],
      keepSandbox: parsed.values["keep-sandbox"],
    });
    const iso = res.isolation_report;
    io.stdout(
      `Exported interactive sandbox '${res.run_id}' (${iso.agent_preset ?? "manual"}) -> ${res.run_dir}`,
    );
    io.stdout(
      `  - Integrity:    ${iso.integrity_passed ? "PASS" : "FAILED"} | root_commit_intact=${iso.root_commit_intact} | commits=${iso.commit_count} | remotes=${iso.remotes_found.length}`,
    );
    io.stdout(
      `  - Blocked Cmds: ${iso.blocked_commands_count} | Egress: allow=${iso.egress_allowed_count} block=${iso.egress_blocked_count}`,
    );
    io.stdout(
      `  - Sandbox Dir:  ${res.sandbox_cleaned ? "cleaned up" : `preserved at ${res.sandbox_root}`}`,
    );
    io.stdout("");
    io.stdout(formatInspectionSummary(res.inspection_report));
    for (const issue of iso.integrity_issues) {
      io.stderr(`  [INTEGRITY] ${issue}`);
    }
    return iso.integrity_passed ? 0 : 1;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleSandboxList(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: false,
    options: {
      all: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      "runs-dir": { type: "string", default: "runs" },
      runtime: { type: "string", default: "auto" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-list"));
    return 0;
  }

  const runtime = parsed.values.runtime as ContainerRuntimeSelection;
  if (runtime !== "auto" && runtime !== "podman" && runtime !== "docker") {
    io.stderr(
      `Error: invalid --runtime ${JSON.stringify(runtime)} (expected auto | podman | docker)`,
    );
    return 2;
  }

  try {
    const result = listSandboxContainers({
      all: parsed.values.all,
      runsDir: parsed.values["runs-dir"],
      runtime,
    });
    if (parsed.values.json) {
      io.stdout(JSON.stringify(result, null, 2));
    } else {
      io.stdout(
        formatSandboxListTable(result, {
          all: parsed.values.all,
          runsDir: parsed.values["runs-dir"],
        }),
      );
    }
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleSandboxStop(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      all: { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      runtime: { type: "string", default: "auto" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-stop"));
    return 0;
  }

  const runtime = parsed.values.runtime as ContainerRuntimeSelection;
  if (runtime !== "auto" && runtime !== "podman" && runtime !== "docker") {
    io.stderr(
      `Error: invalid --runtime ${JSON.stringify(runtime)} (expected auto | podman | docker)`,
    );
    return 2;
  }

  if (parsed.positionals.length > 1) {
    io.stderr(
      "Error: expected at most one <run-id-or-container-id> argument",
    );
    return 2;
  }

  const target = parsed.positionals[0];
  const all = parsed.values.all;
  if (!target && !all) {
    io.stderr(
      "Error: specify <run-id-or-container-id> or pass --all to stop all running benchmark containers",
    );
    return 2;
  }
  if (target && all) {
    io.stderr("Error: cannot combine <run-id-or-container-id> with --all");
    return 2;
  }

  try {
    const result = stopSandboxContainers({
      target,
      all,
      force: parsed.values.force,
      runtime,
    });
    io.stdout(formatSandboxStopSummary(result));
    return result.errors.length === 0 ? 0 : 1;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleHarvestTraces(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "sandbox-home": { type: "string" },
      "runs-dir": { type: "string", default: "runs" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("harvest-traces"));
    return 0;
  }

  const runTarget = parsed.positionals[0];
  if (!runTarget) {
    io.stderr("Error: missing required positional argument <run-id-or-dir>");
    return 2;
  }

  try {
    const runDir = resolveManualRunDir(runTarget, parsed.values["runs-dir"]);
    let sandboxHome = parsed.values["sandbox-home"];
    let agentPreset: string | undefined;

    if (!sandboxHome) {
      try {
        const session = loadSandboxSession(runDir);
        sandboxHome = session.sandbox_home;
        agentPreset = session.agent_preset;
      } catch {
        // Fallback: check run-config.json extra.sandbox_root
        const cfgPath = path.join(runDir, "run-config.json");
        if (fs.existsSync(cfgPath)) {
          const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Partial<RunConfig>;
          const sbRoot =
            cfg.extra && typeof cfg.extra.sandbox_root === "string"
              ? cfg.extra.sandbox_root
              : undefined;
          if (sbRoot) {
            sandboxHome = path.join(sbRoot, "home");
          }
          if (typeof cfg.agent_harness === "string") {
            agentPreset = cfg.agent_harness;
          }
        }
      }
    }

    if (!sandboxHome) {
      io.stderr(
        "Error: could not auto-detect sandbox home from audit/sandbox-session.json or run-config.json; pass --sandbox-home <dir>.",
      );
      return 1;
    }

    if (!fs.existsSync(sandboxHome)) {
      io.stderr(`Error: sandbox home directory not found: ${sandboxHome}`);
      return 1;
    }

    const auditDir = path.join(runDir, "audit");
    const result = harvestAgentTraces({
      sandboxHome,
      auditDir,
      agentPreset,
      writeIfEmpty: true,
    });
    const inspection = inspectRun(runDir, { write: true });

    io.stdout(
      `Harvested ${result.copied_files.length} trace file(s) (${result.summary.trace_total_bytes.toLocaleString("en-US")} bytes) -> ${result.traces_dir}`,
    );
    if (result.skipped_secret_files.length > 0) {
      io.stdout(
        `  - Excluded ${result.skipped_secret_files.length} secret/auth file(s) cleanly.`,
      );
    }
    if (result.summary_path) {
      io.stdout(`  - Wrote ${result.summary_path}`);
    }
    io.stdout("");
    io.stdout(formatInspectionSummary(inspection));
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleSandboxBuild(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: false,
    options: {
      runtime: { type: "string", default: "auto" },
      tag: { type: "string", default: DEFAULT_SANDBOX_IMAGE },
      "no-cache": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("sandbox-build"));
    return 0;
  }

  const runtime = parsed.values.runtime;
  if (runtime !== "auto" && runtime !== "podman" && runtime !== "docker") {
    io.stderr(`Error: invalid --runtime ${JSON.stringify(runtime)}`);
    return 2;
  }

  try {
    const built = buildSandboxImage({
      runtime,
      tag: parsed.values.tag,
      noCache: parsed.values["no-cache"],
    });
    io.stdout(
      `Built sandbox image '${built.tag}' using ${built.runtime} (${built.containerfile})`,
    );
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleInspect(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      write: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("inspect"));
    return 0;
  }

  const runDir = parsed.positionals[0];
  if (!runDir) {
    io.stderr("Error: missing required positional argument <run-dir>");
    return 2;
  }

  try {
    const report = inspectRun(runDir, { write: parsed.values.write });
    if (parsed.values.json) {
      io.stdout(JSON.stringify(report, null, 2));
    } else {
      io.stdout(formatInspectionSummary(report));
      if (parsed.values.write) {
        io.stdout(`\nWrote ${path.join(runDir, "inspection.json")}`);
      }
    }
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function handleScore(args: string[], io: CliIO): number {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      init: { type: "boolean", default: false },
      validate: { type: "boolean", default: false },
      "render-md": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("score"));
    return 0;
  }

  const runDir = parsed.positionals[0];
  if (!runDir) {
    io.stderr("Error: missing required positional argument <run-dir>");
    return 2;
  }
  if (!fs.existsSync(runDir) || !fs.statSync(runDir).isDirectory()) {
    io.stderr(`Error: run directory not found: ${runDir}`);
    return 1;
  }

  const scPath = path.join(runDir, "scorecard.json");
  const doInit = parsed.values.init;
  const doValidate = parsed.values.validate;
  const doRenderMd = parsed.values["render-md"];

  if (doInit) {
    if (fs.existsSync(scPath) && !parsed.values.force) {
      io.stderr(`Error: ${scPath} already exists (pass --force to overwrite)`);
      return 1;
    }
    let runId = path.basename(path.resolve(runDir));
    const cfgPath = path.join(runDir, "run-config.json");
    if (fs.existsSync(cfgPath)) {
      try {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Partial<RunConfig>;
        if (typeof cfg.run_id === "string" && cfg.run_id) {
          runId = cfg.run_id;
        }
      } catch {
        // fall back to directory name
      }
    }
    saveScorecard(runDir, defaultScorecard(runId));
    io.stdout(`Initialized starter scorecard: ${scPath}`);
  }

  const shouldValidate = doValidate || doRenderMd || !doInit;
  if (shouldValidate) {
    const { data: scorecard, result: val } = validateJsonFile<Scorecard>(
      scPath,
      validateScorecard,
    );
    if (!val.valid || !scorecard) {
      io.stderr(`Scorecard validation FAILED for ${scPath}:`);
      for (const err of val.errors) {
        io.stderr(`  - ${err}`);
      }
      return 1;
    }

    const summary = computeScorecardSummary(scorecard);
    if (doValidate) {
      io.stdout(
        `Scorecard VALID (${scPath}): status=${summary.status}, ` +
          `axes=${summary.scored_axes_count}/${summary.total_axes_count}, ` +
          `mean=${summary.axis_mean}, holistic=${summary.holistic_taste_score}`,
      );
    }

    if (doRenderMd) {
      const outMd = writeReviewMarkdown(runDir, scorecard);
      io.stdout(`Rendered review markdown: ${outMd}`);
    }

    if (!doInit && !doValidate && !doRenderMd) {
      io.stdout(`=== Taste Scorecard: ${summary.run_id} (${summary.status}) ===`);
      io.stdout(`  Holistic Taste Score: ${summary.holistic_taste_score}`);
      io.stdout(
        `  Axis Mean:            ${summary.axis_mean} ` +
          `(${summary.scored_axes_count}/${summary.total_axes_count} axes)`,
      );
      io.stdout(`  Weighted Composite:   ${summary.weighted_composite}`);
      io.stdout(`  Would Read Book 2?:   ${summary.would_read_book_2}`);
      io.stdout(
        `  Standouts / Penalties: ${summary.standout_count} / ${summary.slop_penalty_count}`,
      );
      for (const axis of summary.axes) {
        const scoreTxt = axis.score !== null ? axis.score.toFixed(1) : "—";
        io.stdout(`    - ${axis.label}: ${scoreTxt}`);
      }
    }
  }

  return 0;
}

async function loadGalleryModule(io: CliIO): Promise<GalleryModule | null> {
  try {
    const mod = (await import("./gallery.ts")) as GalleryModule;
    return mod;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    io.stderr(`Error: gallery module is unavailable (${msg})`);
    return null;
  }
}

async function handleBuildGallery(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: false,
    options: {
      "runs-dir": { type: "string", default: "runs" },
      "include-examples": { type: "boolean", default: false },
      "out-dir": { type: "string", default: "site" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("build-gallery"));
    return 0;
  }

  const gallery = await loadGalleryModule(io);
  if (!gallery) return 1;

  try {
    const summary = gallery.buildGallery({
      runsDir: parsed.values["runs-dir"],
      includeExamples: parsed.values["include-examples"],
      outDir: parsed.values["out-dir"],
    });
    const ids = summary.run_ids.join(", ") || "none";
    io.stdout(
      `Built Taste Review Gallery in ${summary.out_dir} (${summary.run_count} run(s): ${ids})`,
    );
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

async function handleServe(args: string[], io: CliIO): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: false,
    options: {
      "runs-dir": { type: "string", default: "runs" },
      "include-examples": { type: "boolean", default: false },
      "out-dir": { type: "string", default: "site" },
      host: { type: "string", default: "127.0.0.1" },
      port: { type: "string", default: "8765" },
      "no-build": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (parsed.values.help) {
    io.stdout(cmdHelp("serve"));
    return 0;
  }

  const port = Number(parsed.values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    io.stderr(`Error: invalid --port ${JSON.stringify(parsed.values.port)}`);
    return 2;
  }

  const gallery = await loadGalleryModule(io);
  if (!gallery) return 1;

  try {
    await gallery.serveGallery({
      outDir: parsed.values["out-dir"],
      runsDir: parsed.values["runs-dir"],
      includeExamples: parsed.values["include-examples"],
      host: parsed.values.host,
      port,
      rebuild: !parsed.values["no-build"],
    });
    return 0;
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

export async function runCli(
  argv: string[],
  io: CliIO = DEFAULT_IO,
): Promise<number> {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    io.stdout(rootHelp());
    return 0;
  }
  if (argv[0] === "-v" || argv[0] === "--version") {
    io.stdout(`litrpg-bench ${VERSION}`);
    return 0;
  }

  const [subcmd, ...rest] = argv;
  try {
    switch (subcmd) {
      case "init-run":
        return handleInitRun(rest, io);
      case "run":
        return await handleRun(rest, io);
      case "sandbox-start":
        return await handleSandboxStart(rest, io);
      case "sandbox-enter":
        return await handleSandboxEnter(rest, io);
      case "sandbox-export":
        return handleSandboxExport(rest, io);
      case "sandbox-list":
        return handleSandboxList(rest, io);
      case "sandbox-stop":
        return handleSandboxStop(rest, io);
      case "harvest-traces":
        return handleHarvestTraces(rest, io);
      case "watch":
        return await handleWatch(rest, io);
      case "sandbox-build":
        return handleSandboxBuild(rest, io);
      case "inspect":
        return handleInspect(rest, io);
      case "score":
        return handleScore(rest, io);
      case "build-gallery":
        return await handleBuildGallery(rest, io);
      case "serve":
        return await handleServe(rest, io);
      default:
        io.stderr(`Error: unknown command ${JSON.stringify(subcmd)}\n`);
        io.stderr(rootHelp());
        return 2;
    }
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}

function isDirectEntrypoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return (
      fs.realpathSync(fileURLToPath(import.meta.url)) ===
      fs.realpathSync(process.argv[1])
    );
  } catch {
    return false;
  }
}

if (isDirectEntrypoint()) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
