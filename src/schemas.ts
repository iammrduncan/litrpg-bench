/**
 * Zero-dependency JSON Schema loader and contract validator for litrpg-bench.
 */

import fs from "node:fs";
import path from "node:path";

import {
  ARTIFACT_KEYS,
  RESEARCH_MODES,
  RUBRIC_AXIS_KEYS,
  RUN_ID_PATTERN,
  SCHEMA_VERSION,
  SCORECARD_STATUSES,
  TIERS,
  findRepoRoot,
} from "./config.ts";
import type {
  ResearchMode,
  ScorecardStatus,
  Tier,
  ValidationResult,
} from "./types.ts";

export const SCHEMA_FILES: Readonly<Record<string, string>> = {
  "run-config": "run-config.schema.json",
  "run-manifest": "run-manifest.schema.json",
  scorecard: "scorecard.schema.json",
};

const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/;

export function loadSchema(
  name: string,
  schemasDir?: string,
): Record<string, unknown> {
  const filename = SCHEMA_FILES[name] ?? name;
  const base = schemasDir ?? path.join(findRepoRoot(), "schemas");
  const schemaPath = path.join(base, filename);
  return JSON.parse(fs.readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isIsoDateTime(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length < 10 || !ISO_DATETIME_RE.test(trimmed)) {
    return false;
  }
  return !Number.isNaN(Date.parse(trimmed));
}

export interface SafePathCheck {
  ok: boolean;
  reason: string | null;
}

/**
 * Check whether a path is a safe workspace-relative POSIX path.
 * Rejects non-strings, empty strings, whitespace padding, null bytes,
 * backslashes, leading slashes, Windows drive prefixes, and `..` traversal.
 */
export function isSafeRelativePath(pathStr: unknown): SafePathCheck {
  if (typeof pathStr !== "string") {
    return { ok: false, reason: "must be a string" };
  }
  const trimmed = pathStr.trim();
  if (!trimmed) {
    return { ok: false, reason: "must be a non-empty relative path" };
  }
  if (trimmed !== pathStr) {
    return { ok: false, reason: "must not have leading or trailing whitespace" };
  }
  if (pathStr.includes("\0")) {
    return { ok: false, reason: "must not contain null bytes" };
  }
  if (pathStr.includes("\\")) {
    return { ok: false, reason: "must use POSIX forward slashes ('/'), not backslashes" };
  }
  if (pathStr.startsWith("/")) {
    return { ok: false, reason: "must be a relative path (no leading '/')" };
  }
  if (/^[a-zA-Z]:/.test(pathStr)) {
    return { ok: false, reason: "must not include a drive letter" };
  }

  const segments = pathStr.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) {
    return { ok: false, reason: "must resolve to a non-empty path inside workspace" };
  }
  if (segments.some((seg) => seg === "..")) {
    return { ok: false, reason: "must not contain '..' traversal segments" };
  }
  return { ok: true, reason: null };
}

function realpathDeepestExisting(targetPath: string): string {
  const abs = path.resolve(targetPath);
  const tail: string[] = [];
  let cursor = abs;
  while (true) {
    if (fs.existsSync(cursor)) {
      const realBase = fs.realpathSync(cursor);
      return tail.length > 0 ? path.join(realBase, ...tail.reverse()) : realBase;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return abs;
    }
    tail.push(path.basename(cursor));
    cursor = parent;
  }
}

/**
 * Resolve `relPath` strictly inside `workspaceDir`, throwing Error on traversal or symlink escape.
 */
export function resolveSafeWorkspacePath(
  workspaceDir: string,
  relPath: string,
): string {
  const check = isSafeRelativePath(relPath);
  if (!check.ok) {
    throw new Error(`Unsafe workspace path ${JSON.stringify(relPath)}: ${check.reason}`);
  }
  const wsResolved = fs.existsSync(workspaceDir)
    ? fs.realpathSync(workspaceDir)
    : path.resolve(workspaceDir);
  const candidate = path.resolve(wsResolved, relPath);
  const resolvedTarget = realpathDeepestExisting(candidate);
  const rel = path.relative(wsResolved, resolvedTarget);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(
      `Path ${JSON.stringify(relPath)} escapes workspace boundary ${wsResolved}`,
    );
  }
  return resolvedTarget;
}

