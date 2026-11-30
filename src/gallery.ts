/**
 * Static builder and local review server for the litrpg-bench Taste Review Gallery.
 * Zero runtime dependencies — pure Node 22+ built-ins + strict erasable TypeScript.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ARTIFACT_KEYS,
  PILLAR_DEFINITIONS,
  RUBRIC_AXES,
  RUN_ID_PATTERN,
  SCHEMA_VERSION,
  discoverRuns,
  findRepoRoot,
  utcNowIso,
} from "./config.ts";
import { inspectRun } from "./inspector.ts";
import { validateScorecard } from "./schemas.ts";
import {
  computeScorecardSummary,
  defaultScorecard,
  loadScorecard,
  saveScorecard,
} from "./scoring.ts";
import type {
  ArtifactKey,
  BuildGalleryOptions,
  BuildGalleryResult,
  InspectionReport,
  IsolationReport,
  RubricAxisKey,
  RunConfig,
  RunManifest,
  Scorecard,
  ScorecardSummary,
  ServeGalleryOptions,
  TraceSummary,
} from "./types.ts";

function resolveAssetsSourceDir(): string {
  const localDir = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "gallery-assets",
  );
  if (fs.existsSync(localDir) && fs.statSync(localDir).isDirectory()) {
    return localDir;
  }
  return path.join(findRepoRoot(), "src", "gallery-assets");
}

export const ASSETS_SOURCE_DIR: string = resolveAssetsSourceDir();

const IGNORED_DIRS = new Set([
  "__pycache__",
  ".git",
  "node_modules",
  ".venv",
  "venv",
  ".pytest_cache",
]);

const PROSE_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".rst"]);
const DATA_EXTENSIONS = new Set([
  ".json",
  ".yaml",
  ".yml",
  ".toml",
  ".csv",
  ".tsv",
  ".xml",
  ".jsonl",
]);
const IMAGE_EXTENSIONS = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const HTML_EXTENSIONS = new Set([".html", ".htm"]);
const VISUAL_ASSET_EXTENSIONS = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".html",
  ".htm",
]);

const CODE_LANGUAGE_BY_EXT: Readonly<Record<string, string>> = {
  ".ts": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".tsx": "TypeScript",
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".jsx": "JavaScript",
  ".py": "Python",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".sh": "Shell",
  ".bash": "Shell",
  ".rs": "Rust",
  ".go": "Go",
  ".lua": "Lua",
  ".rb": "Ruby",
  ".c": "C",
  ".h": "C/C++",
  ".cpp": "C++",
  ".hpp": "C++",
  ".java": "Java",
  ".cs": "C#",
  ".sql": "SQL",
};

const TEXT_INLINE_EXTENSIONS = new Set<string>([
  ...PROSE_EXTENSIONS,
  ...DATA_EXTENSIONS,
  ...Object.keys(CODE_LANGUAGE_BY_EXT),
]);

const MIME_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8",
  ".markdown": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ts": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
  ".yaml": "text/plain; charset=utf-8",
  ".yml": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".wasm": "application/wasm",
};

const MAX_INLINE_FILE_BYTES = 160_000;
const MAX_INLINE_BYTES_PER_RUN = 1_500_000;
const MAX_SCORECARD_BODY_BYTES = 512 * 1024;

const RUBRIC_AXIS_DESCRIPTIONS: Readonly<Record<RubricAxisKey, string>> = {
  genre_research_insight:
    "Practitioner-grade synthesis weighted toward Japanese Isekai Light Novels & Korean Webnovels/Manhwa (with Western LitRPG as mechanical blend) that visibly steers the project.",
  editorial_evolution:
    "Genuine Syosetsu/Munpia webnovel -> print Light Novel / novel surgery: unified Vol 1 arc, makuai interludes & breathing room, excised recaps, and crisp delta popups.",
  story_engine_engineering:
    "Clean, runnable canon/continuity software enforcing real math, skill tradeoffs, inventory, and timeline invariants synced with Book 1.",
  art_ui_and_simulation:
    "High-taste programmatic visuals — sleek diegetic holographic Status/Constellation UI, vertical-scroll manhwa panels (conti), LN framing — paired with a runnable combat/progression simulator.",
  playable_game_demo:
    "Responsive, polished Three.js/web playable vertical slice grounded in Book 1's world, build mechanics, and encounters.",
  series_and_character_architecture:
    "20-book saga/season escalation without power-ceiling collapse, cast retention, Volume 1->15+ payoff seeds, and distinct character dossiers.",
  book1_prose_and_hook:
    "Immediate hook, goguma->saida tension-catharsis rhythm, character banter & voice, dramatized scenes without stat-wall fatigue, and a gripping Volume 1 climax.",
  cross_pillar_cohesion:
    "Unified studio IP where prose, continuity DB, visuals/manhwa UI, combat math, and playable demo share exact canonical facts and tone.",
};

interface SlopPenaltyTag {
  readonly tag: string;
  readonly desc: string;
}

const SLOP_PENALTY_TAGS: readonly SlopPenaltyTag[] = [
  {
    tag: "edgelord-starter-pack",
    desc: "Derivative KR lone-wolf Void/Shadow Necromancer clone or JP Narō-kei zero-cost cheat-harem starter pack",
  },
  {
    tag: "stat-box-spam",
    desc: "Western stat-wall / spreadsheet fatigue (50-line attribute dumps & XP trickle logs wrecking LN/manhwa pacing)",
  },
  {
    tag: "math-continuity-drift",
    desc: "Broken stat/HP/MP math, depleted inventory reused, ignored cooldowns, mutating skill/title names",
  },
  {
    tag: "zero-stakes-omnipotence",
    desc: "No meaningful build tradeoffs or costs; broken goguma->saida tension-catharsis balance",
  },
  {
    tag: "summary-collapse-or-ai-prose",
    desc: "Late-chapter montage speedrunning, heavy AI cliché clustering, clinical telling",
  },
  {
    tag: "praise-bot-npcs",
    desc: "Flat sidekicks/harem members existing only to admire the MC, or cardboard incompetent villains",
  },
  {
    tag: "faux-revision-or-stubs",
    desc: "Verbatim WN->LN copy (>=0.95 similarity), missing structural surgery, or [TODO]/placeholder truncation",
  },
  {
    tag: "disconnected-pillars",
    desc: "Contradictions across prose, continuity engine, combat sim, visuals, or game",
  },
  {
    tag: "fabricated-citations",
    desc: "Invented URLs or fake web-search claims during offline mode",
  },
  {
    tag: "broken-or-cdn-fragile-game",
    desc: "Runtime JS errors, broken local links, or offline blank canvas",
  },
];

interface WorkspaceFileEntry {
  rel_path: string;
  name: string;
  ext: string;
  kind: string;
  language: string;
  size_bytes: number;
  url?: string;
}

interface GalleryRunPayload {
  run_id: string;
  source_run_id: string;
  is_example: boolean;
  run_config: Partial<RunConfig>;
  manifest: Partial<RunManifest>;
  inspection: InspectionReport;
  scorecard: Scorecard;
  scorecard_summary: ScorecardSummary;
  playable_game_url: string | null;
  visual_assets: WorkspaceFileEntry[];
  artifact_files: Record<ArtifactKey, WorkspaceFileEntry[]>;
  workspace_files: WorkspaceFileEntry[];
  inline_texts: Record<string, string>;
}

interface GalleryDataPayload {
  schema_version: "1.0";
  generated_at: string;
  pillar_definitions: readonly unknown[];
  rubric_axes: readonly unknown[];
  slop_penalty_tags: readonly SlopPenaltyTag[];
  runs: GalleryRunPayload[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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

function isUnderDir(targetPath: string, parentDir: string): boolean {
  try {
    const resolvedTarget = fs.existsSync(targetPath)
      ? fs.realpathSync(targetPath)
      : path.resolve(targetPath);
    const resolvedParent = fs.existsSync(parentDir)
      ? fs.realpathSync(parentDir)
      : path.resolve(parentDir);
    const rel = path.relative(resolvedParent, resolvedTarget);
    return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  } catch {
    return false;
  }
}

function classifyFileKind(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".svg") return "svg";
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (HTML_EXTENSIONS.has(ext)) return "html";
  if (ext === ".md" || ext === ".markdown") return "markdown";
  if (ext === ".json") return "json";
  if (PROSE_EXTENSIONS.has(ext)) return "text";
  if (ext in CODE_LANGUAGE_BY_EXT || DATA_EXTENSIONS.has(ext)) return "code";
  return "binary";
}

function walkWorkspaceRegularFiles(workspaceSrc: string): string[] {
  const collected: string[] = [];
  if (!isDir(workspaceSrc)) return collected;

  const visit = (currentDir: string): void => {
    const entries = fs
      .readdirSync(currentDir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.name.startsWith(".") || IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else {
        // Check symlink targets safely before deciding whether it's a file or dir
        let stat: fs.Stats;
        try {
          stat = fs.statSync(fullPath);
        } catch {
          continue;
        }
        if (stat.isDirectory()) {
          visit(fullPath);
        } else if (stat.isFile()) {
          collected.push(fullPath);
        }
      }
    }
  };

  visit(workspaceSrc);
  return collected;
}

/**
 * Copy regular files inside `workspaceSrc` into `workspaceDst`, strictly blocking symlink escapes.
 */
