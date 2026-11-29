/**
 * Zero-dependency Node 22+ TypeScript live ANSI Terminal UI and run watcher for litrpg-bench.
 * Strictly erasable-syntax TypeScript using Node built-ins only.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { ARTIFACT_KEYS, PILLAR_DEFINITIONS } from "./config.ts";
import type {
  ArtifactKey,
  BlockedCommandEvent,
  EgressAuditEvent,
  IsolationBackend,
  IsolationReport,
  LiveTuiOptions,
  ResearchMode,
  RunConfig,
  RunManifest,
  RunPhase,
  SandboxSessionState,
  Tier,
  TuiController,
  WatchOptions,
} from "./types.ts";

/* --------------------------------------------------------------------------
   ANSI Styling & String Width Helpers
   -------------------------------------------------------------------------- */

const ANSI_RESET = "\x1b[0m";
const ANSI_BOLD = "\x1b[1m";
const ANSI_DIM = "\x1b[2m";
const ANSI_CYAN = "\x1b[36m";
const ANSI_BRIGHT_CYAN = "\x1b[96m";
const ANSI_GREEN = "\x1b[32m";
const ANSI_BRIGHT_GREEN = "\x1b[92m";
const ANSI_YELLOW = "\x1b[33m";
const ANSI_BRIGHT_YELLOW = "\x1b[93m";
const ANSI_RED = "\x1b[31m";
const ANSI_BRIGHT_RED = "\x1b[91m";
const ANSI_BG_RED = "\x1b[41m";
const ANSI_WHITE = "\x1b[97m";
const ANSI_GRAY = "\x1b[90m";

const ANSI_ESCAPE_RE = /\x1b\[[0-9;?]*[a-zA-Z]/g;
const PROSE_EXTS = new Set([".md", ".markdown", ".txt", ".rst"]);
const IGNORED_DIRS = new Set([".git", "node_modules", "__pycache__", ".venv", "venv"]);
const SLOP_QUICK_RE = /\[TODO\b|\[TBD\b|\[PLACEHOLDER\b|\[REST\s+OF\s+|(?:\.\.\.|…)\s*continued\b/i;

const PILLAR_SHORT_LABELS: readonly string[] = [
  "Research",
  "Idea->WN->LN",
  "Story Engine",
  "Art/UI/Sim",
  "Playable Game",
  "20-Book + Bk1",
];

const MAX_LOG_LINES = 2000;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, "");
}

function visibleLength(text: string): number {
  return stripAnsi(text).length;
}

function truncatePlain(text: string, maxLen: number): string {
  if (maxLen <= 0) return "";
  if (text.length <= maxLen) return text;
  if (maxLen === 1) return "…";
  return `${text.slice(0, maxLen - 1)}…`;
}

function padAnsi(text: string, width: number): string {
  const len = visibleLength(text);
  if (len === width) return text;
  if (len < width) return text + " ".repeat(width - len);
  // Clip safely on stripped plain text if ANSI string overflowed width
  return truncatePlain(stripAnsi(text), width);
}

function wrapPlainLine(text: string, width: number): string[] {
  const safeWidth = Math.max(8, width);
  const clean = text.replace(/\t/g, "  ").replace(/\r/g, "");
  if (clean.length <= safeWidth) return [clean];
  const parts: string[] = [];
  let idx = 0;
  while (idx < clean.length) {
    parts.push(clean.slice(idx, idx + safeWidth));
    idx += safeWidth;
  }
  return parts;
}

function formatElapsed(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/* --------------------------------------------------------------------------
   TUI State & Live Telemetry Types
   -------------------------------------------------------------------------- */

export interface TuiLogLine {
  text: string;
  stream: "stdout" | "stderr" | "system";
}

export interface LivePillarCheck {
  number: number;
  label: string;
  present: boolean;
}

export interface LiveWorkspaceTelemetry {
  pillars: LivePillarCheck[];
  coveredPillars: number;
  workspaceFiles: number;
  gitCommits: number;
  gitFresh: boolean;
  proseWords: number;
  antiSlopHits: number;
  manifestPresent: boolean;
  egressAllowed: number;
  egressBlocked: number;
  egressBlockedHosts: string[];
  blockedCommands: number;
  blockedCommandNames: string[];
  lastUpdatedMs: number;
}

export interface TuiFrameState {
  runId: string;
  model: string;
  endpoint: string;
  tier: Tier;
  researchMode: ResearchMode;
  backend: IsolationBackend;
  containerEnforced: boolean;
  phase: RunPhase;
  phaseDetail: string;
  startedAtMs: number;
  nowMs: number;
  lines: TuiLogLine[];
  scrollOffset: number;
  autoScroll: boolean;
  telemetry: LiveWorkspaceTelemetry;
}

export function createEmptyTelemetry(): LiveWorkspaceTelemetry {
  return {
    pillars: PILLAR_DEFINITIONS.map((p, idx) => ({
      number: p.number,
      label: PILLAR_SHORT_LABELS[idx] ?? p.label,
      present: false,
    })),
    coveredPillars: 0,
    workspaceFiles: 0,
    gitCommits: 0,
    gitFresh: false,
    proseWords: 0,
    antiSlopHits: 0,
    manifestPresent: false,
    egressAllowed: 0,
    egressBlocked: 0,
    egressBlockedHosts: [],
    blockedCommands: 0,
    blockedCommandNames: [],
    lastUpdatedMs: Date.now(),
  };
}

/* --------------------------------------------------------------------------
   Workspace & Audit Log Polling
   -------------------------------------------------------------------------- */

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

function isDir(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function readJsonl<T>(filePath: string): T[] {
  if (!isFile(filePath)) return [];
  const results: T[] = [];
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        results.push(JSON.parse(trimmed) as T);
      } catch {
        // Ignore partial line mid-write
      }
    }
  } catch {
    return [];
  }
  return results;
}

function countGitCommits(workspaceDir: string): { fresh: boolean; count: number } {
  if (!isDir(path.join(workspaceDir, ".git"))) {
    return { fresh: false, count: 0 };
  }
  try {
    const res = spawnSync("git", ["-C", workspaceDir, "rev-list", "--count", "HEAD"], {
      encoding: "utf8",
      timeout: 600,
    });
    if (res.status === 0) {
      const parsed = Number.parseInt((res.stdout ?? "").trim(), 10);
      return { fresh: true, count: Number.isFinite(parsed) ? parsed : 0 };
    }
  } catch {
    // Fall back gracefully
  }
  return { fresh: true, count: 0 };
}

function walkLiveWorkspaceStats(workspaceDir: string): {
  fileCount: number;
  proseWords: number;
  antiSlopHits: number;
} {
  if (!isDir(workspaceDir)) {
    return { fileCount: 0, proseWords: 0, antiSlopHits: 0 };
  }

  let fileCount = 0;
  let proseWords = 0;
  let antiSlopHits = 0;
  const maxFiles = 2500;

  const visit = (dir: string): void => {
    if (fileCount >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (fileCount >= maxFiles) break;
      if (entry.name.startsWith(".") || IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        fileCount += 1;
        const ext = path.extname(entry.name).toLowerCase();
        // Exclude scaffolded BRIEF.md from candidate prose & slop counters
        const isBrief = dir === workspaceDir && entry.name === "BRIEF.md";
        if (PROSE_EXTS.has(ext) && !isBrief) {
          try {
            const stat = fs.statSync(full);
            if (stat.size <= 512_000) {
              const content = fs.readFileSync(full, "utf8");
              const words = content.match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g);
              if (words) proseWords += words.length;
              let inFence = false;
              for (const line of content.split(/\r?\n/)) {
                if (line.trim().startsWith("```")) {
                  inFence = !inFence;
                  continue;
                }
                if (!inFence && SLOP_QUICK_RE.test(line)) {
                  antiSlopHits += 1;
                }
              }
            }
          } catch {
            // Skip unreadable transient files
          }
        }
      }
    }
  };

  visit(workspaceDir);
  return { fileCount, proseWords, antiSlopHits };
}

function checkArtifactNonEmpty(workspaceDir: string, relPath: unknown): boolean {
  if (typeof relPath !== "string" || !relPath.trim()) return false;
  if (relPath.startsWith("/") || relPath.includes("..") || relPath.includes("\\")) {
    return false;
  }
  const target = path.join(workspaceDir, ...relPath.split("/"));
  try {
    const stat = fs.statSync(target);
    if (stat.isFile()) return stat.size > 0;
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(target);
      return entries.some((name) => !name.startsWith(".") && !IGNORED_DIRS.has(name));
    }
  } catch {
    return false;
  }
  return false;
}

