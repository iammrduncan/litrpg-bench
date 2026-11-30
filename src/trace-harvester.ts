/**
 * Sanitized multi-agent session trace harvester and token/time telemetry analyzer.
 *
 * Harvests session traces from isolated sandbox `$HOME` directories across:
 * - `claude-code`: `.claude/projects/**\/*.jsonl`
 * - `codex`:       `.codex/sessions/**\/*.jsonl`
 * - `opencode`:    `.local/share/opencode/storage/**\/*.json`
 * - `omp`:         `.omp/agent/sessions/**\/*`
 * - `gemini`:      `.gemini/tmp/*\/chats/**\/*.json`
 * - `fx`:          `.fx/sessions/**\/*`
 *
 * Strictly excludes all credential/auth/token/key/settings files and symlinks escaping `$HOME`.
 */

import fs from "node:fs";
import path from "node:path";

import { SCHEMA_VERSION, utcNowIso } from "./config.ts";
import type {
  HarvestTracesOptions,
  HarvestTracesResult,
  TraceModelBreakdown,
  TraceSummary,
  TraceTokenCounts,
} from "./types.ts";

const ACTIVE_GAP_CAP_SECONDS = 600; // 10 minutes max gap counted toward active working duration

const SECRET_SUBSTRINGS = [
  "credential",
  "auth",
  "oauth",
  "token",
  "secret",
  "apikey",
  "api_key",
  "api-key",
  "password",
  "passwd",
  "keychain",
  "cookie",
  "private_key",
  "id_rsa",
  "id_ed25519",
  "google_accounts",
  "accounts.json",
];

const SECRET_EXACT_NAMES = new Set([
  "settings.json",
  "settings.local.json",
  ".env",
  ".netrc",
  ".pgpass",
  "auth.json",
  "credentials.json",
  ".credentials.json",
  "config.json",
]);

const SECRET_EXTENSIONS = new Set([".key", ".pem", ".p12", ".pfx", ".jks"]);

/**
 * Return true if ANY segment or filename in `relPath` looks like a secret, credential,
 * OAuth/auth file, or config file that must NEVER be copied into `audit/agent-traces/`.
 */
export function isSecretOrAuthPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (SECRET_EXACT_NAMES.has(lower)) return true;
    if (lower.startsWith(".env.")) return true;
    const ext = path.extname(lower);
    if (SECRET_EXTENSIONS.has(ext)) return true;
    for (const sub of SECRET_SUBSTRINGS) {
      if (lower.includes(sub)) return true;
    }
  }
  return false;
}

export function emptyTokenCounts(): TraceTokenCounts {
  return {
    input_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    cache_read_tokens: 0,
    cache_creation_tokens: 0,
    total_tokens: 0,
  };
}

function addTokenCounts(target: TraceTokenCounts, delta: TraceTokenCounts): void {
  target.input_tokens += delta.input_tokens;
  target.output_tokens += delta.output_tokens;
  target.thinking_tokens += delta.thinking_tokens;
  target.cache_read_tokens += delta.cache_read_tokens;
  target.cache_creation_tokens += delta.cache_creation_tokens;
  target.total_tokens =
    target.input_tokens +
    target.output_tokens +
    target.cache_read_tokens +
    target.cache_creation_tokens;
}

