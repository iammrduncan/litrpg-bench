/**
 * Scorecard helpers, composite metrics, and Markdown review rendering.
 */

import fs from "node:fs";
import path from "node:path";

import { RUBRIC_AXES, SCHEMA_VERSION } from "./config.ts";
import { validateScorecard } from "./schemas.ts";
import type {
  AxisBreakdownItem,
  AxisScore,
  InspectionReport,
  RubricAxisKey,
  RunConfig,
  Scorecard,
  ScorecardSummary,
} from "./types.ts";

export function defaultScorecard(runId: string): Scorecard {
  const axes = {} as Record<RubricAxisKey, AxisScore>;
  for (const axis of RUBRIC_AXES) {
    axes[axis.key] = { score: null, notes: "" };
  }
  return {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    status: "unreviewed",
    axes,
    holistic_taste_score: null,
    would_read_book_2: null,
    would_play_full_game: null,
    standout_moments: [],
    slop_penalties: [],
    overall_verdict: "",
    reviewer: "",
    reviewed_at: null,
  };
}

export function loadScorecard(runDir: string): Scorecard {
  const scPath = path.join(runDir, "scorecard.json");
  const parsed: unknown = JSON.parse(fs.readFileSync(scPath, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`Scorecard at ${scPath} must be a JSON object`);
  }
  return parsed as Scorecard;
}

export function saveScorecard(runDir: string, scorecard: Scorecard): string {
  const result = validateScorecard(scorecard);
  if (!result.valid) {
    throw new Error(`Invalid scorecard:\n- ${result.errors.join("\n- ")}`);
  }
  fs.mkdirSync(runDir, { recursive: true });
  const scPath = path.join(runDir, "scorecard.json");
  fs.writeFileSync(scPath, `${JSON.stringify(scorecard, null, 2)}\n`, "utf8");
  return scPath;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeScorecardSummary(
  scorecard: Scorecard,
  weights?: Partial<Record<RubricAxisKey, number>>,
): ScorecardSummary {
  const axesData = scorecard.axes ?? ({} as Record<RubricAxisKey, AxisScore>);
  const scoredValues: number[] = [];
  let weightedSum = 0;
  let weightTotal = 0;
  const axisBreakdown: AxisBreakdownItem[] = [];

  for (const axis of RUBRIC_AXES) {
    const key = axis.key;
    const weight =
      weights && typeof weights[key] === "number" ? Number(weights[key]) : axis.weight;
    const entry = axesData[key];
    const rawScore = entry?.score;
    const notes = typeof entry?.notes === "string" ? entry.notes : "";

    let score: number | null = null;
    if (typeof rawScore === "number" && Number.isFinite(rawScore)) {
      score = rawScore;
      scoredValues.push(score);
      weightedSum += score * weight;
      weightTotal += weight;
    }

    axisBreakdown.push({
      key,
      label: axis.label,
      pillar: axis.pillar,
      weight,
      score,
      notes,
    });
  }

  const axisMean =
    scoredValues.length > 0
      ? round2(scoredValues.reduce((acc, v) => acc + v, 0) / scoredValues.length)
      : null;
  const weightedComposite =
    weightTotal > 0 ? round2(weightedSum / weightTotal) : null;

  const rawHolistic = scorecard.holistic_taste_score;
  const holistic =
    typeof rawHolistic === "number" && Number.isFinite(rawHolistic)
      ? round2(rawHolistic)
      : null;

  return {
    run_id: scorecard.run_id ?? "",
    status: scorecard.status ?? "unreviewed",
    scored_axes_count: scoredValues.length,
    total_axes_count: RUBRIC_AXES.length,
    axis_mean: axisMean,
    weighted_composite: weightedComposite,
    holistic_taste_score: holistic,
    would_read_book_2: scorecard.would_read_book_2 ?? null,
    would_play_full_game: scorecard.would_play_full_game ?? null,
    standout_count: Array.isArray(scorecard.standout_moments)
      ? scorecard.standout_moments.length
      : 0,
    slop_penalty_count: Array.isArray(scorecard.slop_penalties)
      ? scorecard.slop_penalties.length
      : 0,
    axes: axisBreakdown,
  };
}

function fmtScore(value: number | null): string {
  return value !== null ? `${value.toFixed(2)} / 10` : "Unscored";
}

function fmtBool(value: boolean | null | undefined): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return "Undecided";
}

function tryReadJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

export interface RenderReviewOptions {
  inspection?: InspectionReport | null;
  runConfig?: RunConfig | null;
}