export function pollWorkspaceTelemetry(
  workspaceDir: string,
  auditDir: string,
  liveCounts?: {
    egressAllowed?: number;
    egressBlocked?: number;
    egressBlockedHosts?: string[];
    blockedCommands?: number;
    blockedCommandNames?: string[];
  },
): LiveWorkspaceTelemetry {
  const manifestPath = path.join(workspaceDir, "manifest.json");
  let manifestPresent = false;
  const artifactPresent = new Set<ArtifactKey>();

  if (isFile(manifestPath)) {
    manifestPresent = true;
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Partial<RunManifest>;
      const artifacts = parsed?.artifacts;
      if (artifacts && typeof artifacts === "object") {
        for (const key of ARTIFACT_KEYS) {
          if (checkArtifactNonEmpty(workspaceDir, artifacts[key])) {
            artifactPresent.add(key);
          }
        }
      }
    } catch {
      // Manifest may still be partially written
    }
  }

  let coveredPillars = 0;
  const pillars: LivePillarCheck[] = PILLAR_DEFINITIONS.map((pdef, idx) => {
    const present =
      manifestPresent && pdef.artifact_keys.every((k) => artifactPresent.has(k));
    if (present) coveredPillars += 1;
    return {
      number: pdef.number,
      label: PILLAR_SHORT_LABELS[idx] ?? pdef.label,
      present,
    };
  });

  const wsStats = walkLiveWorkspaceStats(workspaceDir);
  const gitInfo = countGitCommits(workspaceDir);

  const networkEvents = readJsonl<EgressAuditEvent>(path.join(auditDir, "network.jsonl"));
  const blockedCmdEvents = readJsonl<BlockedCommandEvent>(
    path.join(auditDir, "blocked-commands.jsonl"),
  );

  let fileAllowed = 0;
  let fileBlocked = 0;
  const blockedHostSet = new Set<string>(liveCounts?.egressBlockedHosts ?? []);
  for (const ev of networkEvents) {
    if (ev.decision === "allow") fileAllowed += 1;
    else if (ev.decision === "block") {
      fileBlocked += 1;
      if (ev.host) blockedHostSet.add(ev.host);
    }
  }

  const blockedCmdSet = new Set<string>(liveCounts?.blockedCommandNames ?? []);
  for (const ev of blockedCmdEvents) {
    if (ev.command) blockedCmdSet.add(ev.command);
  }

  // Also consult isolation-report.json if present (e.g., completed or dry-run audit)
  let reportAllowed = 0;
  let reportBlocked = 0;
  let reportBlockedCmds = 0;
  let reportCommits = 0;
  let reportFreshGit = false;
  const isoPath = path.join(auditDir, "isolation-report.json");
  if (isFile(isoPath)) {
    try {
      const iso = JSON.parse(fs.readFileSync(isoPath, "utf8")) as Partial<IsolationReport>;
      reportAllowed = iso.egress_allowed_count ?? 0;
      reportBlocked = iso.egress_blocked_count ?? 0;
      reportBlockedCmds = iso.blocked_commands_count ?? 0;
      reportCommits = iso.commit_count ?? 0;
      reportFreshGit = Boolean(iso.initial_commit_sha);
      for (const h of iso.egress_blocked_hosts ?? []) blockedHostSet.add(h);
      for (const bc of iso.blocked_commands ?? []) {
        if (bc.command) blockedCmdSet.add(bc.command);
      }
    } catch {
      // Ignore partial write
    }
  }

  return {
    pillars,
    coveredPillars,
    workspaceFiles: wsStats.fileCount,
    gitCommits: Math.max(gitInfo.count, reportCommits),
    gitFresh: gitInfo.fresh || reportFreshGit,
    proseWords: wsStats.proseWords,
    antiSlopHits: wsStats.antiSlopHits,
    manifestPresent,
    egressAllowed: Math.max(fileAllowed, liveCounts?.egressAllowed ?? 0, reportAllowed),
    egressBlocked: Math.max(fileBlocked, liveCounts?.egressBlocked ?? 0, reportBlocked),
    egressBlockedHosts: Array.from(blockedHostSet).sort(),
    blockedCommands: Math.max(
      blockedCmdEvents.length,
      liveCounts?.blockedCommands ?? 0,
      reportBlockedCmds,
    ),
    blockedCommandNames: Array.from(blockedCmdSet).sort(),
    lastUpdatedMs: Date.now(),
  };
}

