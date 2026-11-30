/**
 * Unit tests for JSON Schemas and zero-dependency TypeScript contract validators.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { ARTIFACT_KEYS, RUBRIC_AXIS_KEYS, findRepoRoot } from "../src/config.ts";
import {
  isSafeRelativePath,
  loadSchema,
  resolveSafeWorkspacePath,
  validateJsonFile,
  validateManifest,
  validateRunConfig,
  validateScorecard,
} from "../src/schemas.ts";
import { defaultScorecard } from "../src/scoring.ts";
import type { RunConfig, RunManifest, Scorecard } from "../src/types.ts";

const REPO_ROOT = findRepoRoot();
const SAMPLE_RUN = path.join(REPO_ROOT, "examples", "sample-run");

describe("JSON Schema files", () => {
  it("loads all 3 schemas and declares Draft 2020-12", () => {
    for (const name of ["run-config", "run-manifest", "scorecard"]) {
      const schema = loadSchema(name);
      assert.equal(
        schema.$schema,
        "https://json-schema.org/draft/2020-12/schema",
      );
      assert.equal(schema.type, "object");
    }
  });

  it("validates examples/sample-run files cleanly", () => {
    const cfg = validateJsonFile<RunConfig>(
      path.join(SAMPLE_RUN, "run-config.json"),
      validateRunConfig,
    );
    assert.equal(cfg.result.valid, true, cfg.result.errors.join("\n"));

    const man = validateJsonFile<RunManifest>(
      path.join(SAMPLE_RUN, "workspace", "manifest.json"),
      validateManifest,
    );
    assert.equal(man.result.valid, true, man.result.errors.join("\n"));

    const sc = validateJsonFile<Scorecard>(
      path.join(SAMPLE_RUN, "scorecard.json"),
      validateScorecard,
    );
    assert.equal(sc.result.valid, true, sc.result.errors.join("\n"));
  });
});

describe("Safe workspace relative paths", () => {
  it("accepts clean workspace-relative POSIX paths", () => {
    for (const p of [
      "research/notes.md",
      "game/index.html",
      "book1.md",
      "a/b/c.json",
    ]) {
      const check = isSafeRelativePath(p);
      assert.equal(check.ok, true, `${p} should be valid: ${check.reason}`);
    }
  });

  it("rejects traversal, absolute paths, backslashes, and invalid types", () => {
    const badPaths: unknown[] = [
      "",
      "   ",
      " leading.md",
      "/etc/passwd",
      "../secret.txt",
      "writing/../../secret.txt",
      "writing\\windows.md",
      "C:drive/file.md",
      "bad\x00null.md",
      123,
    ];
    for (const bad of badPaths) {
      assert.equal(
        isSafeRelativePath(bad).ok,
        false,
        `${JSON.stringify(bad)} must be rejected`,
      );
    }
  });

  it("blocks symlink escapes out of workspace", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-path-"));
    try {
      const ws = path.join(tmp, "workspace");
      fs.mkdirSync(ws);
      const outside = path.join(tmp, "outside.txt");
      fs.writeFileSync(outside, "secret", "utf8");
      fs.symlinkSync(outside, path.join(ws, "escape.txt"));

      assert.throws(
        () => resolveSafeWorkspacePath(ws, "escape.txt"),
        /escapes workspace boundary/,
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("Contract validators", () => {
  it("validates run-config.json and catches bad fields", () => {
    const valid: RunConfig = {
      schema_version: "1.0",
      run_id: "test-model-01",
      model: "frontier-x",
      reasoning_effort: "max",
      tier: "standard",
      research_mode: "web",
      created_at: "2026-01-15T12:00:00Z",
      provider: "anthropic",
      agent_harness: "cli",
      notes: "",
      extra: { cost_usd: 4.2 },
    };
    assert.equal(validateRunConfig(valid).valid, true);

    const badEffort = validateRunConfig({ ...valid, reasoning_effort: 42 });
    assert.equal(badEffort.valid, false);
    assert.ok(badEffort.errors.some((e) => e.includes("reasoning_effort")));

    const bad = {
      ...valid,
      run_id: "../escape",
      tier: "ultra",
      research_mode: "telepathy",
      created_at: "yesterday",
      unexpected_key: 123,
    };
    const res = validateRunConfig(bad);
    assert.equal(res.valid, false);
    assert.ok(res.errors.length >= 5);
  });

  it("validates manifest.json, allows benign extra root keys, and rejects traversal", () => {
    const artifacts: Record<string, string> = {};
    for (const k of ARTIFACT_KEYS) {
      artifacts[k] = `dir/${k}.md`;
    }
    const valid = {
      schema_version: "1.0",
      run_id: "run-1",
      title: "Test Light Novel",
      logline: "A crisp hook.",
      subgenre_tags: ["isekai-light-novel", "manhwa"],
      artifacts,
      self_test_commands: ["node test.ts"],
      custom_agent_note: "extra root metadata allowed",
    };
    assert.equal(validateManifest(valid).valid, true);

    const brokenArtifacts = { ...artifacts };
    delete brokenArtifacts.playable_game_html;
    brokenArtifacts.research = "../../etc/passwd";
    const bad = {
      ...valid,
      subgenre_tags: [],
      artifacts: brokenArtifacts,
    };
    const res = validateManifest(bad);
    assert.equal(res.valid, false);
    const joined = res.errors.join("\n");
    assert.match(joined, /playable_game_html/);
    assert.match(joined, /artifacts\.research/);
    assert.match(joined, /subgenre_tags/);
  });

  it("validates scorecard.json bounds, axes, and types strictly", () => {
    const sc = defaultScorecard("demo-run");
    assert.equal(validateScorecard(sc).valid, true);

    const bad = structuredClone(sc) as unknown as Record<string, unknown>;
    const axes = bad.axes as Record<string, { score: unknown; notes: string }>;
    axes[RUBRIC_AXIS_KEYS[0]].score = 10.5;
    axes[RUBRIC_AXIS_KEYS[1]].score = -1;
    axes[RUBRIC_AXIS_KEYS[2]].score = true;
    bad.holistic_taste_score = 11;
    bad.status = "invalid";
    bad.reviewed_at = "not-a-date";

    const res = validateScorecard(bad);
    assert.equal(res.valid, false);
    assert.ok(res.errors.length >= 6);

    const badAxes = structuredClone(sc) as unknown as {
      axes: Record<string, unknown>;
    };
    delete badAxes.axes.playable_game_demo;
    badAxes.axes.made_up_axis = { score: 5, notes: "" };
    const axisRes = validateScorecard(badAxes);
    assert.equal(axisRes.valid, false);
    const joined = axisRes.errors.join("\n");
    assert.match(joined, /playable_game_demo/);
    assert.match(joined, /made_up_axis/);
  });
});