export function renderReviewMarkdown(
  runDir: string,
  scorecard: Scorecard,
  options: RenderReviewOptions = {},
): string {
  const runConfig =
    options.runConfig !== undefined
      ? options.runConfig
      : tryReadJson<RunConfig>(path.join(runDir, "run-config.json"));
  const inspection =
    options.inspection !== undefined
      ? options.inspection
      : tryReadJson<InspectionReport>(path.join(runDir, "inspection.json"));

  const summary = computeScorecardSummary(scorecard);
  const runId = scorecard.run_id || runConfig?.run_id || path.basename(runDir);
  const model = runConfig?.model ?? "unknown";
  const tier = runConfig?.tier ?? "unknown";
  const researchMode = runConfig?.research_mode ?? "unknown";
  const title = inspection?.manifest?.title || runId;

  const effortSuffix = runConfig?.reasoning_effort?.trim()
    ? ` | **Reasoning Effort**: \`${runConfig.reasoning_effort.trim()}\``
    : "";

  const lines: string[] = [
    `# Taste Review: ${title}`,
    "",
    `- **Run ID**: \`${runId}\``,
    `- **Model**: \`${model}\`${effortSuffix}`,
    `- **Tier**: \`${tier}\` | **Research Mode**: \`${researchMode}\``,
    `- **Review Status**: \`${summary.status}\``,
  ];

  if (scorecard.reviewer) {
    lines.push(`- **Reviewer**: ${scorecard.reviewer}`);
  }
  if (scorecard.reviewed_at) {
    lines.push(`- **Reviewed At**: \`${scorecard.reviewed_at}\``);
  }

  lines.push(
    "",
    "## Headline Scores",
    "",
    "| Metric | Value |",
    "| :--- | :--- |",
    `| **Holistic Taste Score (Gut)** | **${fmtScore(summary.holistic_taste_score)}** |`,
    `| Axis Mean (${summary.scored_axes_count}/${summary.total_axes_count} scored) | ${fmtScore(summary.axis_mean)} |`,
    `| Weighted Composite | ${fmtScore(summary.weighted_composite)} |`,
    `| Would Read Book 2? | ${fmtBool(summary.would_read_book_2)} |`,
    `| Would Play Full Game? | ${fmtBool(summary.would_play_full_game)} |`,
    "",
    "## Rubric Axes",
    "",
    "| Pillar | Axis | Score | Notes |",
    "| :--- | :--- | :---: | :--- |",
  );

  for (const axis of summary.axes) {
    const scoreStr = axis.score !== null ? axis.score.toFixed(1) : "—";
    const notesClean = (axis.notes || "—").replace(/\n/g, " ").replace(/\|/g, "\\|");
    lines.push(`| ${axis.pillar} | ${axis.label} | ${scoreStr} | ${notesClean} |`);
  }

  lines.push("", "## Overall Verdict", "");
  const verdict = (scorecard.overall_verdict || "").trim();
  lines.push(verdict || "_No overall verdict written yet._");

  lines.push("", "## Standout Moments", "");
  if (scorecard.standout_moments?.length) {
    for (const item of scorecard.standout_moments) {
      lines.push(`- ${item}`);
    }
  } else {
    lines.push("- _None recorded._");
  }

  lines.push("", "## Slop Penalties", "");
  if (scorecard.slop_penalties?.length) {
    for (const item of scorecard.slop_penalties) {
      lines.push(`- ${item}`);
    }
  } else {
    lines.push("- _None recorded._");
  }

  if (inspection) {
    const cov = inspection.pillar_coverage;
    const prose = inspection.prose_metrics;
    const evo = inspection.editorial_evolution;
    const series = inspection.series_outline_check;
    const slop = inspection.anti_slop;
    const game = inspection.playable_game;

    lines.push(
      "",
      "## Objective Telemetry Snapshot",
      "",
      `- **Pillar Coverage**: ${cov.covered}/${cov.total}`,
      `- **Total Prose Words**: ${prose.total_prose_words.toLocaleString("en-US")}`,
      `- **Webnovel -> Novel Revision Ratio**: ${evo.revision_ratio ?? "n/a"} (${evo.verdict})`,
      `- **20-Book Series Outline**: ${series.detected_book_count} books detected`,
      `- **Playable Game Ready**: ${fmtBool(game.ready)}`,
      `- **Anti-Slop Scanner Hits**: ${slop.total_hits} (${slop.status})`,
    );
  }

  lines.push("");
  return lines.join("\n");
}

export function writeReviewMarkdown(
  runDir: string,
  scorecard?: Scorecard,
  options: RenderReviewOptions = {},
): string {
  const sc = scorecard ?? loadScorecard(runDir);
  const content = renderReviewMarkdown(runDir, sc, options);
  const outPath = path.join(runDir, "REVIEW.md");
  fs.writeFileSync(outPath, content, "utf8");
  return outPath;
}