/* --------------------------------------------------------------------------
   Pure ANSI Dashboard Frame Renderer (Deterministic & Unit-Testable)
   -------------------------------------------------------------------------- */

function formatPhaseBadge(phase: RunPhase): string {
  switch (phase) {
    case "PREPARING":
      return `${ANSI_BOLD}${ANSI_BRIGHT_CYAN}[PREPARING]${ANSI_RESET}`;
    case "RUNNING":
      return `${ANSI_BOLD}${ANSI_BRIGHT_GREEN}[RUNNING]${ANSI_RESET}`;
    case "AUDITING":
      return `${ANSI_BOLD}${ANSI_BRIGHT_YELLOW}[AUDITING]${ANSI_RESET}`;
    case "COMPLETED":
      return `${ANSI_BOLD}${ANSI_GREEN}[COMPLETED]${ANSI_RESET}`;
    case "FAILED":
      return `${ANSI_BOLD}${ANSI_BG_RED}${ANSI_WHITE} FAILED ${ANSI_RESET}`;
  }
}

function formatBackendBadge(backend: IsolationBackend, containerEnforced: boolean): string {
  if (containerEnforced && (backend === "podman" || backend === "docker")) {
    return `${ANSI_BOLD}${ANSI_BRIGHT_GREEN}[CONTAINER:${backend.toUpperCase()}]${ANSI_RESET}`;
  }
  return `${ANSI_BOLD}${ANSI_BRIGHT_YELLOW}[LOCAL-SANDBOX]${ANSI_RESET}`;
}

function renderStreamLines(
  lines: TuiLogLine[],
  innerWidth: number,
  bodyHeight: number,
  scrollOffset: number,
): { rendered: string[]; maxScroll: number; clampedOffset: number } {
  const wrapped: Array<{ text: string; stream: TuiLogLine["stream"] }> = [];
  for (const item of lines) {
    const plain = stripAnsi(item.text);
    for (const seg of wrapPlainLine(plain, innerWidth)) {
      wrapped.push({ text: seg, stream: item.stream });
    }
  }

  if (wrapped.length === 0) {
    wrapped.push({ text: "Waiting for fx output…", stream: "system" });
  }

  const maxScroll = Math.max(0, wrapped.length - bodyHeight);
  const clampedOffset = Math.max(0, Math.min(scrollOffset, maxScroll));
  const endIdx = wrapped.length - clampedOffset;
  const startIdx = Math.max(0, endIdx - bodyHeight);
  const slice = wrapped.slice(startIdx, endIdx);

  const rendered: string[] = [];
  for (let row = 0; row < bodyHeight; row += 1) {
    const entry = slice[row];
    if (!entry) {
      rendered.push(" ".repeat(innerWidth));
      continue;
    }
    const clipped = truncatePlain(entry.text, innerWidth);
    if (entry.stream === "stderr") {
      rendered.push(padAnsi(`${ANSI_YELLOW}${clipped}${ANSI_RESET}`, innerWidth));
    } else if (entry.stream === "system") {
      rendered.push(padAnsi(`${ANSI_CYAN}${clipped}${ANSI_RESET}`, innerWidth));
    } else {
      rendered.push(padAnsi(clipped, innerWidth));
    }
  }

  return { rendered, maxScroll, clampedOffset };
}