function asNumber(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    // Distinguish epoch seconds vs milliseconds
    if (raw > 1e12 && raw < 1e15) return Math.round(raw);
    if (raw > 1e9 && raw < 1e11) return Math.round(raw * 1000);
    return null;
  }
  if (typeof raw === "string" && raw.trim().length >= 10) {
    const parsed = Date.parse(raw.trim());
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function isSubagentTracePath(relPosix: string): boolean {
  const lower = relPosix.toLowerCase();
  const base = path.posix.basename(lower);
  return lower.includes("/subagents/") || base.startsWith("agent-");
}

interface TraceSourceRule {
  agent: string;
  baseRel: string;
  /** Optional filter on relative path inside baseRel (POSIX slashes). */
  match: (relPosix: string) => boolean;
}

const TRACE_SOURCE_RULES: readonly TraceSourceRule[] = [
  {
    agent: "claude-code",
    baseRel: ".claude/projects",
    match: (rel) => rel.toLowerCase().endsWith(".jsonl"),
  },
  {
    agent: "codex",
    baseRel: ".codex/sessions",
    match: (rel) => rel.toLowerCase().endsWith(".jsonl"),
  },
  {
    agent: "opencode",
    baseRel: ".local/share/opencode/storage",
    match: (rel) => rel.toLowerCase().endsWith(".json"),
  },
  {
    agent: "omp",
    baseRel: ".omp/agent/sessions",
    match: (rel) => {
      const low = rel.toLowerCase();
      return low.endsWith(".jsonl") || low.endsWith(".json");
    },
  },
  {
    agent: "gemini",
    baseRel: ".gemini/tmp",
    match: (rel) => {
      const low = rel.toLowerCase();
      return low.includes("/chats/") && low.endsWith(".json");
    },
  },
  {
    agent: "fx",
    baseRel: ".fx/sessions",
    match: (rel) => {
      const low = rel.toLowerCase();
      return low.endsWith(".jsonl") || low.endsWith(".json");
    },
  },
];

function collectSafeFilesUnder(
  rootReal: string,
  scanDir: string,
): Array<{ absPath: string; relToScan: string; relToHome: string }> {
  if (!fs.existsSync(scanDir)) return [];
  const results: Array<{ absPath: string; relToScan: string; relToHome: string }> = [];

  const visit = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        // Never follow symlinks escaping sandboxHome
        let resolved: string;
        try {
          resolved = fs.realpathSync(full);
        } catch {
          continue;
        }
        const relCheck = path.relative(rootReal, resolved);
        if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
          continue;
        }
        const stat = fs.statSync(resolved);
        if (stat.isDirectory()) {
          visit(resolved);
        } else if (stat.isFile()) {
          results.push({
            absPath: resolved,
            relToScan: path.relative(scanDir, full).split(path.sep).join("/"),
            relToHome: path.relative(rootReal, full).split(path.sep).join("/"),
          });
        }
      } else if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        results.push({
          absPath: full,
          relToScan: path.relative(scanDir, full).split(path.sep).join("/"),
          relToHome: path.relative(rootReal, full).split(path.sep).join("/"),
        });
      }
    }
  };

  visit(scanDir);
  return results;
}

function extractUsageTokens(usage: Record<string, unknown>): TraceTokenCounts {
  const outDetails = isPlainObject(usage.output_tokens_details)
    ? usage.output_tokens_details
    : isPlainObject(usage.completion_tokens_details)
      ? usage.completion_tokens_details
      : null;
  const inDetails = isPlainObject(usage.input_tokens_details)
    ? usage.input_tokens_details
    : isPlainObject(usage.prompt_tokens_details)
      ? usage.prompt_tokens_details
      : null;
  const cacheObj = isPlainObject(usage.cache) ? usage.cache : null;

  const input = asNumber(
    usage.input_tokens ?? usage.prompt_tokens ?? usage.input ?? 0,
  );
  const output = asNumber(
    usage.output_tokens ?? usage.completion_tokens ?? usage.output ?? 0,
  );
  const thinking = asNumber(
    outDetails?.thinking_tokens ??
      outDetails?.reasoning_tokens ??
      usage.thinking_tokens ??
      usage.reasoning_tokens ??
      usage.thoughts ??
      usage.reasoning ??
      0,
  );
  const cacheRead = asNumber(
    usage.cache_read_input_tokens ??
      usage.cache_read_tokens ??
      usage.cached_input_tokens ??
      usage.cached ??
      inDetails?.cached_tokens ??
      cacheObj?.read ??
      0,
  );
  const cacheCreation = asNumber(
    usage.cache_creation_input_tokens ??
      usage.cache_creation_tokens ??
      usage.cache_write_tokens ??
      cacheObj?.write ??
      0,
  );

  return {
    input_tokens: input,
    output_tokens: output,
    thinking_tokens: thinking,
    cache_read_tokens: cacheRead,
    cache_creation_tokens: cacheCreation,
    total_tokens: input + output + cacheRead + cacheCreation,
  };
}

