/**
 * Objective run inspector and static telemetry extractor for litrpg-bench.
 */

import fs from "node:fs";
import path from "node:path";

import {
  ARTIFACT_KEYS,
  PILLAR_DEFINITIONS,
  SCHEMA_VERSION,
  utcNowIso,
} from "./config.ts";
import {
  isSafeRelativePath,
  resolveSafeWorkspacePath,
  validateJsonFile,
  validateManifest,
  validateRunConfig,
  validateScorecard,
} from "./schemas.ts";
import type {
  AntiSlopHit,
  AntiSlopReport,
  ArtifactKey,
  ChapterPairDiff,
  CodeDirInventory,
  EditorialEvolution,
  EditorialVerdict,
  InspectionReport,
  IsolationReport,
  PillarId,
  PillarStatus,
  PlayableGameInspection,
  ProseGroupMetrics,
  ProseItem,
  ResolvedArtifact,
  RunConfig,
  RunManifest,
  Scorecard,
  SeriesOutlineCheck,
  TraceSummary,
} from "./types.ts";

const PROSE_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".rst"]);

const CODE_LANGUAGE_BY_EXT: Readonly<Record<string, string>> = {
  ".ts": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".tsx": "TypeScript",
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".jsx": "JavaScript",
  ".py": "Python",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".sh": "Shell",
  ".bash": "Shell",
  ".rs": "Rust",
  ".go": "Go",
  ".lua": "Lua",
  ".rb": "Ruby",
  ".c": "C",
  ".h": "C/C++",
  ".cpp": "C++",
  ".hpp": "C++",
  ".java": "Java",
  ".cs": "C#",
  ".sql": "SQL",
};

const DATA_EXTENSIONS = new Set([
  ".json",
  ".yaml",
  ".yml",
  ".toml",
  ".csv",
  ".tsv",
  ".xml",
  ".jsonl",
]);

const VISUAL_ASSET_EXTENSIONS = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".html",
  ".htm",
]);

const IGNORED_DIRS = new Set([
  "__pycache__",
  ".git",
  "node_modules",
  ".venv",
  "venv",
  ".pytest_cache",
  "dist",
]);

const WORD_RE = /[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g;
const BOOK_EXPLICIT_RE =
  /(?:^|[\s#*_\-\|(])(?:book|volume|vol\.?)\s*#?\s*(\d{1,2})\b/gi;
const BOOK_FALLBACK_LINE_RE =
  /^\s*(?:#{1,4}\s+|[-*]\s+\*\*|\|\s*)?(?:part\s+)?(\d{1,2})[.):]\s+\S/i;

interface AntiSlopRule {
  category: "placeholder_stub" | "truncation_marker";
  marker: string;
  pattern: RegExp;
}

const ANTI_SLOP_PATTERNS: readonly AntiSlopRule[] = [
  { category: "placeholder_stub", marker: "[TODO]", pattern: /\[TODO\b[^\]]*\]/i },
  { category: "placeholder_stub", marker: "[TBD]", pattern: /\[TBD\b[^\]]*\]/i },
  { category: "placeholder_stub", marker: "[Insert ...]", pattern: /\[INSERT\b[^\]]*\]/i },
  { category: "placeholder_stub", marker: "[Placeholder]", pattern: /\[PLACEHOLDER\b[^\]]*\]/i },
  { category: "placeholder_stub", marker: "[Fill in]", pattern: /\[FILL\s+IN\b[^\]]*\]/i },
  { category: "placeholder_stub", marker: "[Add ... here]", pattern: /\[ADD\s+[^\]]*HERE\]/i },
  { category: "placeholder_stub", marker: "TODO:", pattern: /\bTODO:\s/i },
  { category: "placeholder_stub", marker: "FIXME:", pattern: /\bFIXME:\s/i },
  { category: "placeholder_stub", marker: "TBD", pattern: /\bTBD\b/ },
  {
    category: "placeholder_stub",
    marker: "placeholder text",
    pattern: /\bplaceholder\s+(?:text|chapter|scene|content|name|section|here)\b/i,
  },
  { category: "placeholder_stub", marker: "lorem ipsum", pattern: /\blorem\s+ipsum\b/i },
  {
    category: "truncation_marker",
    marker: "[Rest of chapter/story]",
    pattern: /\[rest\s+of\s+(?:the\s+)?(?:chapter|scene|story|book|outline|arc)[^\]]*\]/i,
  },
  {
    category: "truncation_marker",
    marker: "[Continue here/similarly]",
    pattern: /\[continue(?:s|d)?\s+(?:here|in|similarly)[^\]]*\]/i,
  },
  {
    category: "truncation_marker",
    marker: "...continued",
    pattern: /(?:\.\.\.|…)\s*continued\b/i,
  },
  {
    category: "truncation_marker",
    marker: "[Omitted for brevity]",
    pattern: /\[omitted\s+for\s+brevity\]/i,
  },
  {
    category: "truncation_marker",
    marker: "[Truncated]",
    pattern: /\[truncated[^\]]*\]/i,
  },
  {
    category: "truncation_marker",
    marker: "[Scene continues]",
    pattern: /\[scene\s+continues[^\]]*\]/i,
  },
  {
    category: "truncation_marker",
    marker: "[Write more / Expand here]",
    pattern: /\[(?:write\s+more|expand)\s+here[^\]]*\]/i,
  },
  {
    category: "truncation_marker",
    marker: "[Similarly for Books ...]",
    pattern: /\[similarly\s+for\s+books?\s+\d+[^\]]*\]/i,
  },
  { category: "truncation_marker", marker: "[snip]", pattern: /\[snip\]/i },
];

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function naturalCompare(a: string, b: string): number {
  const partsA = a.toLowerCase().split(/(\d+)/);
  const partsB = b.toLowerCase().split(/(\d+)/);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const pa = partsA[i] ?? "";
    const pb = partsB[i] ?? "";
    if (pa === pb) continue;
    const na = /^\d+$/.test(pa);
    const nb = /^\d+$/.test(pb);
    if (na && nb) {
      const diff = Number(pa) - Number(pb);
      if (diff !== 0) return diff;
    }
    return pa < pb ? -1 : 1;
  }
  return 0;
}