function buildSidebarLines(state: TuiFrameState, innerWidth: number): string[] {
  const t = state.telemetry;
  const rows: string[] = [];

  // 6-Pillar Live Checklist
  const barFilled = "█".repeat(t.coveredPillars);
  const barEmpty = "░".repeat(Math.max(0, 6 - t.coveredPillars));
  rows.push(
    padAnsi(
      `${ANSI_BOLD}${ANSI_BRIGHT_CYAN}PILLARS${ANSI_RESET} ${ANSI_GREEN}${barFilled}${ANSI_GRAY}${barEmpty}${ANSI_RESET} ${t.coveredPillars}/6`,
      innerWidth,
    ),
  );
  for (const p of t.pillars) {
    const icon = p.present
      ? `${ANSI_BRIGHT_GREEN}✓${ANSI_RESET}`
      : `${ANSI_GRAY}·${ANSI_RESET}`;
    const labelColor = p.present ? ANSI_WHITE : ANSI_GRAY;
    rows.push(
      padAnsi(
        ` ${icon} ${labelColor}P${p.number} ${truncatePlain(p.label, Math.max(4, innerWidth - 7))}${ANSI_RESET}`,
        innerWidth,
      ),
    );
  }

  rows.push(`${ANSI_GRAY}${"─".repeat(innerWidth)}${ANSI_RESET}`);

  // Workspace Live Metrics
  rows.push(padAnsi(`${ANSI_BOLD}${ANSI_BRIGHT_CYAN}WORKSPACE${ANSI_RESET}`, innerWidth));
  const manifestStr = t.manifestPresent
    ? `${ANSI_BRIGHT_GREEN}present${ANSI_RESET}`
    : `${ANSI_GRAY}pending${ANSI_RESET}`;
  rows.push(padAnsi(` Manifest : ${manifestStr}`, innerWidth));
  rows.push(padAnsi(` Files    : ${ANSI_WHITE}${t.workspaceFiles}${ANSI_RESET}  Commits: ${ANSI_WHITE}${t.gitCommits}${ANSI_RESET}`, innerWidth));
  rows.push(padAnsi(` Prose    : ${ANSI_WHITE}${t.proseWords.toLocaleString("en-US")}${ANSI_RESET} w`, innerWidth));
  const slopStr =
    t.antiSlopHits > 0
      ? `${ANSI_BOLD}${ANSI_BRIGHT_RED}${t.antiSlopHits} FLAG(S)${ANSI_RESET}`
      : `${ANSI_BRIGHT_GREEN}CLEAN${ANSI_RESET}`;
  rows.push(padAnsi(` AntiSlop : ${slopStr}`, innerWidth));

  rows.push(`${ANSI_GRAY}${"─".repeat(innerWidth)}${ANSI_RESET}`);

  // Security / Anti-Cheat Panel
  const hasAlert = t.egressBlocked > 0 || t.blockedCommands > 0;
  const secHeader = hasAlert
    ? `${ANSI_BOLD}${ANSI_BG_RED}${ANSI_WHITE} ANTI-CHEAT ALERT ${ANSI_RESET}`
    : `${ANSI_BOLD}${ANSI_BRIGHT_CYAN}SECURITY / ANTI-CHEAT${ANSI_RESET}`;
  rows.push(padAnsi(secHeader, innerWidth));

  const modeStr = state.containerEnforced
    ? `${ANSI_BRIGHT_GREEN}CONTAINER (${state.backend})${ANSI_RESET}`
    : `${ANSI_BRIGHT_YELLOW}LOCAL SANDBOX${ANSI_RESET}`;
  rows.push(padAnsi(` Sandbox  : ${modeStr}`, innerWidth));

  const gitStr = t.gitFresh
    ? `${ANSI_BRIGHT_GREEN}FRESH REPO${ANSI_RESET}`
    : `${ANSI_GRAY}INITIALIZING${ANSI_RESET}`;
  rows.push(padAnsi(` Git Repo : ${gitStr}`, innerWidth));
  rows.push(padAnsi(` Net OK   : ${ANSI_CYAN}${t.egressAllowed}${ANSI_RESET} (${state.researchMode})`, innerWidth));

  const blkNetStr =
    t.egressBlocked > 0
      ? `${ANSI_BOLD}${ANSI_BG_RED}${ANSI_WHITE} ${t.egressBlocked} BLOCKED ${ANSI_RESET}`
      : `${ANSI_BRIGHT_GREEN}0${ANSI_RESET}`;
  rows.push(padAnsi(` Net Blk  : ${blkNetStr}`, innerWidth));
  if (t.egressBlockedHosts.length > 0) {
    const hosts = truncatePlain(t.egressBlockedHosts.join(", "), Math.max(4, innerWidth - 3));
    rows.push(padAnsi(`  ${ANSI_BRIGHT_RED}↳ ${hosts}${ANSI_RESET}`, innerWidth));
  }

  const blkCmdStr =
    t.blockedCommands > 0
      ? `${ANSI_BOLD}${ANSI_BG_RED}${ANSI_WHITE} ${t.blockedCommands} BLOCKED ${ANSI_RESET}`
      : `${ANSI_BRIGHT_GREEN}0${ANSI_RESET}`;
  rows.push(padAnsi(` Cmd Blk  : ${blkCmdStr}`, innerWidth));
  if (t.blockedCommandNames.length > 0) {
    const cmds = truncatePlain(t.blockedCommandNames.join(", "), Math.max(4, innerWidth - 3));
    rows.push(padAnsi(`  ${ANSI_BRIGHT_RED}↳ ${cmds}${ANSI_RESET}`, innerWidth));
  }

  return rows;
}

/**
 * Pure renderer producing a complete ANSI dashboard frame for `(width, height)`.
 */
