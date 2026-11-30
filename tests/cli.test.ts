/**
 * End-to-end CLI tests for init-run, inspect, score, discovery, and fixture self-tests.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { runCli } from "../src/cli.ts";
import { discoverRuns, findRepoRoot } from "../src/config.ts";
import {
  validateJsonFile,
  validateRunConfig,
  validateScorecard,
} from "../src/schemas.ts";
import type { RunConfig, Scorecard } from "../src/types.ts";

const REPO_ROOT = findRepoRoot();
const SAMPLE_RUN = path.join(REPO_ROOT, "examples", "sample-run");

async function captureCli(argv: string[]): Promise<{
  code: number;
  stdout: string;
  stderr: string;
}> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, {
    stdout: (line) => out.push(line),
    stderr: (line) => err.push(line),
  });
  return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

describe("litrpg-bench CLI", () => {
  it("scaffolds standard and quick runs via init-run and discovers them", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-cli-init-"));
    try {
      const runsDir = path.join(tmp, "runs");

      const std = await captureCli([
        "init-run",
        "model-alpha",
        "--model",
        "claude-test",
        "--effort",
        "max",
        "--provider",
        "anthropic",
        "--agent",
        "custom-cli",
        "--tier",
        "standard",
        "--research-mode",
        "web",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(std.code, 0, std.stderr);
      assert.match(std.stdout, /Initialized litrpg-bench run/);

      const runDir = path.join(runsDir, "model-alpha");
      assert.equal(fs.existsSync(path.join(runDir, "run-config.json")), true);
      assert.equal(fs.existsSync(path.join(runDir, "scorecard.json")), true);
      assert.equal(
        fs.existsSync(path.join(runDir, "workspace", "BRIEF.md")),
        true,
      );
      assert.equal(
        fs.existsSync(path.join(runDir, "workspace", "manifest.template.json")),
        true,
      );
      // Fresh standalone git repo initialized inside workspace/ by default
      assert.equal(fs.existsSync(path.join(runDir, "workspace", ".git")), true);

      const cfg = validateJsonFile<RunConfig>(
        path.join(runDir, "run-config.json"),
        validateRunConfig,
      );
      assert.equal(cfg.result.valid, true, cfg.result.errors.join("\n"));
      assert.equal(cfg.data?.tier, "standard");
      assert.equal(cfg.data?.reasoning_effort, "max");
      assert.equal(cfg.data?.brief_file, "prompts/BRIEF.md");

      // Inspect renders Effort: max on the Model line when reasoning_effort is set
      const inspectAlpha = await captureCli(["inspect", runDir]);
      assert.equal(inspectAlpha.code, 0, inspectAlpha.stderr);
      assert.match(
        inspectAlpha.stdout,
        /Model:\s+claude-test \| Effort: max \| Tier: standard \| Research: web/,
      );

      const sc = validateJsonFile<Scorecard>(
        path.join(runDir, "scorecard.json"),
        validateScorecard,
      );
      assert.equal(sc.result.valid, true, sc.result.errors.join("\n"));

      // Duplicate without --force must fail
      const dup = await captureCli([
        "init-run",
        "model-alpha",
        "--model",
        "claude-test",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(dup.code, 1);
      assert.match(dup.stderr, /already exists/);

      // Quick tier selects BRIEF_QUICK.md and --no-git skips workspace .git
      const quick = await captureCli([
        "init-run",
        "model-quick",
        "--model",
        "fast-model",
        "--reasoning-effort",
        "high",
        "--tier",
        "quick",
        "--research-mode",
        "offline",
        "--no-git",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(quick.code, 0, quick.stderr);
      assert.equal(
        fs.existsSync(path.join(runsDir, "model-quick", "workspace", ".git")),
        false,
      );
      const qCfg = JSON.parse(
        fs.readFileSync(
          path.join(runsDir, "model-quick", "run-config.json"),
          "utf8",
        ),
      ) as RunConfig;
      assert.equal(qCfg.brief_file, "prompts/BRIEF_QUICK.md");
      assert.equal(qCfg.research_mode, "offline");
      assert.equal(qCfg.reasoning_effort, "high");

      // Run discovery includes examples when requested
      const found = discoverRuns({ runsDir, includeExamples: true });
      const names = found.map((p) => path.basename(p));
      assert.ok(names.includes("model-alpha"));
      assert.ok(names.includes("model-quick"));
      assert.ok(names.includes("sample-run"));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runs inspect summary, --json, and --write cleanly", async () => {
    const summary = await captureCli(["inspect", SAMPLE_RUN]);
    assert.equal(summary.code, 0, summary.stderr);
    assert.match(summary.stdout, /6\/6 covered/);
    assert.match(summary.stdout, /Anti-Slop Scanner: CLEAN/);

    const jsonRes = await captureCli(["inspect", SAMPLE_RUN, "--json"]);
    assert.equal(jsonRes.code, 0, jsonRes.stderr);
    const parsed = JSON.parse(jsonRes.stdout) as {
      run_id: string;
      pillar_coverage: { covered: number };
    };
    assert.equal(parsed.run_id, "sample-run");
    assert.equal(parsed.pillar_coverage.covered, 6);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-cli-inspect-"));
    try {
      const copyDir = path.join(tmp, "sample-run");
      fs.cpSync(SAMPLE_RUN, copyDir, { recursive: true });
      const writeRes = await captureCli(["inspect", copyDir, "--write"]);
      assert.equal(writeRes.code, 0, writeRes.stderr);
      assert.equal(fs.existsSync(path.join(copyDir, "inspection.json")), true);
      assert.match(writeRes.stdout, /Wrote/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("validates, renders, summarizes, and resets scorecards via score subcommand", async () => {
    const val = await captureCli(["score", SAMPLE_RUN, "--validate"]);
    assert.equal(val.code, 0, val.stderr);
    assert.match(val.stdout, /Scorecard VALID/);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-cli-score-"));
    try {
      const copyDir = path.join(tmp, "sample-run");
      fs.cpSync(SAMPLE_RUN, copyDir, { recursive: true });

      await captureCli(["inspect", copyDir, "--write"]);
      const ren = await captureCli(["score", copyDir, "--render-md"]);
      assert.equal(ren.code, 0, ren.stderr);
      const reviewMd = fs.readFileSync(path.join(copyDir, "REVIEW.md"), "utf8");
      assert.match(reviewMd, /Star-Glass Regressor/);
      assert.match(reviewMd, /Holistic Taste Score/);
      assert.match(reviewMd, /Objective Telemetry Snapshot/);

      const sum = await captureCli(["score", copyDir]);
      assert.equal(sum.code, 0, sum.stderr);
      assert.match(sum.stdout, /Holistic Taste Score: 8\.5/);

      const scPath = path.join(copyDir, "scorecard.json");
      const bad = JSON.parse(fs.readFileSync(scPath, "utf8")) as Record<
        string,
        unknown
      >;
      bad.holistic_taste_score = 99;
      fs.writeFileSync(scPath, JSON.stringify(bad), "utf8");

      const fail = await captureCli(["score", copyDir, "--validate"]);
      assert.equal(fail.code, 1);
      assert.match(fail.stderr, /out of bounds/);

      const reset = await captureCli(["score", copyDir, "--init", "--force"]);
      assert.equal(reset.code, 0, reset.stderr);
      const reval = await captureCli(["score", copyDir, "--validate"]);
      assert.equal(reval.code, 0, reval.stderr);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("executes all examples/sample-run TypeScript self_test_commands cleanly on Node 22", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-fixture-exec-"));
    try {
      const wsCopy = path.join(tmp, "workspace");
      fs.cpSync(path.join(SAMPLE_RUN, "workspace"), wsCopy, { recursive: true });

      const manifest = JSON.parse(
        fs.readFileSync(path.join(wsCopy, "manifest.json"), "utf8"),
      ) as { self_test_commands: string[] };
      assert.ok(manifest.self_test_commands.length >= 3);

      for (const cmd of manifest.self_test_commands) {
        const parts = cmd.split(/\s+/);
        assert.equal(parts[0], "node", `Expected node command, got: ${cmd}`);
        const out = execFileSync(process.execPath, parts.slice(1), {
          cwd: wsCopy,
          encoding: "utf8",
        });
        assert.ok(out.length > 0, `${cmd} produced empty output`);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
