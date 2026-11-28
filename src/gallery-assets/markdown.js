/* ==========================================================================
   litrpg-bench — Lightweight Zero-Dependency Safe Markdown Renderer
   Supports headings, lists, task lists, tables, blockquotes (+ LitRPG system
   box detection), fenced code blocks, horizontal rules, and safe inline markup.
   ========================================================================== */

(function (global) {
  "use strict";

  const CONSTELLATION_BOX_HINT = /(\[(?:CONSTELLATION|SPONSOR|SCENARIO|SUB-SCENARIO|MAIN SCENARIO|TOWER|STAR STREAM|CHANNEL)[^\]]*\])/i;
  const SYSTEM_BOX_HINT = /(\[(?:SYSTEM|STATUS|WINDOW|NOTIFICATION|ALERT|QUEST|LEVEL UP|SKILL|CLASS|TITLE|BLESSING|ARCHETYPE|RESONANCE|ACHIEVEMENT|ITEM|WARNING)[^\]]*\]|╔|┌─|===+\s*(?:STATUS|SYSTEM|CHARACTER))/i;

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return "";
    if (/^(?:javascript|vbscript|data):/i.test(trimmed)) {
      return "";
    }
    if (
      trimmed.startsWith("#") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("./") ||
      trimmed.startsWith("../") ||
      /^https?:\/\//i.test(trimmed) ||
      /^mailto:/i.test(trimmed)
    ) {
      return trimmed;
    }
    // Plain relative path like "assets/map.svg"
    if (/^[a-zA-Z0-9._\-/%]+(?:\?[a-zA-Z0-9._\-=&%]+)?(?:#[a-zA-Z0-9._\-]+)?$/.test(trimmed)) {
      return trimmed;
    }
    return "";
  }

  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 64) || "section";
  }

  function renderInline(rawText) {
    const escaped = escapeHtml(rawText);
    const codeTokens = [];

    // Protect inline code spans first
    let out = escaped.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push("<code>" + code + "</code>");
      return "\u0000CODE" + idx + "\u0000";
    });

    // Images ![alt](url)
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, url, title) => {
      const safe = sanitizeUrl(url);
      if (!safe) return alt;
      const titleAttr = title ? ' title="' + title + '"' : "";
      return '<img src="' + escapeHtml(safe) + '" alt="' + alt + '" loading="lazy"' + titleAttr + ">";
    });

    // Links [text](url)
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, url, title) => {
      const safe = sanitizeUrl(url);
      if (!safe) return label;
      const isExternal = /^https?:\/\//i.test(safe);
      const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      const titleAttr = title ? ' title="' + title + '"' : "";
      return '<a href="' + escapeHtml(safe) + '"' + attrs + titleAttr + ">" + label + "</a>";
    });

    // Bold + Italic ***text***
    out = out.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    // Bold **text** or __text__
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[\s(])__([^_]+)__(?=$|[\s).,!?:;])/g, "$1<strong>$2</strong>");
    // Italic *text* or _text_
    out = out.replace(/(^|[\s(>])\*([^*\n]+)\*(?=$|[\s)<.,!?:;])/g, "$1<em>$2</em>");
    out = out.replace(/(^|[\s(>])_([^_\n]+)_(?=$|[\s)<.,!?:;])/g, "$1<em>$2</em>");
    // Strikethrough ~~text~~
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    // Restore inline code spans
    out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || "");
    return out;
  }

  function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map((cell) => cell.trim());
  }

  function isTableSeparator(line) {
    if (!line || !line.includes("|") && !/^[\s:-]+$/.test(line)) return false;
    const cells = splitTableRow(line);
    if (cells.length < 2) return false;
    return cells.every((c) => /^:?-{2,}:?$/.test(c));
  }

  function parseTableAlignments(sepLine) {
    return splitTableRow(sepLine).map((cell) => {
      const left = cell.startsWith(":");
      const right = cell.endsWith(":");
      if (left && right) return "center";
      if (right) return "right";
      return "left";
    });
  }

  function isBlockStart(lines, i) {
    const line = lines[i];
    if (/^\s*$/.test(line)) return true;
    if (/^\s*(?:```|~~~)/.test(line)) return true;
    if (/^\s{0,3}#{1,6}\s+/.test(line)) return true;
    if (/^\s{0,3}(?:[-*_]\s*){3,}$/.test(line)) return true;
    if (/^\s{0,3}>\s?/.test(line)) return true;
    if (/^\s{0,3}(?:[-*+]|\d+\.)\s+/.test(line)) return true;
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) return true;
    return false;
  }

  function renderMarkdown(markdownText) {
    const normalized = String(markdownText == null ? "" : markdownText).replace(/\r\n?/g, "\n");
    const lines = normalized.split("\n");
    const html = [];
    const seenSlugs = Object.create(null);
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Blank line
      if (/^\s*$/.test(line)) {
        i += 1;
        continue;
      }

      // Fenced code block ``` or ~~~
      const fenceMatch = line.match(/^\s*(```+|~~~+)\s*([a-zA-Z0-9_+-]*)/);
      if (fenceMatch) {
        const fenceChar = fenceMatch[1][0];
        const fenceLen = fenceMatch[1].length;
        const lang = fenceMatch[2] || "";
        const codeLines = [];
        i += 1;
        while (i < lines.length) {
          const closeRe = new RegExp("^\\s*" + fenceChar + "{" + fenceLen + ",}\\s*$");
          if (closeRe.test(lines[i])) {
            i += 1;
            break;
          }
          codeLines.push(lines[i]);
          i += 1;
        }
        const langBadge = lang ? '<span class="md-code-lang">' + escapeHtml(lang) + "</span>" : "";
        html.push(
          '<div class="md-code-block">' +
            langBadge +
            "<pre><code>" +
            escapeHtml(codeLines.join("\n")) +
            "</code></pre></div>"
        );
        continue;
      }

      // ATX Heading
      const headingMatch = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const text = headingMatch[2];
        const baseSlug = slugify(text);
        seenSlugs[baseSlug] = (seenSlugs[baseSlug] || 0) + 1;
        const slug = seenSlugs[baseSlug] > 1 ? baseSlug + "-" + seenSlugs[baseSlug] : baseSlug;
        html.push('<h' + level + ' id="' + escapeHtml(slug) + '">' + renderInline(text) + "</h" + level + ">");
        i += 1;
        continue;
      }

      // Setext heading
      if (i + 1 < lines.length && /^\s{0,3}(=+|-+)\s*$/.test(lines[i + 1]) && line.trim().length > 0 && !/^\s{0,3}[-*+>]/.test(line)) {
        const level = lines[i + 1].trim().startsWith("=") ? 1 : 2;
        const text = line.trim();
        const baseSlug = slugify(text);
        seenSlugs[baseSlug] = (seenSlugs[baseSlug] || 0) + 1;
        const slug = seenSlugs[baseSlug] > 1 ? baseSlug + "-" + seenSlugs[baseSlug] : baseSlug;
        html.push('<h' + level + ' id="' + escapeHtml(slug) + '">' + renderInline(text) + "</h" + level + ">");
        i += 2;
        continue;
      }

      // Horizontal rule
      if (/^\s{0,3}(?:[-*_]\s*){3,}$/.test(line)) {
        html.push("<hr>");
        i += 1;
        continue;
      }

      // Blockquote (with LitRPG system window styling detection)
      if (/^\s{0,3}>\s?/.test(line)) {
        const quoteLines = [];
        while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
          i += 1;
        }
        const quoteRaw = quoteLines.join("\n");
        const isConstellation = CONSTELLATION_BOX_HINT.test(quoteRaw);
        const isSystemBox = isConstellation || SYSTEM_BOX_HINT.test(quoteRaw);
        const cls = isConstellation
          ? ' class="litrpg-system-box constellation-box"'
          : isSystemBox
          ? ' class="litrpg-system-box"'
          : "";
        html.push("<blockquote" + cls + ">" + renderMarkdown(quoteRaw) + "</blockquote>");
        continue;
      }

      // GFM Table
      if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableRow(line);
        const aligns = parseTableAlignments(lines[i + 1]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes("|") && !/^\s*$/.test(lines[i])) {
          rows.push(splitTableRow(lines[i]));
          i += 1;
        }
        let tbl = "<table><thead><tr>";
        headers.forEach((cell, idx) => {
          const align = aligns[idx] || "left";
          tbl += '<th style="text-align:' + align + '">' + renderInline(cell) + "</th>";
        });
        tbl += "</tr></thead><tbody>";
        rows.forEach((row) => {
          tbl += "<tr>";
          for (let c = 0; c < headers.length; c += 1) {
            const align = aligns[c] || "left";
            tbl += '<td style="text-align:' + align + '">' + renderInline(row[c] || "") + "</td>";
          }
          tbl += "</tr>";
        });
        tbl += "</tbody></table>";
        html.push(tbl);
        continue;
      }

      // Unordered or Ordered List
      const ulMatch = line.match(/^\s{0,3}[-*+]\s+(.*)$/);
      const olMatch = line.match(/^\s{0,3}\d+\.\s+(.*)$/);
      if (ulMatch || olMatch) {
        const isOrdered = Boolean(olMatch);
        const tag = isOrdered ? "ol" : "ul";
        const itemRe = isOrdered ? /^\s{0,3}\d+\.\s+(.*)$/ : /^\s{0,3}[-*+]\s+(.*)$/;
        const items = [];
        while (i < lines.length) {
          const m = lines[i].match(itemRe);
          if (m) {
            items.push(m[1]);
            i += 1;
            continue;
          }
          // Continuation line indented inside current list item
          if (/^\s{2,}\S/.test(lines[i]) && items.length > 0) {
            items[items.length - 1] += " " + lines[i].trim();
            i += 1;
            continue;
          }
          break;
        }
        const renderedItems = items
          .map((item) => {
            const taskMatch = item.match(/^\[([ xX])\]\s+(.*)$/);
            if (taskMatch) {
              const checked = taskMatch[1].toLowerCase() === "x" ? " checked" : "";
              return (
                '<li><input type="checkbox" disabled' +
                checked +
                ' style="margin-right:6px">' +
                renderInline(taskMatch[2]) +
                "</li>"
              );
            }
            return "<li>" + renderInline(item) + "</li>";
          })
          .join("");
        html.push("<" + tag + ">" + renderedItems + "</" + tag + ">");
        continue;
      }

      // Paragraph
      const paraLines = [];
      while (i < lines.length && !isBlockStart(lines, i)) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      if (paraLines.length > 0) {
        const joined = paraLines.join("\n");
        const isConstellation = CONSTELLATION_BOX_HINT.test(joined);
        if ((isConstellation || SYSTEM_BOX_HINT.test(joined)) && paraLines.length >= 2) {
          const boxCls = isConstellation ? "litrpg-system-box constellation-box" : "litrpg-system-box";
          html.push('<blockquote class="' + boxCls + '"><p>' + paraLines.map(renderInline).join("<br>") + "</p></blockquote>");
        } else {
          html.push("<p>" + paraLines.map(renderInline).join("<br>") + "</p>");
        }
      } else {
        i += 1;
      }
    }

    return html.join("\n");
  }

  function extractHeadings(markdownText) {
    const lines = String(markdownText || "").replace(/\r\n?/g, "\n").split("\n");
    const headings = [];
    const seenSlugs = Object.create(null);
    let inFence = false;
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence;
        i += 1;
        continue;
      }
      if (inFence) {
        i += 1;
        continue;
      }
      const m = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
      if (m) {
        const level = m[1].length;
        const text = m[2];
        const baseSlug = slugify(text);
        seenSlugs[baseSlug] = (seenSlugs[baseSlug] || 0) + 1;
        const id = seenSlugs[baseSlug] > 1 ? baseSlug + "-" + seenSlugs[baseSlug] : baseSlug;
        if (level <= 4) {
          headings.push({ level, text, id });
        }
        i += 1;
        continue;
      }
      if (i + 1 < lines.length && /^\s{0,3}(=+|-+)\s*$/.test(lines[i + 1]) && line.trim().length > 0 && !/^\s{0,3}[-*+>]/.test(line)) {
        const level = lines[i + 1].trim().startsWith("=") ? 1 : 2;
        const text = line.trim();
        const baseSlug = slugify(text);
        seenSlugs[baseSlug] = (seenSlugs[baseSlug] || 0) + 1;
        const id = seenSlugs[baseSlug] > 1 ? baseSlug + "-" + seenSlugs[baseSlug] : baseSlug;
        headings.push({ level, text, id });
        i += 2;
        continue;
      }
      i += 1;
    }
    return headings;
  }

  global.LitRPGGalleryMarkdown = {
    escapeHtml,
    renderInline,
    renderMarkdown,
    extractHeadings,
    sanitizeUrl,
  };
})(typeof window !== "undefined" ? window : globalThis);