interface DeduplicatedAssistantMessage {
  model: string;
  isSubagent: boolean;
  tokens: TraceTokenCounts;
  toolUses: Map<string, string>;
}

interface AnalysisAccumulator {
  timestampsMs: number[];
  userTurns: number;
  assistantTurns: number;
  toolCallsByName: Map<string, number>;
  mainTokens: TraceTokenCounts;
  subagentTokens: TraceTokenCounts;
  byModel: Map<string, TraceModelBreakdown>;
  costValues: number[];
}

function recordModelTokens(
  byModel: Map<string, TraceModelBreakdown>,
  modelName: string,
  tokens: TraceTokenCounts,
  turnsDelta = 1,
): void {
  const key = modelName.trim() || "unknown";
  let bucket = byModel.get(key);
  if (!bucket) {
    bucket = { ...emptyTokenCounts(), turns: 0 };
    byModel.set(key, bucket);
  }
  addTokenCounts(bucket, tokens);
  bucket.turns += turnsDelta;
}

function recordToolCall(map: Map<string, number>, name: string): void {
  const clean = name.trim();
  if (!clean) return;
  map.set(clean, (map.get(clean) ?? 0) + 1);
}

function collectTimestampsFromObj(
  obj: Record<string, unknown>,
  timestampsMs: number[],
): void {
  for (const field of ["timestamp", "created_at", "createdAt", "time"]) {
    const val = obj[field];
    if (isPlainObject(val)) {
      for (const sub of ["created", "completed", "start", "end"]) {
        const ts = parseTimestampMs(val[sub]);
        if (ts !== null) timestampsMs.push(ts);
      }
    } else {
      const ts = parseTimestampMs(val);
      if (ts !== null) timestampsMs.push(ts);
    }
  }
}

function isPureToolResultUserContent(content: unknown): boolean {
  if (!Array.isArray(content) || content.length === 0) return false;
  return content.every(
    (block) => isPlainObject(block) && block.type === "tool_result",
  );
}