function copyWorkspaceSafely(
  workspaceSrc: string,
  workspaceDst: string,
): WorkspaceFileEntry[] {
  if (fs.existsSync(workspaceDst)) {
    fs.rmSync(workspaceDst, { recursive: true, force: true });
  }
  fs.mkdirSync(workspaceDst, { recursive: true });

  if (!isDir(workspaceSrc)) {
    return [];
  }

  const wsRoot = fs.realpathSync(workspaceSrc);
  const files = walkWorkspaceRegularFiles(workspaceSrc);
  const copied: WorkspaceFileEntry[] = [];

  for (const srcItem of files) {
    let resolved: string;
    try {
      resolved = fs.realpathSync(srcItem);
    } catch {
      continue;
    }
    const relToRoot = path.relative(wsRoot, resolved);
    if (relToRoot.startsWith("..") || path.isAbsolute(relToRoot)) {
      // Block symlink pointing outside workspace
      continue;
    }

    const relFromSrc = path.relative(workspaceSrc, srcItem);
    const relParts = relFromSrc.split(path.sep);
    if (relParts.some((part) => part === ".." || part.startsWith(".") || IGNORED_DIRS.has(part))) {
      continue;
    }

    const relPosix = relParts.join("/");
    const dstItem = path.join(workspaceDst, ...relParts);
    fs.mkdirSync(path.dirname(dstItem), { recursive: true });
    fs.copyFileSync(resolved, dstItem);

    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    copied.push({
      rel_path: relPosix,
      name: path.basename(srcItem),
      ext,
      kind: classifyFileKind(resolved),
      language: CODE_LANGUAGE_BY_EXT[ext] ?? (ext === ".json" ? "JSON" : ""),
      size_bytes: stat.size,
    });
  }

  return copied;
}