export function renderTuiFrame(
  state: TuiFrameState,
  width = 120,
  height = 32,
): string {
  const cols = Math.max(40, width);
  const rows = Math.max(12, height);
  const elapsed = formatElapsed(state.nowMs - state.startedAtMs);
  const out: string[] = [];

  // Header Bar (3 rows: top border, title row, meta row)
  const innerCols = cols - 2;
  const leftTitle =
    `${ANSI_BOLD}${ANSI_BRIGHT_CYAN}[LR] litrpg-bench${ANSI_RESET} ` +
    `${ANSI_WHITE}${state.runId}${ANSI_RESET} ` +
    `${ANSI_DIM}·${ANSI_RESET} ${ANSI_CYAN}${state.model}${ANSI_RESET}`;
  const rightTitle = `${formatBackendBadge(state.backend, state.containerEnforced)} ${formatPhaseBadge(state.phase)} ${ANSI_WHITE}${elapsed}${ANSI_RESET}`;

  const leftTitleLen = visibleLength(leftTitle);
  const rightTitleLen = visibleLength(rightTitle);
  let headerLine1: string;
  if (leftTitleLen + rightTitleLen + 2 <= innerCols) {
    headerLine1 = leftTitle + " ".repeat(innerCols - leftTitleLen - rightTitleLen) + rightTitle;
  } else {
    const availLeft = Math.max(10, innerCols - rightTitleLen - 1);
    headerLine1 = `${padAnsi(leftTitle, availLeft)} ${rightTitle}`;
  }

  const endpointShort = truncatePlain(state.endpoint || "manual", Math.max(12, innerCols - 36));
  const headerLine2 = padAnsi(
    `${ANSI_GRAY}tier:${ANSI_RESET}${ANSI_WHITE}${state.tier}${ANSI_RESET} ` +
      `${ANSI_GRAY}mode:${ANSI_RESET}${ANSI_WHITE}${state.researchMode}${ANSI_RESET} ` +
      `${ANSI_GRAY}endpoint:${ANSI_RESET}${ANSI_CYAN}${endpointShort}${ANSI_RESET}` +
      (state.phaseDetail ? ` ${ANSI_DIM}— ${truncatePlain(state.phaseDetail, 28)}${ANSI_RESET}` : ""),
    innerCols,
  );

  out.push(`${ANSI_CYAN}╭${"─".repeat(innerCols)}╮${ANSI_RESET}`);
  out.push(`${ANSI_CYAN}│${ANSI_RESET}${padAnsi(headerLine1, innerCols)}${ANSI_CYAN}│${ANSI_RESET}`);
  out.push(`${ANSI_CYAN}│${ANSI_RESET}${headerLine2}${ANSI_CYAN}│${ANSI_RESET}`);

  const isWide = cols >= 96 && rows >= 16;

  if (isWide) {
    // Split-Pane Layout
    const rightInner = Math.max(32, Math.min(40, Math.floor(cols * 0.34)));
    const leftInner = cols - rightInner - 3; // │ left │ right │
    const paneHeight = Math.max(4, rows - 8); // 3 header + 1 sep + 1 pane-title + 1 footer-sep + 1 footer + 1 bottom border

    const scrollTag = state.autoScroll && state.scrollOffset === 0
      ? `${ANSI_GREEN}[LIVE]${ANSI_RESET}`
      : `${ANSI_BRIGHT_YELLOW}[PAUSED ↑${state.scrollOffset}]${ANSI_RESET}`;
    const leftPaneTitle = padAnsi(
      `${ANSI_BOLD}${ANSI_WHITE} LIVE FX STREAM${ANSI_RESET} ${scrollTag}`,
      leftInner,
    );
    const rightPaneTitle = padAnsi(
      `${ANSI_BOLD}${ANSI_WHITE} TELEMETRY & AUDIT${ANSI_RESET}`,
      rightInner,
    );

    out.push(
      `${ANSI_CYAN}├${"─".repeat(leftInner)}┬${"─".repeat(rightInner)}┤${ANSI_RESET}`,
    );
    out.push(
      `${ANSI_CYAN}│${ANSI_RESET}${leftPaneTitle}${ANSI_CYAN}│${ANSI_RESET}${rightPaneTitle}${ANSI_CYAN}│${ANSI_RESET}`,
    );

    const { rendered: leftRows } = renderStreamLines(
      state.lines,
      leftInner,
      paneHeight,
      state.scrollOffset,
    );
    const sidebarRows = buildSidebarLines(state, rightInner);

    for (let r = 0; r < paneHeight; r += 1) {
      const l = leftRows[r] ?? " ".repeat(leftInner);
      const s = sidebarRows[r] ?? " ".repeat(rightInner);
      out.push(`${ANSI_CYAN}│${ANSI_RESET}${l}${ANSI_CYAN}│${ANSI_RESET}${s}${ANSI_CYAN}│${ANSI_RESET}`);
    }

    out.push(
      `${ANSI_CYAN}├${"─".repeat(leftInner)}┴${"─".repeat(rightInner)}┤${ANSI_RESET}`,
    );
  } else {
    // Narrow Single-Column Compact Layout
    const t = state.telemetry;
    const alertPart =
      t.egressBlocked > 0 || t.blockedCommands > 0
        ? `${ANSI_BOLD}${ANSI_BG_RED}${ANSI_WHITE} BLOCKED NET:${t.egressBlocked} CMD:${t.blockedCommands} ${ANSI_RESET}`
        : `${ANSI_BRIGHT_GREEN}NET:${t.egressAllowed} BLK:0${ANSI_RESET}`;
    const compactStats = padAnsi(
      ` P:${t.coveredPillars}/6 · Files:${t.workspaceFiles} · Commits:${t.gitCommits} · Words:${t.proseWords} · ${alertPart}`,
      innerCols,
    );

    const paneHeight = Math.max(3, rows - 9); // 3 header + 1 sep + 1 compactStats + 1 sep + 1 footer-sep + 1 footer + 1 bottom border
    const { rendered: streamRows } = renderStreamLines(
      state.lines,
      innerCols,
      paneHeight,
      state.scrollOffset,
    );

    out.push(`${ANSI_CYAN}├${"─".repeat(innerCols)}┤${ANSI_RESET}`);
    out.push(`${ANSI_CYAN}│${ANSI_RESET}${compactStats}${ANSI_CYAN}│${ANSI_RESET}`);
    out.push(`${ANSI_CYAN}├${"─".repeat(innerCols)}┤${ANSI_RESET}`);
    for (let r = 0; r < paneHeight; r += 1) {
      out.push(`${ANSI_CYAN}│${ANSI_RESET}${streamRows[r] ?? " ".repeat(innerCols)}${ANSI_CYAN}│${ANSI_RESET}`);
    }
    out.push(`${ANSI_CYAN}├${"─".repeat(innerCols)}┤${ANSI_RESET}`);
  }

  // Footer Keybindings Bar
  const footerText = padAnsi(
    ` ${ANSI_GRAY}Keys:${ANSI_RESET} ${ANSI_WHITE}↑/↓ j/k${ANSI_RESET} scroll  ` +
      `${ANSI_WHITE}p${ANSI_RESET} ${state.autoScroll ? "pause" : "resume"}  ` +
      `${ANSI_WHITE}r${ANSI_RESET} refresh  ` +
      `${ANSI_WHITE}q${ANSI_RESET} detach/exit`,
    innerCols,
  );
  out.push(`${ANSI_CYAN}│${ANSI_RESET}${footerText}${ANSI_CYAN}│${ANSI_RESET}`);
  out.push(`${ANSI_CYAN}╰${"─".repeat(innerCols)}╯${ANSI_RESET}`);

  return out.join("\n");
}

/* --------------------------------------------------------------------------
   Live TUI Controller (Interactive TTY + Clean Non-TTY Fallback)
   -------------------------------------------------------------------------- */

export interface InternalTuiStreamConfig {
  stdout?: NodeJS.WriteStream;
  stdin?: NodeJS.ReadStream;
  forceTty?: boolean;
}