function analyzeJsonlFile(
  absPath: string,
  relPosix: string,
  isSubagent: boolean,
  acc: AnalysisAccumulator,
): void {
  const raw = fs.readFileSync(absPath, "utf8");
  const lines = raw.split(/\r?\n/);

  // Deduplicate streaming chunks by message.id within this trace file
  const dedupedMessages = new Map<string, DeduplicatedAssistantMessage>();
  let anonSeq = 0;

  // Codex cumulative fallback tracking per file
  let codexMaxTotal: TraceTokenCounts | null = null;
  let codexHasIncremental = false;
  let codexFileModel = "codex";

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith("{")) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!isPlainObject(entry)) continue;

    collectTimestampsFromObj(entry, acc.timestampsMs);

    // Cost state entries (Claude Code `type === "cost-state"` or explicit cost fields)
    if (entry.type === "cost-state" || "total_cost_usd" in entry || "costUSD" in entry || "totalCostUSD" in entry) {
      const c =
        entry.total_cost_usd ??
        entry.costUSD ??
        entry.totalCostUSD ??
        (isPlainObject(entry.cost) ? entry.cost.total_usd : undefined);
      if (typeof c === "number" && Number.isFinite(c) && c >= 0) {
        acc.costValues.push(c);
      }
    }

    // 1) Claude Code / Anthropic JSONL format: entry.message
    if (isPlainObject(entry.message)) {
      const msg = entry.message;
      const role = typeof msg.role === "string" ? msg.role : String(entry.type ?? "");

      if (role === "user" && !entry.isMeta) {
        if (!isPureToolResultUserContent(msg.content)) {
          acc.userTurns += 1;
        }
        continue;
      }

      if (role === "assistant" || isPlainObject(msg.usage)) {
        const msgId =
          typeof msg.id === "string" && msg.id.trim()
            ? msg.id.trim()
            : `anon_${++anonSeq}`;
        const model =
          typeof msg.model === "string" && msg.model.trim()
            ? msg.model.trim()
            : "unknown";
        const tokens = isPlainObject(msg.usage)
          ? extractUsageTokens(msg.usage)
          : emptyTokenCounts();

        let existing = dedupedMessages.get(msgId);
        if (!existing) {
          existing = {
            model,
            isSubagent,
            tokens,
            toolUses: new Map<string, string>(),
          };
          dedupedMessages.set(msgId, existing);
        } else {
          // Keep the streaming chunk with the highest output_tokens (or higher total_tokens)
          if (
            tokens.output_tokens > existing.tokens.output_tokens ||
            (tokens.output_tokens === existing.tokens.output_tokens &&
              tokens.total_tokens > existing.tokens.total_tokens)
          ) {
            existing.tokens = tokens;
          }
          if (existing.model === "unknown" && model !== "unknown") {
            existing.model = model;
          }
        }

        // Collect tool_use blocks deduplicated by tool_use id
        if (Array.isArray(msg.content)) {
          msg.content.forEach((block, idx) => {
            if (isPlainObject(block) && block.type === "tool_use" && typeof block.name === "string") {
              const toolId =
                typeof block.id === "string" && block.id.trim()
                  ? block.id.trim()
                  : `${msgId}:tool:${idx}:${block.name}`;
              existing!.toolUses.set(toolId, block.name);
            }
          });
        }
        continue;
      }
    }

    // 2) Codex CLI JSONL format (`type: "turn_context" | "event_msg" | "response_item"`)
    if (entry.type === "turn_context" && isPlainObject(entry.payload)) {
      if (typeof entry.payload.model === "string" && entry.payload.model.trim()) {
        codexFileModel = entry.payload.model.trim();
      }
      continue;
    }

    if (entry.type === "event_msg" && isPlainObject(entry.payload)) {
      const payload = entry.payload;
      if (payload.type === "user_message") {
        acc.userTurns += 1;
      } else if (payload.type === "token_count" && isPlainObject(payload.info)) {
        const info = payload.info;
        if (isPlainObject(info.last_token_usage)) {
          codexHasIncremental = true;
          const t = extractUsageTokens(info.last_token_usage);
          addTokenCounts(isSubagent ? acc.subagentTokens : acc.mainTokens, t);
          recordModelTokens(acc.byModel, codexFileModel, t, 1);
          acc.assistantTurns += 1;
        } else if (isPlainObject(info.total_token_usage)) {
          const t = extractUsageTokens(info.total_token_usage);
          if (!codexMaxTotal || t.total_tokens > codexMaxTotal.total_tokens) {
            codexMaxTotal = t;
          }
        }
      }
      continue;
    }

    if (entry.type === "response_item" && isPlainObject(entry.payload)) {
      const payload = entry.payload;
      if (
        (payload.type === "function_call" || payload.type === "custom_tool_call") &&
        typeof payload.name === "string"
      ) {
        recordToolCall(acc.toolCallsByName, payload.name);
      }
      continue;
    }

    // 3) Generic JSONL (omp / fx / custom OpenAI-style line records)
    const directRole = typeof entry.role === "string" ? entry.role : "";
    if (directRole === "user") {
      if (!isPureToolResultUserContent(entry.content)) {
        acc.userTurns += 1;
      }
    } else if (directRole === "assistant" || isPlainObject(entry.usage)) {
      const id =
        typeof entry.id === "string" && entry.id.trim()
          ? entry.id.trim()
          : `gen_${++anonSeq}`;
      const model =
        typeof entry.model === "string" && entry.model.trim()
          ? entry.model.trim()
          : relPosix.split("/")[0] || "unknown";
      const tokens = isPlainObject(entry.usage)
        ? extractUsageTokens(entry.usage)
        : emptyTokenCounts();

      let existing = dedupedMessages.get(id);
      if (!existing) {
        existing = {
          model,
          isSubagent,
          tokens,
          toolUses: new Map<string, string>(),
        };
        dedupedMessages.set(id, existing);
      } else if (tokens.output_tokens > existing.tokens.output_tokens) {
        existing.tokens = tokens;
      }

      if (Array.isArray(entry.tool_calls)) {
        entry.tool_calls.forEach((tc, idx) => {
          if (!isPlainObject(tc)) return;
          const fn = isPlainObject(tc.function) ? tc.function : null;
          const name =
            (typeof fn?.name === "string" ? fn.name : null) ??
            (typeof tc.name === "string" ? tc.name : null);
          if (name) {
            const tid =
              typeof tc.id === "string" ? tc.id : `${id}:tc:${idx}:${name}`;
            existing!.toolUses.set(tid, name);
          }
        });
      }
    }
  }

  // Commit deduplicated messages for this file
  for (const msg of dedupedMessages.values()) {
    acc.assistantTurns += 1;
    addTokenCounts(
      msg.isSubagent ? acc.subagentTokens : acc.mainTokens,
      msg.tokens,
    );
    recordModelTokens(acc.byModel, msg.model, msg.tokens, 1);
    for (const toolName of msg.toolUses.values()) {
      recordToolCall(acc.toolCallsByName, toolName);
    }
  }

  // Apply Codex cumulative fallback if incremental counts weren't present
  if (!codexHasIncremental && codexMaxTotal) {
    addTokenCounts(
      isSubagent ? acc.subagentTokens : acc.mainTokens,
      codexMaxTotal,
    );
    recordModelTokens(acc.byModel, codexFileModel, codexMaxTotal, 1);
    acc.assistantTurns += 1;
  }
}