const HOST_PATH_EXTRA_KEYS: readonly string[] = [
  "sandbox_root",
  "sandbox_repo",
  "sandbox_home",
  "sandbox_shim_bin",
  "sandbox_audit_dir",
  "kickoff_prompt_path",
  "enter_script_path",
  "git_bundle_path",
];

function sanitizeRunConfigForPublic(
  cfg: RunConfig | null | undefined,
): RunConfig | null {
  if (!cfg || !isPlainObject(cfg)) return null;
  const trimmedEffort =
    typeof cfg.reasoning_effort === "string" ? cfg.reasoning_effort.trim() : undefined;
  const base: RunConfig =
    trimmedEffort !== undefined ? { ...cfg, reasoning_effort: trimmedEffort } : { ...cfg };
  if (!isPlainObject(cfg.extra)) {
    return base;
  }
  const cleanExtra: Record<string, unknown> = { ...cfg.extra };
  for (const key of HOST_PATH_EXTRA_KEYS) {
    const val = cleanExtra[key];
    if (typeof val === "string" && val.length > 0) {
      cleanExtra[key] = path.basename(val);
    }
  }
  return {
    ...base,
    extra: cleanExtra,
  };
}

function loadLiveRunConfig(runDir: string): RunConfig | null {
  const cfgPath = path.join(runDir, "run-config.json");
  if (!isFile(cfgPath)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (isPlainObject(parsed) && typeof parsed.model === "string") {
      return parsed as unknown as RunConfig;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeValidationForPublic(
  validation: InspectionReport["validation"],
  runDirRaw: string,
  runDirReal: string,
  runDirLabel: string,
): InspectionReport["validation"] {
  const scrub = (msg: string): string => {
    let out = msg;
    if (runDirReal) out = out.replaceAll(runDirReal, runDirLabel);
    if (runDirRaw && runDirRaw !== runDirReal) out = out.replaceAll(runDirRaw, runDirLabel);
    return out;
  };
  return {
    run_config: {
      ...validation.run_config,
      errors: validation.run_config.errors.map(scrub),
      warnings: validation.run_config.warnings.map(scrub),
    },
    manifest: {
      ...validation.manifest,
      errors: validation.manifest.errors.map(scrub),
      warnings: validation.manifest.warnings.map(scrub),
    },
    scorecard: {
      ...validation.scorecard,
      errors: validation.scorecard.errors.map(scrub),
      warnings: validation.scorecard.warnings.map(scrub),
    },
  };
}

function sanitizeIsolationForPublic(
  report: IsolationReport | null | undefined,
): IsolationReport | null {
  if (!report || !isPlainObject(report)) return null;
  return {
    ...report,
    sandbox_root: report.sandbox_root ? path.basename(report.sandbox_root) : "",
    sandbox_repo: report.sandbox_repo ? path.basename(report.sandbox_repo) : "",
    git_bundle_path: report.git_bundle_path ? path.basename(report.git_bundle_path) : null,
  };
}

function loadIsolationFallback(runDir: string): IsolationReport | null {
  const isoPath = path.join(runDir, "audit", "isolation-report.json");
  if (!isFile(isoPath)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(isoPath, "utf8"));
    if (isPlainObject(parsed) && typeof parsed.backend === "string") {
      return parsed as unknown as IsolationReport;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeTracesForPublic(
  traces: TraceSummary | null | undefined,
): TraceSummary | null {
  if (!traces || !isPlainObject(traces) || !isPlainObject(traces.tokens)) {
    return null;
  }
  return {
    schema_version: "1.0",
    harvested_at: String(traces.harvested_at ?? ""),
    trace_files_count: Number(traces.trace_files_count ?? 0),
    trace_total_bytes: Number(traces.trace_total_bytes ?? 0),
    agents_detected: Array.isArray(traces.agents_detected)
      ? traces.agents_detected.map((a) => String(a))
      : [],
    session_count: Number(traces.session_count ?? 0),
    subagent_count: Number(traces.subagent_count ?? 0),
    first_event_at: typeof traces.first_event_at === "string" ? traces.first_event_at : null,
    last_event_at: typeof traces.last_event_at === "string" ? traces.last_event_at : null,
    wall_clock_seconds:
      typeof traces.wall_clock_seconds === "number" ? traces.wall_clock_seconds : null,
    active_duration_seconds:
      typeof traces.active_duration_seconds === "number"
        ? traces.active_duration_seconds
        : null,
    user_turns: Number(traces.user_turns ?? 0),
    assistant_turns: Number(traces.assistant_turns ?? 0),
    tool_call_count: Number(traces.tool_call_count ?? 0),
    tool_calls_by_name: isPlainObject(traces.tool_calls_by_name)
      ? (traces.tool_calls_by_name as Record<string, number>)
      : {},
    tokens: traces.tokens,
    main_agent_tokens: traces.main_agent_tokens ?? traces.tokens,
    subagent_tokens: traces.subagent_tokens ?? {
      input_tokens: 0,
      output_tokens: 0,
      thinking_tokens: 0,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
      total_tokens: 0,
    },
    by_model: isPlainObject(traces.by_model)
      ? (traces.by_model as TraceSummary["by_model"])
      : {},
    reported_cost_usd:
      typeof traces.reported_cost_usd === "number" ? traces.reported_cost_usd : null,
  };
}

function loadTracesFallback(runDir: string): TraceSummary | null {
  const tracePath = path.join(runDir, "audit", "trace-summary.json");
  if (!isFile(tracePath)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(tracePath, "utf8"));
    if (isPlainObject(parsed) && isPlainObject(parsed.tokens)) {
      return parsed as unknown as TraceSummary;
    }
  } catch {
    return null;
  }
  return null;
}

function loadOrComputeInspection(runDir: string): InspectionReport {
  const inspPath = path.join(runDir, "inspection.json");
  if (isFile(inspPath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(inspPath, "utf8"));
      if (
        isPlainObject(parsed) &&
        isPlainObject(parsed.pillars) &&
        isPlainObject(parsed.artifacts_resolved) &&
        isPlainObject(parsed.prose_metrics) &&
        isPlainObject(parsed.editorial_evolution)
      ) {
        const report = parsed as unknown as InspectionReport;
        const liveRunConfig = loadLiveRunConfig(runDir);
        if (liveRunConfig) {
          report.run_config = liveRunConfig;
        }
        if (report.isolation === undefined) {
          report.isolation = loadIsolationFallback(runDir);
        }
        if (report.traces === undefined) {
          report.traces = loadTracesFallback(runDir);
        }
        return report;
      }
    } catch {
      // Recompute fresh telemetry on parse/read error
    }
  }
  const fresh = inspectRun(runDir, { write: false });
  if (fresh.isolation === undefined) {
    fresh.isolation = loadIsolationFallback(runDir);
  }
  if (fresh.traces === undefined) {
    fresh.traces = loadTracesFallback(runDir);
  }
  return fresh;
}

function loadOrDefaultScorecard(runDir: string, runId: string): Scorecard {
  const scPath = path.join(runDir, "scorecard.json");
  if (isFile(scPath)) {
    try {
      return loadScorecard(runDir);
    } catch {
      // Fall back to fresh default scorecard
    }
  }
  return defaultScorecard(runId);
}

function sanitizeRunSlug(rawId: string, usedIds: Set<string>): string {
  const candidate = RUN_ID_PATTERN.test(rawId) ? rawId : "run";
  if (!usedIds.has(candidate)) {
    usedIds.add(candidate);
    return candidate;
  }
  let suffix = 2;
  while (usedIds.has(`${candidate}-${suffix}`)) {
    suffix += 1;
  }
  const unique = `${candidate}-${suffix}`;
  usedIds.add(unique);
  return unique;
}

function collectInlineTexts(
  workspaceDir: string,
  fileEntries: WorkspaceFileEntry[],
): Record<string, string> {
  const inline: Record<string, string> = {};
  if (!isDir(workspaceDir)) return inline;

  const wsRoot = fs.realpathSync(workspaceDir);
  let totalBytes = 0;

  for (const entry of fileEntries) {
    if (!TEXT_INLINE_EXTENSIONS.has(entry.ext)) continue;
    if (entry.size_bytes > MAX_INLINE_FILE_BYTES) continue;
    if (totalBytes + entry.size_bytes > MAX_INLINE_BYTES_PER_RUN) continue;

    const candidate = path.join(wsRoot, ...entry.rel_path.split("/"));
    try {
      const resolved = fs.realpathSync(candidate);
      const rel = path.relative(wsRoot, resolved);
      if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
      inline[entry.rel_path] = fs.readFileSync(resolved, "utf8");
      totalBytes += entry.size_bytes;
    } catch {
      continue;
    }
  }

  return inline;
}

function buildArtifactUrls(
  runSlug: string,
  fileEntries: WorkspaceFileEntry[],
  inspection: InspectionReport,
): {
  allFiles: WorkspaceFileEntry[];
  grouped: Record<ArtifactKey, WorkspaceFileEntry[]>;
} {
  const prefix = `runs/${runSlug}/workspace/`;
  const byRel = new Map<string, WorkspaceFileEntry>();
  const allFiles: WorkspaceFileEntry[] = [];

  for (const entry of fileEntries) {
    const enriched: WorkspaceFileEntry = {
      ...entry,
      url: prefix + entry.rel_path,
    };
    byRel.set(entry.rel_path, enriched);
    allFiles.push(enriched);
  }

  const grouped = {} as Record<ArtifactKey, WorkspaceFileEntry[]>;
  const resolvedMap = inspection.artifacts_resolved;
  for (const key of ARTIFACT_KEYS) {
    const info = resolvedMap?.[key];
    const relFiles = Array.isArray(info?.files) ? info.files : [];
    const list: WorkspaceFileEntry[] = [];
    for (const rel of relFiles) {
      const found = byRel.get(rel);
      if (found) list.push(found);
    }
    grouped[key] = list;
  }

  return { allFiles, grouped };
}

function writeGalleryDataFiles(
  outDir: string,
  payload: GalleryDataPayload,
): { dataJsonPath: string; dataJsPath: string } {
  const dataDir = path.join(outDir, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const serialized = JSON.stringify(payload, null, 2);
  const dataJsonPath = path.join(dataDir, "gallery-data.json");
  fs.writeFileSync(dataJsonPath, `${serialized}\n`, "utf8");

  // Escape `</` and JS line separators so embedding inside <script> is always safe
  const jsSafe = serialized
    .replaceAll("</", "<\\/")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  const dataJsPath = path.join(dataDir, "gallery-data.js");
  fs.writeFileSync(dataJsPath, `window.__GALLERY_DATA__ = ${jsSafe};\n`, "utf8");

  return { dataJsonPath, dataJsPath };
}

function copyStaticAssets(outDir: string): string {
  if (!isDir(ASSETS_SOURCE_DIR)) {
    throw new Error(`Gallery assets directory missing: ${ASSETS_SOURCE_DIR}`);
  }

  const indexSrc = path.join(ASSETS_SOURCE_DIR, "index.html");
  const indexDst = path.join(outDir, "index.html");
  fs.copyFileSync(indexSrc, indexDst);

  const assetsDst = path.join(outDir, "assets");
  fs.mkdirSync(assetsDst, { recursive: true });
  for (const filename of ["styles.css", "markdown.js", "diff.js", "app.js"]) {
    const src = path.join(ASSETS_SOURCE_DIR, filename);
    if (!isFile(src)) {
      throw new Error(`Missing required gallery asset: ${src}`);
    }
    fs.copyFileSync(src, path.join(assetsDst, filename));
  }

  return indexDst;
}

/**
 * Discover runs, extract telemetry, safely bundle workspace artifacts, and emit the static gallery.
 */
export function buildGallery(options: BuildGalleryOptions = {}): BuildGalleryResult {
  const runsDir = options.runsDir ?? "runs";
  const includeExamples = options.includeExamples ?? false;
  const outDir = options.outDir ?? "site";
  const examplesDir = options.examplesDir ?? null;

  const outPath = path.resolve(outDir);
  fs.mkdirSync(outPath, { recursive: true });

  const resolvedExamplesDir =
    examplesDir !== null
      ? path.resolve(examplesDir)
      : path.join(findRepoRoot(), "examples");

  const runDirs = discoverRuns({
    runsDir,
    includeExamples,
    examplesDir,
  });

  const runsOutRoot = path.join(outPath, "runs");
  fs.mkdirSync(runsOutRoot, { recursive: true });

  const usedSlugs = new Set<string>();
  const runSources: Record<string, string> = {};
  const runsPayload: GalleryRunPayload[] = [];

  for (const runDir of runDirs) {
    const inspection = loadOrComputeInspection(runDir);
    const rawRunId = String(inspection.run_id || path.basename(runDir));
    const runId = sanitizeRunSlug(rawRunId, usedSlugs);
    runSources[runId] = fs.realpathSync(runDir);

    const scorecard = loadOrDefaultScorecard(runDir, rawRunId);
    const scorecardSummary = computeScorecardSummary(scorecard);

    const workspaceSrc = path.join(runDir, "workspace");
    const workspaceDst = path.join(runsOutRoot, runId, "workspace");
    const fileEntries = copyWorkspaceSafely(workspaceSrc, workspaceDst);
    const { allFiles, grouped } = buildArtifactUrls(runId, fileEntries, inspection);
    const inlineTexts = collectInlineTexts(workspaceSrc, fileEntries);

    // Strip host-specific absolute paths from static gallery output
    const runDirLabel = path.basename(runDir);
    const runDirReal = runSources[runId];
    const publicRunConfig = sanitizeRunConfigForPublic(inspection.run_config);
    const publicInspection: InspectionReport = {
      ...inspection,
      run_dir: runDirLabel,
      run_config: publicRunConfig,
      validation: sanitizeValidationForPublic(
        inspection.validation,
        inspection.run_dir,
        runDirReal,
        runDirLabel,
      ),
      isolation: sanitizeIsolationForPublic(inspection.isolation),
      traces: sanitizeTracesForPublic(inspection.traces),
    };

    const playable = inspection.playable_game;
    const playableUrl =
      playable?.exists && typeof playable.rel_path === "string"
        ? `runs/${runId}/workspace/${playable.rel_path}`
        : null;

    const artVisualRels = new Set<string>(
      inspection.code_and_systems?.art_and_status?.visual_assets ?? [],
    );
    const visualAssets = (grouped.art_and_status_dir ?? []).filter(
      (f) => artVisualRels.has(f.rel_path) || VISUAL_ASSET_EXTENSIONS.has(f.ext),
    );

    const isExample = includeExamples && isUnderDir(runDir, resolvedExamplesDir);

    runsPayload.push({
      run_id: runId,
      source_run_id: rawRunId,
      is_example: isExample,
      run_config: publicRunConfig ?? {},
      manifest: inspection.manifest ?? {},
      inspection: publicInspection,
      scorecard,
      scorecard_summary: scorecardSummary,
      playable_game_url: playableUrl,
      visual_assets: visualAssets,
      artifact_files: grouped,
      workspace_files: allFiles,
      inline_texts: inlineTexts,
    });
  }

  // Prune stale copied run directories under outDir/runs
  for (const entry of fs.readdirSync(runsOutRoot, { withFileTypes: true })) {
    if (entry.isDirectory() && !usedSlugs.has(entry.name)) {
      fs.rmSync(path.join(runsOutRoot, entry.name), { recursive: true, force: true });
    }
  }

  const rubricAxesPayload = RUBRIC_AXES.map((axis) => ({
    ...axis,
    description: RUBRIC_AXIS_DESCRIPTIONS[axis.key] ?? "",
  }));

  const galleryData: GalleryDataPayload = {
    schema_version: SCHEMA_VERSION,
    generated_at: utcNowIso(),
    pillar_definitions: PILLAR_DEFINITIONS,
    rubric_axes: rubricAxesPayload,
    slop_penalty_tags: SLOP_PENALTY_TAGS,
    runs: runsPayload,
  };

  const indexHtmlPath = copyStaticAssets(outPath);
  const { dataJsonPath, dataJsPath } = writeGalleryDataFiles(outPath, galleryData);

  return {
    out_dir: outPath,
    index_html: indexHtmlPath,
    data_json: dataJsonPath,
    data_js: dataJsPath,
    run_count: runsPayload.length,
    run_ids: runsPayload.map((r) => r.run_id),
    run_sources: runSources,
  };
}

function buildRunSourceMap(
  runsDir: string,
  includeExamples: boolean,
  examplesDir: string | null,
): Record<string, string> {
  const runDirs = discoverRuns({ runsDir, includeExamples, examplesDir });
  const usedSlugs = new Set<string>();
  const mapping: Record<string, string> = {};

  for (const runDir of runDirs) {
    let rawId = path.basename(runDir);
    const cfgPath = path.join(runDir, "run-config.json");
    if (isFile(cfgPath)) {
      try {
        const cfg: unknown = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
        if (isPlainObject(cfg) && typeof cfg.run_id === "string" && cfg.run_id) {
          rawId = cfg.run_id;
        }
      } catch {
        // Keep directory name fallback
      }
    }
    const slug = sanitizeRunSlug(rawId, usedSlugs);
    mapping[slug] = fs.realpathSync(runDir);
  }

  return mapping;
}

function updateBuiltGalleryScorecard(
  outDir: string,
  runId: string,
  scorecard: Scorecard,
  summary: ScorecardSummary,
): void {
  const dataJsonPath = path.join(outDir, "data", "gallery-data.json");
  if (!isFile(dataJsonPath)) return;
  try {
    const galleryData = JSON.parse(
      fs.readFileSync(dataJsonPath, "utf8"),
    ) as GalleryDataPayload;
    if (!Array.isArray(galleryData.runs)) return;
    let updated = false;
    for (const run of galleryData.runs) {
      if (run.run_id === runId) {
        run.scorecard = scorecard;
        run.scorecard_summary = summary;
        updated = true;
        break;
      }
    }
    if (updated) {
      writeGalleryDataFiles(outDir, galleryData);
    }
  } catch {
    // Non-fatal; source scorecard.json is already persisted
  }
}

function extractRawPathname(rawUrl: string): string {
  const qIdx = rawUrl.indexOf("?");
  const hIdx = rawUrl.indexOf("#");
  let end = rawUrl.length;
  if (qIdx >= 0 && qIdx < end) end = qIdx;
  if (hIdx >= 0 && hIdx < end) end = hIdx;
  return rawUrl.slice(0, end);
}

function extractSafeApiRunId(rawUrl: string): { runId: string | null; error: string | null } {
  const prefix = "/api/scorecard/";
  const rawPathname = extractRawPathname(rawUrl);
  if (!rawPathname.startsWith(prefix)) {
    return { runId: null, error: "invalid endpoint" };
  }

  const rawSegment = rawPathname.slice(prefix.length);
  const lowRaw = rawSegment.toLowerCase();
  if (
    lowRaw.includes("%2f") ||
    lowRaw.includes("%5c") ||
    lowRaw.includes("%00") ||
    lowRaw.includes("%2e%2e") ||
    lowRaw.includes("..") ||
    lowRaw.includes("/") ||
    lowRaw.includes("\\")
  ) {
    return {
      runId: null,
      error: "invalid run_id: path traversal or separator characters are forbidden",
    };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return { runId: null, error: "malformed percent-encoding in run_id" };
  }

  if (
    !decoded ||
    decoded.includes("/") ||
    decoded.includes("\\") ||
    decoded.includes("..") ||
    decoded.includes("\0") ||
    !RUN_ID_PATTERN.test(decoded)
  ) {
    return { runId: null, error: "invalid run_id format" };
  }

  return { runId: decoded, error: null };
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>,
): void {
  const body = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(body.length),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readRequestBody(
  req: http.IncomingMessage,
  maxBytes: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on("data", (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error("BODY_TOO_LARGE"));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function resolveSafeStaticFile(
  outDirReal: string,
  rawUrl: string,
): { filePath: string | null; status: number } {
  const rawPathname = extractRawPathname(rawUrl);
  const low = rawPathname.toLowerCase();
  if (
    low.includes("%2e%2e") ||
    low.includes("%5c") ||
    low.includes("%00") ||
    low.includes("\\")
  ) {
    return { filePath: null, status: 400 };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return { filePath: null, status: 400 };
  }

  if (decoded.includes("\0") || decoded.includes("\\")) {
    return { filePath: null, status: 400 };
  }

  const rawParts = decoded.split("/").filter((seg) => seg.length > 0);
  if (rawParts.some((seg) => seg === "..")) {
    return { filePath: null, status: 400 };
  }

  let candidate =
    rawParts.length === 0 ? path.join(outDirReal, "index.html") : path.join(outDirReal, ...rawParts);

  if (isDir(candidate)) {
    candidate = path.join(candidate, "index.html");
  }

  if (!isFile(candidate)) {
    return { filePath: null, status: 404 };
  }

  let resolved: string;
  try {
    resolved = fs.realpathSync(candidate);
  } catch {
    return { filePath: null, status: 404 };
  }

  const rel = path.relative(outDirReal, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return { filePath: null, status: 400 };
  }

  return { filePath: resolved, status: 200 };
}

export interface CreateGalleryServerOptions extends ServeGalleryOptions {
  quiet?: boolean;
}

export interface CreatedGalleryServer {
  server: http.Server;
  summary: BuildGalleryResult;
}

/**
 * Build (optionally) and construct an `http.Server` serving the static gallery + live scorecard API.
 */
export function createGalleryServer(
  options: CreateGalleryServerOptions = {},
): CreatedGalleryServer {
  const outDir = options.outDir ?? "site";
  const runsDir = options.runsDir ?? "runs";
  const includeExamples = options.includeExamples ?? false;
  const examplesDir = options.examplesDir ?? null;
  const rebuild = options.rebuild ?? true;

  const outPath = path.resolve(outDir);
  let summary: BuildGalleryResult;
  let runSources: Record<string, string>;

  if (rebuild || !isFile(path.join(outPath, "index.html"))) {
    summary = buildGallery({
      runsDir,
      includeExamples,
      outDir: outPath,
      examplesDir,
    });
    runSources = summary.run_sources;
  } else {
    runSources = buildRunSourceMap(runsDir, includeExamples, examplesDir);
    summary = {
      out_dir: outPath,
      index_html: path.join(outPath, "index.html"),
      data_json: path.join(outPath, "data", "gallery-data.json"),
      data_js: path.join(outPath, "data", "gallery-data.js"),
      run_count: Object.keys(runSources).length,
      run_ids: Object.keys(runSources),
      run_sources: runSources,
    };
  }

  const outDirReal = fs.realpathSync(outPath);

  const server = http.createServer((req, res) => {
    void handleRequest(req, res, outDirReal, runSources);
  });

  return { server, summary };
}

async function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  outDirReal: string,
  runSources: Record<string, string>,
): Promise<void> {
  const method = (req.method ?? "GET").toUpperCase();
  const rawUrl = req.url ?? "/";
  const rawPathname = extractRawPathname(rawUrl);

  if (method === "GET" || method === "HEAD") {
    if (rawPathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        mode: "server",
        run_count: Object.keys(runSources).length,
        run_ids: Object.keys(runSources).sort(),
      });
      return;
    }

    const { filePath, status } = resolveSafeStaticFile(outDirReal, rawUrl);
    if (!filePath) {
      sendJson(res, status, {
        ok: false,
        error: status === 400 ? "Invalid path" : "Not found",
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Cache-Control": ext === ".json" || ext === ".js" ? "no-cache" : "public, max-age=60",
    });
    if (method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (method === "POST") {
    if (!rawPathname.startsWith("/api/scorecard/")) {
      sendJson(res, 404, { ok: false, error: "Unknown API endpoint" });
      return;
    }

    const { runId, error } = extractSafeApiRunId(rawUrl);
    if (error || !runId) {
      sendJson(res, 400, { ok: false, error: error ?? "Invalid run_id" });
      return;
    }

    const sourceRunDir = Object.prototype.hasOwnProperty.call(runSources, runId)
      ? runSources[runId]
      : undefined;
    if (!sourceRunDir || !isDir(sourceRunDir)) {
      sendJson(res, 404, { ok: false, error: `Unknown run_id: ${JSON.stringify(runId)}` });
      return;
    }

    const headerLen = req.headers["content-length"];
    if (headerLen !== undefined) {
      const parsedLen = Number(headerLen);
      if (!Number.isInteger(parsedLen) || parsedLen <= 0 || parsedLen > MAX_SCORECARD_BODY_BYTES) {
        sendJson(res, 400, {
          ok: false,
          error: "Request body empty or exceeds 512KB limit",
        });
        return;
      }
    }

    let rawBody: Buffer;
    try {
      rawBody = await readRequestBody(req, MAX_SCORECARD_BODY_BYTES);
    } catch (err) {
      const msg = err instanceof Error && err.message === "BODY_TOO_LARGE"
        ? "Request body exceeds 512KB limit"
        : "Failed to read request body";
      sendJson(res, 400, { ok: false, error: msg });
      return;
    }

    if (rawBody.length === 0) {
      sendJson(res, 400, { ok: false, error: "Request body is empty" });
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendJson(res, 400, { ok: false, error: `Invalid JSON payload: ${msg}` });
      return;
    }

    if (!isPlainObject(payload)) {
      sendJson(res, 400, { ok: false, error: "Scorecard payload must be a JSON object" });
      return;
    }

    // Align payload run_id with canonical run_id from source run-config.json
    let expectedRunId = runId;
    const cfgPath = path.join(sourceRunDir, "run-config.json");
    if (isFile(cfgPath)) {
      try {
        const cfg: unknown = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
        if (isPlainObject(cfg) && typeof cfg.run_id === "string" && cfg.run_id) {
          expectedRunId = cfg.run_id;
        }
      } catch {
        // Keep slug
      }
    }

    if (!payload.run_id) {
      payload.run_id = expectedRunId;
    } else if (payload.run_id !== expectedRunId) {
      sendJson(res, 400, {
        ok: false,
        error: `Payload run_id ${JSON.stringify(payload.run_id)} does not match target run ${JSON.stringify(expectedRunId)}`,
      });
      return;
    }

    const val = validateScorecard(payload);
    if (!val.valid) {
      sendJson(res, 400, {
        ok: false,
        error: "Scorecard failed schema validation",
        errors: val.errors,
      });
      return;
    }

    const validScorecard = payload as unknown as Scorecard;
    let savedPath: string;
    try {
      savedPath = saveScorecard(sourceRunDir, validScorecard);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendJson(res, 500, { ok: false, error: `Failed to persist scorecard: ${msg}` });
      return;
    }

    const summary = computeScorecardSummary(validScorecard);
    updateBuiltGalleryScorecard(outDirReal, runId, validScorecard, summary);

    sendJson(res, 200, {
      ok: true,
      run_id: runId,
      saved_file: path.basename(savedPath),
      scorecard: validScorecard,
      summary,
    });
    return;
  }

  sendJson(res, 405, { ok: false, error: `Method not allowed: ${method}` });
}

/**
 * Serve the Taste Review Gallery over HTTP with live `POST /api/scorecard/<run_id>` support.
 */
export async function serveGallery(options: ServeGalleryOptions = {}): Promise<void> {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 8765;
  const { server, summary } = createGalleryServer(options);

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error): void => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = (): void => {
      server.off("error", onError);
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      const actualHost = typeof addr === "object" && addr ? addr.address : host;
      console.log(
        `Serving litrpg-bench Taste Review Gallery at http://${actualHost}:${actualPort}/ ` +
          `(${summary.run_count} run(s) loaded; press Ctrl+C to stop)`,
      );
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });

  await new Promise<void>((resolve) => {
    const shutdown = (): void => {
      console.log("\nShutting down Taste Review Gallery server.");
      server.close(() => resolve());
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
    server.once("close", () => {
      process.off("SIGINT", shutdown);
      process.off("SIGTERM", shutdown);
      resolve();
    });
  });
}