export function createLiveTui(
  options: LiveTuiOptions,
  streamConfig: InternalTuiStreamConfig = {},
): TuiController {
  const stdout = streamConfig.stdout ?? process.stdout;
  const stdin = streamConfig.stdin ?? process.stdin;
  const isTty = streamConfig.forceTty ?? Boolean(stdout.isTTY);
  const pollMs = Math.max(400, options.pollIntervalMs ?? 1500);

  let started = false;
  let stopped = false;
  let partialBuffer = "";
  let pollTimer: NodeJS.Timeout | null = null;
  let clockTimer: NodeJS.Timeout | null = null;
  let rawModeEnabled = false;

  let liveEgressAllowed = 0;
  let liveEgressBlocked = 0;
  const liveBlockedHosts = new Set<string>();
  let liveBlockedCmds = 0;
  const liveBlockedCmdNames = new Set<string>();

  const state: TuiFrameState = {
    runId: options.runId,
    model: options.model,
    endpoint: options.endpoint,
    tier: options.tier,
    researchMode: options.researchMode,
    backend: options.backend,
    containerEnforced: options.containerEnforced,
    phase: "PREPARING",
    phaseDetail: "",
    startedAtMs: Date.now(),
    nowMs: Date.now(),
    lines: [],
    scrollOffset: 0,
    autoScroll: true,
    telemetry: createEmptyTelemetry(),
  };

  function pushLine(text: string, stream: TuiLogLine["stream"]): void {
    state.lines.push({ text, stream });
    if (state.lines.length > MAX_LOG_LINES) {
      state.lines.splice(0, state.lines.length - MAX_LOG_LINES);
    }
    if (!state.autoScroll) {
      state.scrollOffset = Math.min(state.scrollOffset + 1, MAX_LOG_LINES);
    } else {
      state.scrollOffset = 0;
    }
  }

  function refreshTelemetry(): void {
    state.telemetry = pollWorkspaceTelemetry(options.workspaceDir, options.auditDir, {
      egressAllowed: liveEgressAllowed,
      egressBlocked: liveEgressBlocked,
      egressBlockedHosts: Array.from(liveBlockedHosts),
      blockedCommands: liveBlockedCmds,
      blockedCommandNames: Array.from(liveBlockedCmdNames),
    });
  }

  function render(): void {
    if (!started || stopped || !isTty) return;
    state.nowMs = Date.now();
    const cols = stdout.columns || 120;
    const rows = stdout.rows || 32;
    const frame = renderTuiFrame(state, cols, rows);
    stdout.write(`\x1b[H\x1b[2J${frame}`);
  }

  const onResize = (): void => {
    render();
  };

  const onKeypress = (buf: Buffer): void => {
    const key = buf.toString("utf8");
    // Ctrl+C or q
    if (key === "\x03" || key === "q" || key === "Q") {
      stop();
      if (options.onQuit) {
        options.onQuit();
      }
      return;
    }
    if (key === "p" || key === "P") {
      state.autoScroll = !state.autoScroll;
      if (state.autoScroll) state.scrollOffset = 0;
      render();
      return;
    }
    if (key === "r" || key === "R") {
      refreshTelemetry();
      render();
      return;
    }
    // Up arrow or k
    if (key === "\x1b[A" || key === "k") {
      state.autoScroll = false;
      state.scrollOffset += 1;
      render();
      return;
    }
    // Down arrow or j
    if (key === "\x1b[B" || key === "j") {
      state.scrollOffset = Math.max(0, state.scrollOffset - 1);
      if (state.scrollOffset === 0) state.autoScroll = true;
      render();
      return;
    }
    // PageUp / PageDown
    if (key === "\x1b[5~") {
      state.autoScroll = false;
      state.scrollOffset += 10;
      render();
      return;
    }
    if (key === "\x1b[6~") {
      state.scrollOffset = Math.max(0, state.scrollOffset - 10);
      if (state.scrollOffset === 0) state.autoScroll = true;
      render();
      return;
    }
  };

  const onProcessExit = (): void => {
    if (isTty && started && !stopped) {
      try {
        stdout.write("\x1b[?25h\x1b[?1049l");
      } catch {
        // Ignore broken pipe during exit
      }
    }
  };

  function start(): void {
    if (started || stopped) return;
    started = true;
    state.startedAtMs = Date.now();
    refreshTelemetry();

    if (!isTty) {
      const modeTag = options.containerEnforced
        ? `CONTAINER:${options.backend.toUpperCase()}`
        : "LOCAL-SANDBOX";
      stdout.write(
        `[litrpg-bench] Starting run=${options.runId} model=${options.model} ` +
          `tier=${options.tier} research=${options.researchMode} isolation=${modeTag}\n`,
      );
      return;
    }

    stdout.write("\x1b[?1049h\x1b[?25l");
    process.once("exit", onProcessExit);
    stdout.on("resize", onResize);

    if (stdin.isTTY && typeof stdin.setRawMode === "function") {
      try {
        stdin.setRawMode(true);
        rawModeEnabled = true;
        stdin.resume();
        stdin.on("data", onKeypress);
      } catch {
        rawModeEnabled = false;
      }
    }

    pollTimer = setInterval(() => {
      refreshTelemetry();
      render();
    }, pollMs);
    pollTimer.unref?.();

    clockTimer = setInterval(() => {
      render();
    }, 1000);
    clockTimer.unref?.();

    render();
  }

  function appendOutput(
    chunk: string,
    stream: "stdout" | "stderr" | "system" = "stdout",
  ): void {
    if (!chunk) return;
    if (!isTty) {
      const prefix = stream === "system" ? "[litrpg-bench] " : "";
      const outChunk = chunk.endsWith("\n") ? chunk : `${chunk}\n`;
      stdout.write(`${prefix}${outChunk}`);
      return;
    }

    const combined = partialBuffer + chunk.replace(/\r\n?/g, "\n");
    const split = combined.split("\n");
    partialBuffer = split.pop() ?? "";
    for (const line of split) {
      pushLine(line, stream);
    }
    if (partialBuffer.length > 0 && stream === "system") {
      pushLine(partialBuffer, stream);
      partialBuffer = "";
    }
    render();
  }

  function recordEgress(event: EgressAuditEvent): void {
    if (event.decision === "allow") {
      liveEgressAllowed += 1;
    } else {
      liveEgressBlocked += 1;
      if (event.host) liveBlockedHosts.add(event.host);
      const alert = `[BLOCKED EGRESS] ${event.method} ${event.host}:${event.port} (${event.reason})`;
      if (!isTty) {
        stdout.write(`[litrpg-bench][ALERT] ${alert}\n`);
      } else {
        pushLine(alert, "stderr");
      }
    }
    state.telemetry.egressAllowed = Math.max(state.telemetry.egressAllowed, liveEgressAllowed);
    state.telemetry.egressBlocked = Math.max(state.telemetry.egressBlocked, liveEgressBlocked);
    state.telemetry.egressBlockedHosts = Array.from(
      new Set([...state.telemetry.egressBlockedHosts, ...liveBlockedHosts]),
    ).sort();
    render();
  }

  function recordBlockedCommand(event: BlockedCommandEvent): void {
    liveBlockedCmds += 1;
    if (event.command) liveBlockedCmdNames.add(event.command);
    const alert = `[BLOCKED CMD] ${event.command} ${event.args.join(" ")} (${event.reason})`.trim();
    if (!isTty) {
      stdout.write(`[litrpg-bench][ALERT] ${alert}\n`);
    } else {
      pushLine(alert, "stderr");
    }
    state.telemetry.blockedCommands = Math.max(state.telemetry.blockedCommands, liveBlockedCmds);
    state.telemetry.blockedCommandNames = Array.from(
      new Set([...state.telemetry.blockedCommandNames, ...liveBlockedCmdNames]),
    ).sort();
    render();
  }

  function setPhase(phase: RunPhase, detail = ""): void {
    state.phase = phase;
    state.phaseDetail = detail;
    if (!isTty) {
      const suffix = detail ? ` — ${detail}` : "";
      stdout.write(`[litrpg-bench][${phase}]${suffix}\n`);
      return;
    }
    if (detail) {
      pushLine(`[${phase}] ${detail}`, phase === "FAILED" ? "stderr" : "system");
    }
    refreshTelemetry();
    render();
  }

  function stop(): void {
    if (stopped) return;
    stopped = true;

    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }

    if (isTty && started) {
      stdout.off("resize", onResize);
      process.off("exit", onProcessExit);
      if (rawModeEnabled) {
        stdin.off("data", onKeypress);
        try {
          stdin.setRawMode(false);
        } catch {
          // Ignore if stdin already closed
        }
        stdin.pause();
        rawModeEnabled = false;
      }
      try {
        stdout.write("\x1b[?25h\x1b[?1049l");
      } catch {
        // Ignore broken pipe
      }
    }
  }

  return {
    start,
    appendOutput,
    recordEgress,
    recordBlockedCommand,
    setPhase,
    stop,
  };
}

