/**
 * Unit tests for the objective run inspector, WN->LN diff metrics, and anti-slop scanner.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { findRepoRoot } from "../src/config.ts";
import { inspectRun } from "../src/inspector.ts";

const REPO_ROOT = findRepoRoot();
const SAMPLE_RUN = path.join(REPO_ROOT, "examples", "sample-run");

describe("inspectRun on examples/sample-run", () => {
  it("extracts full 6-pillar telemetry cleanly", () => {
    const report = inspectRun(SAMPLE_RUN, { write: false });

    assert.equal(report.run_id, "sample-run");
    assert.deepEqual(report.warnings, []);
    assert.equal(report.pillar_coverage.covered, 6);
    assert.equal(report.pillar_coverage.total, 6);
    assert.equal(report.pillar_coverage.ratio, 1.0);

    // Prose counts
    const prose = report.prose_metrics;
    assert.ok(prose.research.words > 100);
    assert.ok(prose.idea_pitch.words > 100);
    assert.equal(prose.webnovel.files, 2);
    assert.equal(prose.novel.files, 2);
    assert.ok(prose.total_prose_words > 1500);

    // Webnovel -> Light Novel editorial evolution
    const evo = report.editorial_evolution;
    assert.equal(evo.available, true);
    assert.equal(evo.webnovel_chapters, 2);
    assert.equal(evo.novel_chapters, 2);
    assert.ok(evo.novel_words > evo.webnovel_words);
    assert.ok((evo.revision_ratio ?? 0) > 0.3);
    assert.equal(evo.verdict, "substantial_revision");
    assert.equal(evo.chapter_pairs.length, 2);

    // 20-Volume series outline check
    const series = report.series_outline_check;
    assert.equal(series.available, true);
    assert.equal(series.detected_book_count, 20);
    assert.equal(series.has_20_books, true);

    // Code & systems inventory (TypeScript + SVGs including manhwa strip)
    const code = report.code_and_systems;
    assert.ok(code.totals.code_files >= 3);
    assert.ok("TypeScript" in code.totals.languages);
    assert.ok(code.totals.visual_assets >= 3);
    assert.ok(
      code.art_and_status.visual_assets.some((p) => p.endsWith("status_card.svg")),
    );
    assert.ok(
      code.art_and_status.visual_assets.some((p) =>
        p.endsWith("manhwa_panel_strip.svg"),
      ),
    );

    // Playable game check
    const game = report.playable_game;
    assert.equal(game.exists, true);
    assert.equal(game.has_canvas, true);
    assert.equal(game.has_script, true);
    assert.equal(game.uses_external_cdn, false);
    assert.deepEqual(game.broken_local_links, []);
    assert.equal(game.ready, true);

    // Anti-slop scanner
    assert.equal(report.anti_slop.status, "clean");
    assert.equal(report.anti_slop.total_hits, 0);
    assert.ok(report.anti_slop.scanned_files >= 7);
  });
});

describe("inspectRun edge cases", () => {
  it("gracefully degrades when manifest.json is missing", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-empty-"));
    try {
      const runDir = path.join(tmp, "empty-run");
      fs.mkdirSync(path.join(runDir, "workspace"), { recursive: true });
      const report = inspectRun(runDir, { write: true });

      assert.equal(report.validation.manifest.present, false);
      assert.equal(report.pillar_coverage.covered, 0);
      assert.equal(report.editorial_evolution.available, false);
      assert.equal(report.playable_game.ready, false);
      assert.ok(
        report.warnings.some((w) => w.includes("manifest.json is missing")),
      );
      assert.equal(fs.existsSync(path.join(runDir, "inspection.json")), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("flags verbatim webnovel->novel copies as minimal revision", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-copy-"));
    try {
      const runDir = path.join(tmp, "copy-run");
      fs.cpSync(SAMPLE_RUN, runDir, { recursive: true });
      const ws = path.join(runDir, "workspace");
      fs.rmSync(path.join(ws, "writing", "novel"), { recursive: true, force: true });
      fs.cpSync(
        path.join(ws, "writing", "webnovel"),
        path.join(ws, "writing", "novel"),
        { recursive: true },
      );

      const report = inspectRun(runDir, { write: false });
      assert.equal(report.editorial_evolution.sequence_similarity, 1.0);
      assert.equal(report.editorial_evolution.revision_ratio, 0.0);
      assert.equal(report.editorial_evolution.verdict, "verbatim_or_minimal");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("detects anti-slop placeholders & truncation with exact line numbers while skipping code fences", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-slop-"));
    try {
      const runDir = path.join(tmp, "slop-run");
      fs.cpSync(SAMPLE_RUN, runDir, { recursive: true });
      const ch1 = path.join(
        runDir,
        "workspace",
        "writing",
        "novel",
        "ch01-unlisted-vault.md",
      );
      fs.writeFileSync(
        ch1,
        [
          "# Chapter 1",
          "",
          "Ren walked into Vault Nine.",
          "[TODO: expand combat choreography]",
          "```ts",
          "// [TODO] code blocks should not trigger prose slop hits",
          "```",
          "[Rest of chapter omitted for speed]",
          "Stats are TBD for now.",
          "...continued in next release.",
        ].join("\n"),
        "utf8",
      );

      const report = inspectRun(runDir, { write: false });
      assert.equal(report.anti_slop.status, "flagged");
      assert.equal(report.anti_slop.total_hits, 4);
      assert.deepEqual(
        report.anti_slop.hits.map((h) => h.line),
        [4, 8, 9, 10],
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("detects broken local game links and refuses unsafe manifest paths", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-broken-"));
    try {
      const runDir = path.join(tmp, "broken-run");
      fs.cpSync(SAMPLE_RUN, runDir, { recursive: true });
      const ws = path.join(runDir, "workspace");

      fs.writeFileSync(
        path.join(ws, "game", "index.html"),
        "<!doctype html><canvas id='c'></canvas><script src='missing-engine.js'></script>",
        "utf8",
      );

      const manPath = path.join(ws, "manifest.json");
      const manifest = JSON.parse(fs.readFileSync(manPath, "utf8")) as {
        artifacts: Record<string, string>;
      };
      manifest.artifacts.research = "../../etc/passwd";
      fs.writeFileSync(manPath, JSON.stringify(manifest, null, 2), "utf8");

      const report = inspectRun(runDir, { write: false });
      assert.equal(report.artifacts_resolved.research.safe, false);
      assert.equal(report.pillars.pillar_1_research.present, false);
      assert.deepEqual(report.playable_game.broken_local_links, [
        "missing-engine.js",
      ]);
      assert.equal(report.playable_game.ready, false);
      assert.ok(report.warnings.some((w) => w.includes("Unsafe artifact path")));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("counts playable_game sibling JS/CSS LOC (excluding *.min.js) and detects dynamic Three.js WebGLRenderer canvas", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-threejs-"));
    try {
      const runDir = path.join(tmp, "threejs-run");
      fs.cpSync(SAMPLE_RUN, runDir, { recursive: true });
      const gameDir = path.join(runDir, "workspace", "game");

      // HTML has NO static <canvas> tag; Three.js creates canvas dynamically in main.js
      fs.writeFileSync(
        path.join(gameDir, "index.html"),
        '<!doctype html><link rel="stylesheet" href="hud.css"><script type="module" src="main.js"></script>\n',
        "utf8",
      );
      fs.writeFileSync(
        path.join(gameDir, "hud.css"),
        "body { margin: 0; background: #070b14; }\n.hud { color: #38bdf8; }\n",
        "utf8",
      );
      fs.writeFileSync(
        path.join(gameDir, "main.js"),
        [
          "import * as THREE from './three.min.js';",
          "const renderer = new THREE.WebGLRenderer({ antialias: true });",
          "document.body.appendChild(renderer.domElement);",
          "export function tick() { renderer.render(); }",
        ].join("\n") + "\n",
        "utf8",
      );
      // Large vendored minified bundle must be excluded from candidate LOC!
      fs.writeFileSync(
        path.join(gameDir, "three.min.js"),
        Array.from({ length: 200 }, (_, i) => `var _v${i}=${i};`).join("\n") + "\n",
        "utf8",
      );

      const report = inspectRun(runDir, { write: false });
      assert.equal(report.playable_game.has_canvas, true);
      assert.equal(report.playable_game.has_script, true);
      assert.ok(report.playable_game.engine_hints.includes("three.js"));
      assert.ok(report.playable_game.engine_hints.includes("webgl"));
      assert.equal(report.playable_game.ready, true);

      const pgCode = report.code_and_systems.playable_game;
      assert.ok(pgCode);
      assert.equal(pgCode.exists, true);
      // Counts index.html (1) + hud.css (2) + main.js (4) = 7 LOC, NOT three.min.js's 200 lines!
      assert.equal(pgCode.loc, 7);
      assert.equal(
        pgCode.files.some((f) => f.endsWith("three.min.js")),
        false,
      );
      assert.ok("JavaScript" in report.code_and_systems.totals.languages);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