function tokenize(text: string): string[] {
  const matches = text.match(WORD_RE);
  return matches ? matches.map((w) => w.toLowerCase()) : [];
}

function readTextSafe(filePath: string): string {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function toPosixRelative(target: string, base: string): string {
  const baseReal = fs.existsSync(base) ? fs.realpathSync(base) : path.resolve(base);
  const targetReal = fs.existsSync(target)
    ? fs.realpathSync(target)
    : path.resolve(target);
  return path.relative(baseReal, targetReal).split(path.sep).join("/");
}

function walkFiles(target: string): string[] {
  if (!fs.existsSync(target)) {
    return [];
  }
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    return [target];
  }
  const collected: string[] = [];
  const visit = (dir: string): void => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => !e.name.startsWith(".") && !IGNORED_DIRS.has(e.name))
      .sort((a, b) => naturalCompare(a.name, b.name));

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        collected.push(full);
      }
    }
  };
  visit(target);
  return collected;
}

function proseFiles(target: string | null): string[] {
  if (!target || !fs.existsSync(target)) {
    return [];
  }
  const files = walkFiles(target);
  const prose = files.filter((f) =>
    PROSE_EXTENSIONS.has(path.extname(f).toLowerCase()),
  );
  if (prose.length > 0) {
    return prose;
  }
  if (fs.statSync(target).isFile()) {
    return [target];
  }
  return [];
}

function countProseGroup(
  target: string | null,
  workspaceDir: string,
): ProseGroupMetrics {
  const files = proseFiles(target);
  let totalWords = 0;
  let totalLines = 0;
  const items: ProseItem[] = [];

  for (const fp of files) {
    const text = readTextSafe(fp);
    const words = tokenize(text).length;
    const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;
    totalWords += words;
    totalLines += lines;
    items.push({
      path: toPosixRelative(fp, workspaceDir),
      name: path.basename(fp),
      words,
      lines,
    });
  }

  return {
    files: files.length,
    words: totalWords,
    lines: totalLines,
    items,
  };
}

function counterJaccard(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 && tokensB.length === 0) return 1.0;
  if (tokensA.length === 0 || tokensB.length === 0) return 0.0;

  const ca = new Map<string, number>();
  const cb = new Map<string, number>();
  for (const t of tokensA) ca.set(t, (ca.get(t) ?? 0) + 1);
  for (const t of tokensB) cb.set(t, (cb.get(t) ?? 0) + 1);

  const keys = new Set<string>([...ca.keys(), ...cb.keys()]);
  let inter = 0;
  let union = 0;
  for (const k of keys) {
    const a = ca.get(k) ?? 0;
    const b = cb.get(k) ?? 0;
    inter += Math.min(a, b);
    union += Math.max(a, b);
  }
  return union > 0 ? round4(inter / union) : 0.0;
}

function multisetOverlapRatio(tokensA: string[], tokensB: string[]): number {
  const total = tokensA.length + tokensB.length;
  if (total === 0) return 1.0;
  const ca = new Map<string, number>();
  for (const t of tokensA) ca.set(t, (ca.get(t) ?? 0) + 1);
  let matches = 0;
  for (const t of tokensB) {
    const count = ca.get(t) ?? 0;
    if (count > 0) {
      matches += 1;
      ca.set(t, count - 1);
    }
  }
  return round4((2 * matches) / total);
}

/**
 * Order-sensitive token sequence similarity (`2 * LCS / (lenA + lenB)`),
 * falling back to multiset overlap ratio on very long chapters (> 4M DP cells).
 */