function analyzeJsonFile(
  absPath: string,
  relPosix: string,
  isSubagent: boolean,
  acc: AnalysisAccumulator,
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(absPath, "utf8"));
  } catch {
    return;
  }
  if (!isPlainObject(parsed)) return;

  collectTimestampsFromObj(parsed, acc.timestampsMs);

  const defaultModel =
    typeof parsed.model === "string" && parsed.model.trim()
      ? parsed.model.trim()
      : relPosix.split("/")[0] || "unknown";

  if (typeof parsed.cost === "number" && Number.isFinite(parsed.cost) && parsed.cost >= 0) {
    acc.costValues.push(parsed.cost);
  }

  // Case A: OpenCode per-message JSON (`role: "user" | "assistant"`, `tokens: { input, output, reasoning, cache }`)
  if (typeof parsed.role === "string" && (isPlainObject(parsed.tokens) || isPlainObject(parsed.usage))) {
    if (parsed.role === "user") {
      acc.userTurns += 1;
    } else if (parsed.role === "assistant") {
      acc.assistantTurns += 1;
      const usageObj = (isPlainObject(parsed.tokens)
        ? parsed.tokens
        : parsed.usage) as Record<string, unknown>;
      const t = extractUsageTokens(usageObj);
      const modelName =
        typeof parsed.modelID === "string"
          ? parsed.modelID
          : defaultModel;
      addTokenCounts(isSubagent ? acc.subagentTokens : acc.mainTokens, t);
      recordModelTokens(acc.byModel, modelName, t, 1);
    }
    return;
  }

  // Case B: Gemini CLI / fx session JSON with `messages: [...]`
  if (Array.isArray(parsed.messages)) {
    for (const item of parsed.messages) {
      if (!isPlainObject(item)) continue;
      collectTimestampsFromObj(item, acc.timestampsMs);

      const kind = String(item.type ?? item.role ?? "").toLowerCase();
      if (kind === "user") {
        acc.userTurns += 1;
      } else if (kind === "gemini" || kind === "assistant" || kind === "model") {
        acc.assistantTurns += 1;
        const usageObj = isPlainObject(item.tokens)
          ? item.tokens
          : isPlainObject(item.usage)
            ? item.usage
            : null;
        if (usageObj) {
          const t = extractUsageTokens(usageObj);
          const modelName =
            typeof item.model === "string" ? item.model : defaultModel;
          addTokenCounts(isSubagent ? acc.subagentTokens : acc.mainTokens, t);
          recordModelTokens(acc.byModel, modelName, t, 1);
        }
        const toolList = Array.isArray(item.toolCalls)
          ? item.toolCalls
          : Array.isArray(item.tool_calls)
            ? item.tool_calls
            : [];
        for (const tc of toolList) {
          if (isPlainObject(tc) && typeof tc.name === "string") {
            recordToolCall(acc.toolCallsByName, tc.name);
          }
        }
      }
    }
  }
}

