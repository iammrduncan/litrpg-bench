/**
 * Unit & CLI tests for sanitized multi-agent trace harvesting (`src/trace-harvester.ts`)
 * and `harvest-traces` / `sandbox-export` integration.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { runCli } from "../src/cli.ts";
import { loadSandboxSession } from "../src/manual-sandbox.ts";
import {
  analyzeAgentTraces,
  harvestAgentTraces,
  isSecretOrAuthPath,
} from "../src/trace-harvester.ts";
import type { InspectionReport, TraceSummary } from "../src/types.ts";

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

describe("Trace secret/auth path exclusion", () => {
  it("blocks credentials, auth, oauth, tokens, keys, settings, and .env files", () => {
    for (const secretPath of [
      ".claude/.credentials.json",
      ".claude/settings.json",
      ".claude/projects/-workspace/oauth-token.jsonl",
      ".codex/auth.json",
      ".gemini/oauth_creds.json",
      ".fx/settings.json",
      ".env",
      ".env.local",
      "keys/private.pem",
      "id_ed25519",
    ]) {
      assert.equal(
        isSecretOrAuthPath(secretPath),
        true,
        `${secretPath} must be excluded`,
      );
    }

    for (const safePath of [
      ".claude/projects/-workspace/session-001.jsonl",
      ".claude/projects/-workspace/session-001/subagents/agent-a1.jsonl",
      ".codex/sessions/2026/01/15/rollout-123.jsonl",
      ".gemini/tmp/proj/chats/session-1.json",
      ".omp/agent/sessions/session-1.jsonl",
      ".fx/sessions/run-1.jsonl",
    ]) {
      assert.equal(
        isSecretOrAuthPath(safePath),
        false,
        `${safePath} should be allowed`,
      );
    }
  });
});

describe("Claude Code main + subagent trace harvesting, deduplication & duration math", () => {
  it("deduplicates streaming chunks by message.id, separates main vs subagent tokens, caps active idle gaps at 10m, and excludes secrets", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-trace-claude-"));
    try {
      const home = path.join(tmp, "home");
      const auditDir = path.join(tmp, "audit");
      const projDir = path.join(home, ".claude", "projects", "-workspace");
      const subDir = path.join(projDir, "sess-1", "subagents");
      fs.mkdirSync(subDir, { recursive: true });
      fs.mkdirSync(path.join(home, ".codex"), { recursive: true });

      // Plant sensitive auth/credential files that MUST NEVER be harvested
      fs.writeFileSync(
        path.join(home, ".claude", ".credentials.json"),
        '{"accessToken":"secret"}',
        "utf8",
      );
      fs.writeFileSync(
        path.join(home, ".claude", "settings.json"),
        '{"apiKey":"secret"}',
        "utf8",
      );
      fs.writeFileSync(
        path.join(projDir, "auth-token-leak.jsonl"),
        '{"token":"secret"}\n',
        "utf8",
      );
      fs.writeFileSync(
        path.join(home, ".codex", "auth.json"),
        '{"token":"secret"}',
        "utf8",
      );

      // Main session JSONL:
      // - 10:00:00Z user turn 1
      // - 10:01:00Z assistant msg_01 streaming chunk 1 (output=50, tool_use tu_1 Write)
      // - 10:02:00Z assistant msg_01 streaming chunk 2 (output=200, thinking=80, same tu_1 Write + tu_2 Bash) -> MUST deduplicate to output=200 & 2 tools total!
      // - 10:02:05Z user tool_result (MUST NOT count as human user turn)
      // - 13:02:05Z (3-hour overnight idle gap > 10 min -> MUST NOT add 3h to active_duration_seconds!) user turn 2
      // - 13:05:05Z (3m active gap = 180s) assistant msg_02 (output=300, thinking=100)
      // - cost-state entry reporting $1.425
      const mainLines = [
        JSON.stringify({
          type: "user",
          timestamp: "2026-01-15T10:00:00Z",
          message: { role: "user", content: "Build the LitRPG benchmark." },
        }),
        JSON.stringify({
          type: "assistant",
          timestamp: "2026-01-15T10:01:00Z",
          message: {
            id: "msg_01",
            role: "assistant",
            model: "claude-opus-5-5",
            usage: {
              input_tokens: 1000,
              output_tokens: 50,
              cache_read_input_tokens: 4000,
              cache_creation_input_tokens: 500,
              output_tokens_details: { thinking_tokens: 20 },
            },
            content: [{ type: "tool_use", id: "tu_1", name: "Write" }],
          },
        }),
        JSON.stringify({
          type: "assistant",
          timestamp: "2026-01-15T10:02:00Z",
          message: {
            id: "msg_01",
            role: "assistant",
            model: "claude-opus-5-5",
            usage: {
              input_tokens: 1000,
              output_tokens: 200,
              cache_read_input_tokens: 4000,
              cache_creation_input_tokens: 500,
              output_tokens_details: { thinking_tokens: 80 },
            },
            content: [
              { type: "tool_use", id: "tu_1", name: "Write" },
              { type: "tool_use", id: "tu_2", name: "Bash" },
            ],
          },
        }),
        JSON.stringify({
          type: "user",
          timestamp: "2026-01-15T10:02:05Z",
          message: {
            role: "user",
            content: [{ type: "tool_result", tool_use_id: "tu_1", content: "ok" }],
          },
        }),
        JSON.stringify({
          type: "user",
          timestamp: "2026-01-15T13:02:05Z",
          message: { role: "user", content: "Now finish Book 1." },
        }),
        JSON.stringify({
          type: "assistant",
          timestamp: "2026-01-15T13:05:05Z",
          message: {
            id: "msg_02",
            role: "assistant",
            model: "claude-opus-5-5",
            usage: {
              input_tokens: 500,
              output_tokens: 300,
              cache_read_input_tokens: 6000,
              cache_creation_input_tokens: 0,
              output_tokens_details: { thinking_tokens: 100 },
            },
            content: [{ type: "tool_use", id: "tu_3", name: "Write" }],
          },
        }),
        JSON.stringify({
          type: "cost-state",
          timestamp: "2026-01-15T13:05:05Z",
          total_cost_usd: 1.425,
        }),
      ];
      fs.writeFileSync(
        path.join(projDir, "sess-1.jsonl"),
        `${mainLines.join("\n")}\n`,
        "utf8",
      );

      // Subagent JSONL (`subagents/agent-1.jsonl`) running within the active window (10:01:30Z)
      const subLines = [
        JSON.stringify({
          type: "assistant",
          timestamp: "2026-01-15T10:01:30Z",
          message: {
            id: "msg_sub_01",
            role: "assistant",
            model: "claude-sonnet-4-6",
            usage: {
              input_tokens: 200,
              output_tokens: 150,
              cache_read_input_tokens: 1000,
              cache_creation_input_tokens: 100,
              output_tokens_details: { thinking_tokens: 40 },
            },
            content: [{ type: "tool_use", id: "tu_sub_1", name: "Read" }],
          },
        }),
      ];
      fs.writeFileSync(
        path.join(subDir, "agent-1.jsonl"),
        `${subLines.join("\n")}\n`,
        "utf8",
      );

      const res = harvestAgentTraces({
        sandboxHome: home,
        auditDir,
        agentPreset: "claude-code",
      });

      assert.equal(res.copied_files.length, 2);
      assert.equal(
        res.skipped_secret_files.some((f) => f.includes("auth-token-leak")),
        true,
      );
      assert.equal(fs.existsSync(path.join(auditDir, "trace-summary.json")), true);

      // Verify zero secret files exist anywhere under audit/agent-traces/
      const walkAll = (dir: string): string[] => {
        if (!fs.existsSync(dir)) return [];
        const out: string[] = [];
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) out.push(...walkAll(p));
          else out.push(p);
        }
        return out;
      };
      const copiedAbs = walkAll(res.traces_dir);
      assert.equal(copiedAbs.length, 2);
      assert.equal(
        copiedAbs.some((p) => isSecretOrAuthPath(p)),
        false,
      );

      const s = res.summary;
      assert.deepEqual(s.agents_detected, ["claude-code"]);
      assert.equal(s.session_count, 1);
      assert.equal(s.subagent_count, 1);
      assert.equal(s.user_turns, 2);
      assert.equal(s.assistant_turns, 3); // msg_01 (deduped!), msg_02, msg_sub_01
      assert.equal(s.tool_call_count, 4); // Write(2), Bash(1), Read(1)
      assert.deepEqual(s.tool_calls_by_name, { Write: 2, Bash: 1, Read: 1 });

      // Main agent tokens: in=1500, out=500, think=180, cache_r=10000, cache_w=500 -> total=12500
      assert.deepEqual(s.main_agent_tokens, {
        input_tokens: 1500,
        output_tokens: 500,
        thinking_tokens: 180,
        cache_read_tokens: 10000,
        cache_creation_tokens: 500,
        total_tokens: 12500,
      });

      // Subagent tokens: in=200, out=150, think=40, cache_r=1000, cache_w=100 -> total=1450
      assert.deepEqual(s.subagent_tokens, {
        input_tokens: 200,
        output_tokens: 150,
        thinking_tokens: 40,
        cache_read_tokens: 1000,
        cache_creation_tokens: 100,
        total_tokens: 1450,
      });

      // Combined tokens
      assert.equal(s.tokens.total_tokens, 13950);
      assert.equal(s.tokens.output_tokens, 650);
      assert.equal(s.tokens.thinking_tokens, 220);

      // Per-model breakdown
      assert.equal(s.by_model["claude-opus-5-5"].output_tokens, 500);
      assert.equal(s.by_model["claude-opus-5-5"].turns, 2);
      assert.equal(s.by_model["claude-sonnet-4-6"].output_tokens, 150);
      assert.equal(s.by_model["claude-sonnet-4-6"].turns, 1);

      // Wall clock = 3h 5m 5s = 11105s; active excludes 3h overnight gap = 125s + 180s = 305s!
      assert.equal(s.wall_clock_seconds, 11105);
      assert.equal(s.active_duration_seconds, 305);
      assert.equal(s.reported_cost_usd, 1.425);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("parses Codex JSONL and Gemini CLI JSON session traces cleanly", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-trace-multi-"));
    try {
      const home = path.join(tmp, "home");
      const auditDir = path.join(tmp, "audit");

      // Codex trace
      const codexDir = path.join(home, ".codex", "sessions", "2026");
      fs.mkdirSync(codexDir, { recursive: true });
      fs.writeFileSync(
        path.join(codexDir, "rollout-1.jsonl"),
        [
          JSON.stringify({
            type: "turn_context",
            timestamp: "2026-01-15T12:00:00Z",
            payload: { model: "gpt-5-codex" },
          }),
          JSON.stringify({
            type: "event_msg",
            timestamp: "2026-01-15T12:00:30Z",
            payload: {
              type: "token_count",
              info: {
                last_token_usage: {
                  input_tokens: 400,
                  cached_input_tokens: 100,
                  output_tokens: 250,
                  reasoning_tokens: 90,
                },
              },
            },
          }),
          JSON.stringify({
            type: "response_item",
            timestamp: "2026-01-15T12:00:35Z",
            payload: { type: "function_call", name: "shell" },
          }),
        ].join("\n") + "\n",
        "utf8",
      );

      // Gemini CLI chat JSON
      const gemDir = path.join(home, ".gemini", "tmp", "abc123", "chats");
      fs.mkdirSync(gemDir, { recursive: true });
      fs.writeFileSync(
        path.join(gemDir, "session-1.json"),
        JSON.stringify({
          messages: [
            { type: "user", timestamp: "2026-01-15T12:01:00Z", content: "Go" },
            {
              type: "gemini",
              timestamp: "2026-01-15T12:02:00Z",
              model: "gemini-3-pro",
              tokens: { input: 300, output: 180, cached: 50, thoughts: 60 },
              toolCalls: [{ name: "write_file" }],
            },
          ],
        }),
        "utf8",
      );

      const res = harvestAgentTraces({ sandboxHome: home, auditDir });
      assert.deepEqual(res.summary.agents_detected, ["codex", "gemini"]);
      assert.equal(res.summary.tokens.input_tokens, 700);
      assert.equal(res.summary.tokens.output_tokens, 430);
      assert.equal(res.summary.tokens.thinking_tokens, 150);
      assert.equal(res.summary.tokens.cache_read_tokens, 150);
      assert.equal(res.summary.tool_calls_by_name.shell, 1);
      assert.equal(res.summary.tool_calls_by_name.write_file, 1);
      assert.equal(res.summary.by_model["gpt-5-codex"].output_tokens, 250);
      assert.equal(res.summary.by_model["gemini-3-pro"].output_tokens, 180);

      // Re-analyzing harvested directory directly yields identical counts
      const direct = analyzeAgentTraces(res.traces_dir);
      assert.equal(direct.tokens.total_tokens, res.summary.tokens.total_tokens);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("harvest-traces CLI and sandbox-export auto-harvest", () => {
  it("backfills traces via `harvest-traces` CLI auto-detecting sandbox_home and refreshes inspection.json", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-harvest-cli-"));
    try {
      const runsDir = path.join(tmp, "runs");
      const sandboxRoot = path.join(tmp, "sandboxes");

      // Start an interactive sandbox and keep sandbox on export
      const start = await captureCli([
        "sandbox-start",
        "claude-backfill",
        "--agent",
        "claude-code",
        "--model",
        "claude-opus-5-5",
        "--tier",
        "quick",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(start.code, 0, start.stderr);

      const runDir = path.join(runsDir, "claude-backfill");
      const session = loadSandboxSession(runDir);

      // Export first (with --keep-sandbox) before traces exist, then drop traces in sandbox_home and backfill via harvest-traces
      const exp = await captureCli([
        "sandbox-export",
        "claude-backfill",
        "--runs-dir",
        runsDir,
        "--keep-sandbox",
      ]);
      assert.equal(exp.code, 0, exp.stderr);
      assert.equal(
        fs.existsSync(path.join(runDir, "audit", "trace-summary.json")),
        false,
      );

      // Seed a trace + secret file into preserved sandbox_home
      const claudeProj = path.join(
        session.sandbox_home,
        ".claude",
        "projects",
        "-workspace",
      );
      fs.mkdirSync(claudeProj, { recursive: true });
      fs.writeFileSync(
        path.join(session.sandbox_home, ".claude", ".credentials.json"),
        '{"secret":"never-copy"}',
        "utf8",
      );
      fs.writeFileSync(
        path.join(claudeProj, "main.jsonl"),
        [
          JSON.stringify({
            type: "user",
            timestamp: "2026-01-15T10:00:00Z",
            message: { role: "user", content: "Start benchmark" },
          }),
          JSON.stringify({
            type: "assistant",
            timestamp: "2026-01-15T10:04:00Z",
            message: {
              id: "m1",
              role: "assistant",
              model: "claude-opus-5-5",
              usage: {
                input_tokens: 1200,
                output_tokens: 850,
                cache_read_input_tokens: 15000,
                cache_creation_input_tokens: 600,
                output_tokens_details: { thinking_tokens: 210 },
              },
              content: [{ type: "tool_use", id: "t1", name: "Bash" }],
            },
          }),
        ].join("\n") + "\n",
        "utf8",
      );

      // Run standalone `harvest-traces` CLI (auto-detecting sandbox_home from sandbox-session.json!)
      const harvest = await captureCli([
        "harvest-traces",
        "claude-backfill",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(harvest.code, 0, `${harvest.stdout}\n${harvest.stderr}`);
      assert.match(harvest.stdout, /Harvested 1 trace file\(s\)/);
      assert.match(harvest.stdout, /Session Traces, Tokens & Time:/);
      assert.match(harvest.stdout, /17\.6k total/);
      assert.match(harvest.stdout, /active=4m 0s/);

      const traceSummary = JSON.parse(
        fs.readFileSync(
          path.join(runDir, "audit", "trace-summary.json"),
          "utf8",
        ),
      ) as TraceSummary;
      assert.equal(traceSummary.tokens.output_tokens, 850);
      assert.equal(traceSummary.tokens.thinking_tokens, 210);

      const inspection = JSON.parse(
        fs.readFileSync(path.join(runDir, "inspection.json"), "utf8"),
      ) as InspectionReport;
      assert.equal(inspection.traces?.tokens.total_tokens, 17650);
      assert.equal(inspection.traces?.active_duration_seconds, 240);

      // Also verify sandbox-export auto-harvests traces BEFORE deleting sandbox directory
      const startAuto = await captureCli([
        "sandbox-start",
        "claude-autoharvest",
        "--agent",
        "claude-code",
        "--model",
        "claude-opus-5-5",
        "--tier",
        "quick",
        "--runs-dir",
        runsDir,
        "--sandbox-root",
        sandboxRoot,
      ]);
      assert.equal(startAuto.code, 0, startAuto.stderr);
      const autoDir = path.join(runsDir, "claude-autoharvest");
      const autoSession = loadSandboxSession(autoDir);
      const autoProj = path.join(
        autoSession.sandbox_home,
        ".claude",
        "projects",
        "-workspace",
      );
      fs.mkdirSync(autoProj, { recursive: true });
      fs.writeFileSync(
        path.join(autoProj, "run.jsonl"),
        `${JSON.stringify({
          type: "assistant",
          timestamp: "2026-01-15T10:00:00Z",
          message: {
            id: "m_auto",
            role: "assistant",
            model: "claude-opus-5-5",
            usage: { input_tokens: 100, output_tokens: 400 },
          },
        })}\n`,
        "utf8",
      );

      const autoExp = await captureCli([
        "sandbox-export",
        "claude-autoharvest",
        "--runs-dir",
        runsDir,
      ]);
      assert.equal(autoExp.code, 0, autoExp.stderr);
      assert.equal(fs.existsSync(autoSession.sandbox_root), false);
      assert.equal(
        fs.existsSync(path.join(autoDir, "audit", "trace-summary.json")),
        true,
      );
      const autoInsp = JSON.parse(
        fs.readFileSync(path.join(autoDir, "inspection.json"), "utf8"),
      ) as InspectionReport;
      assert.equal(autoInsp.traces?.tokens.output_tokens, 400);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
