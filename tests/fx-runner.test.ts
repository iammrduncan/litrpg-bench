/**
 * End-to-end fx.sh runner tests:
 * - Default `--isolation container` fails closed when sandbox image is absent
 * - `--permission-mode full-access` is refused in local mode without `--allow-host-full-access`
 * - Real `fx` (`fx doctor --json`) dry-run inside isolated ephemeral $HOME/$FX_HOME + fresh git repo
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { runCli } from "../src/cli.ts";
import { findFxBinary } from "../src/fx-runner.ts";
import { inspectRun } from "../src/inspector.ts";
import { validateJsonFile, validateRunConfig } from "../src/schemas.ts";
import type { IsolationReport, RunConfig } from "../src/types.ts";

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

describe("fx.sh runner isolation policies & real dry-run", () => {
  it("fails closed by default (--isolation container) when sandbox image is missing", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-fx-failclosed-"));
    try {
      const res = await captureCli([
        "run",
        "container-missing-test",
        "--model",
        "test-model",
        "--base-url",
        "http://127.0.0.1:11434/v1",
        "--auth",
        "none",
        "--sandbox-image",
        "litrpg-bench-nonexistent-image:test",
        "--runs-dir",
        path.join(tmp, "runs"),
        "--sandbox-root",
        path.join(tmp, "sandboxes"),
        "--dry-run",
      ]);
      assert.equal(res.code, 1);
      assert.match(res.stderr, /sandbox-build|--isolation local/i);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("refuses --permission-mode full-access in local mode without --allow-host-full-access", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-fx-perm-"));
    try {
      const res = await captureCli([
        "run",
        "perm-guard-test",
        "--model",
        "test-model",
        "--base-url",
        "http://127.0.0.1:11434/v1",
        "--auth",
        "none",
        "--isolation",
        "local",
        "--permission-mode",
        "full-access",
        "--runs-dir",
        path.join(tmp, "runs"),
        "--sandbox-root",
        path.join(tmp, "sandboxes"),
        "--dry-run",
      ]);
      assert.equal(res.code, 1);
      assert.match(res.stderr, /--allow-host-full-access/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runs real fx doctor --json isolated dry-run with fail_count === 0 and clean inspection audit", async () => {
    // Confirm local fx binary is available in this environment
    const fxPath = findFxBinary();
    assert.ok(fs.existsSync(fxPath));

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-fx-dry-"));
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");

      const res = await captureCli([
        "run",
        "verify-fx",
        "--model",
        "test-model",
        "--base-url",
        "http://127.0.0.1:11434/v1",
        "--auth",
        "none",
        "--tier",
        "quick",
        "--research-mode",
        "offline",
        "--isolation",
        "local",
        "--dry-run",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);

      assert.equal(res.code, 0, `${res.stdout}\n${res.stderr}`);
      assert.match(res.stdout, /\[DRY-RUN\] Run verify-fx finished \(exit=0\)/);
      assert.match(res.stdout, /fail=0/);

      const runDir = path.join(runsDir, "verify-fx");
      const cfg = validateJsonFile<RunConfig>(
        path.join(runDir, "run-config.json"),
        validateRunConfig,
      );
      assert.equal(cfg.result.valid, true, cfg.result.errors.join("\n"));
      assert.equal(cfg.data?.agent_harness, "fx.sh");
      assert.equal(cfg.data?.isolation_mode, "local");
      assert.ok(typeof cfg.data?.extra?.fx_version === "string");

      const isoPath = path.join(runDir, "audit", "isolation-report.json");
      assert.equal(fs.existsSync(isoPath), true);
      const iso = JSON.parse(
        fs.readFileSync(isoPath, "utf8"),
      ) as IsolationReport;
      assert.equal(iso.dry_run, true);
      assert.equal(iso.root_commit_intact, true);
      assert.equal(iso.zero_remotes, true);
      assert.equal(iso.integrity_passed, true);
      assert.equal(
        iso.blocked_commands_count,
        0,
        "fx doctor preflight must not trigger false-positive blocked commands",
      );
      assert.ok(iso.initial_commit_sha.length >= 40);
      assert.ok(iso.fx_doctor);
      assert.equal(iso.fx_doctor.fail_count, 0);
      assert.ok(iso.fx_doctor.pass_count >= 1);

      // Default (without --keep-sandbox) cleans up standalone sandbox after harvest
      assert.equal(
        fs.existsSync(path.join(sandboxRoot, "verify-fx")),
        false,
        "sandbox directory should be cleaned up when --keep-sandbox is not passed",
      );

      // Verify inspect reads audit/isolation-report.json and prints clean 0-blocked Isolation summary
      const report = inspectRun(runDir, { write: false });
      assert.ok(report.isolation);
      assert.equal(report.isolation.integrity_passed, true);
      assert.equal(report.isolation.blocked_commands_count, 0);

      const inspectCli = await captureCli(["inspect", runDir]);
      assert.equal(inspectCli.code, 0, inspectCli.stderr);
      assert.match(
        inspectCli.stdout,
        /Isolation: FX · LOCAL-SANDBOX \| Integrity: PASS.*Blocked Cmds: 0/,
      );

      // With --keep-sandbox, standalone sandbox directory is preserved after harvest
      const kept = await captureCli([
        "run",
        "verify-fx-kept",
        "--model",
        "test-model",
        "--base-url",
        "http://127.0.0.1:11434/v1",
        "--auth",
        "none",
        "--tier",
        "quick",
        "--research-mode",
        "offline",
        "--isolation",
        "local",
        "--dry-run",
        "--keep-sandbox",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(kept.code, 0, `${kept.stdout}\n${kept.stderr}`);
      assert.equal(
        fs.existsSync(path.join(sandboxRoot, "verify-fx-kept")),
        true,
        "sandbox directory should be preserved when --keep-sandbox is passed",
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