/**
 * Analyze all harvested trace files inside `tracesDir` (`audit/agent-traces/`)
 * and compute deduplicated token counts, active vs wall-clock duration, turns,
 * subagent breakdown, and tool call stats.
 */
export function analyzeAgentTraces(tracesDir: string): TraceSummary {
  const acc: AnalysisAccumulator = {
    timestampsMs: [],
    userTurns: 0,
    assistantTurns: 0,
    toolCallsByName: new Map<string, number>(),
    mainTokens: emptyTokenCounts(),
    subagentTokens: emptyTokenCounts(),
    byModel: new Map<string, TraceModelBreakdown>(),
    costValues: [],
  };

  let traceFilesCount = 0;
  let traceTotalBytes = 0;
  let sessionCount = 0;
  let subagentCount = 0;
  const agentsDetected = new Set<string>();

  if (fs.existsSync(tracesDir) && fs.statSync(tracesDir).isDirectory()) {
    const rootReal = fs.realpathSync(tracesDir);
    const files = collectSafeFilesUnder(rootReal, tracesDir);

    for (const file of files) {
      if (isSecretOrAuthPath(file.relToScan)) continue;
      const ext = path.extname(file.absPath).toLowerCase();
      if (ext !== ".jsonl" && ext !== ".json") continue;

      const topAgent = file.relToScan.split("/")[0] || "unknown";
      agentsDetected.add(topAgent);

      const subagent = isSubagentTracePath(file.relToScan);
      if (subagent) {
        subagentCount += 1;
      } else {
        sessionCount += 1;
      }

      traceFilesCount += 1;
      traceTotalBytes += fs.statSync(file.absPath).size;

      if (ext === ".jsonl") {
        analyzeJsonlFile(file.absPath, file.relToScan, subagent, acc);
      } else {
        analyzeJsonFile(file.absPath, file.relToScan, subagent, acc);
      }
    }
  }

  // Sort timestamps and compute wall-clock + active working duration (capped at 10m gaps)
  let firstEventAt: string | null = null;
  let lastEventAt: string | null = null;
  let wallClockSeconds: number | null = null;
  let activeDurationSeconds: number | null = null;

  if (acc.timestampsMs.length > 0) {
    acc.timestampsMs.sort((a, b) => a - b);
    const first = acc.timestampsMs[0];
    const last = acc.timestampsMs[acc.timestampsMs.length - 1];
    firstEventAt = new Date(first).toISOString().replace(/\.\d{3}Z$/, "Z");
    lastEventAt = new Date(last).toISOString().replace(/\.\d{3}Z$/, "Z");
    wallClockSeconds = Math.max(0, Math.round((last - first) / 1000));

    let activeSec = 0;
    for (let i = 1; i < acc.timestampsMs.length; i += 1) {
      const gapSec = (acc.timestampsMs[i] - acc.timestampsMs[i - 1]) / 1000;
      if (gapSec > 0 && gapSec <= ACTIVE_GAP_CAP_SECONDS) {
        activeSec += gapSec;
      }
    }
    activeDurationSeconds = Math.round(activeSec);
  }

  const combinedTokens = emptyTokenCounts();
  addTokenCounts(combinedTokens, acc.mainTokens);
  addTokenCounts(combinedTokens, acc.subagentTokens);

  const sortedTools: Record<string, number> = {};
  let totalToolCalls = 0;
  for (const [name, count] of Array.from(acc.toolCallsByName.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )) {
    sortedTools[name] = count;
    totalToolCalls += count;
  }

  const byModelRecord: Record<string, TraceModelBreakdown> = {};
  for (const [model, stats] of Array.from(acc.byModel.entries()).sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    byModelRecord[model] = stats;
  }

  const reportedCostUsd =
    acc.costValues.length > 0
      ? Math.round(Math.max(...acc.costValues) * 10000) / 10000
      : null;

  return {
    schema_version: SCHEMA_VERSION,
    harvested_at: utcNowIso(),
    trace_files_count: traceFilesCount,
    trace_total_bytes: traceTotalBytes,
    agents_detected: Array.from(agentsDetected).sort(),
    session_count: sessionCount,
    subagent_count: subagentCount,
    first_event_at: firstEventAt,
    last_event_at: lastEventAt,
    wall_clock_seconds: wallClockSeconds,
    active_duration_seconds: activeDurationSeconds,
    user_turns: acc.userTurns,
    assistant_turns: acc.assistantTurns,
    tool_call_count: totalToolCalls,
    tool_calls_by_name: sortedTools,
    tokens: combinedTokens,
    main_agent_tokens: acc.mainTokens,
    subagent_tokens: acc.subagentTokens,
    by_model: byModelRecord,
    reported_cost_usd: reportedCostUsd,
  };
}

