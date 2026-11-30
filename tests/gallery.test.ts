/**
 * Tests for the litrpg-bench Taste Review Gallery TypeScript builder, HTTP server, and JS assets.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { runCli } from "../src/cli.ts";
import { RUBRIC_AXIS_KEYS } from "../src/config.ts";
import {
  ASSETS_SOURCE_DIR,
  buildGallery,
  createGalleryServer,
} from "../src/gallery.ts";
import type { Scorecard } from "../src/types.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAMPLE_RUN_DIR = path.join(REPO_ROOT, "examples", "sample-run");

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function rawHttpRequest(
  port: number,
  method: string,
  reqPath: string,
  body?: string,
  headers?: Record<string, string>,
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const reqHeaders: Record<string, string> = { ...(headers ?? {}) };
    const bodyBuf = body !== undefined ? Buffer.from(body, "utf8") : undefined;
    if (bodyBuf && !("Content-Length" in reqHeaders)) {
      reqHeaders["Content-Length"] = String(bodyBuf.length);
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        method,
        path: reqPath,
        headers: reqHeaders,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

test("buildGallery bundles sample-run metadata, game, visual assets, and inline texts", () => {
  const tmp = makeTempDir("litrpg-gallery-build-");
  try {
    const emptyRuns = path.join(tmp, "runs");
    fs.mkdirSync(emptyRuns, { recursive: true });
    const outDir = path.join(tmp, "site");

    const summary = buildGallery({
      runsDir: emptyRuns,
      includeExamples: true,
      outDir,
    });

    assert.equal(summary.run_count, 1);
    assert.deepEqual(summary.run_ids, ["sample-run"]);
    assert.ok(summary.run_sources["sample-run"]);

    assert.ok(fs.existsSync(summary.index_html));
    assert.ok(fs.existsSync(summary.data_json));
    assert.ok(fs.existsSync(path.join(outDir, "data", "gallery-data.js")));
    for (const asset of ["styles.css", "markdown.js", "diff.js", "app.js"]) {
      assert.ok(
        fs.existsSync(path.join(outDir, "assets", asset)),
        `missing asset ${asset}`,
      );
    }

    const data = JSON.parse(fs.readFileSync(summary.data_json, "utf8")) as {
      schema_version: string;
      pillar_definitions: unknown[];
      rubric_axes: Array<{ key: string }>;
      runs: Array<{
        run_id: string;
        is_example: boolean;
        playable_game_url: string | null;
        visual_assets: Array<{ url: string }>;
        artifact_files: Record<string, Array<{ rel_path: string; url: string }>>;
        inline_texts: Record<string, string>;
        inspection: { pillar_coverage: { covered: number; total: number } };
        scorecard_summary: { scored_axes_count: number };
      }>;
    };

    assert.equal(data.schema_version, "1.0");
    assert.equal(data.pillar_definitions.length, 6);
    assert.deepEqual(
      data.rubric_axes.map((a) => a.key),
      [...RUBRIC_AXIS_KEYS],
    );
    assert.equal(data.runs.length, 1);

    const run = data.runs[0];
    assert.equal(run.run_id, "sample-run");
    assert.equal(run.is_example, true);
    assert.equal(run.inspection.pillar_coverage.covered, 6);
    assert.equal(run.inspection.pillar_coverage.total, 6);
    assert.equal(run.scorecard_summary.scored_axes_count, 8);

    assert.ok(run.playable_game_url, "playable_game_url must be populated");
    assert.ok(fs.existsSync(path.join(outDir, run.playable_game_url)));

    assert.ok(run.visual_assets.length >= 2, "expected >=2 visual assets");
    for (const asset of run.visual_assets) {
      assert.ok(
        fs.existsSync(path.join(outDir, asset.url)),
        `bundled visual asset missing: ${asset.url}`,
      );
    }

    // Verify webnovel and novel chapters exist in inline_texts
    const wnFiles = run.artifact_files.webnovel_dir ?? [];
    const novFiles = run.artifact_files.novel_dir ?? [];
    assert.ok(wnFiles.length >= 1);
    assert.ok(novFiles.length >= 1);
    assert.ok(wnFiles[0].rel_path in run.inline_texts);
    assert.ok(novFiles[0].rel_path in run.inline_texts);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("buildGallery computes missing inspection.json and blocks symlink workspace escape", () => {
  const tmp = makeTempDir("litrpg-gallery-symlink-");
  try {
    const runsDir = path.join(tmp, "runs");
    const runCopy = path.join(runsDir, "sample-run");
    fs.cpSync(SAMPLE_RUN_DIR, runCopy, { recursive: true });

    const inspPath = path.join(runCopy, "inspection.json");
    if (fs.existsSync(inspPath)) fs.unlinkSync(inspPath);

    const secretFile = path.join(tmp, "outside-secret.txt");
    fs.writeFileSync(secretFile, "TOP SECRET", "utf8");
    fs.symlinkSync(secretFile, path.join(runCopy, "workspace", "evil-escape.txt"));

    const outDir = path.join(tmp, "site");
    const summary = buildGallery({ runsDir, includeExamples: false, outDir });

    assert.equal(summary.run_count, 1);
    assert.equal(
      fs.existsSync(path.join(outDir, "runs", "sample-run", "workspace", "evil-escape.txt")),
      false,
    );

    const data = JSON.parse(fs.readFileSync(summary.data_json, "utf8")) as {
      runs: Array<{
        workspace_files: Array<{ rel_path: string }>;
        inspection: { pillar_coverage: { covered: number } };
      }>;
    };
    const rels = new Set(data.runs[0].workspace_files.map((f) => f.rel_path));
    assert.equal(rels.has("evil-escape.txt"), false);
    assert.equal(data.runs[0].inspection.pillar_coverage.covered, 6);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI build-gallery subcommand generates static gallery cleanly", async () => {
  const tmp = makeTempDir("litrpg-gallery-cli-");
  try {
    const runsDir = path.join(tmp, "runs");
    fs.mkdirSync(runsDir, { recursive: true });
    const outDir = path.join(tmp, "site");

    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];
    const rc = await runCli(
      ["build-gallery", "--runs-dir", runsDir, "--include-examples", "--out-dir", outDir],
      {
        stdout: (line) => stdoutLines.push(line),
        stderr: (line) => stderrLines.push(line),
      },
    );

    assert.equal(rc, 0, stderrLines.join("\n"));
    assert.match(stdoutLines.join("\n"), /Built Taste Review Gallery/);
    assert.ok(fs.existsSync(path.join(outDir, "index.html")));
    assert.ok(fs.existsSync(path.join(outDir, "data", "gallery-data.json")));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("createGalleryServer serves static files, persists scorecards, and rejects traversal", async () => {
  const tmp = makeTempDir("litrpg-gallery-server-");
  const runsDir = path.join(tmp, "runs");
  const runCopy = path.join(runsDir, "sample-run");
  fs.cpSync(SAMPLE_RUN_DIR, runCopy, { recursive: true });
  const outDir = path.join(tmp, "site");

  const { server } = createGalleryServer({
    outDir,
    runsDir,
    includeExamples: false,
    host: "127.0.0.1",
    port: 0,
    rebuild: true,
    quiet: true,
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const port = addr.port;

  try {
    // 1. Static index + gallery-data.json + health
    const home = await rawHttpRequest(port, "GET", "/");
    assert.equal(home.status, 200);
    assert.match(String(home.headers["content-type"]), /text\/html/);
    assert.match(home.body, /litrpg-bench/);
    assert.match(home.body, /assets\/app\.js/);

    const gdataResp = await rawHttpRequest(port, "GET", "/data/gallery-data.json");
    assert.equal(gdataResp.status, 200);
    assert.match(String(gdataResp.headers["content-type"]), /application\/json/);
    const gdata = JSON.parse(gdataResp.body) as {
      runs: Array<{
        run_id: string;
        playable_game_url: string;
        visual_assets: Array<{ url: string; ext: string }>;
      }>;
    };
    assert.equal(gdata.runs[0].run_id, "sample-run");

    const health = await rawHttpRequest(port, "GET", "/api/health");
    assert.equal(health.status, 200);
    const healthJson = JSON.parse(health.body) as { ok: boolean; mode: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.mode, "server");

    // 2. Bundled playable game & SVG asset
    const gameResp = await rawHttpRequest(port, "GET", `/${gdata.runs[0].playable_game_url}`);
    assert.equal(gameResp.status, 200);
    assert.match(gameResp.body.toLowerCase(), /<canvas/);

    const svgAsset = gdata.runs[0].visual_assets.find((v) => v.ext === ".svg");
    assert.ok(svgAsset, "expected an SVG visual asset in sample-run");
    const svgResp = await rawHttpRequest(port, "GET", `/${svgAsset.url}`);
    assert.equal(svgResp.status, 200);
    assert.match(String(svgResp.headers["content-type"]), /image\/svg\+xml/);
    assert.match(svgResp.body, /<svg/);

    // 3. Live POST /api/scorecard/sample-run persistence
    const scorecard = JSON.parse(
      fs.readFileSync(path.join(runCopy, "scorecard.json"), "utf8"),
    ) as Scorecard;
    scorecard.holistic_taste_score = 9.3;
    scorecard.axes.book1_prose_and_hook.score = 9.5;
    scorecard.reviewer = "ts-gallery-tester";
    scorecard.overall_verdict = "Updated via live Node 22 Taste Review Gallery API.";

    const saveResp = await rawHttpRequest(
      port,
      "POST",
      "/api/scorecard/sample-run",
      JSON.stringify(scorecard),
      { "Content-Type": "application/json" },
    );
    assert.equal(saveResp.status, 200, saveResp.body);
    const saveBody = JSON.parse(saveResp.body) as {
      ok: boolean;
      scorecard: Scorecard;
    };
    assert.equal(saveBody.ok, true);
    assert.equal(saveBody.scorecard.holistic_taste_score, 9.3);

    // Persisted on disk in source run folder
    const diskSc = JSON.parse(
      fs.readFileSync(path.join(runCopy, "scorecard.json"), "utf8"),
    ) as Scorecard;
    assert.equal(diskSc.holistic_taste_score, 9.3);
    assert.equal(diskSc.reviewer, "ts-gallery-tester");

    // Reflected immediately in served gallery-data.json
    const updatedGdata = JSON.parse(
      (await rawHttpRequest(port, "GET", "/data/gallery-data.json")).body,
    ) as { runs: Array<{ scorecard: Scorecard }> };
    assert.equal(updatedGdata.runs[0].scorecard.holistic_taste_score, 9.3);

    // 4. Schema validation rejection (out-of-bounds score)
    const badSc = structuredClone(scorecard);
    badSc.holistic_taste_score = 12.5;
    const badResp = await rawHttpRequest(
      port,
      "POST",
      "/api/scorecard/sample-run",
      JSON.stringify(badSc),
      { "Content-Type": "application/json" },
    );
    assert.equal(badResp.status, 400);
    const badBody = JSON.parse(badResp.body) as { ok: boolean; errors?: string[] };
    assert.equal(badBody.ok, false);
    assert.ok(Array.isArray(badBody.errors) && badBody.errors.length > 0);

    // 5. Path traversal and unknown run_id rejection
    const traversalPaths = [
      "/api/scorecard/../../etc/passwd",
      "/api/scorecard/%2e%2e%2fsecret",
      "/api/scorecard/sample-run%2f..%2fother",
      "/api/scorecard/..%5csecret",
    ];
    for (const badPath of traversalPaths) {
      const resp = await rawHttpRequest(
        port,
        "POST",
        badPath,
        JSON.stringify(scorecard),
        { "Content-Type": "application/json" },
      );
      assert.equal(resp.status, 400, `expected 400 for ${badPath}, got ${resp.status}`);
    }

    const unknownSc = structuredClone(scorecard);
    unknownSc.run_id = "nonexistent-run";
    const unknownResp = await rawHttpRequest(
      port,
      "POST",
      "/api/scorecard/nonexistent-run",
      JSON.stringify(unknownSc),
      { "Content-Type": "application/json" },
    );
    assert.equal(unknownResp.status, 404);

    // Static GET traversal rejection
    const staticTraversal = await rawHttpRequest(
      port,
      "GET",
      "/%2e%2e/runs/sample-run/scorecard.json",
    );
    assert.equal(staticTraversal.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("JS assets pass node --check, markdown handles XSS/duplicate TOC/Constellation boxes, diff & Blind Mode work", () => {
  // 1. node --check on all source JS assets
  for (const filename of ["markdown.js", "diff.js", "app.js"]) {
    const jsPath = path.join(ASSETS_SOURCE_DIR, filename);
    const res = spawnSync(process.execPath, ["--check", jsPath], { encoding: "utf8" });
    assert.equal(res.status, 0, `node --check failed for ${filename}: ${res.stderr}`);
  }

  // 2. node --check on generated data/gallery-data.js
  const tmp = makeTempDir("litrpg-gallery-js-");
  try {
    const outDir = path.join(tmp, "site");
    buildGallery({ runsDir: path.join(tmp, "empty"), includeExamples: true, outDir });
    const dataJs = path.join(outDir, "data", "gallery-data.js");
    const res = spawnSync(process.execPath, ["--check", dataJs], { encoding: "utf8" });
    assert.equal(res.status, 0, `gallery-data.js syntax error: ${res.stderr}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 3. Evaluate markdown.js & diff.js in a clean VM context
  const ctx: Record<string, unknown> = {};
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(
    fs.readFileSync(path.join(ASSETS_SOURCE_DIR, "markdown.js"), "utf8"),
    ctx,
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(ASSETS_SOURCE_DIR, "diff.js"), "utf8"),
    ctx,
  );

  const md = ctx.LitRPGGalleryMarkdown as {
    renderMarkdown: (s: string) => string;
    extractHeadings: (s: string) => Array<{ level: number; text: string; id: string }>;
  };

  const sampleMd = [
    "# Volume 1",
    "",
    "## Interlude",
    "",
    "> [SYSTEM] Level Up!",
    "",
    "> [CONSTELLATION: Glass Architect] sends 500 coins.",
    "",
    "## Interlude",
    "",
    "<script>alert(1)</script> [bad](javascript:alert(1))",
  ].join("\n");

  const rendered = md.renderMarkdown(sampleMd);
  assert.equal(rendered.includes("<script>"), false, "XSS script tag must be escaped");
  assert.equal(rendered.includes("javascript:"), false, "javascript: link must be stripped");
  assert.ok(rendered.includes("litrpg-system-box"), "system box class expected");
  assert.ok(rendered.includes("constellation-box"), "constellation box class expected");
  assert.ok(rendered.includes('id="interlude"'));
  assert.ok(rendered.includes('id="interlude-2"'));

  const headings = md.extractHeadings(sampleMd);
  assert.deepEqual(
    Array.from(headings, (h) => h.id),
    ["volume-1", "interlude", "interlude-2"],
  );

  // 4. Diff engine behavioral check
  const diff = ctx.LitRPGGalleryDiff as {
    compareTexts: (a: string, b: string) => {
      leftWords: number;
      rightWords: number;
      revisionRatio: number;
    };
    renderSideBySideDiff: (c: unknown) => string;
  };
  const wnSample =
    "# Ch 1\n\nI woke up in the tower vault with a glowing ledger.\n\n[STATUS: STR 5, AGI 4]";
  const novSample =
    "# Chapter One: The Cracked Vault\n\nCold glass hummed beneath his palms as the audit lantern flickered.\n\n> [SYSTEM: Fracture +1%]";
  const cmp = diff.compareTexts(wnSample, novSample);
  assert.ok(cmp.leftWords > 0 && cmp.rightWords > 0);
  assert.ok(cmp.revisionRatio > 0.3, `expected substantial diff, got ${cmp.revisionRatio}`);
  assert.ok(diff.renderSideBySideDiff(cmp).includes("diff-pair-row"));

  // 5. Verify Blind Mode masking guards remain intact in app.js
  const appSource = fs.readFileSync(path.join(ASSETS_SOURCE_DIR, "app.js"), "utf8");
  assert.ok(
    appSource.includes("return (run.manifest && run.manifest.title) || displayRunId(run);"),
    "displayTitle must fall back to displayRunId(run) for Blind Mode safety",
  );
  assert.ok(
    appSource.includes("state.blindMode ? displayRunId(r) : r.run_id"),
    "search haystack must mask run_id in Blind Mode",
  );
  assert.ok(
    appSource.includes('showToast("Saved scorecard.json to " + displayRunId(run) + "!"'),
    "save toast must mask run_id in Blind Mode",
  );
  assert.ok(
    appSource.includes("webtoon-scroll-stage"),
    "Pillar 4 must include Webtoon / Manhwa vertical-scroll mode",
  );
  assert.ok(
    appSource.includes("renderIsolationAuditDetails"),
    "Run inspector must render Isolation & Anti-Cheat Audit details",
  );
  assert.ok(
    appSource.includes("Manual / Unverified"),
    "Gallery must gracefully label runs without isolation-report.json",
  );
  assert.ok(
    appSource.includes("INTERACTIVE · "),
    "Gallery must display interactive first-party agent preset badges",
  );
  assert.ok(
    appSource.includes("manual-interactive (hidden in blind mode)"),
    "Gallery must mask agent_preset during Blind Mode review",
  );
  assert.ok(
    appSource.includes("renderTraceMetricsPanel"),
    "Run inspector must render Run Telemetry & Token Trace Metrics panel",
  );
  assert.ok(
    appSource.includes('const shownModel = state.blindMode ? "Model " + (idx + 1) : modelName;'),
    "Gallery must mask trace by_model keys during Blind Mode review",
  );

  // 6. Verify Magnesium / Thermite deslopification invariants & Light/Dark theme support
  const cssSource = fs.readFileSync(path.join(ASSETS_SOURCE_DIR, "styles.css"), "utf8");
  const htmlSource = fs.readFileSync(path.join(ASSETS_SOURCE_DIR, "index.html"), "utf8");
  assert.ok(cssSource.includes("oklch(0.145 0 0)"), "styles.css must define OKLCH dark surface token");
  assert.ok(cssSource.includes("#c2410c"), "styles.css must define Thermite primary accent");
  assert.ok(cssSource.includes("prefers-color-scheme: dark"), "styles.css must respect system color scheme");
  assert.equal(/linear-gradient|radial-gradient|conic-gradient/i.test(cssSource), false, "styles.css must contain zero CSS gradients");
  assert.equal(/999px|99px/.test(cssSource), false, "styles.css must contain zero capsule pill radii");
  assert.equal(/text-transform:\s*uppercase/i.test(cssSource), false, "styles.css must contain zero uppercase heading transforms");
  assert.ok(htmlSource.includes('data-theme-choice="system"'), "index.html must expose System/Light/Dark theme switcher");
  assert.ok(appSource.includes("applyThemePreference"), "app.js must wire persistent theme switching");
  assert.ok(
    appSource.includes("function displayReasoningEffort(run)") &&
      appSource.includes('if (state.blindMode) return "";'),
    "app.js must mask reasoning_effort during Blind Mode review",
  );
  assert.ok(
    appSource.includes('reasoningEffortBadge(run, "Reasoning Effort: ")'),
    "Run inspector header and telemetry panel must surface Reasoning Effort badge",
  );
});

test("buildGallery propagates sanitized isolation audit metadata (including execution_mode & agent_preset) into gallery-data.json", () => {
  const tmp = makeTempDir("litrpg-gallery-isolation-");
  try {
    const runsDir = path.join(tmp, "runs");
    const runCopy = path.join(runsDir, "sample-run");
    fs.cpSync(SAMPLE_RUN_DIR, runCopy, { recursive: true });

    // Inject host-specific sandbox paths into run-config.json extra (as sandbox-start does)
    const cfgPath = path.join(runCopy, "run-config.json");
    const cfgObj = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Record<string, unknown>;
    cfgObj.reasoning_effort = "  max  ";
    cfgObj.extra = {
      ...(typeof cfgObj.extra === "object" && cfgObj.extra !== null ? cfgObj.extra : {}),
      sandbox_root: "/tmp/secret-host-path/sandboxes/sample-run",
      sandbox_repo: "/tmp/secret-host-path/sandboxes/sample-run/repo",
    };
    fs.writeFileSync(cfgPath, JSON.stringify(cfgObj, null, 2), "utf8");

    const auditDir = path.join(runCopy, "audit");
    fs.mkdirSync(auditDir, { recursive: true });
    const isolationReport = {
      schema_version: "1.0",
      run_id: "sample-run",
      created_at: "2026-01-15T12:00:00Z",
      completed_at: "2026-01-15T12:12:00Z",
      execution_mode: "manual-interactive",
      agent_preset: "agy",
      isolation_requested: "container",
      backend: "podman",
      container_enforced: true,
      container_image: "litrpg-bench-fx-sandbox:latest",
      research_mode: "offline",
      endpoint_base_url: "interactive",
      endpoint_protocol: "interactive",
      sandbox_root: "/tmp/secret-host-path/sandboxes/sample-run",
      sandbox_repo: "/tmp/secret-host-path/sandboxes/sample-run/repo",
      initial_commit_sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      final_commit_sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commit_count: 5,
      root_commit_intact: true,
      remotes_found: [],
      zero_remotes: true,
      git_allow_protocol: "none",
      shimmed_commands: ["gh", "ssh", "scp", "sftp", "rsync"],
      egress_allowed_count: 14,
      egress_blocked_count: 1,
      egress_allowed_hosts: ["127.0.0.1:11434"],
      egress_blocked_hosts: ["github.com"],
      blocked_commands_count: 1,
      blocked_commands: [
        {
          timestamp: "2026-01-15T12:05:00Z",
          command: "gh",
          args: ["repo", "clone", "other/run"],
          cwd: "/workspace",
          reason: "anti-clone shim",
        },
      ],
      fx_doctor: {
        checked: true,
        exit_code: 0,
        pass_count: 8,
        warn_count: 0,
        fail_count: 0,
      },
      dry_run: false,
      integrity_passed: true,
      integrity_issues: [],
      warnings: [],
      git_bundle_path: "/tmp/secret-host-path/runs/sample-run/audit/workspace.bundle",
    };
    fs.writeFileSync(
      path.join(auditDir, "isolation-report.json"),
      JSON.stringify(isolationReport, null, 2),
      "utf8",
    );

    const outDir = path.join(tmp, "site");
    const summary = buildGallery({ runsDir, includeExamples: false, outDir });
    const data = JSON.parse(fs.readFileSync(summary.data_json, "utf8")) as {
      runs: Array<{
        run_config: { reasoning_effort?: string };
        inspection: {
          run_config: { reasoning_effort?: string } | null;
          isolation: {
            execution_mode?: string;
            agent_preset?: string;
            backend: string;
            container_enforced: boolean;
            sandbox_root: string;
            sandbox_repo: string;
            git_bundle_path: string | null;
            egress_allowed_count: number;
            egress_blocked_count: number;
            egress_blocked_hosts: string[];
            blocked_commands_count: number;
            integrity_passed: boolean;
          } | null;
        };
      }>;
    };

    assert.equal(data.runs[0].run_config.reasoning_effort, "max");
    assert.equal(data.runs[0].inspection.run_config?.reasoning_effort, "max");

    const iso = data.runs[0].inspection.isolation;
    assert.ok(iso, "expected inspection.isolation to propagate into gallery-data.json");
    assert.equal(iso.execution_mode, "manual-interactive");
    assert.equal(iso.agent_preset, "agy");
    assert.equal(iso.backend, "podman");
    assert.equal(iso.container_enforced, true);
    assert.equal(iso.egress_allowed_count, 14);
    assert.equal(iso.egress_blocked_count, 1);
    assert.deepEqual(iso.egress_blocked_hosts, ["github.com"]);
    assert.equal(iso.blocked_commands_count, 1);
    assert.equal(iso.integrity_passed, true);

    // Host absolute paths must be stripped down to basenames across the entire public JSON output
    assert.equal(iso.sandbox_root.includes("/tmp/secret-host-path"), false);
    assert.equal(iso.sandbox_repo.includes("/tmp/secret-host-path"), false);
    assert.equal(iso.git_bundle_path, "workspace.bundle");
    const rawGalleryJson = fs.readFileSync(summary.data_json, "utf8");
    assert.equal(
      rawGalleryJson.includes("/tmp/secret-host-path"),
      false,
      "host absolute sandbox paths must not leak anywhere in gallery-data.json",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("buildGallery propagates sanitized trace metrics into gallery-data.json with zero host path leaks", () => {
  const tmp = makeTempDir("litrpg-gallery-traces-");
  try {
    const runsDir = path.join(tmp, "runs");
    const runCopy = path.join(runsDir, "sample-run");
    fs.cpSync(SAMPLE_RUN_DIR, runCopy, { recursive: true });

    const auditDir = path.join(runCopy, "audit");
    fs.mkdirSync(auditDir, { recursive: true });
    const traceSummary = {
      schema_version: "1.0",
      harvested_at: "2026-01-15T13:00:00Z",
      trace_files_count: 3,
      trace_total_bytes: 245_760,
      agents_detected: ["claude-code"],
      session_count: 1,
      subagent_count: 2,
      first_event_at: "2026-01-15T12:00:00Z",
      last_event_at: "2026-01-15T13:24:00Z",
      wall_clock_seconds: 5040,
      active_duration_seconds: 3120,
      user_turns: 4,
      assistant_turns: 62,
      tool_call_count: 118,
      tool_calls_by_name: { Write: 45, Bash: 38, Read: 35 },
      tokens: {
        input_tokens: 18_500,
        output_tokens: 185_000,
        thinking_tokens: 42_000,
        cache_read_tokens: 11_800_000,
        cache_creation_tokens: 380_000,
        total_tokens: 12_383_500,
      },
      main_agent_tokens: {
        input_tokens: 12_000,
        output_tokens: 120_000,
        thinking_tokens: 30_000,
        cache_read_tokens: 8_000_000,
        cache_creation_tokens: 250_000,
        total_tokens: 8_382_000,
      },
      subagent_tokens: {
        input_tokens: 6_500,
        output_tokens: 65_000,
        thinking_tokens: 12_000,
        cache_read_tokens: 3_800_000,
        cache_creation_tokens: 130_000,
        total_tokens: 4_001_500,
      },
      by_model: {
        "claude-opus-4-6": {
          turns: 42,
          input_tokens: 12_000,
          output_tokens: 120_000,
          thinking_tokens: 30_000,
          cache_read_tokens: 8_000_000,
          cache_creation_tokens: 250_000,
          total_tokens: 8_382_000,
        },
        "claude-sonnet-4-6": {
          turns: 20,
          input_tokens: 6_500,
          output_tokens: 65_000,
          thinking_tokens: 12_000,
          cache_read_tokens: 3_800_000,
          cache_creation_tokens: 130_000,
          total_tokens: 4_001_500,
        },
      },
      reported_cost_usd: 4.82,
      // Stray unexpected host path field must be dropped by sanitizeTracesForPublic
      host_trace_dir: "/tmp/secret-host-trace-path/.claude/projects",
    };
    fs.writeFileSync(
      path.join(auditDir, "trace-summary.json"),
      JSON.stringify(traceSummary, null, 2),
      "utf8",
    );

    const outDir = path.join(tmp, "site");
    const summary = buildGallery({ runsDir, includeExamples: false, outDir });
    const rawGalleryJson = fs.readFileSync(summary.data_json, "utf8");
    assert.equal(
      rawGalleryJson.includes("/tmp/secret-host-trace-path"),
      false,
      "unexpected host path keys must not leak from trace-summary.json into gallery-data.json",
    );

    const data = JSON.parse(rawGalleryJson) as {
      runs: Array<{
        inspection: {
          traces: {
            agents_detected: string[];
            active_duration_seconds: number | null;
            wall_clock_seconds: number | null;
            subagent_count: number;
            tool_call_count: number;
            tokens: { total_tokens: number; output_tokens: number; thinking_tokens: number };
            by_model: Record<string, { turns: number; total_tokens: number }>;
            reported_cost_usd: number | null;
          } | null;
        };
      }>;
    };

    const tr = data.runs[0].inspection.traces;
    assert.ok(tr, "expected inspection.traces to propagate into gallery-data.json");
    assert.deepEqual(tr.agents_detected, ["claude-code"]);
    assert.equal(tr.active_duration_seconds, 3120);
    assert.equal(tr.wall_clock_seconds, 5040);
    assert.equal(tr.subagent_count, 2);
    assert.equal(tr.tool_call_count, 118);
    assert.equal(tr.tokens.total_tokens, 12_383_500);
    assert.equal(tr.tokens.output_tokens, 185_000);
    assert.equal(tr.tokens.thinking_tokens, 42_000);
    assert.equal(tr.by_model["claude-opus-4-6"].turns, 42);
    assert.equal(tr.reported_cost_usd, 4.82);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
