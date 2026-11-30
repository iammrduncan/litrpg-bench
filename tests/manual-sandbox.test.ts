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
  discoverSandboxSessions,
  formatSandboxEnterBanner,
  formatSandboxListTable,
  formatSandboxStopSummary,
  loadSandboxSession,
  matchSandboxContainers,
  parseContainerPsOutput,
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
        "--effort",
        "max",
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
      assert.match(startRes.stdout, /Effort: max/);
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
      assert.equal(cfg.data?.reasoning_effort, "max");

      // Validate sandbox-session.json
      const session = loadSandboxSession(runDir);
      assert.equal(session.status, "active");
      assert.equal(session.agent_preset, "agy");
      assert.equal(session.run_id, "agy-test-run");
      assert.equal(session.reasoning_effort, "max");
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

describe("Container listing & stopping helpers (sandbox-list / sandbox-stop)", () => {
  it("parses Podman JSON array & Docker NDJSON, filters benchmark containers, and infers legacy run IDs", () => {
    const podmanRaw = JSON.stringify([
      {
        Id: "a1b2c3d4e5f600112233445566778899aabbccddeeff00112233445566778899",
        Names: ["litrpg-bench-claude-run-2-deadbe"],
        Image: "localhost/litrpg-bench-fx-sandbox:latest",
        State: "running",
        Status: "Up 14 minutes",
        CreatedAt: "2026-11-30T18:00:00Z",
        Labels: {
          "litrpg-bench": "1",
          "litrpg-bench.run_id": "claude-run-2",
          "litrpg-bench.mode": "interactive",
        },
        Mounts: ["/tmp/litrpg-bench-sandboxes/claude-run-2/repo"],
      },
      {
        // Legacy pre-label container identified by sandbox image + mount path
        Id: "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff",
        Names: ["focused_curie"],
        Image: "localhost/litrpg-bench-fx-sandbox:latest",
        State: "running",
        Status: "Up 3 hours",
        Created: 1764525600,
        Labels: null,
        Mounts: [
          "/tmp/litrpg-bench-sandboxes/legacy-run-1/repo",
          "/root/github/litrpg-bench/runs/legacy-run-1/audit",
        ],
      },
      {
        // Unrelated host container that MUST be excluded
        Id: "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
        Names: ["my-postgres"],
        Image: "docker.io/library/postgres:16",
        State: "running",
        Status: "Up 4 days",
        Labels: { app: "db" },
        Mounts: ["/var/lib/postgresql/data"],
      },
    ]);

    const podmanList = parseContainerPsOutput(podmanRaw, "podman");
    assert.equal(podmanList.length, 2);
    assert.equal(podmanList[0].short_id, "a1b2c3d4e5f6");
    assert.equal(podmanList[0].run_id, "claude-run-2");
    assert.equal(podmanList[0].mode, "interactive");
    assert.equal(podmanList[0].runtime, "podman");

    assert.equal(podmanList[1].short_id, "112233445566");
    assert.equal(podmanList[1].run_id, "legacy-run-1");
    assert.equal(podmanList[1].name, "focused_curie");

    const dockerNdjson = [
      JSON.stringify({
        ID: "99887766554433221100ffeeddccbbaa",
        Names: "litrpg-bench-codex-run-1-beef01",
        Image: "litrpg-bench-fx-sandbox:latest",
        State: "running",
        Status: "Up 5 minutes",
        CreatedAt: "2026-11-30 18:45:00 +0000 UTC",
        Labels: "litrpg-bench=1,litrpg-bench.run_id=codex-run-1,litrpg-bench.mode=fx",
        Mounts: "/tmp/litrpg-bench-sandboxes/codex-run-1/repo",
      }),
      JSON.stringify({
        ID: "00000000000000000000000000000000",
        Names: "nginx-proxy",
        Image: "nginx:alpine",
        State: "running",
        Status: "Up 2 days",
        Labels: "role=web",
        Mounts: "",
      }),
    ].join("\n");

    const dockerList = parseContainerPsOutput(dockerNdjson, "docker");
    assert.equal(dockerList.length, 1);
    assert.equal(dockerList[0].run_id, "codex-run-1");
    assert.equal(dockerList[0].mode, "fx");
    assert.equal(dockerList[0].runtime, "docker");

    // Matching for sandbox-stop: run ID, short/prefix container ID, name, and --all
    const combined = [...podmanList, ...dockerList];
    assert.deepEqual(
      matchSandboxContainers(combined, "claude-run-2", false).map((c) => c.short_id),
      ["a1b2c3d4e5f6"],
    );
    assert.deepEqual(
      matchSandboxContainers(combined, "legacy-run-1", false).map((c) => c.short_id),
      ["112233445566"],
    );
    assert.deepEqual(
      matchSandboxContainers(combined, "998877", false).map((c) => c.run_id),
      ["codex-run-1"],
    );
    assert.deepEqual(
      matchSandboxContainers(combined, "focused_curie", false).map((c) => c.short_id),
      ["112233445566"],
    );
    assert.equal(matchSandboxContainers(combined, undefined, true).length, 3);
    assert.equal(matchSandboxContainers(combined, "nonexistent", false).length, 0);

    // Table and stop summary formatting
    const table = formatSandboxListTable(
      {
        runtimes_checked: ["podman", "docker"],
        containers: combined,
        sessions: [],
        warnings: [],
      },
      { all: false, runsDir: "runs" },
    );
    assert.match(table, /CONTAINER ID/);
    assert.match(table, /claude-run-2/);
    assert.match(table, /legacy-run-1/);
    assert.match(table, /codex-run-1/);

    const stopText = formatSandboxStopSummary({
      runtimes_checked: ["podman"],
      action: "stop",
      target: "claude-run-2",
      all: false,
      matched: 1,
      stopped: [
        {
          id: podmanList[0].id,
          short_id: podmanList[0].short_id,
          name: podmanList[0].name,
          run_id: podmanList[0].run_id,
          runtime: "podman",
          action: "stop",
        },
      ],
      errors: [],
    });
    assert.match(stopText, /Stopped a1b2c3d4e5f6 \(run=claude-run-2/);

    const emptyStop = formatSandboxStopSummary({
      runtimes_checked: ["podman"],
      action: "kill",
      target: "missing-run",
      all: false,
      matched: 0,
      stopped: [],
      errors: [],
    });
    assert.match(emptyStop, /No running litrpg-bench containers found matching "missing-run"/);
  });

  it("discovers active/all sandbox sessions and validates sandbox-list & sandbox-stop CLI flags", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-sblist-"));
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");

      // Create one active session and one exported session
      const s1 = await captureCli([
        "sandbox-start",
        "active-sess-1",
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
      assert.equal(s1.code, 0, s1.stderr);

      const s2 = await captureCli([
        "sandbox-start",
        "exported-sess-2",
        "--agent",
        "codex",
        "--model",
        "gpt-5-codex",
        "--tier",
        "quick",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(s2.code, 0, s2.stderr);

      const exp2 = await captureCli([
        "sandbox-export",
        "exported-sess-2",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(exp2.code, 0, exp2.stderr);

      const activeOnly = discoverSandboxSessions(runsDir, false);
      assert.deepEqual(
        activeOnly.map((s) => s.run_id),
        ["active-sess-1"],
      );
      assert.equal(activeOnly[0].sandbox_exists, true);

      const allSessions = discoverSandboxSessions(runsDir, true);
      assert.equal(allSessions.length, 2);
      assert.equal(allSessions[0].run_id, "active-sess-1");
      assert.equal(allSessions[1].run_id, "exported-sess-2");
      assert.equal(allSessions[1].sandbox_exists, false);

      // CLI --help checks
      const listHelp = await captureCli(["sandbox-list", "--help"]);
      assert.equal(listHelp.code, 0);
      assert.match(listHelp.stdout, /--all/);
      assert.match(listHelp.stdout, /--json/);
      assert.match(listHelp.stdout, /--runs-dir/);
      assert.match(listHelp.stdout, /--runtime/);

      const stopHelp = await captureCli(["sandbox-stop", "--help"]);
      assert.equal(stopHelp.code, 0);
      assert.match(stopHelp.stdout, /--all/);
      assert.match(stopHelp.stdout, /--force/);
      assert.match(stopHelp.stdout, /--runtime/);

      // CLI sandbox-list --json returns valid JSON with discovered active session
      const listJson = await captureCli([
        "sandbox-list",
        "--json",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(listJson.code, 0, listJson.stderr);
      const parsed = JSON.parse(listJson.stdout) as {
        sessions: Array<{ run_id: string }>;
        containers: unknown[];
      };
      assert.deepEqual(
        parsed.sessions.map((s) => s.run_id),
        ["active-sess-1"],
      );

      // CLI argument validation for sandbox-stop and sandbox-list
      const stopNoArgs = await captureCli(["sandbox-stop"]);
      assert.equal(stopNoArgs.code, 2);
      assert.match(stopNoArgs.stderr, /--all/);

      const stopBoth = await captureCli(["sandbox-stop", "active-sess-1", "--all"]);
      assert.equal(stopBoth.code, 2);
      assert.match(stopBoth.stderr, /cannot combine/i);

      const stopBadRuntime = await captureCli([
        "sandbox-stop",
        "--all",
        "--runtime",
        "lxc",
      ]);
      assert.equal(stopBadRuntime.code, 2);
      assert.match(stopBadRuntime.stderr, /invalid --runtime/i);

      const listBadRuntime = await captureCli(["sandbox-list", "--runtime", "lxc"]);
      assert.equal(listBadRuntime.code, 2);
      assert.match(listBadRuntime.stderr, /invalid --runtime/i);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
