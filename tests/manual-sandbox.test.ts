/**
 * End-to-end tests for Track B ToS-compliant interactive sandboxes
 * (`sandbox-start`, `sandbox-enter` env/guardrails, `sandbox-export`, and kickoff presets).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { runCli } from "../src/cli.ts";
import { isolatedGitEnv } from "../src/isolation.ts";
import {
  buildLocalInteractiveEnv,
  formatSandboxEnterBanner,
  loadSandboxSession,
  renderKickoffPrompt,
} from "../src/manual-sandbox.ts";
import { validateJsonFile, validateRunConfig } from "../src/schemas.ts";
import type {
  InspectionReport,
  IsolationReport,
  RunConfig,
} from "../src/types.ts";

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

describe("Kickoff prompt presets (Track B interactive agents)", () => {
  it("generates tailored prefixes for all 6 presets (including omp) and honors custom --prompt-prefix", () => {
    const agy = renderKickoffPrompt({
      agent: "agy",
      tier: "standard",
      researchMode: "web",
    });
    assert.ok(agy.startsWith("/swarm /goal "));
    assert.match(agy, /BRIEF\.md/);
    assert.match(agy, /manifest\.json/);
    assert.match(agy, /self_test_commands/);
    assert.equal(agy.includes(".."), false);

    const claude = renderKickoffPrompt({
      agent: "claude-code",
      tier: "quick",
      researchMode: "offline",
    });
    assert.ok(claude.startsWith("/goal "));
    assert.match(claude, /offline/);

    const codex = renderKickoffPrompt({
      agent: "codex",
      tier: "marathon",
      researchMode: "web",
    });
    assert.ok(codex.startsWith("/goal "));

    const opencode = renderKickoffPrompt({
      agent: "opencode",
      tier: "standard",
      researchMode: "web",
    });
    assert.equal(opencode.startsWith("/"), false);

    const omp = renderKickoffPrompt({
      agent: "omp",
      tier: "standard",
      researchMode: "web",
    });
    assert.equal(omp.startsWith("/"), false);
    assert.match(omp, /BRIEF\.md/);

    const generic = renderKickoffPrompt({
      agent: "generic",
      tier: "standard",
      researchMode: "offline",
    });
    assert.equal(generic.startsWith("/"), false);

    const custom = renderKickoffPrompt({
      agent: "omp",
      tier: "quick",
      researchMode: "web",
      promptPrefix: "/custom-loop",
    });
    assert.ok(custom.startsWith("/custom-loop "));
  });
});

describe("Interactive sandbox lifecycle (sandbox-start -> candidate work -> sandbox-export)", () => {
  it("provisions isolated repo, writes KICKOFF_PROMPT.txt & session, audits commits, exports cleanly, and cleans sandbox", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-manual-sb-"));
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");

      // 1) sandbox-start for agy
      const startRes = await captureCli([
        "sandbox-start",
        "agy-test-run",
        "--agent",
        "agy",
        "--model",
        "gemini-3-pro",
        "--provider",
        "google",
        "--tier",
        "quick",
        "--research-mode",
        "web",
        "--isolation",
        "local",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(startRes.code, 0, startRes.stderr);
      assert.match(startRes.stdout, /\/swarm \/goal/);
      const expectedRunDir = path.join(runsDir, "agy-test-run");
      assert.ok(
        startRes.stdout.includes(`npm run cli -- sandbox-enter ${expectedRunDir}`),
        "custom --runs-dir and npm run cli -- should be used in sandbox-enter command",
      );
      assert.ok(
        startRes.stdout.includes(`npm run cli -- watch ${expectedRunDir}`),
        "npm run cli -- should be used in watch command",
      );
      assert.ok(
        startRes.stdout.includes(`npm run cli -- sandbox-export ${expectedRunDir}`),
        "custom --runs-dir and npm run cli -- should be used in sandbox-export command",
      );

      const runDir = path.join(runsDir, "agy-test-run");
      const kickoffPath = path.join(runDir, "KICKOFF_PROMPT.txt");
      assert.equal(fs.existsSync(kickoffPath), true);
      const kickoffText = fs.readFileSync(kickoffPath, "utf8");
      assert.ok(kickoffText.startsWith("/swarm /goal "));

      // Validate run-config.json
      const cfg = validateJsonFile<RunConfig>(
        path.join(runDir, "run-config.json"),
        validateRunConfig,
      );
      assert.equal(cfg.result.valid, true, cfg.result.errors.join("\n"));
      assert.equal(cfg.data?.agent_harness, "agy");
      assert.equal(cfg.data?.isolation_mode, "local");

      // Validate sandbox-session.json
      const session = loadSandboxSession(runDir);
      assert.equal(session.status, "active");
      assert.equal(session.agent_preset, "agy");
      assert.equal(session.run_id, "agy-test-run");
      assert.equal(fs.existsSync(session.enter_script_path), true);

      // Sandbox repo must contain ONLY baseline files (never KICKOFF_PROMPT.txt or run-config.json!)
      const repoFiles = fs.readdirSync(session.sandbox_repo).sort();
      assert.deepEqual(repoFiles, [
        ".git",
        ".gitignore",
        "BRIEF.md",
        "manifest.template.json",
      ]);

      // Local interactive env strips GITHUB_TOKEN/GH_TOKEN and enforces GIT_ALLOW_PROTOCOL (`https` in web mode) + shim-bin
      const localEnv = buildLocalInteractiveEnv(session);
      assert.equal(localEnv.GIT_ALLOW_PROTOCOL, "https");
      assert.equal(localEnv.GITHUB_TOKEN, undefined);
      assert.equal(localEnv.GH_TOKEN, undefined);
      assert.ok(localEnv.PATH.startsWith(`${session.sandbox_shim_bin}:`));

      // Offline session must enforce GIT_ALLOW_PROTOCOL=none
      const offlineEnv = buildLocalInteractiveEnv({
        ...session,
        research_mode: "offline",
      });
      assert.equal(offlineEnv.GIT_ALLOW_PROTOCOL, "none");

      // 2) Simulate candidate writing a file + local git commit inside sandbox repo
      fs.mkdirSync(path.join(session.sandbox_repo, "research"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(session.sandbox_repo, "research", "genre-study.md"),
        "# Genre Research\n\nJapanese Light Novel and Korean Manhwa craft notes.\n",
        "utf8",
      );
      execFileSync("git", ["add", "research/genre-study.md"], {
        cwd: session.sandbox_repo,
        env: isolatedGitEnv(),
        stdio: "pipe",
      });
      execFileSync("git", ["commit", "-m", "feat: add Pillar 1 research"], {
        cwd: session.sandbox_repo,
        env: isolatedGitEnv(),
        stdio: "pipe",
      });

      // 3) sandbox-export audits, harvests workspace + bundle, inspects, and cleans up temp sandbox
      const exportRes = await captureCli([
        "sandbox-export",
        "agy-test-run",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(exportRes.code, 0, `${exportRes.stdout}\n${exportRes.stderr}`);
      assert.match(exportRes.stdout, /Exported interactive sandbox 'agy-test-run'/);
      assert.match(exportRes.stdout, /INTERACTIVE \(agy\) · LOCAL-SANDBOX/);
      assert.match(exportRes.stdout, /Integrity:\s+PASS/);

      const exportedSession = loadSandboxSession(runDir);
      assert.equal(exportedSession.status, "exported");
      assert.ok(exportedSession.exported_at);

      const iso = JSON.parse(
        fs.readFileSync(
          path.join(runDir, "audit", "isolation-report.json"),
          "utf8",
        ),
      ) as IsolationReport;
      assert.equal(iso.execution_mode, "manual-interactive");
      assert.equal(iso.agent_preset, "agy");
      assert.equal(iso.integrity_passed, true);
      assert.equal(iso.root_commit_intact, true);
      assert.equal(iso.zero_remotes, true);
      assert.equal(iso.commit_count, 2);
      assert.equal(iso.blocked_commands_count, 0);

      assert.equal(
        fs.existsSync(path.join(runDir, "audit", "workspace.bundle")),
        true,
      );
      assert.equal(
        fs.existsSync(
          path.join(runDir, "workspace", "research", "genre-study.md"),
        ),
        true,
      );
      assert.equal(fs.existsSync(path.join(runDir, "workspace", ".git")), false);

      const inspection = JSON.parse(
        fs.readFileSync(path.join(runDir, "inspection.json"), "utf8"),
      ) as InspectionReport;
      assert.equal(inspection.isolation?.execution_mode, "manual-interactive");
      assert.equal(inspection.isolation?.agent_preset, "agy");

      // Automatic sandbox cleanup when --keep-sandbox is not passed
      assert.equal(fs.existsSync(session.sandbox_root), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("preserves sandbox directory when sandbox-export receives --keep-sandbox", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-manual-keep-"));
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");

      const startRes = await captureCli([
        "sandbox-start",
        "claude-keep-run",
        "--agent",
        "claude-code",
        "--model",
        "claude-opus-4-6",
        "--tier",
        "quick",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(startRes.code, 0, startRes.stderr);

      const runDir = path.join(runsDir, "claude-keep-run");
      const session = loadSandboxSession(runDir);

      // Export passing direct runDir path + --keep-sandbox
      const exp = await captureCli(["sandbox-export", runDir, "--keep-sandbox"]);
      assert.equal(exp.code, 0, exp.stderr);
      assert.equal(fs.existsSync(session.sandbox_root), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("prints guide BEFORE spawning shell on --enter and honestly downgrades container->local override", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-manual-enter-"));
    const prevShell = process.env.SHELL;
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");
      const orderLog = path.join(tmp, "order.log");

      // Fake fast SHELL script that records when the shell executed
      const fakeShell = path.join(tmp, "fake-shell.sh");
      fs.writeFileSync(
        fakeShell,
        `#!/bin/sh\necho "SHELL_ENTERED" >> ${JSON.stringify(orderLog)}\nexit 0\n`,
        { encoding: "utf8", mode: 0o755 },
      );
      process.env.SHELL = fakeShell;

      // 1) Verify sandbox-start --enter prints guide BEFORE entering the shell
      const observedEvents: string[] = [];
      const code = await runCli(
        [
          "sandbox-start",
          "enter-order-run",
          "--agent",
          "codex",
          "--model",
          "gpt-5-codex",
          "--tier",
          "quick",
          "--isolation",
          "local",
          "--enter",
          "--runs-dir",
          runsDir,
          "--sandbox-root",
          sandboxRoot,
        ],
        {
          stdout: (line) => {
            if (line.includes("BEGIN KICKOFF_PROMPT.txt")) {
              observedEvents.push(
                fs.existsSync(orderLog) ? "GUIDE_AFTER_SHELL" : "GUIDE_BEFORE_SHELL",
              );
            }
          },
          stderr: () => {},
        },
      );
      assert.equal(code, 0);
      assert.deepEqual(observedEvents, ["GUIDE_BEFORE_SHELL"]);
      assert.match(fs.readFileSync(orderLog, "utf8"), /SHELL_ENTERED/);

      // 2) Verify sandbox-enter --isolation local honestly downgrades a container session
      const startContainer = await captureCli([
        "sandbox-start",
        "downgrade-run",
        "--agent",
        "claude-code",
        "--model",
        "claude-opus-4-6",
        "--tier",
        "quick",
        "--isolation",
        "container",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(startContainer.code, 0, startContainer.stderr);

      const downgradeRunDir = path.join(runsDir, "downgrade-run");
      const containerSession = loadSandboxSession(downgradeRunDir);
      assert.equal(containerSession.isolation_mode, "container");

      // Verify container enter banner clearly separates in-container harnesses (including omp) vs host sandbox-export
      const banner = formatSandboxEnterBanner(
        containerSession,
        downgradeRunDir,
        "container",
      );
      assert.match(banner, /pre-installed harnesses: claude, codex, opencode, omp, gemini, fx/);
      assert.match(banner, /`claude`/);
      assert.match(banner, /type `exit`.*HOST:/s);
      assert.ok(banner.includes(`npm run cli -- sandbox-export ${downgradeRunDir}`));

      // Verify omp preset banner recommends `omp`
      const ompBanner = formatSandboxEnterBanner(
        { ...containerSession, agent_preset: "omp" },
        downgradeRunDir,
        "container",
      );
      assert.match(ompBanner, /`omp`/);

      const enterLocal = await captureCli([
        "sandbox-enter",
        "downgrade-run",
        "--runs-dir",
        runsDir,
        "--isolation",
        "local",
      ]);
      assert.equal(enterLocal.code, 0, enterLocal.stderr);

      const downgradedSession = loadSandboxSession(downgradeRunDir);
      assert.equal(downgradedSession.isolation_mode, "local");
      assert.equal(downgradedSession.sandbox_image, null);

      const exported = await captureCli([
        "sandbox-export",
        "downgrade-run",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(exported.code, 0, exported.stderr);
      const iso = JSON.parse(
        fs.readFileSync(
          path.join(downgradeRunDir, "audit", "isolation-report.json"),
          "utf8",
        ),
      ) as IsolationReport;
      assert.equal(iso.container_enforced, false);
      assert.equal(iso.backend, "local");
      assert.equal(iso.isolation_requested, "local");
    } finally {
      if (prevShell === undefined) {
        delete process.env.SHELL;
      } else {
        process.env.SHELL = prevShell;
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