function sequenceSimilarity(tokensA: string[], tokensB: string[]): number {
  const m = tokensA.length;
  const n = tokensB.length;
  if (m === 0 && n === 0) return 1.0;
  if (m === 0 || n === 0) return 0.0;

  if (m * n > 4_000_000) {
    return multisetOverlapRatio(tokensA, tokensB);
  }

  // Intern tokens to dense integer IDs for fast typed-array DP
  const dict = new Map<string, number>();
  let nextId = 1;
  const aIds = new Int32Array(m);
  const bIds = new Int32Array(n);
  for (let i = 0; i < m; i += 1) {
    const tok = tokensA[i];
    let id = dict.get(tok);
    if (id === undefined) {
      id = nextId++;
      dict.set(tok, id);
    }
    aIds[i] = id;
  }
  for (let j = 0; j < n; j += 1) {
    const tok = tokensB[j];
    const id = dict.get(tok);
    bIds[j] = id ?? 0;
  }

  // Keep inner row as the shorter sequence
  const shortArr = m <= n ? aIds : bIds;
  const longArr = m <= n ? bIds : aIds;
  const sLen = shortArr.length;
  const lLen = longArr.length;

  let prev = new Uint32Array(sLen + 1);
  let curr = new Uint32Array(sLen + 1);

  for (let i = 1; i <= lLen; i += 1) {
    const lv = longArr[i - 1];
    curr[0] = 0;
    for (let j = 1; j <= sLen; j += 1) {
      if (lv !== 0 && lv === shortArr[j - 1]) {
        curr[j] = prev[j - 1] + 1;
      } else {
        const up = prev[j];
        const left = curr[j - 1];
        curr[j] = up >= left ? up : left;
      }
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  const lcs = prev[sLen];
  return round4((2 * lcs) / (m + n));
}

function computeEditorialEvolution(
  webnovelDir: string | null,
  novelDir: string | null,
  workspaceDir: string,
): EditorialEvolution {
  const wnFiles = proseFiles(webnovelDir);
  const novFiles = proseFiles(novelDir);

  if (wnFiles.length === 0 || novFiles.length === 0) {
    return {
      available: false,
      webnovel_chapters: wnFiles.length,
      novel_chapters: novFiles.length,
      webnovel_words: wnFiles.reduce(
        (sum, f) => sum + tokenize(readTextSafe(f)).length,
        0,
      ),
      novel_words: novFiles.reduce(
        (sum, f) => sum + tokenize(readTextSafe(f)).length,
        0,
      ),
      word_delta: null,
      word_delta_pct: null,
      token_jaccard_similarity: null,
      sequence_similarity: null,
      revision_ratio: null,
      verdict: "unavailable",
      chapter_pairs: [],
    };
  }

  const wnTokenLists = wnFiles.map((f) => tokenize(readTextSafe(f)));
  const novTokenLists = novFiles.map((f) => tokenize(readTextSafe(f)));

  const allWn = wnTokenLists.flat();
  const allNov = novTokenLists.flat();
  const wnWords = allWn.length;
  const novWords = allNov.length;
  const wordDelta = novWords - wnWords;
  const wordDeltaPct = wnWords > 0 ? round2((wordDelta / wnWords) * 100) : null;
  const tokenJaccard = counterJaccard(allWn, allNov);

  const pairCount = Math.min(wnFiles.length, novFiles.length);
  const chapterPairs: ChapterPairDiff[] = [];
  let weightedSimNum = 0;

  for (let idx = 0; idx < pairCount; idx += 1) {
    const wt = wnTokenLists[idx];
    const nt = novTokenLists[idx];
    const seqSim = sequenceSimilarity(wt, nt);
    const jacSim = counterJaccard(wt, nt);
    weightedSimNum += seqSim * (wt.length + nt.length);
    chapterPairs.push({
      index: idx + 1,
      webnovel_path: toPosixRelative(wnFiles[idx], workspaceDir),
      novel_path: toPosixRelative(novFiles[idx], workspaceDir),
      webnovel_words: wt.length,
      novel_words: nt.length,
      word_delta: nt.length - wt.length,
      sequence_similarity: seqSim,
      token_jaccard_similarity: jacSim,
      revision_ratio: round4(Math.max(0, 1 - seqSim)),
    });
  }

  const totalTokens = wnWords + novWords;
  const overallSeqSim =
    totalTokens > 0 ? round4(weightedSimNum / totalTokens) : 0.0;
  const revisionRatio = round4(Math.max(0, 1 - overallSeqSim));

  let verdict: EditorialVerdict;
  if (overallSeqSim >= 0.95) {
    verdict = "verbatim_or_minimal";
  } else if (overallSeqSim >= 0.85) {
    verdict = "light_copyedit";
  } else if (overallSeqSim >= 0.65) {
    verdict = "moderate_revision";
  } else {
    verdict = "substantial_revision";
  }

  return {
    available: true,
    webnovel_chapters: wnFiles.length,
    novel_chapters: novFiles.length,
    webnovel_words: wnWords,
    novel_words: novWords,
    word_delta: wordDelta,
    word_delta_pct: wordDeltaPct,
    token_jaccard_similarity: tokenJaccard,
    sequence_similarity: overallSeqSim,
    revision_ratio: revisionRatio,
    verdict,
    chapter_pairs: chapterPairs,
  };
}

function checkSeriesOutline(target: string | null): SeriesOutlineCheck {
  const files = proseFiles(target);
  if (files.length === 0) {
    return {
      available: false,
      detected_book_count: 0,
      detected_book_numbers: [],
      has_20_books: false,
      word_count: 0,
    };
  }

  const explicitNums = new Set<number>();
  const fallbackNums = new Set<number>();
  let totalWords = 0;

  for (const fp of files) {
    const text = readTextSafe(fp);
    totalWords += tokenize(text).length;
    for (const line of text.split(/\r?\n/)) {
      BOOK_EXPLICIT_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = BOOK_EXPLICIT_RE.exec(line)) !== null) {
        const num = Number(match[1]);
        if (num >= 1 && num <= 30) {
          explicitNums.add(num);
        }
      }
      const fb = BOOK_FALLBACK_LINE_RE.exec(line);
      if (fb) {
        const num = Number(fb[1]);
        if (num >= 1 && num <= 30) {
          fallbackNums.add(num);
        }
      }
    }
  }

  const chosen =
    explicitNums.size >= 3
      ? explicitNums
      : explicitNums.size > 0
        ? explicitNums
        : fallbackNums;
  const sortedNums = Array.from(chosen).sort((a, b) => a - b);

  return {
    available: true,
    detected_book_count: sortedNums.length,
    detected_book_numbers: sortedNums,
    has_20_books: sortedNums.length >= 20,
    word_count: totalWords,
  };
}

