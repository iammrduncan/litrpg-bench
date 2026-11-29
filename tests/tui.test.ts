/**
 * Unit tests for src/tui.ts — ANSI frame rendering, responsive layout, scroll state,
 * anti-cheat alert highlighting, non-TTY fallback, and watchRun snapshot loading.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import test from "node:test";

import {
  createEmptyTelemetry,
  createLiveTui,
  loadWatchSnapshot,
  pollWorkspaceTelemetry,
  renderTuiFrame,
  stripAnsi,
  watchRun,
} from "../src/tui.ts";
import type { TuiFrameState } from "../src/tui.ts";

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeSampleState(overrides: Partial<TuiFrameState> = {}): TuiFrameState {
  const telemetry = createEmptyTelemetry();
  telemetry.pillars[0].present = true;
  telemetry.pillars[1].present = true;
  telemetry.pillars[4].present = true;
  telemetry.coveredPillars = 3;
  telemetry.workspaceFiles = 12;
  telemetry.gitCommits = 4;
  telemetry.gitFresh = true;
  telemetry.proseWords = 4820;
  telemetry.manifestPresent = true;
  telemetry.egressAllowed = 7;

  return {
    runId: "model-alpha",
    model: "qwen-2.5-coder",
    endpoint: "http://127.0.0.1:11434/v1",
    tier: "quick",
    researchMode: "offline",
    backend: "podman",
    containerEnforced: true,
    phase: "RUNNING",
    phaseDetail: "drafting Chapter 2",
    startedAtMs: 1_000_000,
    nowMs: 1_125_000, // 02:05 elapsed
    lines: [
      { text: "Starting Pillar 1 research notes...", stream: "stdout" },
      { text: "Wrote research/genre-notes.md", stream: "stdout" },
      { text: "Running story-engine/validator.ts", stream: "system" },
    ],
    scrollOffset: 0,
    autoScroll: true,
    telemetry,
    ...overrides,
  };
}

test("renderTuiFrame renders wide split-pane dashboard with header, pillars, and security panel", () => {
  const state = makeSampleState();
  const frame = renderTuiFrame(state, 120, 30);
  const plain = stripAnsi(frame);
  const rows = plain.split("\n");

  assert.equal(rows.length, 30);
  for (const row of rows) {
    assert.equal(row.length, 120, `expected 120 visible columns, got ${row.length}: ${row}`);
  }

  assert.match(plain, /litrpg-bench/);
  assert.match(plain, /model-alpha/);
  assert.match(plain, /CONTAINER:PODMAN/);
  assert.match(plain, /\[RUNNING\]/);
  assert.match(plain, /02:05/);
  assert.match(plain, /LIVE FX STREAM/);
  assert.match(plain, /TELEMETRY & AUDIT/);
  assert.match(plain, /PILLARS/);
  assert.match(plain, /3\/6/);
  assert.match(plain, /4,820/);
  assert.match(plain, /FRESH REPO/);
  assert.match(plain, /Starting Pillar 1 research notes/);
  assert.match(plain, /Keys:/);
});

test("renderTuiFrame degrades cleanly on narrow terminals without column overflow", () => {
  const state = makeSampleState({ backend: "local", containerEnforced: false });
  const frame = renderTuiFrame(state, 70, 18);
  const plain = stripAnsi(frame);
  const rows = plain.split("\n");

  assert.equal(rows.length, 18);
  for (const row of rows) {
    assert.equal(row.length, 70, `narrow row overflow (${row.length}): ${row}`);
  }
  assert.match(plain, /LOCAL-SANDBOX/);
  assert.match(plain, /P:3\/6/);
  assert.match(plain, /Starting Pillar 1 research notes/);
});

test("renderTuiFrame respects scrollOffset and shows PAUSED indicator", () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({
    text: `Log entry #${String(i + 1).padStart(2, "0")}`,
    stream: "stdout" as const,
  }));

  const bottomPlain = stripAnsi(
    renderTuiFrame(
      makeSampleState({ lines, scrollOffset: 0, autoScroll: true }),
      110,
      20,
    ),
  );
  assert.match(bottomPlain, /\[LIVE\]/);
  assert.match(bottomPlain, /Log entry #40/);
  assert.equal(bottomPlain.includes("Log entry #01"), false);

  const scrolledPlain = stripAnsi(
    renderTuiFrame(
      makeSampleState({ lines, scrollOffset: 25, autoScroll: false }),
      110,
      20,
    ),
  );
  assert.match(scrolledPlain, /\[PAUSED ↑25\]/);
  assert.match(scrolledPlain, /Log entry #10/);
  assert.equal(scrolledPlain.includes("Log entry #40"), false);
});

test("renderTuiFrame highlights blocked egress and blocked commands in bright red alert styling", () => {
  const state = makeSampleState();
  state.telemetry.egressBlocked = 2;
  state.telemetry.egressBlockedHosts = ["github.com", "gitlab.com"];
  state.telemetry.blockedCommands = 1;
  state.telemetry.blockedCommandNames = ["gh"];

  const frame = renderTuiFrame(state, 120, 32);
  const plain = stripAnsi(frame);

  // Red background ANSI escape must be active for alerts
  assert.ok(frame.includes("\x1b[41m"), "expected red background alert ANSI code");
  assert.match(plain, /ANTI-CHEAT ALERT/);
  assert.match(plain, /2 BLOCKED/);
  assert.match(plain, /github\.com/);
  assert.match(plain, /1 BLOCKED/);
  assert.match(plain, /gh/);
});

test("createLiveTui non-TTY mode streams plain text without alt-screen escape codes", () => {
  const tmp = makeTempDir("litrpg-tui-nontty-");
  try {
    const ws = path.join(tmp, "repo");
    const audit = path.join(tmp, "audit");
    fs.mkdirSync(ws, { recursive: true });
    fs.mkdirSync(audit, { recursive: true });

    let captured = "";
    const sink = new Writable({
      write(chunk, _enc, cb) {
        captured += chunk.toString("utf8");
        cb();
      },
    }) as unknown as NodeJS.WriteStream;

    const tui = createLiveTui(
      {
        runId: "plain-run",
        model: "test-model",
        endpoint: "http://127.0.0.1:11434/v1",
        tier: "quick",
        researchMode: "offline",
        backend: "local",
        containerEnforced: false,
        workspaceDir: ws,
        auditDir: audit,
        transcriptPath: path.join(audit, "fx-transcript.log"),
      },
      { stdout: sink, forceTty: false },
    );

    tui.start();
    tui.setPhase("RUNNING", "executing fx ask");
    tui.appendOutput("Created research notes\n", "stdout");
    tui.recordEgress({
      timestamp: "2026-01-15T12:00:00Z",
      method: "CONNECT",
      host: "github.com",
      port: 443,
      decision: "block",
      reason: "offline allowlist",
    });
    tui.recordBlockedCommand({
      timestamp: "2026-01-15T12:00:01Z",
      command: "gh",
      args: ["repo", "clone", "foo/bar"],
      cwd: "/workspace",
      reason: "anti-clone shim",
    });
    tui.setPhase("COMPLETED", "done");
    tui.stop();

    assert.equal(captured.includes("\x1b[?1049h"), false, "non-TTY must not emit alt-screen");
    assert.match(captured, /Starting run=plain-run/);
    assert.match(captured, /Created research notes/);
    assert.match(captured, /BLOCKED EGRESS.*github\.com/);
    assert.match(captured, /BLOCKED CMD.*gh repo clone/);
    assert.match(captured, /\[COMPLETED\]/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("pollWorkspaceTelemetry and watchRun load live audit logs, git commits, and transcript", async () => {
  const tmp = makeTempDir("litrpg-tui-watch-");
  try {
    const runDir = path.join(tmp, "runs", "watch-fixture");
    const ws = path.join(runDir, "workspace");
    const audit = path.join(runDir, "audit");
    fs.mkdirSync(path.join(ws, "research"), { recursive: true });
    fs.mkdirSync(audit, { recursive: true });

    fs.writeFileSync(
      path.join(runDir, "run-config.json"),
      JSON.stringify({
        schema_version: "1.0",
        run_id: "watch-fixture",
        model: "qwen3-coder",
        tier: "quick",
        research_mode: "offline",
        created_at: "2026-01-15T12:00:00Z",
        endpoint: "http://127.0.0.1:11434/v1",
      }),
      "utf8",
    );

    fs.writeFileSync(
      path.join(ws, "research", "notes.md"),
      "# Research\n\nJapanese Light Novel pacing and Korean manhwa panels.\n[TODO] finish section\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(ws, "manifest.json"),
      JSON.stringify({
        schema_version: "1.0",
        run_id: "watch-fixture",
        title: "Watch Fixture",
        logline: "Fixture for testing watchRun.",
        subgenre_tags: ["light-novel"],
        artifacts: {
          research: "research/notes.md",
          idea_pitch: "missing.md",
          webnovel_dir: "missing",
          novel_dir: "missing",
          series_outline: "missing.md",
          character_dossiers: "missing.md",
          book1_entrypoint: "missing.md",
          story_engine_dir: "missing",
          art_and_status_dir: "missing",
          game_simulator_dir: "missing",
          playable_game_html: "missing.html",
        },
      }),
      "utf8",
    );

    // Initialize standalone git commit inside ws
    spawnSync("git", ["-C", ws, "init", "-b", "main"], { encoding: "utf8" });
    spawnSync("git", ["-C", ws, "config", "user.email", "bench@local"], { encoding: "utf8" });
    spawnSync("git", ["-C", ws, "config", "user.name", "Bench"], { encoding: "utf8" });
    spawnSync("git", ["-C", ws, "add", "."], { encoding: "utf8" });
    spawnSync("git", ["-C", ws, "commit", "-m", "Initial commit"], { encoding: "utf8" });

    fs.writeFileSync(
      path.join(audit, "fx-transcript.log"),
      "fx started\nCreated research/notes.md\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(audit, "network.jsonl"),
      [
        JSON.stringify({
          timestamp: "2026-01-15T12:00:01Z",
          method: "POST",
          host: "127.0.0.1",
          port: 11434,
          decision: "allow",
          reason: "configured llm endpoint",
        }),
        JSON.stringify({
          timestamp: "2026-01-15T12:00:02Z",
          method: "CONNECT",
          host: "github.com",
          port: 443,
          decision: "block",
          reason: "offline allowlist",
        }),
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(audit, "blocked-commands.jsonl"),
      JSON.stringify({
        timestamp: "2026-01-15T12:00:03Z",
        command: "ssh",
        args: ["git@github.com"],
        cwd: ws,
        reason: "anti-clone shim",
      }) + "\n",
      "utf8",
    );

    const telemetry = pollWorkspaceTelemetry(ws, audit);
    assert.equal(telemetry.manifestPresent, true);
    assert.equal(telemetry.coveredPillars, 1);
    assert.equal(telemetry.pillars[0].present, true);
    assert.equal(telemetry.gitFresh, true);
    assert.equal(telemetry.gitCommits, 1);
    assert.ok(telemetry.proseWords >= 10);
    assert.equal(telemetry.antiSlopHits, 1);
    assert.equal(telemetry.egressAllowed, 1);
    assert.equal(telemetry.egressBlocked, 1);
    assert.deepEqual(telemetry.egressBlockedHosts, ["github.com"]);
    assert.equal(telemetry.blockedCommands, 1);
    assert.deepEqual(telemetry.blockedCommandNames, ["ssh"]);

    const snap = loadWatchSnapshot(runDir);
    assert.equal(snap.state.runId, "watch-fixture");
    assert.equal(snap.state.model, "qwen3-coder");
    assert.equal(snap.state.phase, "RUNNING");
    assert.ok(snap.state.lines.some((l) => l.text.includes("Created research/notes.md")));

    // Exercise watchRun once mode cleanly without blocking
    const origWrite = process.stdout.write.bind(process.stdout);
    let renderedOut = "";
    process.stdout.write = ((chunk: string | Uint8Array): boolean => {
      renderedOut += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stdout.write;
    try {
      await watchRun(runDir, { once: true });
    } finally {
      process.stdout.write = origWrite;
    }

    const plainOut = stripAnsi(renderedOut);
    assert.match(plainOut, /watch-fixture/);
    assert.match(plainOut, /Created research\/notes\.md/);
    assert.match(plainOut, /github\.com/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("watchRun auto-discovers active audit/sandbox-session.json for interactive agent sandboxes", async () => {
  const tmp = makeTempDir("litrpg-tui-session-");
  try {
    const runDir = path.join(tmp, "runs", "agy-live");
    const runAudit = path.join(runDir, "audit");
    const sandboxRoot = path.join(tmp, "sandboxes", "agy-live");
    const sandboxRepo = path.join(sandboxRoot, "repo");
    const sandboxAudit = path.join(sandboxRoot, "audit");

    fs.mkdirSync(runAudit, { recursive: true });
    fs.mkdirSync(path.join(sandboxRepo, "research"), { recursive: true });
    fs.mkdirSync(sandboxAudit, { recursive: true });

    fs.writeFileSync(
      path.join(runDir, "run-config.json"),
      JSON.stringify({
        schema_version: "1.0",
        run_id: "agy-live",
        model: "gemini-4",
        agent_harness: "agy",
        tier: "quick",
        research_mode: "web",
        created_at: "2026-01-15T12:00:00Z",
      }),
      "utf8",
    );

    fs.writeFileSync(
      path.join(sandboxRepo, "research", "genre-notes.md"),
      "# JP Light Novel & KR Manhwa Research\n\nGoguma to saida pacing notes.\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(sandboxRepo, "manifest.json"),
      JSON.stringify({
        schema_version: "1.0",
        run_id: "agy-live",
        title: "Starlight Regressor",
        logline: "Interactive sandbox live test.",
        subgenre_tags: ["korean-webnovel"],
        artifacts: {
          research: "research/genre-notes.md",
          idea_pitch: "missing.md",
          webnovel_dir: "missing",
          novel_dir: "missing",
          series_outline: "missing.md",
          character_dossiers: "missing.md",
          book1_entrypoint: "missing.md",
          story_engine_dir: "missing",
          art_and_status_dir: "missing",
          game_simulator_dir: "missing",
          playable_game_html: "missing.html",
        },
      }),
      "utf8",
    );

    spawnSync("git", ["-C", sandboxRepo, "init", "-b", "main"], { encoding: "utf8" });
    spawnSync("git", ["-C", sandboxRepo, "config", "user.email", "bench@local"], { encoding: "utf8" });
    spawnSync("git", ["-C", sandboxRepo, "config", "user.name", "Bench"], { encoding: "utf8" });
    spawnSync("git", ["-C", sandboxRepo, "add", "."], { encoding: "utf8" });
    spawnSync("git", ["-C", sandboxRepo, "commit", "-m", "Baseline"], { encoding: "utf8" });

    // Create a 0-byte fx-transcript.log just like prepareIsolatedSandbox does on sandbox-start
    fs.writeFileSync(path.join(sandboxAudit, "fx-transcript.log"), "", "utf8");

    // Record a blocked command inside sandboxAudit to verify watchRun reads sandbox_audit_dir
    fs.writeFileSync(
      path.join(sandboxAudit, "blocked-commands.jsonl"),
      JSON.stringify({
        timestamp: "2026-01-15T12:01:00Z",
        command: "gh",
        args: ["repo", "clone", "other/run"],
        cwd: sandboxRepo,
        reason: "anti-clone shim",
      }) + "\n",
      "utf8",
    );

    fs.writeFileSync(
      path.join(runAudit, "sandbox-session.json"),
      JSON.stringify({
        schema_version: "1.0",
        run_id: "agy-live",
        agent_preset: "agy",
        model: "gemini-4",
        provider: "google",
        tier: "quick",
        research_mode: "web",
        isolation_mode: "local",
        sandbox_image: null,
        sandbox_root: sandboxRoot,
        sandbox_repo: sandboxRepo,
        sandbox_home: path.join(sandboxRoot, "home"),
        sandbox_shim_bin: path.join(sandboxRoot, "shim-bin"),
        sandbox_audit_dir: sandboxAudit,
        initial_commit_sha: "1111111111111111111111111111111111111111",
        kickoff_prompt_path: path.join(runDir, "KICKOFF_PROMPT.txt"),
        enter_script_path: path.join(sandboxRoot, "enter-sandbox.sh"),
        created_at: "2026-01-15T12:00:00Z",
        exported_at: null,
        status: "active",
      }),
      "utf8",
    );

    // No explicit sandboxDir passed — must auto-discover sandboxRepo + sandboxAudit!
    const snap = loadWatchSnapshot(runDir);
    assert.equal(snap.workspaceDir, sandboxRepo);
    assert.equal(snap.auditDir, sandboxAudit);
    assert.equal(snap.activeSession?.agent_preset, "agy");
    assert.equal(snap.state.phase, "RUNNING");
    assert.equal(snap.state.endpoint, "interactive:agy");
    assert.equal(snap.state.telemetry.coveredPillars, 1);
    assert.equal(snap.state.telemetry.gitCommits, 1);
    assert.equal(snap.state.telemetry.blockedCommands, 1);
    assert.deepEqual(snap.state.telemetry.blockedCommandNames, ["gh"]);

    // Verify watchRun --once renders cleanly with auto-discovered interactive sandbox info
    const origWrite = process.stdout.write.bind(process.stdout);
    let renderedOut = "";
    process.stdout.write = ((chunk: string | Uint8Array): boolean => {
      renderedOut += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stdout.write;
    try {
      await watchRun(runDir, { once: true });
    } finally {
      process.stdout.write = origWrite;
    }

    const plain = stripAnsi(renderedOut);
    assert.match(plain, /agy-live/);
    assert.match(plain, /interactive:agy/);
    assert.match(plain, /Auto-discovered active interactive sandbox \(agy\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