/* --------------------------------------------------------------------------
   Standalone Watcher (`litrpg-bench watch <run-dir>`)
   -------------------------------------------------------------------------- */

export interface WatchRunSnapshot {
  runDir: string;
  workspaceDir: string;
  auditDir: string;
  transcriptPath: string;
  activeSession: SandboxSessionState | null;
  state: TuiFrameState;
}

export function loadWatchSnapshot(
  runDir: string,
  options: WatchOptions = {},
): WatchRunSnapshot {
  const absRunDir = path.resolve(runDir);
  if (!isDir(absRunDir)) {
    throw new Error(`Run directory does not exist: ${runDir}`);
  }

  const runAuditDir = path.join(absRunDir, "audit");
  let auditDir = runAuditDir;

  let runConfig: Partial<RunConfig> = {};
  const cfgPath = path.join(absRunDir, "run-config.json");
  if (isFile(cfgPath)) {
    try {
      runConfig = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Partial<RunConfig>;
    } catch {
      runConfig = {};
    }
  }

  let sandboxSession: SandboxSessionState | null = null;
  const sessionPath = path.join(runAuditDir, "sandbox-session.json");
  if (isFile(sessionPath)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(sessionPath, "utf8"),
      ) as Partial<SandboxSessionState>;
      if (parsed && typeof parsed.sandbox_repo === "string") {
        sandboxSession = parsed as SandboxSessionState;
      }
    } catch {
      sandboxSession = null;
    }
  }

  let isolationReport: Partial<IsolationReport> | null = null;
  const isoPath = path.join(runAuditDir, "isolation-report.json");
  if (isFile(isoPath)) {
    try {
      isolationReport = JSON.parse(
        fs.readFileSync(isoPath, "utf8"),
      ) as Partial<IsolationReport>;
    } catch {
      isolationReport = null;
    }
  }

  // Choose active workspace:
  // explicit --sandbox-dir > active sandbox-session.json > live isolationReport.sandbox_repo > runDir/workspace
  let workspaceDir = path.join(absRunDir, "workspace");
  let activeSession: SandboxSessionState | null = null;

  if (options.sandboxDir) {
    const candidate = path.resolve(options.sandboxDir);
    const repoSub = path.join(candidate, "repo");
    workspaceDir = isDir(repoSub) ? repoSub : candidate;
  } else if (
    sandboxSession &&
    sandboxSession.status === "active" &&
    isDir(sandboxSession.sandbox_repo)
  ) {
    activeSession = sandboxSession;
    workspaceDir = sandboxSession.sandbox_repo;
    if (sandboxSession.sandbox_audit_dir && isDir(sandboxSession.sandbox_audit_dir)) {
      auditDir = sandboxSession.sandbox_audit_dir;
    }
  } else if (isolationReport?.sandbox_repo && isDir(isolationReport.sandbox_repo)) {
    workspaceDir = isolationReport.sandbox_repo;
  }

  const transcriptPath = path.join(auditDir, "fx-transcript.log");
  const runId =
    runConfig.run_id ??
    sandboxSession?.run_id ??
    isolationReport?.run_id ??
    path.basename(absRunDir);

  const lines: TuiLogLine[] = [];
  if (isFile(transcriptPath)) {
    try {
      const raw = fs.readFileSync(transcriptPath, "utf8");
      const allLines = raw.replace(/\r\n?/g, "\n").split("\n");
      const hasNonEmpty = allLines.some((ln) => ln.trim().length > 0);
      if (hasNonEmpty) {
        const tail = allLines.slice(-MAX_LOG_LINES);
        for (const ln of tail) {
          if (ln.length > 0 || tail.length > 1) {
            lines.push({ text: ln, stream: "stdout" });
          }
        }
      }
    } catch {
      // Ignore transient transcript read errors
    }
  }

  if (lines.length === 0) {
    if (activeSession) {
      lines.push({
        text: `Auto-discovered active interactive sandbox (${activeSession.agent_preset}): ${workspaceDir}`,
        stream: "system",
      });
      lines.push({
        text: "Monitoring live workspace files, 6-pillar progress, git commits & anti-cheat logs.",
        stream: "system",
      });
      lines.push({
        text: `When finished, run: node src/cli.ts sandbox-export ${runId}`,
        stream: "system",
      });
    } else if (sandboxSession && sandboxSession.status === "exported") {
      lines.push({
        text: `Interactive sandbox (${sandboxSession.agent_preset}) exported and audited.`,
        stream: "system",
      });
      lines.push({
        text: `Inspect results: node src/cli.ts inspect ${absRunDir}`,
        stream: "system",
      });
    } else {
      lines.push({
        text: `Watching ${absRunDir} — waiting for audit/fx-transcript.log…`,
        stream: "system",
      });
    }
  }

  const telemetry = pollWorkspaceTelemetry(workspaceDir, auditDir);
  const createdMs =
    (isolationReport?.created_at && Date.parse(isolationReport.created_at)) ||
    (sandboxSession?.created_at && Date.parse(sandboxSession.created_at)) ||
    (runConfig.created_at && Date.parse(runConfig.created_at)) ||
    Date.now();

  let phase: RunPhase = "RUNNING";
  let phaseDetail = "watching live run";
  if (isolationReport?.completed_at) {
    phase = isolationReport.integrity_passed === false ? "FAILED" : "COMPLETED";
    phaseDetail = isolationReport.dry_run
      ? "dry-run audit complete"
      : isolationReport.integrity_passed === false
      ? "integrity check flagged"
      : "run completed";
  } else if (activeSession) {
    phase = "RUNNING";
    phaseDetail = `interactive sandbox (${activeSession.agent_preset})`;
  } else if (!isFile(transcriptPath)) {
    phase = "PREPARING";
    phaseDetail = "awaiting transcript";
  }

  const backend: IsolationBackend =
    isolationReport?.backend ??
    (activeSession?.isolation_mode === "container" ? "podman" : "local");
  const containerEnforced =
    isolationReport !== null
      ? Boolean(isolationReport.container_enforced)
      : activeSession?.isolation_mode === "container";

  const endpoint =
    isolationReport?.endpoint_base_url ??
    (activeSession
      ? `interactive:${activeSession.agent_preset}`
      : runConfig.endpoint ?? "manual");

  const state: TuiFrameState = {
    runId,
    model: runConfig.model ?? sandboxSession?.model ?? "unknown",
    endpoint,
    tier: runConfig.tier ?? sandboxSession?.tier ?? "standard",
    researchMode:
      isolationReport?.research_mode ??
      sandboxSession?.research_mode ??
      runConfig.research_mode ??
      "offline",
    backend,
    containerEnforced,
    phase,
    phaseDetail,
    startedAtMs: Number.isNaN(createdMs) ? Date.now() : createdMs,
    nowMs: Date.now(),
    lines,
    scrollOffset: 0,
    autoScroll: true,
    telemetry,
  };

  return {
    runDir: absRunDir,
    workspaceDir,
    auditDir,
    transcriptPath,
    activeSession,
    state,
  };
}