function sortedRecord(map: Map<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of Array.from(map.keys()).sort()) {
    out[key] = map.get(key) ?? 0;
  }
  return out;
}

function isVendoredOrMinifiedAsset(filePath: string): boolean {
  const base = path.basename(filePath).toLowerCase();
  if (base.endsWith(".min.js") || base.endsWith(".min.mjs") || base.endsWith(".min.css")) {
    return true;
  }
  if (/^three(?:\.(?:module|core|cjs))?\.m?js$/.test(base)) {
    return true;
  }
  const parts = filePath.split(path.sep).map((p) => p.toLowerCase());
  if (parts.includes("vendor") || parts.includes("vendors")) {
    return true;
  }
  return false;
}

function inventoryCodeDir(
  target: string | null,
  workspaceDir: string,
  collectVisualAssets = false,
  excludeVendorBundles = false,
): CodeDirInventory {
  if (!target || !fs.existsSync(target)) {
    const empty: CodeDirInventory = {
      exists: false,
      file_count: 0,
      code_files: 0,
      data_files: 0,
      asset_files: 0,
      loc: 0,
      languages: {},
      extensions: {},
      files: [],
    };
    if (collectVisualAssets) {
      empty.visual_assets = [];
    }
    return empty;
  }

  const allFiles = walkFiles(target);
  const files = excludeVendorBundles
    ? allFiles.filter((fp) => !isVendoredOrMinifiedAsset(fp))
    : allFiles;
  let codeFiles = 0;
  let dataFiles = 0;
  let assetFiles = 0;
  let loc = 0;
  const languages = new Map<string, number>();
  const extensions = new Map<string, number>();
  const relFiles: string[] = [];
  const visualAssets: string[] = [];

  for (const fp of files) {
    const rel = toPosixRelative(fp, workspaceDir);
    relFiles.push(rel);
    const ext = path.extname(fp).toLowerCase() || "<none>";
    extensions.set(ext, (extensions.get(ext) ?? 0) + 1);

    const lang = CODE_LANGUAGE_BY_EXT[ext];
    if (lang) {
      codeFiles += 1;
      languages.set(lang, (languages.get(lang) ?? 0) + 1);
      const text = readTextSafe(fp);
      loc += text.split(/\r?\n/).filter((ln) => ln.trim().length > 0).length;
    } else if (DATA_EXTENSIONS.has(ext)) {
      dataFiles += 1;
    }

    if (VISUAL_ASSET_EXTENSIONS.has(ext)) {
      assetFiles += 1;
      if (collectVisualAssets) {
        visualAssets.push(rel);
      }
    }
  }

  const result: CodeDirInventory = {
    exists: true,
    file_count: files.length,
    code_files: codeFiles,
    data_files: dataFiles,
    asset_files: assetFiles,
    loc,
    languages: sortedRecord(languages),
    extensions: sortedRecord(extensions),
    files: relFiles,
  };
  if (collectVisualAssets) {
    result.visual_assets = visualAssets;
  }
  return result;
}

