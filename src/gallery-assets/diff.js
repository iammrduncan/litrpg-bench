/* ==========================================================================
   litrpg-bench — Zero-Dependency Webnovel -> Novel Prose Diff Engine
   Aligns paragraphs, highlights word-level edits, and scores revision depth.
   ========================================================================== */

(function (global) {
  "use strict";

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function countWords(text) {
    const matches = String(text || "").trim().match(/\b[\w'’-]+\b/g);
    return matches ? matches.length : 0;
  }

  function splitParagraphs(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  function tokenizeWords(text) {
    return String(text || "").match(/\s+|[^\s]+/g) || [];
  }

  function normalizedWordSet(text) {
    const tokens = String(text || "").toLowerCase().match(/[a-z0-9]+/g) || [];
    return new Set(tokens);
  }

  function jaccardSimilarity(textA, textB) {
    const a = normalizedWordSet(textA);
    const b = normalizedWordSet(textB);
    if (a.size === 0 && b.size === 0) return 1.0;
    if (a.size === 0 || b.size === 0) return 0.0;
    let intersection = 0;
    a.forEach((tok) => {
      if (b.has(tok)) intersection += 1;
    });
    const union = a.size + b.size - intersection;
    return union > 0 ? intersection / union : 0.0;
  }

  function lcsWordDiff(leftText, rightText) {
    const a = tokenizeWords(leftText);
    const b = tokenizeWords(rightText);

    // Guard against quadratic blowup on massive single paragraphs
    if (a.length * b.length > 140000) {
      return {
        leftHtml: '<span class="diff-del">' + escapeHtml(leftText) + "</span>",
        rightHtml: '<span class="diff-ins">' + escapeHtml(rightText) + "</span>",
        unifiedHtml:
          '<span class="diff-del">' +
          escapeHtml(leftText) +
          '</span> <span class="diff-ins">' +
          escapeHtml(rightText) +
          "</span>",
      };
    }

    const n = a.length;
    const m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        if (a[i] === b[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    const leftParts = [];
    const rightParts = [];
    const unifiedParts = [];
    let i = 0;
    let j = 0;

    while (i < n && j < m) {
      if (a[i] === b[j]) {
        const esc = escapeHtml(a[i]);
        leftParts.push(esc);
        rightParts.push(esc);
        unifiedParts.push(esc);
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        const esc = escapeHtml(a[i]);
        leftParts.push('<span class="diff-del">' + esc + "</span>");
        unifiedParts.push('<span class="diff-del">' + esc + "</span>");
        i += 1;
      } else {
        const esc = escapeHtml(b[j]);
        rightParts.push('<span class="diff-ins">' + esc + "</span>");
        unifiedParts.push('<span class="diff-ins">' + esc + "</span>");
        j += 1;
      }
    }
    while (i < n) {
      const esc = escapeHtml(a[i]);
      leftParts.push('<span class="diff-del">' + esc + "</span>");
      unifiedParts.push('<span class="diff-del">' + esc + "</span>");
      i += 1;
    }
    while (j < m) {
      const esc = escapeHtml(b[j]);
      rightParts.push('<span class="diff-ins">' + esc + "</span>");
      unifiedParts.push('<span class="diff-ins">' + esc + "</span>");
      j += 1;
    }

    return {
      leftHtml: leftParts.join(""),
      rightHtml: rightParts.join(""),
      unifiedHtml: unifiedParts.join(""),
    };
  }

  function alignParagraphs(leftParas, rightParas) {
    const n = leftParas.length;
    const m = rightParas.length;

    // Fallback linear pairing for very long chapters
    if (n * m > 120000) {
      const maxLen = Math.max(n, m);
      const rows = [];
      for (let idx = 0; idx < maxLen; idx += 1) {
        const l = idx < n ? leftParas[idx] : null;
        const r = idx < m ? rightParas[idx] : null;
        if (l !== null && r !== null) {
          rows.push({ type: l === r ? "equal" : "modified", left: l, right: r });
        } else if (l !== null) {
          rows.push({ type: "removed", left: l, right: null });
        } else {
          rows.push({ type: "added", left: null, right: r });
        }
      }
      return rows;
    }

    // Score-based Needleman-Wunsch alignment using Jaccard similarity on paragraphs
    const gapPenalty = -0.22;
    const dp = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
    const trace = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); // 1=diag, 2=up, 3=left

    for (let i = 1; i <= n; i += 1) {
      dp[i][0] = i * gapPenalty;
      trace[i][0] = 2;
    }
    for (let j = 1; j <= m; j += 1) {
      dp[0][j] = j * gapPenalty;
      trace[0][j] = 3;
    }

    const sims = Array.from({ length: n }, () => new Float32Array(m));
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < m; j += 1) {
        sims[i][j] = leftParas[i] === rightParas[j] ? 1.0 : jaccardSimilarity(leftParas[i], rightParas[j]);
      }
    }

    for (let i = 1; i <= n; i += 1) {
      for (let j = 1; j <= m; j += 1) {
        const sim = sims[i - 1][j - 1];
        const matchScore = sim >= 0.22 ? sim * 1.4 - 0.15 : -0.55;
        const diag = dp[i - 1][j - 1] + matchScore;
        const up = dp[i - 1][j] + gapPenalty;
        const left = dp[i][j - 1] + gapPenalty;

        if (diag >= up && diag >= left) {
          dp[i][j] = diag;
          trace[i][j] = 1;
        } else if (up >= left) {
          dp[i][j] = up;
          trace[i][j] = 2;
        } else {
          dp[i][j] = left;
          trace[i][j] = 3;
        }
      }
    }

    const rows = [];
    let i = n;
    let j = m;
    while (i > 0 || j > 0) {
      const step = trace[i][j];
      if (i > 0 && j > 0 && step === 1) {
        const l = leftParas[i - 1];
        const r = rightParas[j - 1];
        rows.push({
          type: l === r ? "equal" : "modified",
          left: l,
          right: r,
          similarity: sims[i - 1][j - 1],
        });
        i -= 1;
        j -= 1;
      } else if (i > 0 && (j === 0 || step === 2)) {
        rows.push({ type: "removed", left: leftParas[i - 1], right: null, similarity: 0 });
        i -= 1;
      } else {
        rows.push({ type: "added", left: null, right: rightParas[j - 1], similarity: 0 });
        j -= 1;
      }
    }

    rows.reverse();
    return rows;
  }

  function classifyRevision(similarityRatio) {
    if (similarityRatio == null || Number.isNaN(similarityRatio)) {
      return { label: "Unavailable", badgeClass: "badge" };
    }
    if (similarityRatio >= 0.94) {
      return { label: "Near-Verbatim Copy", badgeClass: "badge badge-rose" };
    }
    if (similarityRatio >= 0.80) {
      return { label: "Light Copyedit", badgeClass: "badge badge-gold" };
    }
    if (similarityRatio >= 0.42) {
      return { label: "Substantive Editorial Revision", badgeClass: "badge badge-emerald" };
    }
    return { label: "Deep Structural Rewrite", badgeClass: "badge badge-cyan" };
  }

  function compareTexts(webnovelText, novelText) {
    const leftParas = splitParagraphs(webnovelText);
    const rightParas = splitParagraphs(novelText);
    const leftWords = countWords(webnovelText);
    const rightWords = countWords(novelText);
    const wordDelta = rightWords - leftWords;
    const wordDeltaPct = leftWords > 0 ? Math.round((wordDelta / leftWords) * 100) : 0;
    const similarity = jaccardSimilarity(webnovelText, novelText);
    const rows = alignParagraphs(leftParas, rightParas);

    let unchangedCount = 0;
    let modifiedCount = 0;
    let addedCount = 0;
    let removedCount = 0;
    rows.forEach((row) => {
      if (row.type === "equal") unchangedCount += 1;
      else if (row.type === "modified") modifiedCount += 1;
      else if (row.type === "added") addedCount += 1;
      else if (row.type === "removed") removedCount += 1;
    });

    return {
      leftWords,
      rightWords,
      wordDelta,
      wordDeltaPct,
      leftParagraphs: leftParas.length,
      rightParagraphs: rightParas.length,
      similarity,
      revisionRatio: Math.max(0, Math.min(1, 1 - similarity)),
      classification: classifyRevision(similarity),
      counts: {
        unchanged: unchangedCount,
        modified: modifiedCount,
        added: addedCount,
        removed: removedCount,
      },
      rows,
    };
  }

  function renderSideBySideDiff(comparison, options) {
    const highlightWords = !options || options.highlightWords !== false;
    const onlyChanges = Boolean(options && options.onlyChanges);
    const visibleRows = onlyChanges
      ? comparison.rows.filter((r) => r.type !== "equal")
      : comparison.rows;

    if (visibleRows.length === 0) {
      return '<div class="empty-state"><h3>No Differences Found</h3><p>Both drafts are identical under the current filter.</p></div>';
    }

    const html = ['<div class="diff-rows">'];
    visibleRows.forEach((row) => {
      if (row.type === "equal") {
        const esc = escapeHtml(row.left);
        html.push(
          '<div class="diff-pair-row">' +
            '<div class="diff-cell">' + esc + "</div>" +
            '<div class="diff-cell">' + esc + "</div>" +
          "</div>"
        );
      } else if (row.type === "removed") {
        html.push(
          '<div class="diff-pair-row">' +
            '<div class="diff-cell diff-removed">' + escapeHtml(row.left) + "</div>" +
            '<div class="diff-cell diff-empty">[cut in novel revision]</div>' +
          "</div>"
        );
      } else if (row.type === "added") {
        html.push(
          '<div class="diff-pair-row">' +
            '<div class="diff-cell diff-empty">[new in novel revision]</div>' +
            '<div class="diff-cell diff-added">' + escapeHtml(row.right) + "</div>" +
          "</div>"
        );
      } else {
        let leftInner;
        let rightInner;
        if (highlightWords) {
          const wordDiff = lcsWordDiff(row.left, row.right);
          leftInner = wordDiff.leftHtml;
          rightInner = wordDiff.rightHtml;
        } else {
          leftInner = escapeHtml(row.left);
          rightInner = escapeHtml(row.right);
        }
        html.push(
          '<div class="diff-pair-row">' +
            '<div class="diff-cell diff-modified-left">' + leftInner + "</div>" +
            '<div class="diff-cell diff-modified-right">' + rightInner + "</div>" +
          "</div>"
        );
      }
    });
    html.push("</div>");
    return html.join("\n");
  }

  function renderUnifiedDiff(comparison, options) {
    const onlyChanges = Boolean(options && options.onlyChanges);
    const visibleRows = onlyChanges
      ? comparison.rows.filter((r) => r.type !== "equal")
      : comparison.rows;

    if (visibleRows.length === 0) {
      return '<div class="empty-state"><h3>No Differences Found</h3><p>Both drafts are identical under the current filter.</p></div>';
    }

    const html = ['<div class="diff-unified">'];
    visibleRows.forEach((row) => {
      if (row.type === "equal") {
        html.push('<div class="diff-unified-block equal">' + escapeHtml(row.left) + "</div>");
      } else if (row.type === "removed") {
        html.push('<div class="diff-unified-block removed"><span class="diff-del">' + escapeHtml(row.left) + "</span></div>");
      } else if (row.type === "added") {
        html.push('<div class="diff-unified-block added"><span class="diff-ins">' + escapeHtml(row.right) + "</span></div>");
      } else {
        const wordDiff = lcsWordDiff(row.left, row.right);
        html.push('<div class="diff-unified-block modified">' + wordDiff.unifiedHtml + "</div>");
      }
    });
    html.push("</div>");
    return html.join("\n");
  }

  global.LitRPGGalleryDiff = {
    countWords,
    compareTexts,
    classifyRevision,
    renderSideBySideDiff,
    renderUnifiedDiff,
  };
})(typeof window !== "undefined" ? window : globalThis);