function checkRunId(value: unknown, errors: string[], fieldName = "run_id"): void {
  if (typeof value !== "string" || !RUN_ID_PATTERN.test(value)) {
    errors.push(`${fieldName}: must match ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`);
  }
}

export function validateRunConfig(data: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(data)) {
    return { valid: false, errors: ["root: must be a JSON object"], warnings };
  }

  const allowedKeys = new Set([
    "schema_version",
    "run_id",
    "model",
    "reasoning_effort",
    "tier",
    "research_mode",
    "created_at",
    "provider",
    "agent_harness",
    "brief_file",
    "isolation_mode",
    "endpoint",
    "protocol",
    "notes",
    "extra",
  ]);
  const requiredKeys = [
    "schema_version",
    "run_id",
    "model",
    "tier",
    "research_mode",
    "created_at",
  ];

  for (const key of requiredKeys) {
    if (!(key in data)) {
      errors.push(`missing required field '${key}'`);
    }
  }

  for (const key of Object.keys(data).sort()) {
    if (!allowedKeys.has(key)) {
      errors.push(`unexpected field '${key}' (use 'extra' for custom metadata)`);
    }
  }

  if ("schema_version" in data && data.schema_version !== SCHEMA_VERSION) {
    errors.push(`schema_version: expected '${SCHEMA_VERSION}'`);
  }

  if ("run_id" in data) {
    checkRunId(data.run_id, errors);
  }

  if ("model" in data) {
    if (typeof data.model !== "string" || !data.model.trim()) {
      errors.push("model: must be a non-empty string");
    }
  }

  if ("tier" in data && !TIERS.includes(data.tier as Tier)) {
    errors.push(`tier: must be one of [${TIERS.join(", ")}]`);
  }

  if (
    "research_mode" in data &&
    !RESEARCH_MODES.includes(data.research_mode as ResearchMode)
  ) {
    errors.push(`research_mode: must be one of [${RESEARCH_MODES.join(", ")}]`);
  }

  if ("created_at" in data && !isIsoDateTime(data.created_at)) {
    errors.push("created_at: must be an ISO-8601 date-time string");
  }

  for (const optStr of [
    "reasoning_effort",
    "provider",
    "agent_harness",
    "brief_file",
    "endpoint",
    "notes",
  ]) {
    if (optStr in data && typeof data[optStr] !== "string") {
      errors.push(`${optStr}: must be a string`);
    }
  }

  if (
    "isolation_mode" in data &&
    data.isolation_mode !== "auto" &&
    data.isolation_mode !== "container" &&
    data.isolation_mode !== "local"
  ) {
    errors.push("isolation_mode: must be one of [auto, container, local]");
  }

  if (
    "protocol" in data &&
    data.protocol !== "openai-chat-completions" &&
    data.protocol !== "openai-responses"
  ) {
    errors.push("protocol: must be one of [openai-chat-completions, openai-responses]");
  }

  if ("extra" in data && !isPlainObject(data.extra)) {
    errors.push("extra: must be a JSON object");
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateManifest(data: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(data)) {
    return { valid: false, errors: ["root: must be a JSON object"], warnings };
  }

  const requiredKeys = [
    "schema_version",
    "run_id",
    "title",
    "logline",
    "subgenre_tags",
    "artifacts",
  ];
  for (const key of requiredKeys) {
    if (!(key in data)) {
      errors.push(`missing required field '${key}'`);
    }
  }

  if ("schema_version" in data && data.schema_version !== SCHEMA_VERSION) {
    errors.push(`schema_version: expected '${SCHEMA_VERSION}'`);
  }

  if ("run_id" in data) {
    checkRunId(data.run_id, errors);
  }

  for (const strKey of ["title", "logline"]) {
    if (strKey in data) {
      const val = data[strKey];
      if (typeof val !== "string" || !val.trim()) {
        errors.push(`${strKey}: must be a non-empty string`);
      }
    }
  }

  if ("subgenre_tags" in data) {
    const tags = data.subgenre_tags;
    if (!Array.isArray(tags) || tags.length < 1) {
      errors.push("subgenre_tags: must be a non-empty array of strings");
    } else {
      tags.forEach((item, idx) => {
        if (typeof item !== "string" || !item.trim()) {
          errors.push(`subgenre_tags[${idx}]: must be a non-empty string`);
        }
      });
    }
  }

  if ("artifacts" in data) {
    const artifacts = data.artifacts;
    if (!isPlainObject(artifacts)) {
      errors.push("artifacts: must be a JSON object");
    } else {
      const standardSet = new Set<string>(ARTIFACT_KEYS);
      for (const key of ARTIFACT_KEYS) {
        if (!(key in artifacts)) {
          errors.push(`artifacts: missing required key '${key}'`);
        }
      }
      for (const [key, val] of Object.entries(artifacts)) {
        const check = isSafeRelativePath(val);
        if (!check.ok) {
          errors.push(`artifacts.${key}: ${check.reason}`);
        }
      }
      const extraArtifactKeys = Object.keys(artifacts)
        .filter((k) => !standardSet.has(k))
        .sort();
      if (extraArtifactKeys.length > 0) {
        warnings.push(
          `artifacts: extra non-standard keys present: ${extraArtifactKeys.join(", ")}`,
        );
      }
    }
  }

  for (const optStr of ["series_title", "playable_game_notes", "notes"]) {
    if (optStr in data && typeof data[optStr] !== "string") {
      errors.push(`${optStr}: must be a string`);
    }
  }

  if ("self_test_commands" in data) {
    const cmds = data.self_test_commands;
    if (!Array.isArray(cmds)) {
      errors.push("self_test_commands: must be an array of strings");
    } else {
      cmds.forEach((cmd, idx) => {
        if (typeof cmd !== "string" || !cmd.trim()) {
          errors.push(`self_test_commands[${idx}]: must be a non-empty string`);
        }
      });
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

function validateScoreValue(
  value: unknown,
  fieldName: string,
  errors: string[],
): void {
  if (value === null) {
    return;
  }
  if (!isFiniteNumber(value)) {
    errors.push(`${fieldName}: must be a number between 0 and 10, or null`);
    return;
  }
  if (value < 0 || value > 10) {
    errors.push(`${fieldName}: score ${value} out of bounds [0, 10]`);
  }
}

export function validateScorecard(data: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(data)) {
    return { valid: false, errors: ["root: must be a JSON object"], warnings };
  }

  const allowedKeys = new Set([
    "schema_version",
    "run_id",
    "status",
    "axes",
    "holistic_taste_score",
    "would_read_book_2",
    "would_play_full_game",
    "standout_moments",
    "slop_penalties",
    "overall_verdict",
    "reviewer",
    "reviewed_at",
  ]);
  const requiredKeys = [
    "schema_version",
    "run_id",
    "status",
    "axes",
    "holistic_taste_score",
    "would_read_book_2",
    "standout_moments",
    "slop_penalties",
    "overall_verdict",
  ];

  for (const key of requiredKeys) {
    if (!(key in data)) {
      errors.push(`missing required field '${key}'`);
    }
  }

  for (const key of Object.keys(data).sort()) {
    if (!allowedKeys.has(key)) {
      errors.push(`unexpected field '${key}'`);
    }
  }

  if ("schema_version" in data && data.schema_version !== SCHEMA_VERSION) {
    errors.push(`schema_version: expected '${SCHEMA_VERSION}'`);
  }

  if ("run_id" in data) {
    checkRunId(data.run_id, errors);
  }

  if (
    "status" in data &&
    !SCORECARD_STATUSES.includes(data.status as ScorecardStatus)
  ) {
    errors.push(`status: must be one of [${SCORECARD_STATUSES.join(", ")}]`);
  }

  if ("axes" in data) {
    const axes = data.axes;
    if (!isPlainObject(axes)) {
      errors.push("axes: must be a JSON object");
    } else {
      const axisSet = new Set<string>(RUBRIC_AXIS_KEYS);
      for (const axisKey of RUBRIC_AXIS_KEYS) {
        if (!(axisKey in axes)) {
          errors.push(`axes: missing required axis '${axisKey}'`);
        }
      }
      for (const axisKey of Object.keys(axes).sort()) {
        if (!axisSet.has(axisKey)) {
          errors.push(`axes: unexpected axis '${axisKey}'`);
        }
      }
      for (const axisKey of RUBRIC_AXIS_KEYS) {
        if (!(axisKey in axes)) {
          continue;
        }
        const entry = axes[axisKey];
        if (!isPlainObject(entry)) {
          errors.push(`axes.${axisKey}: must be an object with 'score' and 'notes'`);
          continue;
        }
        for (const field of Object.keys(entry).sort()) {
          if (field !== "score" && field !== "notes") {
            errors.push(`axes.${axisKey}: unexpected field '${field}'`);
          }
        }
        if (!("score" in entry)) {
          errors.push(`axes.${axisKey}: missing required field 'score'`);
        } else {
          validateScoreValue(entry.score, `axes.${axisKey}.score`, errors);
        }
        if (!("notes" in entry)) {
          errors.push(`axes.${axisKey}: missing required field 'notes'`);
        } else if (typeof entry.notes !== "string") {
          errors.push(`axes.${axisKey}.notes: must be a string`);
        }
      }
    }
  }

  if ("holistic_taste_score" in data) {
    validateScoreValue(data.holistic_taste_score, "holistic_taste_score", errors);
  }

  for (const boolField of ["would_read_book_2", "would_play_full_game"]) {
    if (boolField in data) {
      const val = data[boolField];
      if (val !== null && typeof val !== "boolean") {
        errors.push(`${boolField}: must be a boolean or null`);
      }
    }
  }

  for (const listField of ["standout_moments", "slop_penalties"]) {
    if (listField in data) {
      const arr = data[listField];
      if (!Array.isArray(arr)) {
        errors.push(`${listField}: must be an array of strings`);
      } else {
        arr.forEach((item, idx) => {
          if (typeof item !== "string") {
            errors.push(`${listField}[${idx}]: must be a string`);
          }
        });
      }
    }
  }

  if ("overall_verdict" in data && typeof data.overall_verdict !== "string") {
    errors.push("overall_verdict: must be a string");
  }

  if ("reviewer" in data && typeof data.reviewer !== "string") {
    errors.push("reviewer: must be a string");
  }

  if ("reviewed_at" in data) {
    const ra = data.reviewed_at;
    if (ra !== null && !isIsoDateTime(ra)) {
      errors.push("reviewed_at: must be an ISO-8601 date-time string or null");
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export interface JsonFileValidation<T> {
  data: T | null;
  result: ValidationResult;
}

export function validateJsonFile<T extends Record<string, unknown>>(
  filePath: string,
  validator: (data: unknown) => ValidationResult,
): JsonFileValidation<T> {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return {
      data: null,
      result: { valid: false, errors: [`file not found: ${filePath}`], warnings: [] },
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      data: null,
      result: {
        valid: false,
        errors: [`invalid JSON in ${path.basename(filePath)}: ${message}`],
        warnings: [],
      },
    };
  }
  const result = validator(parsed);
  return {
    data: isPlainObject(parsed) ? (parsed as T) : null,
    result,
  };
}