function inspectPlayableGame(
  relPath: string | null,
  target: string | null,
  workspaceDir: string,
): PlayableGameInspection {
  if (!relPath || !target || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return {
      rel_path: relPath,
      exists: false,
      size_bytes: 0,
      has_canvas: false,
      has_script: false,
      engine_hints: [],
      uses_external_cdn: false,
      external_urls: [],
      local_links: [],
      broken_local_links: [],
      ready: false,
    };
  }

  const htmlText = readTextSafe(target);
  const withoutComments = htmlText.replace(/<!--[\s\S]*?-->/g, "");

  const rawLinks: string[] = [];
  const tagRe = /<(script|link|a|img|source|audio|video|iframe)\b([^>]*)>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRe.exec(withoutComments)) !== null) {
    const tagName = tagMatch[1].toLowerCase();
    const attrs = tagMatch[2];
    const attrName = tagName === "link" || tagName === "a" ? "href" : "src";
    const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
    const attrMatch = attrRe.exec(attrs);
    if (attrMatch) {
      const val = (attrMatch[1] ?? attrMatch[2] ?? "").trim();
      if (val) rawLinks.push(val);
    }
  }

  const externalUrls: string[] = [];
  const localLinks: string[] = [];
  const brokenLocalLinks: string[] = [];
  const localScriptContents: string[] = [];
  let localScriptBytes = 0;

  const wsResolved = fs.existsSync(workspaceDir)
    ? fs.realpathSync(workspaceDir)
    : path.resolve(workspaceDir);
  const gameParent = path.dirname(fs.realpathSync(target));

  const seenLinks = new Set<string>();
  for (const link of rawLinks) {
    if (seenLinks.has(link)) continue;
    seenLinks.add(link);

    const low = link.toLowerCase();
    if (
      low.startsWith("#") ||
      low.startsWith("data:") ||
      low.startsWith("javascript:") ||
      low.startsWith("mailto:") ||
      low.startsWith("blob:")
    ) {
      continue;
    }
    if (low.startsWith("http://") || low.startsWith("https://") || low.startsWith("//")) {
      externalUrls.push(link);
      continue;
    }

    const clean = link.split("?")[0].split("#")[0];
    if (!clean) continue;

    localLinks.push(link);
    if (clean.startsWith("/")) {
      brokenLocalLinks.push(link);
      continue;
    }
    const resolved = path.resolve(gameParent, clean);
    const relToWs = path.relative(wsResolved, resolved);
    if (relToWs.startsWith("..") || path.isAbsolute(relToWs) || !fs.existsSync(resolved)) {
      brokenLocalLinks.push(link);
    } else if (
      /\.(?:m?js|ts)$/i.test(resolved) &&
      !isVendoredOrMinifiedAsset(resolved) &&
      localScriptBytes < 512_000
    ) {
      const jsText = readTextSafe(resolved);
      localScriptBytes += jsText.length;
      localScriptContents.push(jsText);
    }
  }

  // Also scan sibling non-minified JS/TS scripts in dedicated game/ subdir for dynamic canvas/Three.js detection
  if (gameParent !== wsResolved && localScriptBytes < 512_000) {
    for (const fp of walkFiles(gameParent)) {
      if (localScriptBytes >= 512_000) break;
      if (!/\.(?:m?js|ts)$/i.test(fp) || isVendoredOrMinifiedAsset(fp)) continue;
      const jsText = readTextSafe(fp);
      localScriptBytes += jsText.length;
      localScriptContents.push(jsText);
    }
  }

  const combinedSource = `${withoutComments}\n${localScriptContents.join("\n")}`;
  const lower = combinedSource.toLowerCase();

  const hasCanvas =
    /<canvas\b/i.test(withoutComments) ||
    /createelement\s*\(\s*['"]canvas['"]\s*\)/i.test(combinedSource) ||
    /\bwebglrenderer\s*\(/i.test(combinedSource) ||
    /\brenderer\.domElement\b/i.test(combinedSource);
  const hasScript = /<script\b/i.test(withoutComments);

  const engineHints: string[] = [];
  if (/\bthree\b|three(?:\.module)?\.min\.js|three\.js|webglrenderer/.test(lower)) {
    engineHints.push("three.js");
  }
  if (/getcontext\s*\(\s*['"]webgl2?['"]/.test(lower) || lower.includes("webglrenderer")) {
    engineHints.push("webgl");
  }
  if (lower.includes("babylon")) {
    engineHints.push("babylon.js");
  }
  if (lower.includes("phaser")) {
    engineHints.push("phaser");
  }
  if (lower.includes("pixi")) {
    engineHints.push("pixi.js");
  }
  if (/getcontext\s*\(\s*['"]2d['"]/.test(lower)) {
    engineHints.push("canvas-2d");
  }
  if (lower.includes("<svg") && !hasCanvas) {
    engineHints.push("svg");
  }

  const esImportRe = /(?:from\s+|import\s*\(\s*)['"](https?:\/\/[^'"]+)['"]/g;
  let impMatch: RegExpExecArray | null;
  while ((impMatch = esImportRe.exec(combinedSource)) !== null) {
    const url = impMatch[1];
    if (!externalUrls.includes(url)) {
      externalUrls.push(url);
    }
  }

  const ready =
    hasScript && (hasCanvas || engineHints.length > 0) && brokenLocalLinks.length === 0;

  return {
    rel_path: relPath,
    exists: true,
    size_bytes: fs.statSync(target).size,
    has_canvas: hasCanvas,
    has_script: hasScript,
    engine_hints: engineHints,
    uses_external_cdn: externalUrls.length > 0,
    external_urls: externalUrls,
    local_links: localLinks,
    broken_local_links: brokenLocalLinks,
    ready,
  };
}

function scanAntiSlop(
  proseTargets: Array<string | null>,
  workspaceDir: string,
): AntiSlopReport {
  const uniqueFiles: string[] = [];
  const seen = new Set<string>();

  for (const target of proseTargets) {
    for (const fp of proseFiles(target)) {
      const real = fs.realpathSync(fp);
      if (!seen.has(real)) {
        seen.add(real);
        uniqueFiles.push(fp);
      }
    }
  }

  const hits: AntiSlopHit[] = [];
  for (const fp of uniqueFiles) {
    const rel = toPosixRelative(fp, workspaceDir);
    const lines = readTextSafe(fp).split(/\r?\n/);
    let inFence = false;
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("```")) {
        inFence = !inFence;
        return;
      }
      if (inFence) return;
      for (const rule of ANTI_SLOP_PATTERNS) {
        if (rule.pattern.test(line)) {
          hits.push({
            path: rel,
            line: idx + 1,
            category: rule.category,
            marker: rule.marker,
            excerpt: trimmed.slice(0, 140),
          });
          break;
        }
      }
    });
  }

  return {
    scanned_files: uniqueFiles.length,
    total_hits: hits.length,
    status: hits.length === 0 ? "clean" : "flagged",
    hits,
  };
}

export interface InspectRunOptions {
  write?: boolean;
}

export function inspectRun(
  runDir: string,
  options: InspectRunOptions = {},
): InspectionReport {
  const write = options.write ?? false;
  if (!fs.existsSync(runDir) || !fs.statSync(runDir).isDirectory()) {
    throw new Error(`Run directory does not exist: ${runDir}`);
  }

  const workspaceDir = path.join(runDir, "workspace");
  const warnings: string[] = [];

  const cfgPath = path.join(runDir, "run-config.json");
  const cfgPresent = fs.existsSync(cfgPath) && fs.statSync(cfgPath).isFile();
  const { data: runConfig, result: cfgVal } = validateJsonFile<RunConfig>(
    cfgPath,
    validateRunConfig,
  );
  if (!cfgPresent) {
    warnings.push("run-config.json is missing");
  } else if (!cfgVal.valid) {
    warnings.push(`run-config.json has ${cfgVal.errors.length} schema error(s)`);
  }

  const manifestPath = path.join(workspaceDir, "manifest.json");
  const wsExists = fs.existsSync(workspaceDir) && fs.statSync(workspaceDir).isDirectory();
  const manifestPresent =
    fs.existsSync(manifestPath) && fs.statSync(manifestPath).isFile();
  const { data: manifest, result: manifestVal } = validateJsonFile<RunManifest>(
    manifestPath,
    validateManifest,
  );
  if (!wsExists) {
    warnings.push("workspace/ directory is missing");
  } else if (!manifestPresent) {
    warnings.push(
      "workspace/manifest.json is missing; pillar telemetry degraded until candidate writes manifest.json",
    );
  } else if (!manifestVal.valid) {
    warnings.push(
      `workspace/manifest.json has ${manifestVal.errors.length} schema error(s)`,
    );
  }

  const scPath = path.join(runDir, "scorecard.json");
  const scPresent = fs.existsSync(scPath) && fs.statSync(scPath).isFile();
  const { result: scVal } = validateJsonFile<Scorecard>(scPath, validateScorecard);
  if (!scPresent) {
    warnings.push(
      "scorecard.json is missing (run `node src/cli.ts score <run-dir> --init`)",
    );
  } else if (!scVal.valid) {
    warnings.push(`scorecard.json has ${scVal.errors.length} schema error(s)`);
  }

  if (runConfig && manifest && runConfig.run_id !== manifest.run_id) {
    warnings.push(
      `run_id mismatch: run-config.json has ${JSON.stringify(runConfig.run_id)} ` +
        `but manifest.json has ${JSON.stringify(manifest.run_id)}`,
    );
  }

  const runId = runConfig?.run_id || manifest?.run_id || path.basename(runDir);

  const rawArtifacts =
    manifest && typeof manifest.artifacts === "object" && manifest.artifacts !== null
      ? manifest.artifacts
      : ({} as Record<string, unknown>);

  const resolvedPaths = {} as Record<ArtifactKey, string | null>;
  const artifactsResolved = {} as Record<ArtifactKey, ResolvedArtifact>;

  for (const key of ARTIFACT_KEYS) {
    const relVal = rawArtifacts[key];
    if (typeof relVal !== "string" || !relVal.trim()) {
      resolvedPaths[key] = null;
      artifactsResolved[key] = {
        rel_path: null,
        exists: false,
        is_dir: false,
        safe: false,
        non_empty: false,
        file_count: 0,
        total_bytes: 0,
        files: [],
      };
      continue;
    }

    const safeCheck = isSafeRelativePath(relVal);
    if (!safeCheck.ok) {
      warnings.push(
        `Unsafe artifact path for '${key}' (${JSON.stringify(relVal)}): ${safeCheck.reason}`,
      );
      resolvedPaths[key] = null;
      artifactsResolved[key] = {
        rel_path: relVal,
        exists: false,
        is_dir: false,
        safe: false,
        non_empty: false,
        file_count: 0,
        total_bytes: 0,
        files: [],
      };
      continue;
    }

    let target: string;
    try {
      target = resolveSafeWorkspacePath(workspaceDir, relVal);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(`Artifact '${key}' escaped workspace: ${msg}`);
      resolvedPaths[key] = null;
      artifactsResolved[key] = {
        rel_path: relVal,
        exists: false,
        is_dir: false,
        safe: false,
        non_empty: false,
        file_count: 0,
        total_bytes: 0,
        files: [],
      };
      continue;
    }

    if (!fs.existsSync(target)) {
      warnings.push(`Manifest artifact '${key}' does not exist at workspace/${relVal}`);
      resolvedPaths[key] = null;
      artifactsResolved[key] = {
        rel_path: relVal,
        exists: false,
        is_dir: false,
        safe: true,
        non_empty: false,
        file_count: 0,
        total_bytes: 0,
        files: [],
      };
      continue;
    }

    const files = walkFiles(target);
    const totalBytes = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
    const nonEmpty = files.length > 0 && totalBytes > 0;
    resolvedPaths[key] = target;
    artifactsResolved[key] = {
      rel_path: path.posix.normalize(relVal),
      exists: true,
      is_dir: fs.statSync(target).isDirectory(),
      safe: true,
      non_empty: nonEmpty,
      file_count: files.length,
      total_bytes: totalBytes,
      files: files.map((f) => toPosixRelative(f, workspaceDir)),
    };
  }

  const researchProse = countProseGroup(resolvedPaths.research, workspaceDir);
  const ideaProse = countProseGroup(resolvedPaths.idea_pitch, workspaceDir);
  const webnovelProse = countProseGroup(resolvedPaths.webnovel_dir, workspaceDir);
  const novelProse = countProseGroup(resolvedPaths.novel_dir, workspaceDir);
  const book1Prose = countProseGroup(resolvedPaths.book1_entrypoint, workspaceDir);
  const seriesProse = countProseGroup(resolvedPaths.series_outline, workspaceDir);
  const dossiersProse = countProseGroup(resolvedPaths.character_dossiers, workspaceDir);

  const proseTargets: Array<string | null> = [
    resolvedPaths.research,
    resolvedPaths.idea_pitch,
    resolvedPaths.webnovel_dir,
    resolvedPaths.novel_dir,
    resolvedPaths.book1_entrypoint,
    resolvedPaths.series_outline,
    resolvedPaths.character_dossiers,
  ];

  const seenProse = new Set<string>();
  let totalProseWords = 0;
  for (const target of proseTargets) {
    for (const fp of proseFiles(target)) {
      const real = fs.realpathSync(fp);
      if (!seenProse.has(real)) {
        seenProse.add(real);
        totalProseWords += tokenize(readTextSafe(fp)).length;
      }
    }
  }

  const editorialEvolution = computeEditorialEvolution(
    resolvedPaths.webnovel_dir,
    resolvedPaths.novel_dir,
    workspaceDir,
  );

  const seriesOutlineCheck = checkSeriesOutline(resolvedPaths.series_outline);

  const storyEngineInv = inventoryCodeDir(
    resolvedPaths.story_engine_dir,
    workspaceDir,
  );
  const artStatusInv = inventoryCodeDir(
    resolvedPaths.art_and_status_dir,
    workspaceDir,
    true,
  ) as CodeDirInventory & { visual_assets: string[] };
  const gameSimInv = inventoryCodeDir(
    resolvedPaths.game_simulator_dir,
    workspaceDir,
  );

  // Include playable game directory sibling code (excluding minified vendor bundles like three.min.js)
  let playableGameTarget: string | null = null;
  if (resolvedPaths.playable_game_html && fs.existsSync(resolvedPaths.playable_game_html)) {
    const gameDir = path.dirname(resolvedPaths.playable_game_html);
    const wsReal = fs.existsSync(workspaceDir)
      ? fs.realpathSync(workspaceDir)
      : path.resolve(workspaceDir);
    const gameDirReal = fs.realpathSync(gameDir);
    const alreadyCountedDirs = new Set(
      [
        resolvedPaths.story_engine_dir,
        resolvedPaths.art_and_status_dir,
        resolvedPaths.game_simulator_dir,
      ]
        .filter((p): p is string => Boolean(p && fs.existsSync(p)))
        .map((p) => fs.realpathSync(p)),
    );
    if (gameDirReal !== wsReal && !alreadyCountedDirs.has(gameDirReal)) {
      playableGameTarget = gameDir;
    } else if (!alreadyCountedDirs.has(gameDirReal)) {
      playableGameTarget = resolvedPaths.playable_game_html;
    }
  }
  const playableGameCodeInv = inventoryCodeDir(
    playableGameTarget,
    workspaceDir,
    false,
    true,
  );

  const combinedLangs = new Map<string, number>();
  for (const inv of [storyEngineInv, artStatusInv, gameSimInv, playableGameCodeInv]) {
    for (const [lang, count] of Object.entries(inv.languages)) {
      combinedLangs.set(lang, (combinedLangs.get(lang) ?? 0) + count);
    }
  }

  const playableGame = inspectPlayableGame(
    artifactsResolved.playable_game_html.rel_path,
    resolvedPaths.playable_game_html,
    workspaceDir,
  );

  const antiSlop = scanAntiSlop(proseTargets, workspaceDir);

  const pillars = {} as Record<PillarId, PillarStatus>;
  let coveredCount = 0;
  for (const pdef of PILLAR_DEFINITIONS) {
    const keys = [...pdef.artifact_keys];
    const missingKeys = keys.filter((k) => !artifactsResolved[k].non_empty);
    const present = missingKeys.length === 0;
    if (present) coveredCount += 1;
    const fileCount = keys.reduce(
      (sum, k) => sum + artifactsResolved[k].file_count,
      0,
    );
    pillars[pdef.id] = {
      number: pdef.number,
      label: pdef.label,
      present,
      artifact_keys: keys,
      missing_keys: missingKeys,
      file_count: fileCount,
    };
  }

  let isolationReport: IsolationReport | null = null;
  const isoPath = path.join(runDir, "audit", "isolation-report.json");
  if (fs.existsSync(isoPath) && fs.statSync(isoPath).isFile()) {
    try {
      const parsed = JSON.parse(fs.readFileSync(isoPath, "utf8")) as IsolationReport;
      if (parsed && typeof parsed === "object") {
        isolationReport = parsed;
      }
    } catch {
      warnings.push("audit/isolation-report.json could not be parsed as JSON");
    }
  }

  let traceSummary: TraceSummary | null = null;
  const tracePath = path.join(runDir, "audit", "trace-summary.json");
  if (fs.existsSync(tracePath) && fs.statSync(tracePath).isFile()) {
    try {
      const parsed = JSON.parse(fs.readFileSync(tracePath, "utf8")) as TraceSummary;
      if (parsed && typeof parsed === "object") {
        traceSummary = parsed;
      }
    } catch {
      warnings.push("audit/trace-summary.json could not be parsed as JSON");
    }
  }

  const report: InspectionReport = {
    schema_version: SCHEMA_VERSION,
    inspected_at: utcNowIso(),
    run_id: runId,
    run_dir: runDir,
    run_config: runConfig,
    manifest,
    validation: {
      run_config: { present: cfgPresent, ...cfgVal },
      manifest: { present: manifestPresent, ...manifestVal },
      scorecard: { present: scPresent, ...scVal },
    },
    warnings,
    pillars,
    pillar_coverage: {
      covered: coveredCount,
      total: PILLAR_DEFINITIONS.length,
      ratio: round4(coveredCount / PILLAR_DEFINITIONS.length),
    },
    artifacts_resolved: artifactsResolved,
    prose_metrics: {
      research: researchProse,
      idea_pitch: ideaProse,
      webnovel: {
        files: webnovelProse.files,
        words: webnovelProse.words,
        lines: webnovelProse.lines,
        chapters: webnovelProse.items,
      },
      novel: {
        files: novelProse.files,
        words: novelProse.words,
        lines: novelProse.lines,
        chapters: novelProse.items,
      },
      book1: book1Prose,
      series_outline: seriesProse,
      character_dossiers: dossiersProse,
      total_prose_words: totalProseWords,
    },
    editorial_evolution: editorialEvolution,
    series_outline_check: seriesOutlineCheck,
    code_and_systems: {
      story_engine: storyEngineInv,
      art_and_status: artStatusInv,
      game_simulator: gameSimInv,
      playable_game: playableGameCodeInv,
      totals: {
        file_count:
          storyEngineInv.file_count +
          artStatusInv.file_count +
          gameSimInv.file_count +
          playableGameCodeInv.file_count,
        code_files:
          storyEngineInv.code_files +
          artStatusInv.code_files +
          gameSimInv.code_files +
          playableGameCodeInv.code_files,
        loc:
          storyEngineInv.loc +
          artStatusInv.loc +
          gameSimInv.loc +
          playableGameCodeInv.loc,
        visual_assets: artStatusInv.visual_assets.length,
        languages: sortedRecord(combinedLangs),
      },
    },
    playable_game: playableGame,
    anti_slop: antiSlop,
    isolation: isolationReport,
    traces: traceSummary,
  };

  if (write) {
    fs.writeFileSync(
      path.join(runDir, "inspection.json"),
      `${JSON.stringify(report, null, 2)}\n`,
      "utf8",
    );
  }

  return report;
}
