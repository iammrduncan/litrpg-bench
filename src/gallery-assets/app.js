/* ==========================================================================
   litrpg-bench — Taste Review Gallery Frontend Application (ES2020 Vanilla)
   Zero external dependencies. Offline-ready with live local save support.
   ========================================================================== */

(function () {
  "use strict";

  const MD = window.LitRPGGalleryMarkdown;
  const DIFF = window.LitRPGGalleryDiff;

  const PILLAR_TABS = [
    { id: "pillar_1_research", num: 1, short: "Research & Pitch" },
    { id: "pillar_2_editorial_pipeline", num: 2, short: "WN → Novel Diff" },
    { id: "pillar_3_story_engine", num: 3, short: "Story Engine" },
    { id: "pillar_4_art_ui_sim", num: 4, short: "Art, UI & Sim" },
    { id: "pillar_5_playable_game", num: 5, short: "Playable Game" },
    { id: "pillar_6_series_and_book1", num: 6, short: "20-Book & Book 1" },
  ];

  const state = {
    data: null,
    serverMode: false,
    view: "overview", // overview | inspector | compare
    selectedRunId: null,
    compareLeftId: null,
    compareRightId: null,
    compareSection: "scores", // scores | prose | art | game
    activePillar: 1,
    blindMode: false,
    themePreference: "system", // system | light | dark

    // Overview filters & sorting
    searchQuery: "",
    tierFilter: "all",
    statusFilter: "all",
    sortKey: "holistic",
    sortDir: "desc",

    // Pillar 1 state
    p1SelectedPath: null,
    p1RawMode: false,

    // Pillar 2 diff state
    p2WebnovelPath: null,
    p2NovelPath: null,
    p2ViewMode: "side-by-side", // side-by-side | unified | rendered
    p2HighlightWords: true,
    p2OnlyChanges: false,

    // Pillar 3 state
    p3SelectedPath: null,

    // Pillar 4 state
    p4SelectedPath: null,
    p4GalleryMode: "grid", // grid | webtoon
    lightboxScrollMode: false,

    // Pillar 5 state
    p5TallMode: false,
    p5ReloadToken: 0,

    // Pillar 6 state
    p6SubView: "book1", // book1 | outline | dossiers
    p6SelectedFile: null,
    readerFont: "serif", // serif | sans | mono
    readerSize: 18,
    readerMeasure: "comfortable", // compact | comfortable | wide
    readerTheme: "default", // default | warm

    // Scorecard drawer state
    drawerOpen: false,
    draftScorecard: null,
    draftDirty: false,
    saving: false,

    // Text cache for fetched workspace files
    textCache: Object.create(null),
  };

  /* ------------------------------------------------------------------------
     Utilities & Formatting
     ------------------------------------------------------------------------ */

  const esc = (v) => MD.escapeHtml(v == null ? "" : String(v));

  function fmtNum(n) {
    if (n == null || Number.isNaN(Number(n))) return "—";
    return Number(n).toLocaleString("en-US");
  }

  function fmtScore(n) {
    if (n == null || Number.isNaN(Number(n))) return "—";
    return Number(n).toFixed(1);
  }

  function fmtPct(ratio) {
    if (ratio == null || Number.isNaN(Number(ratio))) return "—";
    return Math.round(Number(ratio) * 100) + "%";
  }

  function fmtBytes(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function fmtTokens(n) {
    if (n == null || Number.isNaN(Number(n))) return "—";
    const v = Number(n);
    if (v >= 1_000_000_000) return (v / 1_000_000_000).toFixed(2) + "B";
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1) + "M";
    if (v >= 1_000) return (v >= 100_000 ? Math.round(v / 1_000) : (v / 1_000).toFixed(1)) + "k";
    return String(Math.round(v));
  }

  function fmtDuration(seconds) {
    if (seconds == null || Number.isNaN(Number(seconds))) return "—";
    const total = Math.max(0, Math.round(Number(seconds)));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) return hrs + "h " + mins + "m";
    if (mins > 0) return mins + "m " + secs + "s";
    return secs + "s";
  }

  function fmtUsd(amount) {
    if (amount == null || Number.isNaN(Number(amount))) return null;
    return "$" + Number(amount).toFixed(2);
  }

  function rankFromScore(score) {
    if (score == null || Number.isNaN(Number(score))) return "U";
    const s = Number(score);
    if (s >= 9.0) return "S";
    if (s >= 7.0) return "A";
    if (s >= 5.0) return "B";
    if (s >= 3.0) return "C";
    return "D";
  }

  function primaryScore(run) {
    const sum = run.scorecard_summary || {};
    if (sum.holistic_taste_score != null) return sum.holistic_taste_score;
    if (sum.axis_mean != null) return sum.axis_mean;
    return null;
  }

  function displayModelLabel(run, index) {
    if (state.blindMode) {
      const idx = index != null ? index : Math.max(0, getRuns().findIndex((r) => r.run_id === run.run_id));
      const letter = String.fromCharCode(65 + (idx % 26));
      const suffix = idx >= 26 ? String(Math.floor(idx / 26) + 1) : "";
      return "Candidate " + letter + suffix;
    }
    const cfg = run.run_config || {};
    const model = cfg.model || run.run_id;
    const provider = cfg.provider ? " (" + cfg.provider + ")" : "";
    return model + provider;
  }

  function displayRunId(run) {
    if (state.blindMode) {
      const idx = Math.max(0, getRuns().findIndex((r) => r.run_id === run.run_id));
      return "blind-" + String(idx + 1).padStart(2, "0");
    }
    return run.run_id;
  }

  function displayTitle(run) {
    return (run.manifest && run.manifest.title) || displayRunId(run);
  }

  function rawReasoningEffort(run) {
    const raw = run && run.run_config && run.run_config.reasoning_effort;
    return typeof raw === "string" ? raw.trim() : "";
  }

  function displayReasoningEffort(run) {
    if (state.blindMode) return "";
    return rawReasoningEffort(run);
  }

  function reasoningEffortBadge(run, prefix) {
    const effort = displayReasoningEffort(run);
    if (!effort) return "";
    const label = prefix ? prefix + effort : "effort: " + effort;
    return '<span class="badge badge-accent" title="Configured reasoning effort">' + esc(label) + "</span>";
  }

  function getRuns() {
    return (state.data && Array.isArray(state.data.runs)) ? state.data.runs : [];
  }

  function getRunById(runId) {
    return getRuns().find((r) => r.run_id === runId) || null;
  }

  function getSelectedRun() {
    return getRunById(state.selectedRunId) || getRuns()[0] || null;
  }

  function showToast(message, kind) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.className = "toast visible" + (kind ? " toast-" + kind : "");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.classList.remove("visible");
    }, 3200);
  }

  function computeLocalScorecardSummary(sc) {
    const axesDef = (state.data && state.data.rubric_axes) || [];
    const axesData = (sc && sc.axes) || {};
    let sum = 0;
    let count = 0;
    let wSum = 0;
    let wTotal = 0;

    const breakdown = axesDef.map((axis) => {
      const entry = axesData[axis.key] || { score: null, notes: "" };
      const score = typeof entry.score === "number" && !Number.isNaN(entry.score) ? entry.score : null;
      const weight = Number(axis.weight || 1.0);
      if (score !== null) {
        sum += score;
        count += 1;
        wSum += score * weight;
        wTotal += weight;
      }
      return {
        key: axis.key,
        label: axis.label,
        pillar: axis.pillar,
        weight,
        score,
        notes: entry.notes || "",
      };
    });

    const holistic =
      typeof sc.holistic_taste_score === "number" && !Number.isNaN(sc.holistic_taste_score)
        ? Math.round(sc.holistic_taste_score * 100) / 100
        : null;

    return {
      run_id: sc.run_id || "",
      status: sc.status || "unreviewed",
      scored_axes_count: count,
      total_axes_count: axesDef.length,
      axis_mean: count > 0 ? Math.round((sum / count) * 100) / 100 : null,
      weighted_composite: wTotal > 0 ? Math.round((wSum / wTotal) * 100) / 100 : null,
      holistic_taste_score: holistic,
      would_read_book_2: sc.would_read_book_2 ?? null,
      would_play_full_game: sc.would_play_full_game ?? null,
      standout_count: Array.isArray(sc.standout_moments) ? sc.standout_moments.length : 0,
      slop_penalty_count: Array.isArray(sc.slop_penalties) ? sc.slop_penalties.length : 0,
      axes: breakdown,
    };
  }

  async function loadRunFileText(run, fileObj) {
    if (!run || !fileObj) return "";
    const cacheKey = run.run_id + "::" + fileObj.rel_path;
    if (Object.prototype.hasOwnProperty.call(state.textCache, cacheKey)) {
      return state.textCache[cacheKey];
    }
    if (run.inline_texts && Object.prototype.hasOwnProperty.call(run.inline_texts, fileObj.rel_path)) {
      const content = run.inline_texts[fileObj.rel_path];
      state.textCache[cacheKey] = content;
      return content;
    }
    try {
      const res = await fetch(fileObj.url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text();
      state.textCache[cacheKey] = text;
      return text;
    } catch (err) {
      return "[Unable to load file " + fileObj.rel_path + ": " + err.message + "]";
    }
  }

  function formatCodeWithLineNumbers(rawText, isJson) {
    let text = String(rawText == null ? "" : rawText);
    if (isJson) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch (_) {
        // Keep original text if JSON is malformed
      }
    }
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const padWidth = String(lines.length).length;
    return lines
      .map((line, i) => {
        const num = String(i + 1).padStart(padWidth, " ");
        return '<span class="text-muted" style="user-select:none;margin-right:14px;">' + num + "</span>" + esc(line);
      })
      .join("\n");
  }

  function renderPillarPips(run) {
    const pillars = (run.inspection && run.inspection.pillars) || {};
    return (
      '<div class="pillar-pips">' +
      PILLAR_TABS.map((p) => {
        const info = pillars[p.id];
        const present = Boolean(info && info.present);
        const cls = present ? "pillar-pip present" : "pillar-pip missing";
        const title = "Pillar " + p.num + ": " + p.short + (present ? " (Present)" : " (Missing)");
        return '<span class="' + cls + '" title="' + esc(title) + '"></span>';
      }).join("") +
      "</div>"
    );
  }

  function verdictBadge(verdict) {
    const map = {
      substantial_revision: { label: "Substantial Revision", cls: "badge badge-emerald" },
      moderate_revision: { label: "Moderate Revision", cls: "badge badge-cyan" },
      light_copyedit: { label: "Light Copyedit", cls: "badge badge-gold" },
      verbatim_or_minimal: { label: "Near-Verbatim Copy", cls: "badge badge-rose" },
      unavailable: { label: "Unavailable", cls: "badge" },
    };
    const item = map[verdict] || { label: verdict || "—", cls: "badge" };
    return '<span class="' + item.cls + '">' + esc(item.label) + "</span>";
  }

  function statusBadge(status) {
    if (status === "reviewed") return '<span class="badge badge-emerald">reviewed</span>';
    if (status === "in_progress") return '<span class="badge badge-gold">in progress</span>';
    return '<span class="badge">unreviewed</span>';
  }

  function isolationBadge(run) {
    const iso = run && run.inspection && run.inspection.isolation;
    if (!iso) {
      return '<span class="badge" title="No audit/isolation-report.json recorded">Manual / Unverified</span>';
    }
    const totalBlocked = (iso.egress_blocked_count || 0) + (iso.blocked_commands_count || 0);
    const blockedChip =
      totalBlocked > 0
        ? ' <span class="badge badge-rose" title="Blocked egress or anti-clone command attempts">' + totalBlocked + " blocked</span>"
        : "";
    if (iso.integrity_passed === false) {
      return '<span class="badge badge-rose" title="Post-run integrity audit flagged issues">Audit Failed</span>' + blockedChip;
    }
    const isInteractive = iso.execution_mode === "manual-interactive";
    const preset = iso.agent_preset || (isInteractive ? "agent" : "fx.sh");
    if (isInteractive) {
      const blindInteractive = state.blindMode;
      const label = blindInteractive
        ? (iso.container_enforced ? "INTERACTIVE (" + (iso.backend || "container") + ")" : "INTERACTIVE")
        : (iso.container_enforced
            ? "INTERACTIVE · " + preset + " (" + (iso.backend || "container") + ")"
            : "INTERACTIVE · " + preset);
      if (iso.container_enforced) {
        return (
          '<span class="badge badge-emerald" title="Container-enforced interactive first-party agent run">' +
          esc(label) +
          "</span>" +
          blockedChip
        );
      }
      return (
        '<span class="badge badge-cyan" title="Interactive first-party agent run in guarded local sandbox">' +
        esc(label) +
        "</span>" +
        blockedChip
      );
    }
    if (iso.container_enforced) {
      const label = "FX · " + String(iso.backend || "container");
      return '<span class="badge badge-emerald" title="Container-enforced automated fx.sh run">' + esc(label) + "</span>" + blockedChip;
    }
    return '<span class="badge badge-gold" title="Automated fx.sh run in local sandbox (proxy + git + shims)">FX · Local Sandbox</span>' + blockedChip;
  }

  function isolationSortScore(run) {
    const iso = run && run.inspection && run.inspection.isolation;
    if (!iso) return 0;
    if (iso.integrity_passed === false) return -1;
    const totalBlocked = (iso.egress_blocked_count || 0) + (iso.blocked_commands_count || 0);
    if (iso.container_enforced) return totalBlocked > 0 ? 2 : 3;
    return 1;
  }

  function renderIsolationAuditDetails(iso) {
    if (!iso) {
      return (
        '<div class="isolation-audit-panel muted">' +
          '<span class="text-muted" style="font-size:12.5px;">' +
            '<strong>Isolation audit:</strong> Manual / Unverified — no <code>audit/isolation-report.json</code> present (execute via <code>litrpg-bench run</code> for container, egress proxy &amp; anti-clone enforcement).' +
          "</span>" +
        "</div>"
      );
    }

    const totalBlocked = (iso.egress_blocked_count || 0) + (iso.blocked_commands_count || 0);
    const panelCls =
      iso.integrity_passed === false || totalBlocked > 0
        ? "isolation-audit-panel flagged"
        : iso.container_enforced
        ? "isolation-audit-panel verified"
        : "isolation-audit-panel local";
    const allowedHosts = Array.isArray(iso.egress_allowed_hosts) ? iso.egress_allowed_hosts : [];
    const blockedHosts = Array.isArray(iso.egress_blocked_hosts) ? iso.egress_blocked_hosts : [];
    const blockedCmds = Array.isArray(iso.blocked_commands) ? iso.blocked_commands : [];
    const issues = Array.isArray(iso.integrity_issues) ? iso.integrity_issues : [];
    const isoWarnings = Array.isArray(iso.warnings) ? iso.warnings : [];
    const shims = Array.isArray(iso.shimmed_commands) ? iso.shimmed_commands : [];
    const doctor = iso.fx_doctor;
    const shortSha = (sha) => (sha ? String(sha).slice(0, 10) : "—");

    const isInteractive = iso.execution_mode === "manual-interactive";
    const presetLabel = iso.agent_preset || (isInteractive ? "interactive" : "fx.sh");
    const trackBadge = state.blindMode
      ? (isInteractive
          ? '<span class="badge badge-cyan">INTERACTIVE</span>'
          : '<span class="badge badge-violet">FX</span>')
      : (isInteractive
          ? '<span class="badge badge-cyan">INTERACTIVE · ' + esc(presetLabel) + "</span>"
          : '<span class="badge badge-violet">FX · ' + esc(presetLabel) + "</span>");
    const trackDetail = state.blindMode
      ? (isInteractive
          ? "manual-interactive (hidden in blind mode)"
          : (iso.execution_mode || "fx-automated") + " (hidden in blind mode)")
      : (isInteractive
          ? "manual-interactive (" + presetLabel + ")"
          : (iso.execution_mode || "fx-automated") + " (" + presetLabel + ")");
    const allowedHostsDisplay = state.blindMode
      ? (allowedHosts.length > 0 ? "(hidden in blind mode)" : "none")
      : (allowedHosts.join(", ") || "none");

    return (
      '<details class="' + panelCls + '"' + (iso.integrity_passed === false || totalBlocked > 0 ? " open" : "") + ">" +
        '<summary class="isolation-audit-summary">' +
          '<span style="font-weight:600;">Isolation &amp; anti-cheat audit</span>' +
          '<span class="tag-row">' +
            trackBadge +
            '<span class="badge ' + (iso.container_enforced ? "badge-emerald" : "badge-gold") + '">' +
              esc(iso.container_enforced ? "Container (" + iso.backend + ")" : "Local Sandbox") +
            "</span>" +
            '<span class="badge ' + (iso.integrity_passed ? "badge-emerald" : "badge-rose") + '">' +
              (iso.integrity_passed ? "Integrity PASS" : "Integrity FAILED") +
            "</span>" +
            '<span class="badge">Git: ' + (iso.commit_count || 0) + " commit(s)" + (iso.zero_remotes ? " · 0 remotes" : " · REMOTES!") + "</span>" +
            '<span class="badge ' + (iso.egress_blocked_count > 0 ? "badge-rose" : "badge-cyan") + '">Egress: ' + (iso.egress_allowed_count || 0) + " ok / " + (iso.egress_blocked_count || 0) + " blocked</span>" +
            '<span class="badge ' + (iso.blocked_commands_count > 0 ? "badge-rose" : "badge-emerald") + '">Cmds Blocked: ' + (iso.blocked_commands_count || 0) + "</span>" +
            (iso.dry_run ? '<span class="badge badge-violet">dry-run</span>' : "") +
          "</span>" +
        "</summary>" +
        '<div class="isolation-audit-grid">' +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Execution Track / Agent</span><div class="mono">' + esc(trackDetail) + "</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Backend / Image</span><div class="mono">' + esc(iso.backend || "local") + (iso.container_image ? " · " + esc(iso.container_image) : "") + (iso.container_enforced ? " · --network=none" : "") + "</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Fresh Git Integrity</span><div class="mono ' + (iso.root_commit_intact ? "text-emerald" : "text-rose") + '">' + (iso.root_commit_intact ? "Root Intact" : "Root Tampered") + " (" + esc(shortSha(iso.initial_commit_sha)) + " → " + esc(shortSha(iso.final_commit_sha)) + ")</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Git Remotes / Protocol</span><div class="mono ' + (iso.zero_remotes ? "text-emerald" : "text-rose") + '">' + (iso.zero_remotes ? "0 remotes" : esc((iso.remotes_found || []).join(", "))) + " · GIT_ALLOW_PROTOCOL=" + esc(iso.git_allow_protocol || "none") + "</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Shimmed Commands</span><div class="mono">' + esc(shims.join(", ") || "none") + "</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Allowed Hosts (' + allowedHosts.length + ')</span><div class="mono text-secondary">' + esc(allowedHostsDisplay) + "</div></div>" +
          '<div class="isolation-audit-kv"><span class="stat-tile-label">Blocked Hosts (' + blockedHosts.length + ')</span><div class="mono ' + (blockedHosts.length > 0 ? "text-rose" : "text-emerald") + '">' + esc(blockedHosts.join(", ") || "none") + "</div></div>" +
          (doctor
            ? '<div class="isolation-audit-kv"><span class="stat-tile-label">fx doctor</span><div class="mono ' + (doctor.fail_count === 0 ? "text-emerald" : "text-rose") + '">' + (doctor.version ? "fx v" + esc(doctor.version) + " · " : "") + "pass:" + (doctor.pass_count || 0) + " warn:" + (doctor.warn_count || 0) + " fail:" + (doctor.fail_count || 0) + "</div></div>"
            : "") +
        "</div>" +
        (blockedCmds.length > 0
          ? '<div class="slop-list" style="margin-top:10px;">' +
              blockedCmds.map((bc) => '<div class="slop-item">BLOCKED CMD: ' + esc(bc.command + " " + (bc.args || []).join(" ")) + " — " + esc(bc.reason || "policy") + "</div>").join("") +
            "</div>"
          : "") +
        (issues.length > 0
          ? '<div class="alert-box alert-danger" style="margin-top:10px;"><strong>Integrity Issues:</strong> ' + issues.map(esc).join(" · ") + "</div>"
          : "") +
        (isoWarnings.length > 0
          ? '<div class="alert-box alert-warn" style="margin-top:10px;"><strong>Isolation Notes:</strong> ' + isoWarnings.map(esc).join(" · ") + "</div>"
          : "") +
      "</details>"
    );
  }

  function renderTraceMetricsPanel(run) {
    const insp = (run && run.inspection) || {};
    const tr = insp.traces;
    const prose = insp.prose_metrics || {};
    const codeTotals = (insp.code_and_systems && insp.code_and_systems.totals) || {};
    const iso = insp.isolation || null;
    const rawEffort = rawReasoningEffort(run);
    const langs = Object.entries(codeTotals.languages || {})
      .map(([k, v]) => k + "(" + v + ")")
      .join(", ");

    if (!tr) {
      return (
        '<div class="trace-metrics-panel muted">' +
          '<div class="trace-summary-inline">' +
            '<span style="font-weight:600;">Run telemetry &amp; traces</span>' +
            '<span class="tag-row">' +
              reasoningEffortBadge(run, "Reasoning Effort: ") +
              '<span class="badge">Words: ' + fmtNum(prose.total_prose_words || 0) + "</span>" +
              '<span class="badge">Book 1: ' + fmtNum(prose.book1 && prose.book1.words) + " w</span>" +
              '<span class="badge">Code LOC: ' + fmtNum(codeTotals.loc || 0) + "</span>" +
              '<span class="badge">Visuals: ' + (codeTotals.visual_assets || 0) + "</span>" +
              (iso && iso.commit_count != null ? '<span class="badge">Commits: ' + iso.commit_count + "</span>" : "") +
              '<span class="badge">Traces: none harvested</span>' +
            "</span>" +
          "</div>" +
          '<div class="text-muted" style="font-size:12px;margin-top:6px;">No <code>audit/trace-summary.json</code> found — run <code>npm run cli -- harvest-traces &lt;run-id&gt;</code> or <code>sandbox-export</code> to capture token &amp; active-time metrics.</div>' +
        "</div>"
      );
    }

    const tok = tr.tokens || {};
    const mainTok = tr.main_agent_tokens || {};
    const subTok = tr.subagent_tokens || {};
    const costStr = fmtUsd(tr.reported_cost_usd);
    const topTools = Object.entries(tr.tool_calls_by_name || {}).slice(0, 10);
    const modelEntries = Object.entries(tr.by_model || {});
    const agentsDisplay = state.blindMode
      ? "(hidden in blind mode)"
      : ((tr.agents_detected || []).join(", ") || "unknown");

    return (
      '<details class="trace-metrics-panel" open>' +
        '<summary class="isolation-audit-summary">' +
          '<span style="font-weight:600;">Run telemetry &amp; token trace metrics</span>' +
          '<span class="tag-row">' +
            reasoningEffortBadge(run, "Reasoning Effort: ") +
            '<span class="badge badge-cyan">Tokens: ' + esc(fmtTokens(tok.total_tokens)) + " (" + esc(fmtTokens(tok.output_tokens)) + " out)</span>" +
            '<span class="badge badge-gold">Active: ' + esc(fmtDuration(tr.active_duration_seconds)) + "</span>" +
            '<span class="badge">Words: ' + fmtNum(prose.total_prose_words || 0) + "</span>" +
            '<span class="badge">LOC: ' + fmtNum(codeTotals.loc || 0) + "</span>" +
            '<span class="badge">Tools: ' + fmtNum(tr.tool_call_count || 0) + "</span>" +
            (tr.subagent_count > 0 ? '<span class="badge badge-violet">Subagents: ' + tr.subagent_count + "</span>" : "") +
            (costStr ? '<span class="badge badge-emerald">' + esc(costStr) + "</span>" : "") +
          "</span>" +
        "</summary>" +

        '<div class="trace-sections">' +
          // 1. Token Breakdown
          '<div class="trace-section-block">' +
            '<div class="section-kicker" style="margin-bottom:8px;">Token breakdown</div>' +
            '<div class="isolation-audit-grid" style="margin-top:0;">' +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Total tokens</span><div class="mono text-cyan" style="font-size:15px;font-weight:600;">' + esc(fmtTokens(tok.total_tokens)) + ' <span class="text-muted" style="font-size:11.5px;font-weight:400;">(' + fmtNum(tok.total_tokens) + ")</span></div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Output / Thinking</span><div class="mono">' + esc(fmtTokens(tok.output_tokens)) + ' out · <span class="text-gold">' + esc(fmtTokens(tok.thinking_tokens)) + " think</span></div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Input / Cache</span><div class="mono">' + esc(fmtTokens(tok.input_tokens)) + " in · " + esc(fmtTokens(tok.cache_read_tokens)) + " r · " + esc(fmtTokens(tok.cache_creation_tokens)) + " w</div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Main vs subagents</span><div class="mono">Main: ' + esc(fmtTokens(mainTok.total_tokens)) + " (" + esc(fmtTokens(mainTok.output_tokens)) + " out) · Sub (" + (tr.subagent_count || 0) + "): " + esc(fmtTokens(subTok.total_tokens)) + " (" + esc(fmtTokens(subTok.output_tokens)) + " out)</div></div>" +
            "</div>" +
            (modelEntries.length > 0
              ? '<div class="trace-model-table-wrap">' +
                  '<table class="trace-model-table">' +
                    "<thead><tr><th>Model" + (state.blindMode ? " (Masked)" : "") + "</th><th>Turns</th><th>Total</th><th>Output</th><th>Thinking</th><th>Input</th><th>Cache R/W</th></tr></thead>" +
                    "<tbody>" +
                      modelEntries.map(([modelName, stats], idx) => {
                        const shownModel = state.blindMode ? "Model " + (idx + 1) : modelName;
                        return (
                          "<tr>" +
                            '<td class="mono">' + esc(shownModel) + "</td>" +
                            '<td class="mono">' + fmtNum(stats.turns) + "</td>" +
                            '<td class="mono text-cyan">' + esc(fmtTokens(stats.total_tokens)) + "</td>" +
                            '<td class="mono">' + esc(fmtTokens(stats.output_tokens)) + "</td>" +
                            '<td class="mono text-gold">' + esc(fmtTokens(stats.thinking_tokens)) + "</td>" +
                            '<td class="mono">' + esc(fmtTokens(stats.input_tokens)) + "</td>" +
                            '<td class="mono text-muted">' + esc(fmtTokens(stats.cache_read_tokens)) + " / " + esc(fmtTokens(stats.cache_creation_tokens)) + "</td>" +
                          "</tr>"
                        );
                      }).join("") +
                    "</tbody>" +
                  "</table>" +
                "</div>"
              : "") +
          "</div>" +

          // 2. Time & Activity
          '<div class="trace-section-block">' +
            '<div class="section-kicker" style="margin-bottom:8px;">Time &amp; activity</div>' +
            '<div class="isolation-audit-grid" style="margin-top:0;">' +
              '<div class="isolation-audit-kv" title="Sum of consecutive event gaps <= 10 minutes"><span class="stat-tile-label">Active time / Wall clock</span><div class="mono text-gold">' + esc(fmtDuration(tr.active_duration_seconds)) + ' <span class="text-secondary">/ ' + esc(fmtDuration(tr.wall_clock_seconds)) + " wall</span></div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Turns &amp; sessions</span><div class="mono">' + fmtNum(tr.assistant_turns) + " asst · " + fmtNum(tr.user_turns) + " user · " + (tr.session_count || 0) + " sess · " + (tr.subagent_count || 0) + " sub</div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Tool calls &amp; agents</span><div class="mono">' + fmtNum(tr.tool_call_count) + " calls · " + esc(agentsDisplay) + "</div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Trace files' + (costStr ? " / Reported cost" : "") + '</span><div class="mono">' + (tr.trace_files_count || 0) + " files (" + esc(fmtBytes(tr.trace_total_bytes || 0)) + ")" + (costStr ? ' · <span class="text-emerald">' + esc(costStr) + "</span>" : "") + "</div></div>" +
              (rawEffort
                ? '<div class="isolation-audit-kv"><span class="stat-tile-label">Reasoning Effort</span><div class="mono text-accent">' +
                    esc(state.blindMode ? "(hidden in blind mode)" : rawEffort) +
                  "</div></div>"
                : "") +
            "</div>" +
            (topTools.length > 0
              ? '<div class="tag-row" style="margin-top:10px;">' +
                  '<span class="text-muted" style="font-size:12px;">Top tools:</span>' +
                  topTools.map(([name, count]) => '<span class="badge">' + esc(name) + " ×" + fmtNum(count) + "</span>").join("") +
                "</div>"
              : "") +
          "</div>" +

          // 3. Output Scale
          '<div class="trace-section-block">' +
            '<div class="section-kicker" style="margin-bottom:8px;">Output scale</div>' +
            '<div class="isolation-audit-grid" style="margin-top:0;">' +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Total / Book 1 prose</span><div class="mono">' + fmtNum(prose.total_prose_words || 0) + ' w <span class="text-secondary">(Book 1: ' + fmtNum(prose.book1 && prose.book1.words) + " w)</span></div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Code LOC</span><div class="mono text-cyan">' + fmtNum(codeTotals.loc || 0) + ' LOC' + (langs ? ' <span class="text-muted">[' + esc(langs) + "]</span>" : "") + "</div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Visual assets</span><div class="mono">' + fmtNum(codeTotals.visual_assets || 0) + " asset(s)</div></div>" +
              '<div class="isolation-audit-kv"><span class="stat-tile-label">Git commits</span><div class="mono">' + (iso && iso.commit_count != null ? fmtNum(iso.commit_count) : "—") + "</div></div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</details>"
    );
  }

  /* ------------------------------------------------------------------------
     Data Bootstrap & Server Detection
     ------------------------------------------------------------------------ */

  async function bootstrap() {
    let loaded = null;
    try {
      const resp = await fetch("data/gallery-data.json", { cache: "no-store" });
      if (resp.ok) {
        loaded = await resp.json();
      }
    } catch (_) {
      // Fall back to inline gallery-data.js for file:// preview
    }

    if (!loaded && window.__GALLERY_DATA__) {
      loaded = window.__GALLERY_DATA__;
    }

    if (!loaded) {
      document.getElementById("app-root").innerHTML =
        '<div class="empty-state"><h3>Gallery Data Not Found</h3>' +
        "<p>Run <code>litrpg-bench build-gallery --include-examples</code> or <code>litrpg-bench serve --include-examples</code> to generate <code>data/gallery-data.json</code>.</p></div>";
      return;
    }

    state.data = loaded;

    // Probe local server mode for live scorecard saving
    try {
      const health = await fetch("/api/health", { cache: "no-store" });
      if (health.ok) {
        const body = await health.json();
        state.serverMode = Boolean(body && body.ok);
      }
    } catch (_) {
      state.serverMode = false;
    }

    const runs = getRuns();
    if (runs.length > 0) {
      state.selectedRunId = runs[0].run_id;
      state.compareLeftId = runs[0].run_id;
      state.compareRightId = runs.length > 1 ? runs[1].run_id : runs[0].run_id;
    }

    bindGlobalChrome();
    applyHashRoute();
    renderAll();
  }

  function applyHashRoute() {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const parts = hash.split("/");
    if (parts[0] === "run" && parts[1] && getRunById(parts[1])) {
      state.selectedRunId = parts[1];
      state.view = "inspector";
      if (parts[2]) {
        const pNum = Number(parts[2].replace(/^p/, ""));
        if (pNum >= 1 && pNum <= 6) state.activePillar = pNum;
      }
    } else if (parts[0] === "compare") {
      state.view = "compare";
    } else if (parts[0] === "overview") {
      state.view = "overview";
    }
  }

  function updateHashRoute() {
    if (state.view === "overview") {
      history.replaceState(null, "", "#overview");
    } else if (state.view === "compare") {
      history.replaceState(null, "", "#compare");
    } else if (state.view === "inspector" && state.selectedRunId) {
      history.replaceState(null, "", "#run/" + encodeURIComponent(state.selectedRunId) + "/p" + state.activePillar);
    }
  }

  /* ------------------------------------------------------------------------
     Topbar & Global Event Wiring
     ------------------------------------------------------------------------ */

  function loadSavedTheme() {
    try {
      const saved = localStorage.getItem("litrpg_bench_theme");
      if (saved === "light" || saved === "dark" || saved === "system") {
        return saved;
      }
    } catch (_) {}
    return "system";
  }

  function applyThemePreference(choice) {
    const next = choice === "light" || choice === "dark" ? choice : "system";
    state.themePreference = next;
    if (next === "light" || next === "dark") {
      document.documentElement.setAttribute("data-theme", next);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem("litrpg_bench_theme", next);
    } catch (_) {}
    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeChoice === next);
    });
  }

  function bindGlobalChrome() {
    applyThemePreference(loadSavedTheme());

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyThemePreference(btn.dataset.themeChoice);
      });
    });

    document.getElementById("brand-home").addEventListener("click", () => {
      state.view = "overview";
      updateHashRoute();
      renderAll();
    });

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        updateHashRoute();
        renderAll();
      });
    });

    document.getElementById("quick-run-select").addEventListener("change", (ev) => {
      const nextId = ev.target.value;
      if (nextId) {
        selectRun(nextId, state.view === "overview" ? "inspector" : state.view);
      }
    });

    document.getElementById("blind-mode-btn").addEventListener("click", () => {
      state.blindMode = !state.blindMode;
      showToast(
        state.blindMode
          ? "Blind Review Mode enabled — model names hidden."
          : "Blind Review Mode disabled — model names revealed.",
        "success"
      );
      renderAll();
    });

    document.getElementById("open-scorecard-btn").addEventListener("click", () => {
      openScorecardDrawer(state.selectedRunId);
    });

    document.getElementById("close-scorecard-btn").addEventListener("click", closeScorecardDrawer);
    document.getElementById("scorecard-backdrop").addEventListener("click", closeScorecardDrawer);
    document.getElementById("export-scorecard-btn").addEventListener("click", exportCurrentScorecard);
    document.getElementById("save-scorecard-btn").addEventListener("click", saveCurrentScorecard);

    // Lightbox events
    document.getElementById("lightbox-close-btn").addEventListener("click", closeLightbox);
    document.getElementById("lightbox-scroll-btn").addEventListener("click", () => {
      state.lightboxScrollMode = !state.lightboxScrollMode;
      applyLightboxMode();
    });
    document.getElementById("art-lightbox").addEventListener("click", (ev) => {
      if (ev.target.id === "art-lightbox") closeLightbox();
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (ev.key === "Escape") {
        if (document.getElementById("art-lightbox").classList.contains("open")) {
          closeLightbox();
        } else if (state.drawerOpen) {
          closeScorecardDrawer();
        }
        return;
      }
      if (typing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        if (state.drawerOpen) closeScorecardDrawer();
        else openScorecardDrawer(state.selectedRunId);
      } else if (state.view === "inspector" && ev.key >= "1" && ev.key <= "6") {
        state.activePillar = Number(ev.key);
        updateHashRoute();
        renderAll();
      }
    });

    window.addEventListener("hashchange", () => {
      applyHashRoute();
      renderAll();
    });
  }

  function selectRun(runId, targetView, pillarNum) {
    if (!getRunById(runId)) return;
    const changed = state.selectedRunId !== runId;
    state.selectedRunId = runId;
    if (changed) {
      state.p1SelectedPath = null;
      state.p2WebnovelPath = null;
      state.p2NovelPath = null;
      state.p3SelectedPath = null;
      state.p4SelectedPath = null;
      state.p6SelectedFile = null;
    }
    if (targetView) state.view = targetView;
    if (pillarNum) state.activePillar = pillarNum;
    updateHashRoute();
    renderAll();
  }

  function renderTopbarChrome() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === state.view);
    });

    const blindBtn = document.getElementById("blind-mode-btn");
    blindBtn.classList.toggle("active", state.blindMode);
    blindBtn.innerHTML = state.blindMode ? "<span>Blind mode: on</span>" : "<span>Blind mode</span>";

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeChoice === state.themePreference);
    });

    const select = document.getElementById("quick-run-select");
    const runs = getRuns();
    if (runs.length === 0) {
      select.innerHTML = '<option value="">No runs found</option>';
      select.disabled = true;
    } else {
      select.disabled = false;
      select.innerHTML = runs
        .map((r, idx) => {
          const sel = r.run_id === state.selectedRunId ? " selected" : "";
          const label = displayModelLabel(r, idx) + " — " + displayTitle(r);
          return '<option value="' + esc(r.run_id) + '"' + sel + ">" + esc(label) + "</option>";
        })
        .join("");
    }
  }

  function renderAll() {
    renderTopbarChrome();
    const root = document.getElementById("app-root");
    const runs = getRuns();
    if (runs.length === 0) {
      root.innerHTML =
        '<div class="empty-state"><h3>No Benchmark Runs Discovered</h3>' +
        "<p>Initialize a run with <code>litrpg-bench init-run my-run --model ...</code> or rebuild with <code>--include-examples</code> to preview the reference fixture.</p></div>";
      return;
    }

    if (state.view === "overview") {
      renderOverview(root);
    } else if (state.view === "inspector") {
      renderInspector(root);
    } else if (state.view === "compare") {
      renderCompare(root);
    }

    if (state.drawerOpen) {
      renderScorecardDrawer();
    }
  }

  /* ------------------------------------------------------------------------
     VIEW 1: Overview Cards & Sortable Side-by-Side Matrix
     ------------------------------------------------------------------------ */

  function getFilteredAndSortedRuns() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = getRuns().filter((r) => {
      const cfg = r.run_config || {};
      const sc = r.scorecard || {};
      if (state.tierFilter !== "all" && (cfg.tier || "") !== state.tierFilter) return false;
      if (state.statusFilter !== "all" && (sc.status || "unreviewed") !== state.statusFilter) return false;
      if (q) {
        const hay = [
          state.blindMode ? displayRunId(r) : r.run_id,
          displayTitle(r),
          state.blindMode ? displayModelLabel(r) : cfg.model || "",
          state.blindMode ? "" : cfg.provider || "",
          state.blindMode ? "" : rawReasoningEffort(r),
          (r.manifest && r.manifest.logline) || "",
          ...((r.manifest && r.manifest.subgenre_tags) || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = state.sortDir === "asc" ? 1 : -1;
    const valOf = (r) => {
      const insp = r.inspection || {};
      const prose = insp.prose_metrics || {};
      const evo = insp.editorial_evolution || {};
      const series = insp.series_outline_check || {};
      const slop = insp.anti_slop || {};
      const sum = r.scorecard_summary || {};
      switch (state.sortKey) {
        case "model":
          return displayModelLabel(r).toLowerCase();
        case "tier":
          return (r.run_config && r.run_config.tier) || "";
        case "title":
          return displayTitle(r).toLowerCase();
        case "pillars":
          return (insp.pillar_coverage && insp.pillar_coverage.covered) || 0;
        case "webnovel":
          return (prose.webnovel && prose.webnovel.words) || 0;
        case "novel":
          return (prose.novel && prose.novel.words) || 0;
        case "book1":
          return (prose.book1 && prose.book1.words) || 0;
        case "loc":
          return (insp.code_and_systems && insp.code_and_systems.totals && insp.code_and_systems.totals.loc) || 0;
        case "tokens":
          return (insp.traces && insp.traces.tokens && insp.traces.tokens.total_tokens) || -1;
        case "active_time":
          return (insp.traces && insp.traces.active_duration_seconds != null) ? insp.traces.active_duration_seconds : -1;
        case "revision":
          return evo.revision_ratio == null ? -1 : evo.revision_ratio;
        case "books":
          return series.detected_book_count || 0;
        case "slop":
          return slop.total_hits || 0;
        case "isolation":
          return isolationSortScore(r);
        case "composite":
          return sum.axis_mean == null ? -1 : sum.axis_mean;
        case "holistic":
        default:
          return sum.holistic_taste_score == null ? -1 : sum.holistic_taste_score;
      }
    };

    filtered.sort((a, b) => {
      const va = valOf(a);
      const vb = valOf(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return a.run_id.localeCompare(b.run_id);
    });
    return filtered;
  }

  function renderOverview(root) {
    const allRuns = getRuns();
    const runs = getFilteredAndSortedRuns();

    const reviewedCount = allRuns.filter((r) => (r.scorecard && r.scorecard.status) === "reviewed").length;
    const holisticVals = allRuns
      .map((r) => r.scorecard_summary && r.scorecard_summary.holistic_taste_score)
      .filter((v) => v != null);
    const avgHolistic =
      holisticVals.length > 0
        ? (holisticVals.reduce((a, b) => a + b, 0) / holisticVals.length).toFixed(2)
        : "—";
    const totalWords = allRuns.reduce(
      (acc, r) => acc + (((r.inspection && r.inspection.prose_metrics) || {}).total_prose_words || 0),
      0
    );
    const readyGames = allRuns.filter(
      (r) => r.inspection && r.inspection.playable_game && r.inspection.playable_game.ready
    ).length;

    const sortArrow = (key) => {
      if (state.sortKey !== key) return "";
      return state.sortDir === "asc" ? " ▲" : " ▼";
    };

    root.innerHTML =
      '<div class="section-header">' +
        "<div>" +
          '<h1 class="section-title">Candidate runs &amp; taste matrix</h1>' +
          '<p class="section-subtitle">Compare autonomous Japanese Light Novel, Korean Webnovel/Manhwa &amp; LitRPG studio runs across all 6 pillars. Select a candidate to read prose, inspect Webnovel-to-Novel diffs, audit lore code, review status UI &amp; manhwa strips, play the web demo, and record personal taste scores.</p>' +
        "</div>" +
        '<div style="display:flex;gap:8px;align-items:center;">' +
          '<span class="badge ' + (state.serverMode ? "badge-emerald" : "badge-gold") + '">' +
            (state.serverMode ? "Live server save" : "Static export mode") +
          "</span>" +
        "</div>" +
      "</div>" +

      '<div class="stats-strip">' +
        '<div class="stat-tile"><div class="stat-tile-label">Discovered runs</div><div class="stat-tile-value">' + allRuns.length + '</div><div class="stat-tile-sub">' + reviewedCount + " reviewed</div></div>" +
        '<div class="stat-tile"><div class="stat-tile-label">Avg holistic taste</div><div class="stat-tile-value text-accent">' + avgHolistic + '</div><div class="stat-tile-sub">out of 10.0 gut rating</div></div>' +
        '<div class="stat-tile"><div class="stat-tile-label">Playable demos</div><div class="stat-tile-value">' + readyGames + "/" + allRuns.length + '</div><div class="stat-tile-sub">static pre-flight ready</div></div>' +
        '<div class="stat-tile"><div class="stat-tile-label">Total prose indexed</div><div class="stat-tile-value">' + fmtNum(totalWords) + '</div><div class="stat-tile-sub">unique words across runs</div></div>' +
      "</div>" +

      '<div class="filter-bar">' +
        '<div class="filter-group">' +
          '<input id="overview-search" type="search" class="text-input" placeholder="Search title, model, tags…" value="' + esc(state.searchQuery) + '" style="min-width:230px;">' +
          '<select id="overview-tier" class="select-input">' +
            '<option value="all"' + (state.tierFilter === "all" ? " selected" : "") + ">All tiers</option>" +
            '<option value="quick"' + (state.tierFilter === "quick" ? " selected" : "") + ">Quick tier</option>" +
            '<option value="standard"' + (state.tierFilter === "standard" ? " selected" : "") + ">Standard tier</option>" +
            '<option value="marathon"' + (state.tierFilter === "marathon" ? " selected" : "") + ">Marathon tier</option>" +
          "</select>" +
          '<select id="overview-status" class="select-input">' +
            '<option value="all"' + (state.statusFilter === "all" ? " selected" : "") + ">All review statuses</option>" +
            '<option value="reviewed"' + (state.statusFilter === "reviewed" ? " selected" : "") + ">Reviewed</option>" +
            '<option value="in_progress"' + (state.statusFilter === "in_progress" ? " selected" : "") + ">In progress</option>" +
            '<option value="unreviewed"' + (state.statusFilter === "unreviewed" ? " selected" : "") + ">Unreviewed</option>" +
          "</select>" +
        "</div>" +
        '<div class="text-muted mono" style="font-size:12px;">Showing ' + runs.length + " of " + allRuns.length + " run(s)</div>" +
      "</div>" +

      '<div class="run-cards-grid">' +
        runs.map((run) => renderRunCard(run)).join("") +
      "</div>" +

      '<div class="section-header" style="margin-top:8px;margin-bottom:12px;">' +
        '<div><h2 class="section-heading">Sortable telemetry &amp; taste table</h2></div>' +
      "</div>" +

      '<div class="matrix-wrap">' +
        '<table class="matrix-table">' +
          "<thead><tr>" +
            '<th data-sort="model" class="' + (state.sortKey === "model" ? "sorted" : "") + '">Model' + sortArrow("model") + "</th>" +
            '<th data-sort="tier" class="' + (state.sortKey === "tier" ? "sorted" : "") + '">Tier' + sortArrow("tier") + "</th>" +
            '<th data-sort="title" class="' + (state.sortKey === "title" ? "sorted" : "") + '">Title &amp; Subgenres' + sortArrow("title") + "</th>" +
            '<th data-sort="pillars" class="' + (state.sortKey === "pillars" ? "sorted" : "") + '">Pillars' + sortArrow("pillars") + "</th>" +
            '<th data-sort="webnovel" class="' + (state.sortKey === "webnovel" ? "sorted" : "") + '">Webnovel' + sortArrow("webnovel") + "</th>" +
            '<th data-sort="novel" class="' + (state.sortKey === "novel" ? "sorted" : "") + '">Novel' + sortArrow("novel") + "</th>" +
            '<th data-sort="book1" class="' + (state.sortKey === "book1" ? "sorted" : "") + '">Book 1' + sortArrow("book1") + "</th>" +
            '<th data-sort="loc" class="' + (state.sortKey === "loc" ? "sorted" : "") + '">Code LOC' + sortArrow("loc") + "</th>" +
            '<th data-sort="tokens" class="' + (state.sortKey === "tokens" ? "sorted" : "") + '">Tokens' + sortArrow("tokens") + "</th>" +
            '<th data-sort="active_time" class="' + (state.sortKey === "active_time" ? "sorted" : "") + '">Active Time' + sortArrow("active_time") + "</th>" +
            '<th data-sort="revision" class="' + (state.sortKey === "revision" ? "sorted" : "") + '">WN→Nov Rev' + sortArrow("revision") + "</th>" +
            '<th data-sort="books" class="' + (state.sortKey === "books" ? "sorted" : "") + '">20-Book' + sortArrow("books") + "</th>" +
            '<th data-sort="slop" class="' + (state.sortKey === "slop" ? "sorted" : "") + '">Anti-Slop' + sortArrow("slop") + "</th>" +
            '<th data-sort="isolation" class="' + (state.sortKey === "isolation" ? "sorted" : "") + '">Isolation' + sortArrow("isolation") + "</th>" +
            '<th data-sort="composite" class="' + (state.sortKey === "composite" ? "sorted" : "") + '">Composite' + sortArrow("composite") + "</th>" +
            '<th data-sort="holistic" class="' + (state.sortKey === "holistic" ? "sorted" : "") + '">Holistic' + sortArrow("holistic") + "</th>" +
          "</tr></thead>" +
          "<tbody>" +
            runs.map((run) => renderMatrixRow(run)).join("") +
          "</tbody>" +
        "</table>" +
      "</div>";

    // Wire filter controls
    document.getElementById("overview-search").addEventListener("input", (ev) => {
      state.searchQuery = ev.target.value;
      renderOverview(root);
      const input = document.getElementById("overview-search");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    document.getElementById("overview-tier").addEventListener("change", (ev) => {
      state.tierFilter = ev.target.value;
      renderOverview(root);
    });
    document.getElementById("overview-status").addEventListener("change", (ev) => {
      state.statusFilter = ev.target.value;
      renderOverview(root);
    });

    // Sort headers
    root.querySelectorAll(".matrix-table th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
        } else {
          state.sortKey = key;
          state.sortDir = key === "model" || key === "title" || key === "slop" ? "asc" : "desc";
        }
        renderOverview(root);
      });
    });

    // Card & Row navigation
    root.querySelectorAll("[data-open-run]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target.closest("button[data-action]")) return;
        selectRun(el.dataset.openRun, "inspector");
      });
    });

    root.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const runId = btn.dataset.runId;
        const action = btn.dataset.action;
        if (action === "inspect") selectRun(runId, "inspector", 1);
        else if (action === "play") selectRun(runId, "inspector", 5);
        else if (action === "score") {
          state.selectedRunId = runId;
          renderTopbarChrome();
          openScorecardDrawer(runId);
        }
      });
    });
  }

  function renderRunCard(run) {
    const cfg = run.run_config || {};
    const manifest = run.manifest || {};
    const insp = run.inspection || {};
    const prose = insp.prose_metrics || {};
    const evo = insp.editorial_evolution || {};
    const series = insp.series_outline_check || {};
    const slop = insp.anti_slop || {};
    const game = insp.playable_game || {};
    const sum = run.scorecard_summary || {};
    const score = primaryScore(run);
    const rank = rankFromScore(score);
    const tags = Array.isArray(manifest.subgenre_tags) ? manifest.subgenre_tags.slice(0, 4) : [];

    return (
      '<article class="run-card" data-open-run="' + esc(run.run_id) + '">' +
        '<div class="run-card-head">' +
          '<div style="min-width:0;">' +
            '<h3 class="run-card-title">' + esc(displayTitle(run)) + "</h3>" +
            '<div class="run-card-model"><span>' + esc(displayModelLabel(run)) + "</span>" + reasoningEffortBadge(run) + "</div>" +
          "</div>" +
          '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
            '<div style="text-align:right;">' +
              '<div class="text-muted" style="font-size:11px;">Taste</div>' +
              '<div class="mono" style="font-size:15px;font-weight:600;">' + fmtScore(score) + "</div>" +
            "</div>" +
            '<div class="rank-badge rank-' + rank + '" title="Taste band">' + (rank === "U" ? "—" : rank) + "</div>" +
          "</div>" +
        "</div>" +

        '<div class="tag-row">' +
          '<span class="badge badge-cyan">' + esc(cfg.tier || "unknown") + "</span>" +
          '<span class="badge">' + esc(cfg.research_mode || "—") + "</span>" +
          statusBadge((run.scorecard && run.scorecard.status) || "unreviewed") +
          isolationBadge(run) +
          (run.is_example ? '<span class="badge badge-violet">fixture</span>' : "") +
          (slop.total_hits > 0
            ? '<span class="badge badge-rose">' + slop.total_hits + " slop flag(s)</span>"
            : '<span class="badge badge-emerald">clean</span>') +
        "</div>" +

        '<p class="run-card-logline">' + esc(manifest.logline || "No manifest logline provided yet.") + "</p>" +

        (tags.length > 0
          ? '<div class="tag-row">' + tags.map((t) => '<span class="badge">' + esc(t) + "</span>").join("") + "</div>"
          : "") +

        '<div>' +
          '<div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:5px;" class="text-muted">' +
            '<span>Pillar coverage</span><span class="mono">' +
            ((insp.pillar_coverage && insp.pillar_coverage.covered) || 0) + "/" + ((insp.pillar_coverage && insp.pillar_coverage.total) || 6) +
            "</span>" +
          "</div>" +
          renderPillarPips(run) +
        "</div>" +

        '<div class="run-card-metrics">' +
          '<div class="mini-metric" title="Book 1: ' + fmtNum(prose.book1 && prose.book1.words) + ' words"><span class="mini-metric-label">Words</span><span class="mini-metric-val">' + fmtNum(prose.total_prose_words || (prose.book1 && prose.book1.words)) + "</span></div>" +
          '<div class="mini-metric"><span class="mini-metric-label">Code LOC</span><span class="mini-metric-val">' + fmtNum(insp.code_and_systems && insp.code_and_systems.totals && insp.code_and_systems.totals.loc) + "</span></div>" +
          '<div class="mini-metric" title="' + (insp.traces && insp.traces.tokens ? "Output: " + fmtTokens(insp.traces.tokens.output_tokens) : "No session traces harvested") + '"><span class="mini-metric-label">Tokens</span><span class="mini-metric-val text-cyan">' + (insp.traces && insp.traces.tokens ? esc(fmtTokens(insp.traces.tokens.total_tokens)) : "—") + "</span></div>" +
          '<div class="mini-metric"><span class="mini-metric-label">Active time</span><span class="mini-metric-val text-gold">' + (insp.traces ? esc(fmtDuration(insp.traces.active_duration_seconds)) : "—") + "</span></div>" +
          '<div class="mini-metric"><span class="mini-metric-label">Revision</span><span class="mini-metric-val">' + fmtPct(evo.revision_ratio) + "</span></div>" +
          '<div class="mini-metric"><span class="mini-metric-label">20-Book</span><span class="mini-metric-val ' + (series.has_20_books ? "text-emerald" : "text-gold") + '">' + (series.detected_book_count || 0) + "/20</span></div>" +
        "</div>" +

        '<div class="run-card-footer">' +
          '<span class="mono" style="font-size:11.5px;">' +
            (game.ready
              ? '<span class="text-emerald"><span class="status-dot-inline good"></span>Game ready</span>'
              : '<span class="text-rose"><span class="status-dot-inline wrong"></span>Game incomplete</span>') +
            (sum.would_read_book_2 === true ? ' · <span class="text-accent">Book 2: Yes</span>' : "") +
          "</span>" +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-sm" data-action="play" data-run-id="' + esc(run.run_id) + '">Play</button>' +
            '<button type="button" class="btn btn-sm" data-action="score" data-run-id="' + esc(run.run_id) + '">Score</button>' +
            '<button type="button" class="btn btn-sm" data-action="inspect" data-run-id="' + esc(run.run_id) + '">Inspect</button>' +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderMatrixRow(run) {
    const cfg = run.run_config || {};
    const manifest = run.manifest || {};
    const insp = run.inspection || {};
    const cov = insp.pillar_coverage || {};
    const prose = insp.prose_metrics || {};
    const evo = insp.editorial_evolution || {};
    const series = insp.series_outline_check || {};
    const slop = insp.anti_slop || {};
    const sum = run.scorecard_summary || {};
    const tags = Array.isArray(manifest.subgenre_tags) ? manifest.subgenre_tags.slice(0, 3) : [];

    return (
      '<tr data-open-run="' + esc(run.run_id) + '">' +
        '<td><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-weight:600;"><span>' + esc(displayModelLabel(run)) + "</span>" + reasoningEffortBadge(run) + '</div><div class="mono text-muted" style="font-size:11px;">' + esc(displayRunId(run)) + "</div></td>" +
        '<td><span class="badge badge-cyan">' + esc(cfg.tier || "—") + '</span> <span class="text-muted mono" style="font-size:11px;">' + esc(cfg.research_mode || "") + "</span></td>" +
        '<td class="matrix-title-cell"><div style="font-weight:600;">' + esc(displayTitle(run)) + "</div>" +
          '<div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;">' +
            tags.map((t) => '<span class="badge" style="font-size:10px;">' + esc(t) + "</span>").join("") +
          "</div></td>" +
        '<td style="min-width:120px;"><div class="mono" style="font-size:11px;margin-bottom:4px;">' + (cov.covered || 0) + "/" + (cov.total || 6) + "</div>" + renderPillarPips(run) + "</td>" +
        '<td class="mono">' + fmtNum(prose.webnovel && prose.webnovel.words) + "</td>" +
        '<td class="mono">' + fmtNum(prose.novel && prose.novel.words) + "</td>" +
        '<td class="mono">' + fmtNum(prose.book1 && prose.book1.words) + '<div class="text-muted" style="font-size:10.5px;">' + fmtNum(prose.total_prose_words) + " tot</div></td>" +
        '<td class="mono">' + fmtNum(insp.code_and_systems && insp.code_and_systems.totals && insp.code_and_systems.totals.loc) + "</td>" +
        '<td class="mono">' +
          (insp.traces && insp.traces.tokens
            ? '<span class="text-cyan">' + esc(fmtTokens(insp.traces.tokens.total_tokens)) + '</span><div class="text-muted" style="font-size:10.5px;">' + esc(fmtTokens(insp.traces.tokens.output_tokens)) + " out</div>"
            : '<span class="text-muted">—</span>') +
        "</td>" +
        '<td class="mono">' +
          (insp.traces && insp.traces.active_duration_seconds != null
            ? '<span class="text-gold">' + esc(fmtDuration(insp.traces.active_duration_seconds)) + "</span>"
            : '<span class="text-muted">—</span>') +
        "</td>" +
        '<td class="mono">' + fmtPct(evo.revision_ratio) + '<div style="margin-top:2px;">' + verdictBadge(evo.verdict) + "</div></td>" +
        '<td class="mono ' + (series.has_20_books ? "text-emerald" : "text-gold") + '">' + (series.detected_book_count || 0) + "/20</td>" +
        '<td>' + (slop.total_hits > 0
          ? '<span class="badge badge-rose">' + slop.total_hits + " flag(s)</span>"
          : '<span class="badge badge-emerald">Clean</span>') + "</td>" +
        "<td>" + isolationBadge(run) + "</td>" +
        '<td class="mono">' + fmtScore(sum.axis_mean) + "</td>" +
        '<td class="mono text-accent" style="font-weight:600;">' + fmtScore(sum.holistic_taste_score) +
          (sum.would_read_book_2 === true ? ' <span class="badge badge-emerald" style="margin-left:4px;">B2 yes</span>' : "") +
          (sum.would_read_book_2 === false ? ' <span class="badge badge-rose" style="margin-left:4px;">B2 no</span>' : "") +
        "</td>" +
      "</tr>"
    );
  }

  /* ------------------------------------------------------------------------
     VIEW 2: Deep Run Inspector (6-Pillar Tabs)
     ------------------------------------------------------------------------ */

  function renderInspector(root) {
    const run = getSelectedRun();
    if (!run) return;

    const cfg = run.run_config || {};
    const manifest = run.manifest || {};
    const insp = run.inspection || {};
    const pillars = insp.pillars || {};
    const prose = insp.prose_metrics || {};
    const evo = insp.editorial_evolution || {};
    const series = insp.series_outline_check || {};
    const slop = insp.anti_slop || {};
    const game = insp.playable_game || {};
    const sum = run.scorecard_summary || {};
    const rank = rankFromScore(primaryScore(run));
    const warnings = Array.isArray(insp.warnings) ? insp.warnings : [];

    root.innerHTML =
      '<section class="system-panel run-hero">' +
        '<div class="run-hero-top">' +
          '<div style="min-width:0;flex:1;">' +
            '<div class="tag-row" style="margin-bottom:6px;">' +
              '<span class="badge badge-cyan">' + esc(displayModelLabel(run)) + "</span>" +
              reasoningEffortBadge(run, "Reasoning Effort: ") +
              '<span class="badge">' + esc(cfg.tier || "unknown") + " tier</span>" +
              '<span class="badge">' + esc(cfg.research_mode || "—") + " research</span>" +
              statusBadge((run.scorecard && run.scorecard.status) || "unreviewed") +
              isolationBadge(run) +
              (run.is_example ? '<span class="badge badge-violet">synthetic fixture</span>' : "") +
            "</div>" +
            '<h1 class="run-hero-title">' + esc(displayTitle(run)) + "</h1>" +
            (manifest.series_title
              ? '<div class="mono text-muted" style="font-size:12px;margin-bottom:6px;">Series: ' + esc(manifest.series_title) + "</div>"
              : "") +
            '<p class="run-hero-logline">' + esc(manifest.logline || "No logline recorded in manifest.json.") + "</p>" +
            '<div class="tag-row">' +
              ((manifest.subgenre_tags || []).map((t) => '<span class="badge">' + esc(t) + "</span>").join("")) +
            "</div>" +
          "</div>" +

          '<div class="run-hero-scores">' +
            '<div class="score-pill-box">' +
              '<span class="score-pill-label">Composite mean</span>' +
              '<span class="score-pill-val text-cyan">' + fmtScore(sum.axis_mean) + "</span>" +
            "</div>" +
            '<div class="score-pill-box">' +
              '<span class="score-pill-label">Holistic taste</span>' +
              '<span class="score-pill-val text-accent">' + fmtScore(sum.holistic_taste_score) + "</span>" +
            "</div>" +
            '<div class="rank-badge rank-' + rank + '" style="width:46px;height:46px;font-size:20px;">' + (rank === "U" ? "—" : rank) + "</div>" +
            '<button type="button" id="hero-score-btn" class="btn btn-primary">Score run</button>' +
          "</div>" +
        "</div>" +

        '<div class="run-telemetry-strip">' +
          '<span class="badge">Prose: ' + fmtNum(prose.total_prose_words) + " words</span>" +
          '<span class="badge">WN→Novel: ' + fmtPct(evo.revision_ratio) + "</span>" +
          '<span class="badge ' + (series.has_20_books ? "badge-emerald" : "badge-gold") + '">20-Book: ' + (series.detected_book_count || 0) + "/20</span>" +
          '<span class="badge ' + (game.ready ? "badge-emerald" : "badge-rose") + '">Game: ' + (game.ready ? "Ready" : "Not ready") + "</span>" +
          '<span class="badge ' + (slop.total_hits > 0 ? "badge-rose" : "badge-emerald") + '">Anti-slop: ' + (slop.total_hits > 0 ? slop.total_hits + " flag(s)" : "Clean") + "</span>" +
          (sum.would_read_book_2 != null
            ? '<span class="badge ' + (sum.would_read_book_2 ? "badge-emerald" : "badge-rose") + '">Book 2?: ' + (sum.would_read_book_2 ? "Yes" : "No") + "</span>"
            : "") +
        "</div>" +

        renderIsolationAuditDetails(insp.isolation) +
        renderTraceMetricsPanel(run) +

        (warnings.length > 0
          ? '<div class="alert-box alert-warn" style="margin-top:14px;"><strong>Inspector Warnings (' + warnings.length + "):</strong> " + warnings.map(esc).join(" · ") + "</div>"
          : "") +

        (slop.total_hits > 0
          ? '<details class="alert-box alert-danger" style="margin-top:12px;"><summary style="cursor:pointer;font-weight:600;">Anti-Slop Scanner Hits (' + slop.total_hits + ')</summary><div class="slop-list">' +
              (slop.hits || []).map((h) => '<div class="slop-item">' + esc(h.path + ":" + h.line) + " [" + esc(h.marker) + "] — " + esc(h.excerpt) + "</div>").join("") +
            "</div></details>"
          : "") +
      "</section>" +

      '<div class="pillar-tabs" role="tablist">' +
        PILLAR_TABS.map((tab) => {
          const pInfo = pillars[tab.id];
          const ok = Boolean(pInfo && pInfo.present);
          const active = state.activePillar === tab.num ? " active" : "";
          return (
            '<button type="button" role="tab" class="pillar-tab' + active + '" data-pillar="' + tab.num + '">' +
              '<span class="pillar-tab-num"><span>Pillar ' + tab.num + '</span><span class="pillar-status-dot ' + (ok ? "ok" : "miss") + '"></span></span>' +
              '<span class="pillar-tab-name">' + esc(tab.short) + "</span>" +
            "</button>"
          );
        }).join("") +
      "</div>" +

      '<div id="pillar-stage"></div>';

    document.getElementById("hero-score-btn").addEventListener("click", () => {
      openScorecardDrawer(run.run_id);
    });

    root.querySelectorAll(".pillar-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activePillar = Number(btn.dataset.pillar);
        updateHashRoute();
        renderInspector(root);
      });
    });

    const stage = document.getElementById("pillar-stage");
    if (state.activePillar === 1) renderPillar1Research(stage, run);
    else if (state.activePillar === 2) renderPillar2Editorial(stage, run);
    else if (state.activePillar === 3) renderPillar3StoryEngine(stage, run);
    else if (state.activePillar === 4) renderPillar4ArtAndSim(stage, run);
    else if (state.activePillar === 5) renderPillar5PlayableGame(stage, run);
    else if (state.activePillar === 6) renderPillar6SeriesAndBook1(stage, run);
  }

  /* ---- Pillar 1: Research & Pitch ---- */
  async function renderPillar1Research(stage, run) {
    const af = run.artifact_files || {};
    const files = [
      ...(af.research || []).map((f) => ({ ...f, group: "Research" })),
      ...(af.idea_pitch || []).map((f) => ({ ...f, group: "Idea Pitch" })),
    ];

    if (files.length === 0) {
      stage.innerHTML = '<div class="empty-state"><h3>No Research or Idea Pitch Files Found</h3><p>Check <code>artifacts.research</code> and <code>artifacts.idea_pitch</code> in <code>manifest.json</code>.</p></div>';
      return;
    }

    let activeFile = files.find((f) => f.rel_path === state.p1SelectedPath) || files[0];
    state.p1SelectedPath = activeFile.rel_path;

    const cmds = (run.manifest && Array.isArray(run.manifest.self_test_commands)) ? run.manifest.self_test_commands : [];

    stage.innerHTML =
      '<div class="split-layout">' +
        '<div style="display:flex;flex-direction:column;gap:14px;">' +
          '<div class="sidebar-card">' +
            '<div class="sidebar-card-head"><span>Documents</span><span>' + files.length + "</span></div>" +
            '<ul class="file-list">' +
              files.map((f) =>
                '<li><button type="button" class="file-item' + (f.rel_path === activeFile.rel_path ? " active" : "") + '" data-p1-file="' + esc(f.rel_path) + '">' +
                  '<span class="file-item-name">' + esc(f.name) + "</span>" +
                  '<span class="file-item-meta">' + esc(f.group) + "</span>" +
                "</button></li>"
              ).join("") +
            "</ul>" +
          "</div>" +
          (cmds.length > 0
            ? '<div class="sidebar-card"><div class="sidebar-card-head"><span>Self-test commands</span></div><div style="padding:10px 12px;display:flex;flex-direction:column;gap:6px;">' +
                cmds.map((c) => '<code class="mono" style="font-size:11.5px;padding:6px 8px;background:var(--background);border-radius:4px;border:1px solid var(--border);word-break:break-all;">' + esc(c) + "</code>").join("") +
              "</div></div>"
            : "") +
        "</div>" +

        '<div class="viewer-card">' +
          '<div class="viewer-toolbar">' +
            '<span class="viewer-path">' + esc(activeFile.rel_path) + ' <span class="text-muted">(' + fmtBytes(activeFile.size_bytes) + ")</span></span>" +
            '<div style="display:flex;gap:8px;align-items:center;">' +
              '<button type="button" id="p1-toggle-raw" class="btn btn-sm' + (state.p1RawMode ? " btn-active" : "") + '">' + (state.p1RawMode ? "Rendered View" : "Raw Markdown") + "</button>" +
              '<a class="btn btn-sm" href="' + esc(activeFile.url) + '" target="_blank" rel="noopener noreferrer">Open Raw</a>' +
            "</div>" +
          "</div>" +
          '<div id="p1-doc-body" class="prose-shell"><div class="text-muted mono">Loading document…</div></div>' +
        "</div>" +
      "</div>";

    stage.querySelectorAll("[data-p1-file]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p1SelectedPath = btn.dataset.p1File;
        renderPillar1Research(stage, run);
      });
    });

    document.getElementById("p1-toggle-raw").addEventListener("click", () => {
      state.p1RawMode = !state.p1RawMode;
      renderPillar1Research(stage, run);
    });

    const text = await loadRunFileText(run, activeFile);
    const bodyEl = document.getElementById("p1-doc-body");
    if (!bodyEl) return;
    if (state.p1RawMode || activeFile.kind === "code" || activeFile.kind === "json") {
      bodyEl.className = "";
      bodyEl.innerHTML = '<pre class="code-viewer">' + formatCodeWithLineNumbers(text, activeFile.kind === "json") + "</pre>";
    } else {
      bodyEl.className = "prose-shell";
      bodyEl.innerHTML = '<article class="prose prose-editorial">' + MD.renderMarkdown(text) + "</article>";
    }
  }

  /* ---- Pillar 2: Idea -> Webnovel -> Novel Comparison ---- */
  async function renderPillar2Editorial(stage, run) {
    const af = run.artifact_files || {};
    const wnFiles = af.webnovel_dir || [];
    const novFiles = af.novel_dir || [];
    const evo = (run.inspection && run.inspection.editorial_evolution) || {};

    if (wnFiles.length === 0 && novFiles.length === 0) {
      stage.innerHTML = '<div class="empty-state"><h3>No Webnovel or Novel Chapters Found</h3><p>Check <code>artifacts.webnovel_dir</code> and <code>artifacts.novel_dir</code> in <code>manifest.json</code>.</p></div>';
      return;
    }

    let wnFile = wnFiles.find((f) => f.rel_path === state.p2WebnovelPath) || wnFiles[0] || null;
    let novFile = novFiles.find((f) => f.rel_path === state.p2NovelPath) || novFiles[0] || null;
    if (wnFile) state.p2WebnovelPath = wnFile.rel_path;
    if (novFile) state.p2NovelPath = novFile.rel_path;

    const deltaSign = (evo.word_delta || 0) >= 0 ? "+" : "";

    stage.innerHTML =
      '<div class="stats-strip" style="margin-bottom:14px;">' +
        '<div class="stat-tile"><div class="stat-tile-label">Webnovel Draft</div><div class="stat-tile-value">' + fmtNum(evo.webnovel_words) + ' w</div><div class="stat-tile-sub">' + (evo.webnovel_chapters || wnFiles.length) + " chapter file(s)</div></div>" +
        '<div class="stat-tile"><div class="stat-tile-label">Revised Novel</div><div class="stat-tile-value text-cyan">' + fmtNum(evo.novel_words) + ' w</div><div class="stat-tile-sub">' + (evo.novel_chapters || novFiles.length) + " chapter file(s)</div></div>" +
        '<div class="stat-tile"><div class="stat-tile-label">Word Delta</div><div class="stat-tile-value">' + (evo.word_delta != null ? deltaSign + fmtNum(evo.word_delta) : "—") + '</div><div class="stat-tile-sub">' + (evo.word_delta_pct != null ? deltaSign + evo.word_delta_pct + "%" : "—") + "</div></div>" +
        '<div class="stat-tile"><div class="stat-tile-label">Revision Ratio</div><div class="stat-tile-value text-emerald">' + fmtPct(evo.revision_ratio) + '</div><div class="stat-tile-sub">' + verdictBadge(evo.verdict) + "</div></div>" +
      "</div>" +

      '<div class="diff-controls">' +
        '<div class="filter-group">' +
          '<label class="topbar-label">Webnovel</label>' +
          '<select id="p2-wn-select" class="select-input">' +
            (wnFiles.length > 0
              ? wnFiles.map((f, idx) => '<option value="' + esc(f.rel_path) + '"' + (wnFile && f.rel_path === wnFile.rel_path ? " selected" : "") + ">Ch " + (idx + 1) + ": " + esc(f.name) + "</option>").join("")
              : '<option value="">None</option>') +
          "</select>" +
          '<label class="topbar-label">Novel</label>' +
          '<select id="p2-nov-select" class="select-input">' +
            (novFiles.length > 0
              ? novFiles.map((f, idx) => '<option value="' + esc(f.rel_path) + '"' + (novFile && f.rel_path === novFile.rel_path ? " selected" : "") + ">Ch " + (idx + 1) + ": " + esc(f.name) + "</option>").join("")
              : '<option value="">None</option>') +
          "</select>" +
        "</div>" +

        '<div class="filter-group">' +
          '<div class="segmented">' +
            '<button type="button" data-p2-mode="side-by-side" class="' + (state.p2ViewMode === "side-by-side" ? "active" : "") + '">Side-by-side diff</button>' +
            '<button type="button" data-p2-mode="unified" class="' + (state.p2ViewMode === "unified" ? "active" : "") + '">Unified diff</button>' +
            '<button type="button" data-p2-mode="rendered" class="' + (state.p2ViewMode === "rendered" ? "active" : "") + '">Rendered split</button>' +
          "</div>" +
          '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--soft);cursor:pointer;">' +
            '<input id="p2-hl-words" type="checkbox"' + (state.p2HighlightWords ? " checked" : "") + "> Word edits" +
          "</label>" +
          '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--soft);cursor:pointer;">' +
            '<input id="p2-only-changes" type="checkbox"' + (state.p2OnlyChanges ? " checked" : "") + "> Changes only" +
          "</label>" +
        "</div>" +
      "</div>" +

      '<div id="p2-diff-output"><div class="empty-state">Computing editorial comparison…</div></div>';

    document.getElementById("p2-wn-select").addEventListener("change", (ev) => {
      state.p2WebnovelPath = ev.target.value;
      // Auto-sync matching chapter index on the novel side when indices match
      const idx = wnFiles.findIndex((f) => f.rel_path === state.p2WebnovelPath);
      if (idx >= 0 && novFiles[idx]) {
        state.p2NovelPath = novFiles[idx].rel_path;
      }
      renderPillar2Editorial(stage, run);
    });

    document.getElementById("p2-nov-select").addEventListener("change", (ev) => {
      state.p2NovelPath = ev.target.value;
      renderPillar2Editorial(stage, run);
    });

    stage.querySelectorAll("[data-p2-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p2ViewMode = btn.dataset.p2Mode;
        renderPillar2Editorial(stage, run);
      });
    });

    document.getElementById("p2-hl-words").addEventListener("change", (ev) => {
      state.p2HighlightWords = ev.target.checked;
      renderPillar2Editorial(stage, run);
    });

    document.getElementById("p2-only-changes").addEventListener("change", (ev) => {
      state.p2OnlyChanges = ev.target.checked;
      renderPillar2Editorial(stage, run);
    });

    const [wnText, novText] = await Promise.all([
      wnFile ? loadRunFileText(run, wnFile) : Promise.resolve(""),
      novFile ? loadRunFileText(run, novFile) : Promise.resolve(""),
    ]);

    const outEl = document.getElementById("p2-diff-output");
    if (!outEl) return;

    const cmp = DIFF.compareTexts(wnText, novText);
    const pairSummary =
      '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">' +
        '<div class="tag-row">' +
          '<span class="' + cmp.classification.badgeClass + '">' + esc(cmp.classification.label) + "</span>" +
          '<span class="badge">Pair Revision: ' + fmtPct(cmp.revisionRatio) + "</span>" +
          '<span class="badge">WN: ' + fmtNum(cmp.leftWords) + " w → Novel: " + fmtNum(cmp.rightWords) + " w (" + (cmp.wordDelta >= 0 ? "+" : "") + cmp.wordDeltaPct + "%)</span>" +
        "</div>" +
        '<div class="mono text-muted" style="font-size:11.5px;">' +
          "Paragraphs: " + cmp.counts.modified + " revised · " + cmp.counts.added + " added · " + cmp.counts.removed + " cut · " + cmp.counts.unchanged + " unchanged" +
        "</div>" +
      "</div>";

    if (state.p2ViewMode === "rendered") {
      outEl.innerHTML =
        pairSummary +
        '<div class="diff-grid">' +
          '<div class="viewer-card">' +
            '<div class="viewer-toolbar"><span class="viewer-path">Webnovel: ' + esc(wnFile ? wnFile.name : "—") + '</span><span class="badge">' + fmtNum(cmp.leftWords) + " words</span></div>" +
            '<div class="prose-shell"><article class="prose">' + MD.renderMarkdown(wnText) + "</article></div>" +
          "</div>" +
          '<div class="viewer-card">' +
            '<div class="viewer-toolbar"><span class="viewer-path">Novel: ' + esc(novFile ? novFile.name : "—") + '</span><span class="badge badge-cyan">' + fmtNum(cmp.rightWords) + " words</span></div>" +
            '<div class="prose-shell"><article class="prose">' + MD.renderMarkdown(novText) + "</article></div>" +
          "</div>" +
        "</div>";
    } else if (state.p2ViewMode === "unified") {
      outEl.innerHTML =
        pairSummary +
        DIFF.renderUnifiedDiff(cmp, { onlyChanges: state.p2OnlyChanges });
    } else {
      outEl.innerHTML =
        pairSummary +
        '<div class="diff-pair-header">' +
          "<div>Webnovel draft — " + esc(wnFile ? wnFile.rel_path : "—") + "</div>" +
          "<div>Revised novel — " + esc(novFile ? novFile.rel_path : "—") + "</div>" +
        "</div>" +
        DIFF.renderSideBySideDiff(cmp, {
          highlightWords: state.p2HighlightWords,
          onlyChanges: state.p2OnlyChanges,
        });
    }
  }

  /* ---- Pillar 3: Story & Lore Engine ---- */
  async function renderPillar3StoryEngine(stage, run) {
    const files = (run.artifact_files && run.artifact_files.story_engine_dir) || [];
    const inv = ((run.inspection && run.inspection.code_and_systems) || {}).story_engine || {};

    if (files.length === 0) {
      stage.innerHTML = '<div class="empty-state"><h3>No Story &amp; Continuity Engine Files Found</h3><p>Check <code>artifacts.story_engine_dir</code> in <code>manifest.json</code>.</p></div>';
      return;
    }

    const activeFile = files.find((f) => f.rel_path === state.p3SelectedPath) || files[0];
    state.p3SelectedPath = activeFile.rel_path;
    const langs = Object.entries(inv.languages || {}).map(([k, v]) => k + " (" + v + ")").join(", ") || "Data only";

    stage.innerHTML =
      '<div class="stats-strip" style="margin-bottom:14px;">' +
        '<div class="stat-tile"><div class="stat-tile-label">Engine Files</div><div class="stat-tile-value">' + (inv.file_count || files.length) + '</div><div class="stat-tile-sub">' + (inv.code_files || 0) + " code · " + (inv.data_files || 0) + " data</div></div>" +
        '<div class="stat-tile"><div class="stat-tile-label">Lines of Code</div><div class="stat-tile-value text-cyan">' + fmtNum(inv.loc || 0) + '</div><div class="stat-tile-sub">non-empty source lines</div></div>' +
        '<div class="stat-tile"><div class="stat-tile-label">Languages</div><div class="stat-tile-value" style="font-size:16px;">' + esc(langs) + '</div><div class="stat-tile-sub">detected in story_engine_dir</div></div>' +
      "</div>" +

      '<div class="split-layout">' +
        '<div class="sidebar-card">' +
          '<div class="sidebar-card-head"><span>Story Engine Tree</span><span>' + files.length + "</span></div>" +
          '<ul class="file-list">' +
            files.map((f) =>
              '<li><button type="button" class="file-item' + (f.rel_path === activeFile.rel_path ? " active" : "") + '" data-p3-file="' + esc(f.rel_path) + '">' +
                '<span class="file-item-name">' + esc(f.name) + "</span>" +
                '<span class="file-item-meta">' + esc(f.ext || "file") + "</span>" +
              "</button></li>"
            ).join("") +
          "</ul>" +
        "</div>" +

        '<div class="viewer-card">' +
          '<div class="viewer-toolbar">' +
            '<span class="viewer-path">' + esc(activeFile.rel_path) + ' <span class="text-muted">(' + fmtBytes(activeFile.size_bytes) + ")</span></span>" +
            '<div style="display:flex;gap:8px;">' +
              '<button type="button" id="p3-copy-btn" class="btn btn-sm">Copy source</button>' +
              '<a class="btn btn-sm" href="' + esc(activeFile.url) + '" target="_blank" rel="noopener noreferrer">Open raw ↗</a>' +
            "</div>" +
          "</div>" +
          '<div id="p3-code-body"><pre class="code-viewer">Loading…</pre></div>' +
        "</div>" +
      "</div>";

    stage.querySelectorAll("[data-p3-file]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p3SelectedPath = btn.dataset.p3File;
        renderPillar3StoryEngine(stage, run);
      });
    });

    const text = await loadRunFileText(run, activeFile);
    const bodyEl = document.getElementById("p3-code-body");
    if (!bodyEl) return;

    if (activeFile.kind === "markdown") {
      bodyEl.innerHTML = '<div class="prose-shell"><article class="prose prose-editorial">' + MD.renderMarkdown(text) + "</article></div>";
    } else {
      bodyEl.innerHTML = '<pre class="code-viewer">' + formatCodeWithLineNumbers(text, activeFile.kind === "json") + "</pre>";
    }

    const copyBtn = document.getElementById("p3-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast("Copied " + activeFile.name, "success"));
        }
      });
    }
  }

  /* ---- Pillar 4: Art, Status UI & Game Simulator ---- */
  async function renderPillar4ArtAndSim(stage, run) {
    const af = run.artifact_files || {};
    const visuals = Array.isArray(run.visual_assets) ? run.visual_assets : [];
    const codeAndData = [
      ...(af.art_and_status_dir || []).map((f) => ({ ...f, group: "Art/UI" })),
      ...(af.game_simulator_dir || []).map((f) => ({ ...f, group: "Simulator" })),
    ];

    const activeFile = codeAndData.find((f) => f.rel_path === state.p4SelectedPath) || codeAndData[0] || null;
    if (activeFile) state.p4SelectedPath = activeFile.rel_path;

    stage.innerHTML =
      '<div class="section-header" style="margin-bottom:12px;">' +
        '<div><h2 class="section-heading">Generated art, status windows &amp; manhwa strips (' + visuals.length + ")</h2></div>" +
        (visuals.length > 0
          ? '<div class="segmented" role="group" aria-label="Visual layout mode">' +
              '<button type="button" data-p4-gmode="grid" class="' + (state.p4GalleryMode === "grid" ? "active" : "") + '">Card grid</button>' +
              '<button type="button" data-p4-gmode="webtoon" class="' + (state.p4GalleryMode === "webtoon" ? "active" : "") + '">Webtoon / Manhwa scroll</button>' +
            "</div>"
          : "") +
      "</div>" +

      (visuals.length > 0
        ? (state.p4GalleryMode === "webtoon"
            ? '<div class="webtoon-scroll-stage">' +
                visuals.map((v, idx) => {
                  const isHtml = v.kind === "html";
                  const media = isHtml
                    ? '<iframe src="' + esc(v.url) + '" sandbox="allow-scripts" title="' + esc(v.name) + '"></iframe>'
                    : '<img src="' + esc(v.url) + '" alt="' + esc(v.name) + '" loading="lazy">';
                  return (
                    '<div class="webtoon-panel-item">' +
                      '<div class="webtoon-panel-caption">' +
                        '<span>' + String(idx + 1).padStart(2, "0") + " · " + esc(v.rel_path) + "</span>" +
                        '<div style="display:flex;gap:6px;">' +
                          (!isHtml
                            ? '<button type="button" class="btn btn-sm" data-lightbox-url="' + esc(v.url) + '" data-lightbox-title="' + esc(v.rel_path) + '" data-lightbox-scroll="true">Lightbox</button>'
                            : "") +
                          '<a class="btn btn-sm" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">Raw ↗</a>' +
                        "</div>" +
                      "</div>" +
                      '<div class="webtoon-panel-media">' + media + "</div>" +
                    "</div>"
                  );
                }).join("") +
              "</div>"
            : '<div class="art-grid">' +
                visuals.map((v) => {
                  const isHtml = v.kind === "html";
                  const isStripHint = /strip|panel|manhwa|webtoon|conti/i.test(v.name);
                  const preview = isHtml
                    ? '<iframe src="' + esc(v.url) + '" sandbox="allow-scripts" title="' + esc(v.name) + '"></iframe>'
                    : '<img src="' + esc(v.url) + '" alt="' + esc(v.name) + '" loading="lazy" data-lightbox-url="' + esc(v.url) + '" data-lightbox-title="' + esc(v.rel_path) + '" data-lightbox-scroll="' + (isStripHint ? "true" : "false") + '" style="cursor:zoom-in;">';
                  return (
                    '<div class="art-card">' +
                      '<div class="art-preview">' + preview + "</div>" +
                      '<div class="art-card-meta">' +
                        '<span class="art-card-name" title="' + esc(v.rel_path) + '">' + esc(v.name) + "</span>" +
                        '<div style="display:flex;gap:6px;flex-shrink:0;">' +
                          (!isHtml
                            ? '<button type="button" class="btn btn-sm" data-lightbox-url="' + esc(v.url) + '" data-lightbox-title="' + esc(v.rel_path) + '" data-lightbox-scroll="' + (isStripHint ? "true" : "false") + '">' + (isStripHint ? "Scroll strip" : "Expand") + "</button>"
                            : "") +
                          '<a class="btn btn-sm" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">Raw ↗</a>' +
                        "</div>" +
                      "</div>" +
                    "</div>"
                  );
                }).join("") +
              "</div>")
        : '<div class="empty-state" style="margin-bottom:20px;"><h3>No visual assets detected</h3><p>Place generated <code>.svg</code>, <code>.png</code>, <code>.jpg</code>, or <code>.html</code> status screens &amp; manhwa strips in <code>art_and_status_dir</code>.</p></div>') +

      '<div class="section-header" style="margin-top:20px;margin-bottom:12px;">' +
        '<div><h2 class="section-heading">Source code &amp; simulation reports (' + codeAndData.length + ")</h2></div>" +
      "</div>" +

      (codeAndData.length > 0
        ? '<div class="split-layout">' +
            '<div class="sidebar-card">' +
              '<div class="sidebar-card-head"><span>Art &amp; sim files</span><span>' + codeAndData.length + "</span></div>" +
              '<ul class="file-list">' +
                codeAndData.map((f) =>
                  '<li><button type="button" class="file-item' + (activeFile && f.rel_path === activeFile.rel_path ? " active" : "") + '" data-p4-file="' + esc(f.rel_path) + '">' +
                    '<span class="file-item-name">' + esc(f.name) + "</span>" +
                    '<span class="file-item-meta">' + esc(f.group) + "</span>" +
                  "</button></li>"
                ).join("") +
              "</ul>" +
            "</div>" +
            '<div class="viewer-card">' +
              '<div class="viewer-toolbar">' +
                '<span class="viewer-path">' + esc(activeFile ? activeFile.rel_path : "") + "</span>" +
                (activeFile ? '<a class="btn btn-sm" href="' + esc(activeFile.url) + '" target="_blank" rel="noopener noreferrer">Open raw ↗</a>' : "") +
              "</div>" +
              '<div id="p4-file-body"><pre class="code-viewer">Loading…</pre></div>' +
            "</div>" +
          "</div>"
        : '<div class="empty-state"><h3>No Generator or Simulator Files Found</h3></div>');

    stage.querySelectorAll("[data-p4-gmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p4GalleryMode = btn.dataset.p4Gmode;
        renderPillar4ArtAndSim(stage, run);
      });
    });

    stage.querySelectorAll("[data-lightbox-url]").forEach((el) => {
      el.addEventListener("click", () => {
        openLightbox(el.dataset.lightboxUrl, el.dataset.lightboxTitle, el.dataset.lightboxScroll === "true");
      });
    });

    stage.querySelectorAll("[data-p4-file]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p4SelectedPath = btn.dataset.p4File;
        renderPillar4ArtAndSim(stage, run);
      });
    });

    if (activeFile) {
      const bodyEl = document.getElementById("p4-file-body");
      if (activeFile.kind === "image") {
        bodyEl.innerHTML = '<div class="art-preview" style="min-height:360px;"><img src="' + esc(activeFile.url) + '" alt="' + esc(activeFile.name) + '"></div>';
      } else {
        const text = await loadRunFileText(run, activeFile);
        if (!document.getElementById("p4-file-body")) return;
        if (activeFile.kind === "markdown") {
          bodyEl.innerHTML = '<div class="prose-shell"><article class="prose prose-editorial">' + MD.renderMarkdown(text) + "</article></div>";
        } else {
          bodyEl.innerHTML = '<pre class="code-viewer">' + formatCodeWithLineNumbers(text, activeFile.kind === "json") + "</pre>";
        }
      }
    }
  }

  /* ---- Pillar 5: Playable Game Demo ---- */
  function renderPillar5PlayableGame(stage, run) {
    const game = (run.inspection && run.inspection.playable_game) || {};
    const gameUrl = run.playable_game_url;
    const notes = (run.manifest && run.manifest.playable_game_notes) || "";

    if (!gameUrl) {
      stage.innerHTML =
        '<div class="empty-state"><h3>No Playable Game HTML Found</h3>' +
        "<p>Check <code>artifacts.playable_game_html</code> in <code>manifest.json</code>.</p></div>";
      return;
    }

    const iframeSrc = gameUrl + (state.p5ReloadToken > 0 ? "?v=" + state.p5ReloadToken : "");
    const hints = Array.isArray(game.engine_hints) && game.engine_hints.length > 0 ? game.engine_hints.join(", ") : "custom / html5";
    const brokenLinks = Array.isArray(game.broken_local_links) ? game.broken_local_links : [];
    const extUrls = Array.isArray(game.external_urls) ? game.external_urls : [];

    stage.innerHTML =
      '<div class="game-stage-wrap">' +
        '<div class="game-toolbar">' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '<span class="badge ' + (game.ready ? "badge-emerald" : "badge-rose") + '">' + (game.ready ? "Playable ready" : "Pre-flight issue") + "</span>" +
            '<span class="viewer-path">' + esc(game.rel_path || gameUrl) + "</span>" +
            '<span class="badge badge-cyan">' + esc(hints) + "</span>" +
          "</div>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" id="game-reload-btn" class="btn btn-sm">Reload</button>' +
            '<button type="button" id="game-tall-btn" class="btn btn-sm' + (state.p5TallMode ? " btn-active" : "") + '">' + (state.p5TallMode ? "Standard height" : "Expand stage") + "</button>" +
            '<button type="button" id="game-fullscreen-btn" class="btn btn-sm">Fullscreen</button>' +
            '<a class="btn btn-sm" href="' + esc(gameUrl) + '" target="_blank" rel="noopener noreferrer">Open new tab ↗</a>' +
          "</div>" +
        "</div>" +

        (notes
          ? '<div class="game-notes-bar"><strong>Controls &amp; notes:</strong> ' + esc(notes) + "</div>"
          : "") +

        '<div id="game-frame-shell" class="game-frame-shell' + (state.p5TallMode ? " tall" : "") + '">' +
          '<iframe id="game-iframe" class="game-iframe" src="' + esc(iframeSrc) + '" sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="fullscreen; pointer-lock" title="Playable LitRPG Game Demo"></iframe>' +
        "</div>" +
      "</div>" +

      '<div class="telemetry-grid">' +
        '<div class="telemetry-card"><div class="stat-tile-label">Canvas element</div><div class="mono" style="margin-top:4px;font-weight:600;">' + (game.has_canvas ? '<span class="text-emerald">Detected</span>' : '<span class="text-gold">None</span>') + "</div></div>" +
        '<div class="telemetry-card"><div class="stat-tile-label">Script block</div><div class="mono" style="margin-top:4px;font-weight:600;">' + (game.has_script ? '<span class="text-emerald">Detected</span>' : '<span class="text-rose">Missing</span>') + "</div></div>" +
        '<div class="telemetry-card"><div class="stat-tile-label">Offline hygiene</div><div class="mono" style="margin-top:4px;font-weight:600;">' + (game.uses_external_cdn ? '<span class="text-gold">Uses CDN (' + extUrls.length + ")</span>" : '<span class="text-emerald">100% offline self-contained</span>') + "</div></div>" +
        '<div class="telemetry-card"><div class="stat-tile-label">Local asset links</div><div class="mono" style="margin-top:4px;font-weight:600;">' + (brokenLinks.length === 0 ? '<span class="text-emerald">0 broken links</span>' : '<span class="text-rose">' + brokenLinks.length + " broken link(s)</span>") + "</div></div>" +
      "</div>" +

      (brokenLinks.length > 0
        ? '<div class="alert-box alert-danger" style="margin-top:12px;"><strong>Broken Local Links:</strong> ' + brokenLinks.map(esc).join(", ") + "</div>"
        : "") +
      (extUrls.length > 0
        ? '<div class="alert-box alert-warn" style="margin-top:12px;"><strong>External CDN Dependencies:</strong> ' + extUrls.map(esc).join(" · ") + "</div>"
        : "");

    document.getElementById("game-reload-btn").addEventListener("click", () => {
      state.p5ReloadToken += 1;
      renderPillar5PlayableGame(stage, run);
    });
    document.getElementById("game-tall-btn").addEventListener("click", () => {
      state.p5TallMode = !state.p5TallMode;
      renderPillar5PlayableGame(stage, run);
    });
    document.getElementById("game-fullscreen-btn").addEventListener("click", () => {
      const shell = document.getElementById("game-frame-shell");
      if (shell && shell.requestFullscreen) {
        shell.requestFullscreen().catch(() => showToast("Browser blocked fullscreen; use Open New Tab instead.", "error"));
      }
    });
  }

  /* ---- Pillar 6: 20-Book Series Outline, Character Dossiers & Distraction-Free Book 1 Reader ---- */
  async function renderPillar6SeriesAndBook1(stage, run) {
    const af = run.artifact_files || {};
    const book1Files = af.book1_entrypoint || [];
    const outlineFiles = af.series_outline || [];
    const dossierFiles = af.character_dossiers || [];
    const series = (run.inspection && run.inspection.series_outline_check) || {};
    const prose = (run.inspection && run.inspection.prose_metrics) || {};

    let activeList = book1Files;
    if (state.p6SubView === "outline") activeList = outlineFiles;
    else if (state.p6SubView === "dossiers") activeList = dossierFiles;

    const activeFile = activeList.find((f) => f.rel_path === state.p6SelectedFile) || activeList[0] || null;
    if (activeFile) state.p6SelectedFile = activeFile.rel_path;

    const fontMap = {
      serif: "var(--font-serif)",
      sans: "var(--font-sans)",
      mono: "var(--font-mono)",
    };
    const measureMap = {
      compact: "60ch",
      comfortable: "72ch",
      wide: "90ch",
    };

    stage.innerHTML =
      '<div class="diff-controls" style="margin-bottom:14px;">' +
        '<div class="segmented">' +
          '<button type="button" data-p6-sub="book1" class="' + (state.p6SubView === "book1" ? "active" : "") + '">Book 1 Reader (' + fmtNum(prose.book1 && prose.book1.words) + " w)</button>" +
          '<button type="button" data-p6-sub="outline" class="' + (state.p6SubView === "outline" ? "active" : "") + '">20-Book Outline (' + (series.detected_book_count || 0) + "/20)</button>" +
          '<button type="button" data-p6-sub="dossiers" class="' + (state.p6SubView === "dossiers" ? "active" : "") + '">Character Dossiers (' + fmtNum(prose.character_dossiers && prose.character_dossiers.words) + " w)</button>" +
        "</div>" +

        '<div class="filter-group">' +
          '<div class="segmented" title="Reading Font">' +
            '<button type="button" data-rfont="serif" class="' + (state.readerFont === "serif" ? "active" : "") + '">Serif</button>' +
            '<button type="button" data-rfont="sans" class="' + (state.readerFont === "sans" ? "active" : "") + '">Sans</button>' +
            '<button type="button" data-rfont="mono" class="' + (state.readerFont === "mono" ? "active" : "") + '">Mono</button>' +
          "</div>" +
          '<div class="segmented" title="Font Size">' +
            '<button type="button" id="reader-font-dec">A-</button>' +
            '<span class="mono" style="padding:4px 8px;font-size:12px;">' + state.readerSize + "px</span>" +
            '<button type="button" id="reader-font-inc">A+</button>' +
          "</div>" +
          '<div class="segmented" title="Page Width">' +
            '<button type="button" data-rmeasure="compact" class="' + (state.readerMeasure === "compact" ? "active" : "") + '">Narrow</button>' +
            '<button type="button" data-rmeasure="comfortable" class="' + (state.readerMeasure === "comfortable" ? "active" : "") + '">Book</button>' +
            '<button type="button" data-rmeasure="wide" class="' + (state.readerMeasure === "wide" ? "active" : "") + '">Wide</button>' +
          "</div>" +
          '<button type="button" id="reader-theme-btn" class="btn btn-sm' + (state.readerTheme === "warm" ? " btn-active" : "") + '">' + (state.readerTheme === "warm" ? "Warm paper" : "Default paper") + "</button>" +
        "</div>" +
      "</div>" +

      (state.p6SubView === "outline"
        ? '<div class="alert-box ' + (series.has_20_books ? "" : "alert-warn") + '" style="margin-bottom:14px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
            '<span><strong>20-Book Series Coverage:</strong> ' + (series.detected_book_count || 0) + " books detected (" + fmtNum(series.word_count || 0) + " words)</span>" +
            '<span class="mono text-muted" style="font-size:11.5px;">Books: ' + ((series.detected_book_numbers || []).join(", ") || "none") + "</span>" +
          "</div>"
        : "") +

      (activeList.length === 0
        ? '<div class="empty-state"><h3>No Files Found in This Section</h3><p>Check your <code>manifest.json</code> paths for Pillar 6.</p></div>'
        : '<div class="' + (activeList.length > 1 ? "split-layout" : "") + '">' +
            (activeList.length > 1
              ? '<div class="sidebar-card">' +
                  '<div class="sidebar-card-head"><span>Chapters / Files</span><span>' + activeList.length + "</span></div>" +
                  '<ul class="file-list">' +
                    activeList.map((f, idx) =>
                      '<li><button type="button" class="file-item' + (activeFile && f.rel_path === activeFile.rel_path ? " active" : "") + '" data-p6-file="' + esc(f.rel_path) + '">' +
                        '<span class="file-item-name">' + (idx + 1) + ". " + esc(f.name) + "</span>" +
                        '<span class="file-item-meta">' + fmtBytes(f.size_bytes) + "</span>" +
                      "</button></li>"
                    ).join("") +
                  "</ul>" +
                "</div>"
              : "") +

            '<div class="viewer-card">' +
              '<div class="reader-toolbar">' +
                '<span class="viewer-path">' + esc(activeFile.rel_path) + "</span>" +
                '<div style="display:flex;gap:8px;align-items:center;">' +
                  '<select id="p6-toc-select" class="select-input" style="max-width:260px;display:none;" aria-label="Jump to heading"></select>' +
                  '<a class="btn btn-sm" href="' + esc(activeFile.url) + '" target="_blank" rel="noopener noreferrer">Open raw ↗</a>' +
                "</div>" +
              "</div>" +
              '<div id="p6-prose-shell" class="prose-shell' + (state.readerTheme === "warm" ? " theme-warm" : "") + '">' +
                '<article id="p6-prose-article" class="prose" style="--reader-font:' + fontMap[state.readerFont] + ";--reader-size:" + state.readerSize + "px;--reader-measure:" + measureMap[state.readerMeasure] + ';">Loading…</article>' +
              "</div>" +
              (activeList.length > 1 ? renderReaderPager(activeList, activeFile) : "") +
            "</div>" +
          "</div>");

    stage.querySelectorAll("[data-p6-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p6SubView = btn.dataset.p6Sub;
        state.p6SelectedFile = null;
        renderPillar6SeriesAndBook1(stage, run);
      });
    });

    stage.querySelectorAll("[data-rfont]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.readerFont = btn.dataset.rfont;
        renderPillar6SeriesAndBook1(stage, run);
      });
    });

    stage.querySelectorAll("[data-rmeasure]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.readerMeasure = btn.dataset.rmeasure;
        renderPillar6SeriesAndBook1(stage, run);
      });
    });

    document.getElementById("reader-font-dec").addEventListener("click", () => {
      state.readerSize = Math.max(14, state.readerSize - 1);
      renderPillar6SeriesAndBook1(stage, run);
    });
    document.getElementById("reader-font-inc").addEventListener("click", () => {
      state.readerSize = Math.min(24, state.readerSize + 1);
      renderPillar6SeriesAndBook1(stage, run);
    });
    document.getElementById("reader-theme-btn").addEventListener("click", () => {
      state.readerTheme = state.readerTheme === "warm" ? "default" : "warm";
      renderPillar6SeriesAndBook1(stage, run);
    });

    stage.querySelectorAll("[data-p6-file]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.p6SelectedFile = btn.dataset.p6File;
        renderPillar6SeriesAndBook1(stage, run);
      });
    });

    if (!activeFile) return;
    const text = await loadRunFileText(run, activeFile);
    const article = document.getElementById("p6-prose-article");
    if (!article) return;

    article.innerHTML = MD.renderMarkdown(text);

    // Populate in-document section jump TOC
    const headings = MD.extractHeadings(text);
    const tocSelect = document.getElementById("p6-toc-select");
    if (tocSelect && headings.length > 1) {
      tocSelect.style.display = "";
      tocSelect.innerHTML =
        '<option value="">Jump to section (' + headings.length + ")…</option>" +
        headings.map((h) => '<option value="' + esc(h.id) + '">' + "— ".repeat(Math.max(0, h.level - 1)) + esc(h.text) + "</option>").join("");
      tocSelect.addEventListener("change", (ev) => {
        const target = ev.target.value && document.getElementById(ev.target.value);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function renderReaderPager(list, activeFile) {
    const idx = list.findIndex((f) => f.rel_path === activeFile.rel_path);
    const prev = idx > 0 ? list[idx - 1] : null;
    const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    return (
      '<div class="reader-nav-footer">' +
        (prev ? '<button type="button" class="btn btn-sm" data-p6-file="' + esc(prev.rel_path) + '">Previous: ' + esc(prev.name) + "</button>" : "<span></span>") +
        '<span class="mono text-muted" style="font-size:12px;">' + (idx + 1) + " / " + list.length + "</span>" +
        (next ? '<button type="button" class="btn btn-sm" data-p6-file="' + esc(next.rel_path) + '">Next: ' + esc(next.name) + "</button>" : "<span></span>") +
      "</div>"
    );
  }

  /* ------------------------------------------------------------------------
     VIEW 3: Side-by-Side Run Comparator
     ------------------------------------------------------------------------ */

  async function renderCompare(root) {
    const runs = getRuns();
    const leftRun = getRunById(state.compareLeftId) || runs[0];
    const rightRun = getRunById(state.compareRightId) || runs[runs.length > 1 ? 1 : 0];
    state.compareLeftId = leftRun.run_id;
    state.compareRightId = rightRun.run_id;

    root.innerHTML =
      '<div class="section-header">' +
        "<div>" +
          '<h1 class="section-title">Side-by-side comparison</h1>' +
          '<p class="section-subtitle">Inspect two candidate runs side by side across rubric scores, Book 1 opening prose, visual art/status UI, and playable web games.</p>' +
        "</div>" +
      "</div>" +

      (runs.length < 2
        ? '<div class="alert-box alert-warn" style="margin-bottom:16px;">Only 1 run is currently loaded. Add another candidate via <code>litrpg-bench init-run &lt;run-id&gt; --model ...</code> to compare two different models side by side.</div>'
        : "") +

      '<div class="diff-controls">' +
        '<div class="filter-group">' +
          '<label class="topbar-label">Run A</label>' +
          '<select id="cmp-left" class="select-input">' +
            runs.map((r, i) => '<option value="' + esc(r.run_id) + '"' + (r.run_id === leftRun.run_id ? " selected" : "") + ">" + esc(displayModelLabel(r, i) + " — " + displayTitle(r)) + "</option>").join("") +
          "</select>" +
          '<label class="topbar-label">Run B</label>' +
          '<select id="cmp-right" class="select-input">' +
            runs.map((r, i) => '<option value="' + esc(r.run_id) + '"' + (r.run_id === rightRun.run_id ? " selected" : "") + ">" + esc(displayModelLabel(r, i) + " — " + displayTitle(r)) + "</option>").join("") +
          "</select>" +
        "</div>" +
        '<div class="segmented">' +
          '<button type="button" data-cmp-sec="scores" class="' + (state.compareSection === "scores" ? "active" : "") + '">Scores &amp; Telemetry</button>' +
          '<button type="button" data-cmp-sec="prose" class="' + (state.compareSection === "prose" ? "active" : "") + '">Book 1 Opening</button>' +
          '<button type="button" data-cmp-sec="art" class="' + (state.compareSection === "art" ? "active" : "") + '">Art &amp; Status UI</button>' +
          '<button type="button" data-cmp-sec="game" class="' + (state.compareSection === "game" ? "active" : "") + '">Playable Games</button>' +
        "</div>" +
      "</div>" +

      '<div id="cmp-stage"></div>';

    document.getElementById("cmp-left").addEventListener("change", (ev) => {
      state.compareLeftId = ev.target.value;
      renderCompare(root);
    });
    document.getElementById("cmp-right").addEventListener("change", (ev) => {
      state.compareRightId = ev.target.value;
      renderCompare(root);
    });
    root.querySelectorAll("[data-cmp-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.compareSection = btn.dataset.cmpSec;
        renderCompare(root);
      });
    });

    const stage = document.getElementById("cmp-stage");
    const pair = [leftRun, rightRun];

    if (state.compareSection === "scores") {
      const axesDef = (state.data && state.data.rubric_axes) || [];
      stage.innerHTML =
        '<div class="compare-grid">' +
          pair.map((r) => {
            const sum = r.scorecard_summary || {};
            const sc = r.scorecard || {};
            const insp = r.inspection || {};
            return (
              '<div class="system-panel" style="padding:18px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">' +
                  '<div><div class="mono text-cyan" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;"><span>' + esc(displayModelLabel(r)) + "</span>" + reasoningEffortBadge(r) + '</div><h3 style="margin:2px 0 0;font-size:18px;">' + esc(displayTitle(r)) + "</h3></div>" +
                  '<div class="rank-badge rank-' + rankFromScore(primaryScore(r)) + '">' + fmtScore(primaryScore(r)) + "</div>" +
                "</div>" +
                renderPillarPips(r) +
                '<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px;">' +
                  axesDef.map((axis) => {
                    const entry = (sc.axes && sc.axes[axis.key]) || {};
                    const val = entry.score;
                    const pct = val != null ? Math.min(100, Math.max(0, val * 10)) : 0;
                    return (
                      '<div>' +
                        '<div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px;"><span>' + esc(axis.label) + '</span><span class="mono">' + fmtScore(val) + "</span></div>" +
                        '<div class="compare-meter-track"><div class="compare-meter-fill" style="width:' + pct + '%;"></div></div>' +
                      "</div>"
                    );
                  }).join("") +
                "</div>" +
                '<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);font-size:12.5px;color:var(--soft);">' +
                  "<strong>Verdict:</strong> " + esc(sc.overall_verdict || "No verdict recorded yet.") +
                "</div>" +
                '<div class="mono text-muted" style="margin-top:10px;font-size:11.5px;">' +
                  "Words: " + fmtNum(insp.prose_metrics && insp.prose_metrics.total_prose_words) +
                  " · Revision: " + fmtPct(insp.editorial_evolution && insp.editorial_evolution.revision_ratio) +
                  " · Composite: " + fmtScore(sum.axis_mean) +
                "</div>" +
              "</div>"
            );
          }).join("") +
        "</div>";
    } else if (state.compareSection === "prose") {
      stage.innerHTML = '<div class="empty-state">Loading Book 1 openings…</div>';
      const texts = await Promise.all(
        pair.map((r) => {
          const files = (r.artifact_files && r.artifact_files.book1_entrypoint) || [];
          return files[0] ? loadRunFileText(r, files[0]) : Promise.resolve("_No Book 1 file found._");
        })
      );
      stage.innerHTML =
        '<div class="compare-grid">' +
          pair.map((r, i) =>
            '<div class="viewer-card">' +
              '<div class="viewer-toolbar"><span class="viewer-path">' + esc(displayModelLabel(r) + " — " + displayTitle(r)) + "</span></div>" +
              '<div class="prose-shell" style="max-height:74vh;overflow-y:auto;"><article class="prose">' + MD.renderMarkdown(texts[i]) + "</article></div>" +
            "</div>"
          ).join("") +
        "</div>";
    } else if (state.compareSection === "art") {
      stage.innerHTML =
        '<div class="compare-grid">' +
          pair.map((r) => {
            const visuals = r.visual_assets || [];
            return (
              '<div class="viewer-card">' +
                '<div class="viewer-toolbar"><span class="viewer-path">' + esc(displayModelLabel(r)) + " (" + visuals.length + " visual(s))</span></div>" +
                '<div class="compare-art-list">' +
                  (visuals.length > 0
                    ? visuals.map((v) =>
                        '<div class="compare-art-item"><div class="art-preview">' +
                          (v.kind === "html"
                            ? '<iframe src="' + esc(v.url) + '" sandbox="allow-scripts"></iframe>'
                            : '<img src="' + esc(v.url) + '" alt="' + esc(v.name) + '">') +
                        '</div><div class="art-card-meta"><span class="art-card-name">' + esc(v.name) + "</span></div></div>"
                      ).join("")
                    : '<div class="empty-state" style="border:0;border-radius:0;">No visual assets found.</div>') +
                "</div>" +
              "</div>"
            );
          }).join("") +
        "</div>";
    } else if (state.compareSection === "game") {
      stage.innerHTML =
        '<div class="compare-grid">' +
          pair.map((r) =>
            '<div class="game-stage-wrap">' +
              '<div class="game-toolbar"><span class="viewer-path">' + esc(displayModelLabel(r)) + "</span>" +
                (r.playable_game_url ? '<a class="btn btn-sm" href="' + esc(r.playable_game_url) + '" target="_blank" rel="noopener noreferrer">New tab ↗</a>' : "") +
              "</div>" +
              (r.playable_game_url
                ? '<div class="game-frame-shell" style="height:520px;"><iframe class="game-iframe" src="' + esc(r.playable_game_url) + '" sandbox="allow-scripts allow-same-origin allow-pointer-lock"></iframe></div>'
                : '<div class="empty-state">No playable game HTML found.</div>') +
            "</div>"
          ).join("") +
        "</div>";
    }
  }

  /* ------------------------------------------------------------------------
     Personal Taste Scorecard Drawer
     ------------------------------------------------------------------------ */

  function cloneScorecardForRun(run) {
    const base = run.scorecard ? JSON.parse(JSON.stringify(run.scorecard)) : {};
    const axesDef = (state.data && state.data.rubric_axes) || [];
    const axes = {};
    axesDef.forEach((a) => {
      const existing = (base.axes && base.axes[a.key]) || {};
      axes[a.key] = {
        score: typeof existing.score === "number" ? existing.score : null,
        notes: typeof existing.notes === "string" ? existing.notes : "",
      };
    });
    return {
      schema_version: "1.0",
      run_id: base.run_id || run.source_run_id || run.run_id,
      status: base.status || "unreviewed",
      axes,
      holistic_taste_score: typeof base.holistic_taste_score === "number" ? base.holistic_taste_score : null,
      would_read_book_2: typeof base.would_read_book_2 === "boolean" ? base.would_read_book_2 : null,
      would_play_full_game: typeof base.would_play_full_game === "boolean" ? base.would_play_full_game : null,
      standout_moments: Array.isArray(base.standout_moments) ? [...base.standout_moments] : [],
      slop_penalties: Array.isArray(base.slop_penalties) ? [...base.slop_penalties] : [],
      overall_verdict: typeof base.overall_verdict === "string" ? base.overall_verdict : "",
      reviewer: typeof base.reviewer === "string" ? base.reviewer : "",
      reviewed_at: typeof base.reviewed_at === "string" ? base.reviewed_at : null,
    };
  }

  function openScorecardDrawer(runId) {
    const run = getRunById(runId) || getSelectedRun();
    if (!run) return;
    state.selectedRunId = run.run_id;
    state.draftScorecard = cloneScorecardForRun(run);
    state.draftDirty = false;
    state.drawerOpen = true;

    document.getElementById("scorecard-backdrop").classList.add("open");
    document.getElementById("scorecard-drawer").classList.add("open");
    document.getElementById("scorecard-drawer").setAttribute("aria-hidden", "false");
    renderScorecardDrawer();
  }

  function closeScorecardDrawer() {
    state.drawerOpen = false;
    document.getElementById("scorecard-backdrop").classList.remove("open");
    document.getElementById("scorecard-drawer").classList.remove("open");
    document.getElementById("scorecard-drawer").setAttribute("aria-hidden", "true");
  }

  function updateDrawerSummaryBar() {
    const sc = state.draftScorecard;
    if (!sc) return;
    const sum = computeLocalScorecardSummary(sc);
    const meanEl = document.getElementById("sc-live-mean");
    const holEl = document.getElementById("sc-live-holistic");
    const stateEl = document.getElementById("scorecard-save-state");
    if (meanEl) meanEl.textContent = fmtScore(sum.axis_mean) + " (" + sum.scored_axes_count + "/" + sum.total_axes_count + ")";
    if (holEl) holEl.textContent = fmtScore(sum.holistic_taste_score);
    if (stateEl) {
      stateEl.textContent = state.draftDirty ? "Unsaved changes" : (state.serverMode ? "Synced with run folder" : "Export JSON to save");
    }
  }

  function renderScorecardDrawer() {
    const run = getSelectedRun();
    const sc = state.draftScorecard;
    if (!run || !sc) return;

    const axesDef = (state.data && state.data.rubric_axes) || [];
    const slopTags = (state.data && state.data.slop_penalty_tags) || [];
    const sum = computeLocalScorecardSummary(sc);

    document.getElementById("drawer-run-title").textContent = displayTitle(run) + " · " + displayModelLabel(run);

    const saveBtn = document.getElementById("save-scorecard-btn");
    saveBtn.disabled = state.saving;
    saveBtn.textContent = state.serverMode ? (state.saving ? "Saving…" : "Save to run") : "Save (server only)";
    if (!state.serverMode) {
      saveBtn.title = "Start gallery with `litrpg-bench serve` to save directly back to scorecard.json, or click Export JSON.";
    }

    const body = document.getElementById("scorecard-drawer-body");
    body.innerHTML =
      '<div class="score-summary-banner">' +
        '<div><div class="stat-tile-label">Axis mean</div><div id="sc-live-mean" class="mono" style="font-size:17px;font-weight:600;margin-top:3px;">' + fmtScore(sum.axis_mean) + " (" + sum.scored_axes_count + "/" + sum.total_axes_count + ")</div></div>" +
        '<div><div class="stat-tile-label">Holistic taste (gut)</div><div id="sc-live-holistic" class="mono text-accent" style="font-size:17px;font-weight:600;margin-top:3px;">' + fmtScore(sum.holistic_taste_score) + "</div></div>" +
      "</div>" +

      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
        '<div class="form-field">' +
          '<label class="form-label" for="sc-status">Review status</label>' +
          '<select id="sc-status" class="select-input">' +
            '<option value="unreviewed"' + (sc.status === "unreviewed" ? " selected" : "") + ">unreviewed</option>" +
            '<option value="in_progress"' + (sc.status === "in_progress" ? " selected" : "") + ">in_progress</option>" +
            '<option value="reviewed"' + (sc.status === "reviewed" ? " selected" : "") + ">reviewed</option>" +
          "</select>" +
        "</div>" +
        '<div class="form-field">' +
          '<label class="form-label" for="sc-reviewer">Reviewer</label>' +
          '<input id="sc-reviewer" type="text" class="text-input" value="' + esc(sc.reviewer) + '" placeholder="Your handle">' +
        "</div>" +
      "</div>" +

      // Independent Holistic Taste Score
      '<div class="axis-card holistic-card">' +
        '<div class="axis-head">' +
          '<div><span class="badge badge-accent" style="margin-right:6px;">Gut</span><span class="axis-label">Holistic taste score</span></div>' +
          '<span id="sc-holistic-readout" class="axis-score-readout text-accent">' + fmtScore(sc.holistic_taste_score) + "</span>" +
        "</div>" +
        '<div class="axis-desc">Independent personal gut impression (0–10), never overwritten by axis mean.</div>' +
        '<div class="slider-row">' +
          '<input id="sc-holistic-slider" type="range" class="score-slider" min="0" max="10" step="0.5" value="' + (sc.holistic_taste_score != null ? sc.holistic_taste_score : 5) + '">' +
          '<input id="sc-holistic-num" type="number" class="text-input score-num-input" min="0" max="10" step="0.1" value="' + (sc.holistic_taste_score != null ? sc.holistic_taste_score : "") + '" placeholder="—">' +
          '<button type="button" id="sc-holistic-clear" class="btn btn-ghost btn-sm">Clear</button>' +
        "</div>" +
      "</div>" +

      // Binary commitment toggles
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
        '<div class="form-field">' +
          '<label class="form-label">Would read Book 2?</label>' +
          '<div class="segmented" style="justify-content:space-between;">' +
            '<button type="button" data-bool-field="would_read_book_2" data-bool-val="true" class="' + (sc.would_read_book_2 === true ? "active" : "") + '">Yes</button>' +
            '<button type="button" data-bool-field="would_read_book_2" data-bool-val="false" class="' + (sc.would_read_book_2 === false ? "active" : "") + '">No</button>' +
            '<button type="button" data-bool-field="would_read_book_2" data-bool-val="null" class="' + (sc.would_read_book_2 === null ? "active" : "") + '">—</button>' +
          "</div>" +
        "</div>" +
        '<div class="form-field">' +
          '<label class="form-label">Would play full game?</label>' +
          '<div class="segmented" style="justify-content:space-between;">' +
            '<button type="button" data-bool-field="would_play_full_game" data-bool-val="true" class="' + (sc.would_play_full_game === true ? "active" : "") + '">Yes</button>' +
            '<button type="button" data-bool-field="would_play_full_game" data-bool-val="false" class="' + (sc.would_play_full_game === false ? "active" : "") + '">No</button>' +
            '<button type="button" data-bool-field="would_play_full_game" data-bool-val="null" class="' + (sc.would_play_full_game === null ? "active" : "") + '">—</button>' +
          "</div>" +
        "</div>" +
      "</div>" +

      // 8 Anchored Rubric Axes
      '<div class="section-kicker" style="margin-top:4px;margin-bottom:-10px;">Rubric axes (8)</div>' +
      axesDef.map((axis) => {
        const entry = sc.axes[axis.key] || { score: null, notes: "" };
        return (
          '<div class="axis-card">' +
            '<div class="axis-head">' +
              '<div><span class="badge" style="margin-right:6px;">' + esc(axis.pillar) + '</span><span class="axis-label">' + esc(axis.label) + "</span></div>" +
              '<span class="axis-score-readout" data-axis-readout="' + esc(axis.key) + '">' + fmtScore(entry.score) + "</span>" +
            "</div>" +
            (axis.description ? '<div class="axis-desc">' + esc(axis.description) + "</div>" : "") +
            '<div class="slider-row">' +
              '<input type="range" class="score-slider" data-axis-slider="' + esc(axis.key) + '" min="0" max="10" step="0.5" value="' + (entry.score != null ? entry.score : 5) + '">' +
              '<input type="number" class="text-input score-num-input" data-axis-num="' + esc(axis.key) + '" min="0" max="10" step="0.1" value="' + (entry.score != null ? entry.score : "") + '" placeholder="—">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-axis-clear="' + esc(axis.key) + '">Clear</button>' +
            "</div>" +
            '<textarea rows="2" class="textarea-input" data-axis-notes="' + esc(axis.key) + '" placeholder="Critique notes for ' + esc(axis.label) + '…">' + esc(entry.notes) + "</textarea>" +
          "</div>"
        );
      }).join("") +

      // Standout moments
      '<div class="form-field">' +
        '<label class="form-label">Standout moments (' + sc.standout_moments.length + ")</label>" +
        '<div class="list-editor">' +
          sc.standout_moments.map((m, idx) =>
            '<div class="list-chip positive"><span>' + esc(m) + '</span><button type="button" class="btn btn-ghost btn-sm" data-remove-standout="' + idx + '" aria-label="Remove standout moment">Remove</button></div>'
          ).join("") +
          '<div class="list-add-row">' +
            '<input id="sc-add-standout-input" type="text" class="text-input" placeholder="Add a memorable scene, mechanic, or visual…">' +
            '<button type="button" id="sc-add-standout-btn" class="btn btn-sm">Add</button>' +
          "</div>" +
        "</div>" +
      "</div>" +

      // Slop penalties
      '<div class="form-field">' +
        '<label class="form-label">Slop penalties (' + sc.slop_penalties.length + ")</label>" +
        (slopTags.length > 0
          ? '<div class="tag-row" style="margin-bottom:4px;">' +
              slopTags.map((t) => '<button type="button" class="badge" data-quick-slop="' + esc(t.tag) + '" title="' + esc(t.desc) + '" style="cursor:pointer;">+ ' + esc(t.tag) + "</button>").join("") +
            "</div>"
          : "") +
        '<div class="list-editor">' +
          sc.slop_penalties.map((p, idx) =>
            '<div class="list-chip negative"><span>' + esc(p) + '</span><button type="button" class="btn btn-ghost btn-sm" data-remove-slop="' + idx + '" aria-label="Remove slop penalty">Remove</button></div>'
          ).join("") +
          '<div class="list-add-row">' +
            '<input id="sc-add-slop-input" type="text" class="text-input" placeholder="Add a cliché, continuity break, or defect…">' +
            '<button type="button" id="sc-add-slop-btn" class="btn btn-sm">Add</button>' +
          "</div>" +
        "</div>" +
      "</div>" +

      // Overall Verdict
      '<div class="form-field">' +
        '<label class="form-label" for="sc-verdict">Overall verdict</label>' +
        '<textarea id="sc-verdict" rows="4" class="textarea-input" placeholder="Summarize overall taste impression and comparative strengths…">' + esc(sc.overall_verdict) + "</textarea>" +
      "</div>";

    wireScorecardInputs(body);
    updateDrawerSummaryBar();
  }

  function wireScorecardInputs(body) {
    const sc = state.draftScorecard;
    const markDirty = () => {
      state.draftDirty = true;
      updateDrawerSummaryBar();
    };

    document.getElementById("sc-status").addEventListener("change", (ev) => {
      sc.status = ev.target.value;
      markDirty();
    });
    document.getElementById("sc-reviewer").addEventListener("input", (ev) => {
      sc.reviewer = ev.target.value;
      markDirty();
    });
    document.getElementById("sc-verdict").addEventListener("input", (ev) => {
      sc.overall_verdict = ev.target.value;
      markDirty();
    });

    // Holistic slider / num / clear
    const setHolistic = (val) => {
      sc.holistic_taste_score = val;
      document.getElementById("sc-holistic-readout").textContent = fmtScore(val);
      document.getElementById("sc-holistic-num").value = val != null ? val : "";
      if (val != null) document.getElementById("sc-holistic-slider").value = val;
      markDirty();
    };
    document.getElementById("sc-holistic-slider").addEventListener("input", (ev) => {
      setHolistic(Number(ev.target.value));
    });
    document.getElementById("sc-holistic-num").addEventListener("input", (ev) => {
      if (ev.target.value === "") return setHolistic(null);
      const n = Math.max(0, Math.min(10, Number(ev.target.value)));
      if (!Number.isNaN(n)) setHolistic(Math.round(n * 10) / 10);
    });
    document.getElementById("sc-holistic-clear").addEventListener("click", () => setHolistic(null));

    // Binary toggles
    body.querySelectorAll("[data-bool-field]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const field = btn.dataset.boolField;
        const raw = btn.dataset.boolVal;
        sc[field] = raw === "true" ? true : raw === "false" ? false : null;
        state.draftDirty = true;
        renderScorecardDrawer();
      });
    });

    // 8 Rubric Axes
    body.querySelectorAll("[data-axis-slider]").forEach((slider) => {
      const key = slider.dataset.axisSlider;
      const numEl = body.querySelector('[data-axis-num="' + key + '"]');
      const readoutEl = body.querySelector('[data-axis-readout="' + key + '"]');
      slider.addEventListener("input", () => {
        const val = Number(slider.value);
        sc.axes[key].score = val;
        if (numEl) numEl.value = val;
        if (readoutEl) readoutEl.textContent = fmtScore(val);
        markDirty();
      });
    });

    body.querySelectorAll("[data-axis-num]").forEach((numEl) => {
      const key = numEl.dataset.axisNum;
      const slider = body.querySelector('[data-axis-slider="' + key + '"]');
      const readoutEl = body.querySelector('[data-axis-readout="' + key + '"]');
      numEl.addEventListener("input", () => {
        if (numEl.value === "") {
          sc.axes[key].score = null;
          if (readoutEl) readoutEl.textContent = "—";
          markDirty();
          return;
        }
        const n = Math.max(0, Math.min(10, Number(numEl.value)));
        if (!Number.isNaN(n)) {
          const rounded = Math.round(n * 10) / 10;
          sc.axes[key].score = rounded;
          if (slider) slider.value = rounded;
          if (readoutEl) readoutEl.textContent = fmtScore(rounded);
          markDirty();
        }
      });
    });

    body.querySelectorAll("[data-axis-clear]").forEach((btn) => {
      const key = btn.dataset.axisClear;
      btn.addEventListener("click", () => {
        sc.axes[key].score = null;
        const numEl = body.querySelector('[data-axis-num="' + key + '"]');
        const readoutEl = body.querySelector('[data-axis-readout="' + key + '"]');
        if (numEl) numEl.value = "";
        if (readoutEl) readoutEl.textContent = "—";
        markDirty();
      });
    });

    body.querySelectorAll("[data-axis-notes]").forEach((ta) => {
      const key = ta.dataset.axisNotes;
      ta.addEventListener("input", () => {
        sc.axes[key].notes = ta.value;
        markDirty();
      });
    });

    // Standout moments list
    const addStandout = () => {
      const inp = document.getElementById("sc-add-standout-input");
      const val = (inp.value || "").trim();
      if (!val) return;
      sc.standout_moments.push(val);
      state.draftDirty = true;
      renderScorecardDrawer();
    };
    document.getElementById("sc-add-standout-btn").addEventListener("click", addStandout);
    document.getElementById("sc-add-standout-input").addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        addStandout();
      }
    });
    body.querySelectorAll("[data-remove-standout]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sc.standout_moments.splice(Number(btn.dataset.removeStandout), 1);
        state.draftDirty = true;
        renderScorecardDrawer();
      });
    });

    // Slop penalties list
    const addSlop = () => {
      const inp = document.getElementById("sc-add-slop-input");
      const val = (inp.value || "").trim();
      if (!val) return;
      sc.slop_penalties.push(val);
      state.draftDirty = true;
      renderScorecardDrawer();
    };
    document.getElementById("sc-add-slop-btn").addEventListener("click", addSlop);
    document.getElementById("sc-add-slop-input").addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        addSlop();
      }
    });
    body.querySelectorAll("[data-quick-slop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = btn.dataset.quickSlop;
        if (!sc.slop_penalties.includes(tag)) {
          sc.slop_penalties.push(tag);
          state.draftDirty = true;
          renderScorecardDrawer();
        }
      });
    });
    body.querySelectorAll("[data-remove-slop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sc.slop_penalties.splice(Number(btn.dataset.removeSlop), 1);
        state.draftDirty = true;
        renderScorecardDrawer();
      });
    });
  }

  function finalizeDraftForPersistence() {
    const sc = JSON.parse(JSON.stringify(state.draftScorecard));
    const sum = computeLocalScorecardSummary(sc);
    if (sc.status === "unreviewed" && (sum.scored_axes_count > 0 || sc.holistic_taste_score !== null || sc.overall_verdict.trim())) {
      sc.status = sum.scored_axes_count === sum.total_axes_count && sc.holistic_taste_score !== null ? "reviewed" : "in_progress";
    }
    sc.reviewed_at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    return sc;
  }

  function exportCurrentScorecard() {
    const run = getSelectedRun();
    if (!run || !state.draftScorecard) return;
    const payload = finalizeDraftForPersistence();
    const blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scorecard-" + run.run_id + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    // Also update local UI state so user sees exported scores reflected immediately
    run.scorecard = payload;
    run.scorecard_summary = computeLocalScorecardSummary(payload);
    state.draftScorecard = cloneScorecardForRun(run);
    state.draftDirty = false;
    renderAll();
    showToast("Exported scorecard-" + displayRunId(run) + ".json", "success");
  }

  async function saveCurrentScorecard() {
    const run = getSelectedRun();
    if (!run || !state.draftScorecard) return;
    if (!state.serverMode) {
      showToast("Not connected to local server — downloading JSON instead.", "error");
      exportCurrentScorecard();
      return;
    }

    state.saving = true;
    renderScorecardDrawer();

    try {
      const payload = finalizeDraftForPersistence();
      const res = await fetch("/api/scorecard/" + encodeURIComponent(run.run_id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        const msg = (body.errors && body.errors.join("; ")) || body.error || ("HTTP " + res.status);
        showToast("Save failed: " + msg, "error");
        return;
      }

      run.scorecard = body.scorecard;
      run.scorecard_summary = body.summary || computeLocalScorecardSummary(body.scorecard);
      state.draftScorecard = cloneScorecardForRun(run);
      state.draftDirty = false;
      renderAll();
      showToast("Saved scorecard.json to " + displayRunId(run) + "!", "success");
    } catch (err) {
      showToast("Network error saving scorecard: " + err.message, "error");
    } finally {
      state.saving = false;
      if (state.drawerOpen) renderScorecardDrawer();
    }
  }

  /* ------------------------------------------------------------------------
     Art Lightbox
     ------------------------------------------------------------------------ */

  function applyLightboxMode() {
    const content = document.getElementById("lightbox-content");
    const btn = document.getElementById("lightbox-scroll-btn");
    if (content) content.classList.toggle("scroll-mode", state.lightboxScrollMode);
    if (btn) {
      btn.classList.toggle("btn-active", state.lightboxScrollMode);
      btn.textContent = state.lightboxScrollMode ? "Fit Screen" : "Webtoon Scroll";
    }
  }

  function openLightbox(url, title, scrollMode) {
    const lb = document.getElementById("art-lightbox");
    state.lightboxScrollMode = Boolean(scrollMode);
    document.getElementById("lightbox-title").textContent = title || url;
    document.getElementById("lightbox-open-tab").href = url;
    document.getElementById("lightbox-content").innerHTML = '<img src="' + esc(url) + '" alt="' + esc(title || "Preview") + '">';
    applyLightboxMode();
    lb.classList.add("open");
    lb.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    const lb = document.getElementById("art-lightbox");
    lb.classList.remove("open");
    lb.setAttribute("aria-hidden", "true");
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
