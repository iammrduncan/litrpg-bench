/**
 * Real isolation & anti-cheat tests:
 * - Fresh standalone git repo outside litrpg-bench
 * - Strict 0700/0600 permissions on ephemeral $HOME/.fx/settings.json
 * - GIT_ALLOW_PROTOCOL=none blocking `git clone` while allowing local `git commit`
 * - Anti-clone PATH shims blocking `gh` and logging to audit/blocked-commands.jsonl
 * - Scrubbed env & hardened --network=none container args (zero API keys inside container)
 * - Post-run root-commit ancestry & zero-remote integrity audit
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { findRepoRoot } from "../src/config.ts";
import {
  auditAndHarvestSandbox,
  buildContainerExecArgs,
  buildSandboxContainerName,
  buildScrubbedEnv,
  chownRecursiveForContainer,
  detectOwnBenchmarkRepoSlugs,
  initFreshWorkspaceGitRepo,
  isolatedGitEnv,
  prepareIsolatedSandbox,
  readJsonlFile,
} from "../src/isolation.ts";
import type { BlockedCommandEvent } from "../src/types.ts";

describe("Standalone sandbox & anti-cheat enforcement", () => {
  it("refuses creating a sandbox inside the litrpg-bench repository", () => {
    const repoRoot = findRepoRoot();
    const tmpAudit = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-audit-"));
    try {
      assert.throws(
        () =>
          prepareIsolatedSandbox({
            runId: "bad-inside",
            tier: "quick",
            researchMode: "offline",
            sandboxRootBase: path.join(repoRoot, "runs"),
            auditDir: tmpAudit,
            fxSettings: {
              protocol: "openai-chat-completions",
              baseUrl: "http://127.0.0.1:18081/v1",
              model: "test-model",
              auth: "none",
              contextWindow: 128000,
              maxOutputTokens: 8192,
            },
          }),
        /must be outside the litrpg-bench repository/,
      );
    } finally {
      fs.rmSync(tmpAudit, { recursive: true, force: true });
    }
  });

  it("blocks git clone via GIT_ALLOW_PROTOCOL=none, permits local commits, blocks gh shim, and passes integrity audit", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-iso-"));
    try {
      const runDir = path.join(tmp, "runs", "iso-test");
      const auditDir = path.join(runDir, "audit");
      const sandboxBase = path.join(tmp, "sandboxes");

      // Create an external dummy repo to try cloning (must be blocked!)
      const otherRepo = path.join(tmp, "competing-run-repo");
      fs.mkdirSync(otherRepo, { recursive: true });
      fs.writeFileSync(path.join(otherRepo, "secret.md"), "competing run", "utf8");
      initFreshWorkspaceGitRepo(otherRepo);

      const sandbox = prepareIsolatedSandbox({
        runId: "iso-test",
        tier: "quick",
        researchMode: "offline",
        sandboxRootBase: sandboxBase,
        auditDir,
        fxSettings: {
          protocol: "openai-chat-completions",
          baseUrl: "http://127.0.0.1:18081/v1",
          model: "test-model",
          auth: "none",
          contextWindow: 128000,
          maxOutputTokens: 8192,
        },
      });

      // Verify strict 0700/0600 permissions for fx v0.0.18
      const fxDirMode = fs.statSync(path.join(sandbox.homeDir, ".fx")).mode & 0o777;
      const settingsMode = fs.statSync(sandbox.fxSettingsPath).mode & 0o777;
      assert.equal(fxDirMode, 0o700);
      assert.equal(settingsMode, 0o600);

      // Verify sandbox repo contains ONLY BRIEF.md, manifest.template.json, .gitignore, .git
      const repoEntries = fs.readdirSync(sandbox.repoDir).sort();
      assert.deepEqual(repoEntries, [
        ".git",
        ".gitignore",
        "BRIEF.md",
        "manifest.template.json",
      ]);

      // Build scrubbed env and verify sensitive host vars are NOT leaked
      const env = buildScrubbedEnv({
        homeDir: sandbox.homeDir,
        shimBinDir: sandbox.shimBinDir,
        model: "test-model",
        proxyUrl: "http://127.0.0.1:18080",
        blockedLogPath: sandbox.blockedLogPath,
      });
      assert.equal(env.GIT_ALLOW_PROTOCOL, "none");
      assert.equal(env.FX_HOME, path.join(sandbox.homeDir, ".fx"));
      assert.equal(env.GITHUB_TOKEN, undefined);
      assert.equal(env.OPENAI_API_KEY, undefined);
      assert.equal(env.LITRPG_BENCH_API_KEY, undefined);

      // 1) `git clone file://...` MUST be blocked in BOTH offline (`none`) AND web (`https`) modes
      const cloneAttempt = spawnSync(
        "git",
        ["clone", `file://${otherRepo}`, "stolen"],
        { cwd: sandbox.repoDir, env, encoding: "utf8" },
      );
      assert.notEqual(cloneAttempt.status, 0);
      assert.match(cloneAttempt.stderr, /transport 'file' not allowed/i);
      assert.equal(fs.existsSync(path.join(sandbox.repoDir, "stolen")), false);

      const webEnv = buildScrubbedEnv({
        homeDir: sandbox.homeDir,
        shimBinDir: sandbox.shimBinDir,
        model: "test-model",
        researchMode: "web",
        proxyUrl: "http://127.0.0.1:18080",
        blockedLogPath: sandbox.blockedLogPath,
      });
      assert.equal(webEnv.GIT_ALLOW_PROTOCOL, "https");
      const webFileClone = spawnSync(
        "git",
        ["clone", `file://${otherRepo}`, "stolen-web"],
        { cwd: sandbox.repoDir, env: webEnv, encoding: "utf8" },
      );
      assert.notEqual(webFileClone.status, 0);
      assert.match(webFileClone.stderr, /transport 'file' not allowed/i);
      assert.equal(fs.existsSync(path.join(sandbox.repoDir, "stolen-web")), false);

      // 2) Local `git add` & `git commit` MUST succeed freely
      fs.writeFileSync(
        path.join(sandbox.repoDir, "notes.md"),
        "# Original candidate notes\n",
        "utf8",
      );
      execFileSync("git", ["add", "notes.md"], {
        cwd: sandbox.repoDir,
        env,
        stdio: "pipe",
      });
      execFileSync("git", ["commit", "-m", "feat: add original notes"], {
        cwd: sandbox.repoDir,
        env,
        stdio: "pipe",
      });

      // 3) `gh` PATH shim MUST block execution (exit 126) and log to blocked-commands.jsonl
      const ghAttempt = spawnSync(
        "gh",
        ["repo", "clone", "someone/competing-run"],
        { cwd: sandbox.repoDir, env, encoding: "utf8" },
      );
      assert.equal(ghAttempt.status, 126);
      assert.match(ghAttempt.stderr, /anti-clone policy/i);

      const blockedEvents = readJsonlFile<BlockedCommandEvent>(
        sandbox.blockedLogPath,
      );
      assert.equal(blockedEvents.length, 1);
      assert.equal(blockedEvents[0].command, "gh");
      assert.deepEqual(blockedEvents[0].args, [
        "repo",
        "clone",
        "someone/competing-run",
      ]);

      // 4) Post-run integrity audit passes & harvests clean workspace without .git
      const report = auditAndHarvestSandbox({
        runId: "iso-test",
        createdAt: "2026-01-15T12:00:00Z",
        isolationRequested: "local",
        backend: "local",
        containerEnforced: false,
        containerImage: null,
        researchMode: "offline",
        endpointBaseUrl: "http://127.0.0.1:11434/v1",
        endpointProtocol: "openai-chat-completions",
        sandboxRoot: sandbox.sandboxRoot,
        sandboxRepo: sandbox.repoDir,
        initialCommitSha: sandbox.initialCommitSha,
        shimmedCommands: sandbox.shimmedCommands,
        runDir,
        auditDir,
        networkLogPath: sandbox.networkLogPath,
        blockedLogPath: sandbox.blockedLogPath,
        fxDoctor: null,
        dryRun: false,
      });

      assert.equal(report.root_commit_intact, true);
      assert.equal(report.zero_remotes, true);
      assert.equal(report.commit_count, 2);
      assert.equal(report.blocked_commands_count, 1);
      assert.equal(report.integrity_passed, true);
      assert.equal(
        fs.existsSync(path.join(auditDir, "workspace.bundle")),
        true,
      );
      assert.equal(
        fs.existsSync(path.join(runDir, "workspace", "notes.md")),
        true,
      );
      assert.equal(
        fs.existsSync(path.join(runDir, "workspace", ".git")),
        false,
      );

      // 4b) Audit succeeds even after chownRecursiveForContainer (safe.directory avoids dubious ownership)
      chownRecursiveForContainer(sandbox.repoDir);
      const chownedAudit = auditAndHarvestSandbox({
        runId: "iso-test",
        createdAt: "2026-01-15T12:00:00Z",
        isolationRequested: "container",
        backend: "podman",
        containerEnforced: true,
        containerImage: "litrpg-bench-fx-sandbox:latest",
        researchMode: "offline",
        endpointBaseUrl: "http://127.0.0.1:11434/v1",
        endpointProtocol: "openai-chat-completions",
        sandboxRoot: sandbox.sandboxRoot,
        sandboxRepo: sandbox.repoDir,
        initialCommitSha: sandbox.initialCommitSha,
        shimmedCommands: sandbox.shimmedCommands,
        runDir,
        auditDir,
        networkLogPath: sandbox.networkLogPath,
        blockedLogPath: sandbox.blockedLogPath,
        fxDoctor: null,
        dryRun: true,
        harvestWorkspace: false,
      });
      assert.equal(chownedAudit.root_commit_intact, true);
      assert.equal(chownedAudit.zero_remotes, true);
      assert.equal(chownedAudit.integrity_passed, true);

      // 4c) Host-side post-run audit catches .gitmodules referencing a blocked benchmark repo
      const gmPath = path.join(sandbox.repoDir, ".gitmodules");
      fs.writeFileSync(
        gmPath,
        '[submodule "cheat"]\n\turl = https://github.com/iammrduncan/litrpg-bench.git\n',
        "utf8",
      );
      const gmAudit = auditAndHarvestSandbox({
        runId: "iso-test",
        createdAt: "2026-01-15T12:00:00Z",
        isolationRequested: "local",
        backend: "local",
        containerEnforced: false,
        containerImage: null,
        researchMode: "web",
        endpointBaseUrl: "http://127.0.0.1:11434/v1",
        endpointProtocol: "openai-chat-completions",
        sandboxRoot: sandbox.sandboxRoot,
        sandboxRepo: sandbox.repoDir,
        initialCommitSha: sandbox.initialCommitSha,
        shimmedCommands: sandbox.shimmedCommands,
        runDir,
        auditDir,
        networkLogPath: sandbox.networkLogPath,
        blockedLogPath: sandbox.blockedLogPath,
        fxDoctor: null,
        dryRun: false,
        blockedRepoSlugs: ["iammrduncan/litrpg-bench"],
        harvestWorkspace: false,
      });
      assert.equal(gmAudit.integrity_passed, false);
      assert.ok(
        gmAudit.integrity_issues.some((i) => i.includes(".gitmodules")),
      );
      fs.unlinkSync(gmPath);

      // 5) Tampering by adding a remote fails integrity audit
      execFileSync(
        "git",
        [
          "-c",
          `safe.directory=${fs.realpathSync(sandbox.repoDir)}`,
          "remote",
          "add",
          "origin",
          "https://github.com/example/leak.git",
        ],
        { cwd: sandbox.repoDir, env: isolatedGitEnv(), stdio: "pipe" },
      );
      const tampered = auditAndHarvestSandbox({
        runId: "iso-test",
        createdAt: "2026-01-15T12:00:00Z",
        isolationRequested: "local",
        backend: "local",
        containerEnforced: false,
        containerImage: null,
        researchMode: "offline",
        endpointBaseUrl: "http://127.0.0.1:11434/v1",
        endpointProtocol: "openai-chat-completions",
        sandboxRoot: sandbox.sandboxRoot,
        sandboxRepo: sandbox.repoDir,
        initialCommitSha: sandbox.initialCommitSha,
        shimmedCommands: sandbox.shimmedCommands,
        runDir,
        auditDir,
        networkLogPath: sandbox.networkLogPath,
        blockedLogPath: sandbox.blockedLogPath,
        fxDoctor: null,
        dryRun: false,
        harvestWorkspace: false,
      });
      assert.equal(tampered.zero_remotes, false);
      assert.deepEqual(tampered.remotes_found, ["origin"]);
      assert.equal(tampered.integrity_passed, false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("builds hardened --network=none container args with Unix socket mount and zero API keys", () => {
    const containerEnv = buildScrubbedEnv({
      homeDir: "/fx-home",
      shimBinDir: "/opt/litrpg-shims",
      model: "test-model",
      researchMode: "web",
      blockedLogPath: "/audit/blocked-commands.jsonl",
      apiKeyValue: "must-never-enter-container",
      inContainer: true,
    });
    assert.equal(containerEnv.LITRPG_BENCH_API_KEY, undefined);
    assert.equal(containerEnv.FX_HOME, "/fx-home/.fx");
    assert.equal(containerEnv.GIT_ALLOW_PROTOCOL, "https");

    // Host-detected benchmark repo slugs MUST NEVER appear anywhere in container env vars
    const ownSlugs = detectOwnBenchmarkRepoSlugs();
    const envSerialized = JSON.stringify(containerEnv).toLowerCase();
    for (const slug of ownSlugs) {
      assert.equal(
        envSerialized.includes(slug),
        false,
        `Container env must never contain host repo slug ${slug}`,
      );
    }

    const podmanArgs = buildContainerExecArgs({
      runtime: "podman",
      image: "litrpg-bench-fx-sandbox:latest",
      repoDir: "/tmp/sb/repo",
      homeDir: "/tmp/sb/home",
      shimBinDir: "/tmp/sb/shim-bin",
      auditDir: "/tmp/run/audit",
      proxySockDir: "/tmp/sb/proxy-socks",
      env: containerEnv,
      command: ["fx", "doctor", "--json"],
      runId: "claude-run-2",
      mode: "interactive",
      containerName: buildSandboxContainerName("claude-run-2", "abc123"),
      hostUid: 1000,
      hostGid: 1000,
    });

    assert.ok(podmanArgs.includes("litrpg-bench=1"));
    assert.ok(podmanArgs.includes("litrpg-bench.run_id=claude-run-2"));
    assert.ok(podmanArgs.includes("litrpg-bench.mode=interactive"));
    const nameIdx = podmanArgs.indexOf("--name");
    assert.ok(nameIdx >= 0);
    assert.equal(podmanArgs[nameIdx + 1], "litrpg-bench-claude-run-2-abc123");
    assert.ok(podmanArgs.includes("--network=none"));
    assert.ok(podmanArgs.includes("--cap-drop=ALL"));
    assert.ok(podmanArgs.includes("--security-opt=no-new-privileges"));
    assert.ok(podmanArgs.includes("--pids-limit=512"));
    assert.ok(podmanArgs.includes("--shm-size=256m"));
    assert.ok(podmanArgs.includes("--userns=keep-id"));
    assert.ok(podmanArgs.includes("--user"));
    assert.ok(podmanArgs.includes("1000:1000"));
    assert.ok(podmanArgs.includes("/tmp/sb/proxy-socks:/run/litrpg-proxy:rw"));
    assert.equal(
      podmanArgs.some((a) => a.includes("must-never-enter-container")),
      false,
    );
    assert.equal(
      podmanArgs.some((a) => a.includes("/root/.local/bin/fx")),
      false,
    );

    // Docker non-root maps --user uid:gid without podman-only --userns=keep-id
    const dockerArgs = buildContainerExecArgs({
      runtime: "docker",
      image: "litrpg-bench-fx-sandbox:latest",
      repoDir: "/tmp/sb/repo",
      homeDir: "/tmp/sb/home",
      shimBinDir: "/tmp/sb/shim-bin",
      auditDir: "/tmp/run/audit",
      proxySockDir: "/tmp/sb/proxy-socks",
      env: containerEnv,
      command: ["fx", "doctor", "--json"],
      hostUid: 1000,
      hostGid: 1000,
    });
    assert.equal(dockerArgs.includes("--userns=keep-id"), false);
    assert.ok(dockerArgs.includes("1000:1000"));

    // Root host (uid 0) still runs container as non-root bench UID 10001:10001
    const rootHostArgs = buildContainerExecArgs({
      runtime: "podman",
      image: "litrpg-bench-fx-sandbox:latest",
      repoDir: "/tmp/sb/repo",
      homeDir: "/tmp/sb/home",
      shimBinDir: "/tmp/sb/shim-bin",
      auditDir: "/tmp/run/audit",
      proxySockDir: "/tmp/sb/proxy-socks",
      env: containerEnv,
      command: ["fx", "doctor", "--json"],
      hostUid: 0,
      hostGid: 0,
    });
    assert.equal(rootHostArgs.includes("--userns=keep-id"), false);
    assert.ok(rootHostArgs.includes("10001:10001"));
  });
});