/**
 * Copy sanitized agent session traces from `sandboxHome` into `<auditDir>/agent-traces/`
 * (strictly excluding auth/credential/secret/settings files) and compute `audit/trace-summary.json`.
 */
export function harvestAgentTraces(
  options: HarvestTracesOptions,
): HarvestTracesResult {
  const tracesDir = path.join(options.auditDir, "agent-traces");
  const copiedFiles: string[] = [];
  const skippedSecretFiles: string[] = [];

  if (
    options.sandboxHome &&
    fs.existsSync(options.sandboxHome) &&
    fs.statSync(options.sandboxHome).isDirectory()
  ) {
    const homeReal = fs.realpathSync(options.sandboxHome);

    for (const rule of TRACE_SOURCE_RULES) {
      const scanDir = path.join(homeReal, rule.baseRel);
      if (!fs.existsSync(scanDir)) continue;

      const files = collectSafeFilesUnder(homeReal, scanDir);
      for (const file of files) {
        if (isSecretOrAuthPath(file.relToHome)) {
          skippedSecretFiles.push(file.relToHome);
          continue;
        }
        if (!rule.match(file.relToScan)) continue;

        const destRel = path.posix.join(rule.agent, file.relToScan);
        const destAbs = path.join(tracesDir, rule.agent, file.relToScan);
        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        fs.copyFileSync(file.absPath, destAbs);
        copiedFiles.push(destRel);
      }
    }
  }

  const summary = analyzeAgentTraces(tracesDir);
  let summaryPath: string | null = null;

  if (summary.trace_files_count > 0 || options.writeIfEmpty) {
    fs.mkdirSync(options.auditDir, { recursive: true });
    summaryPath = path.join(options.auditDir, "trace-summary.json");
    fs.writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  }

  return {
    traces_dir: tracesDir,
    summary_path: summaryPath,
    copied_files: copiedFiles,
    skipped_secret_files: skippedSecretFiles,
    summary,
  };
}