/**
 * Watch any running or completed `litrpg-bench` run in a live TUI (or print one frame with `once: true`).
 */
export async function watchRun(
  runDir: string,
  options: WatchOptions = {},
): Promise<void> {
  const snapshot = loadWatchSnapshot(runDir, options);
  const cols = process.stdout.columns || 120;
  const rows = process.stdout.rows || 32;

  if (options.once || !process.stdout.isTTY) {
    process.stdout.write(`${renderTuiFrame(snapshot.state, cols, rows)}\n`);
    return;
  }

  let transcriptOffset = 0;
  if (isFile(snapshot.transcriptPath)) {
    try {
      transcriptOffset = fs.statSync(snapshot.transcriptPath).size;
    } catch {
      transcriptOffset = 0;
    }
  }

  const pollMs = Math.max(400, options.pollIntervalMs ?? 1500);

  await new Promise<void>((resolve) => {
    let closed = false;
    let tailTimer: NodeJS.Timeout | null = null;

    const cleanup = (): void => {
      if (closed) return;
      closed = true;
      if (tailTimer) {
        clearInterval(tailTimer);
        tailTimer = null;
      }
      tui.stop();
      process.off("SIGINT", cleanup);
      process.off("SIGTERM", cleanup);
      resolve();
    };

    const tui = createLiveTui({
      runId: snapshot.state.runId,
      model: snapshot.state.model,
      endpoint: snapshot.state.endpoint,
      tier: snapshot.state.tier,
      researchMode: snapshot.state.researchMode,
      backend: snapshot.state.backend,
      containerEnforced: snapshot.state.containerEnforced,
      workspaceDir: snapshot.workspaceDir,
      auditDir: snapshot.auditDir,
      transcriptPath: snapshot.transcriptPath,
      pollIntervalMs: pollMs,
      onQuit: cleanup,
    });

    process.once("SIGINT", cleanup);
    process.once("SIGTERM", cleanup);

    tui.start();
    tui.setPhase(snapshot.state.phase, snapshot.state.phaseDetail);
    for (const ln of snapshot.state.lines) {
      tui.appendOutput(`${ln.text}\n`, ln.stream);
    }

    tailTimer = setInterval(() => {
      if (closed) return;
      // Tail newly appended transcript bytes
      if (isFile(snapshot.transcriptPath)) {
        try {
          const stat = fs.statSync(snapshot.transcriptPath);
          if (stat.size > transcriptOffset) {
            const fd = fs.openSync(snapshot.transcriptPath, "r");
            try {
              const delta = stat.size - transcriptOffset;
              const buf = Buffer.alloc(delta);
              fs.readSync(fd, buf, 0, delta, transcriptOffset);
              transcriptOffset = stat.size;
              tui.appendOutput(buf.toString("utf8"), "stdout");
            } finally {
              fs.closeSync(fd);
            }
          }
        } catch {
          // Ignore transient read error
        }
      }

      // Check if isolation-report.json completed while watching (in runDir/audit or sandbox_audit_dir)
      const isoCandidates = [
        path.join(snapshot.runDir, "audit", "isolation-report.json"),
        path.join(snapshot.auditDir, "isolation-report.json"),
      ];
      for (const isoPath of isoCandidates) {
        if (!isFile(isoPath)) continue;
        try {
          const iso = JSON.parse(fs.readFileSync(isoPath, "utf8")) as Partial<IsolationReport>;
          if (iso.completed_at) {
            tui.setPhase(
              iso.integrity_passed === false ? "FAILED" : "COMPLETED",
              iso.dry_run ? "dry-run complete" : "audit finalized",
            );
            break;
          }
        } catch {
          // Ignore partial write
        }
      }
    }, pollMs);
    tailTimer.unref?.();
  });
}
