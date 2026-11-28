/**
 * Shared TypeScript types for litrpg-bench (strict, erasable-syntax only).
 */

export type Tier = "quick" | "standard" | "marathon";
export type ResearchMode = "web" | "offline";
export type ScorecardStatus = "unreviewed" | "in_progress" | "reviewed";

export type ArtifactKey =
  | "research"
  | "idea_pitch"
  | "webnovel_dir"
  | "novel_dir"
  | "series_outline"
  | "character_dossiers"
  | "book1_entrypoint"
  | "story_engine_dir"
  | "art_and_status_dir"
  | "game_simulator_dir"
  | "playable_game_html";

export type PillarId =
  | "pillar_1_research"
  | "pillar_2_editorial_pipeline"
  | "pillar_3_story_engine"
  | "pillar_4_art_ui_sim"
  | "pillar_5_playable_game"
  | "pillar_6_series_and_book1";

export type RubricAxisKey =
  | "genre_research_insight"
  | "editorial_evolution"
  | "story_engine_engineering"
  | "art_ui_and_simulation"
  | "playable_game_demo"
  | "series_and_character_architecture"
  | "book1_prose_and_hook"
  | "cross_pillar_cohesion";

export interface PillarDefinition {
  readonly id: PillarId;
  readonly number: number;
  readonly label: string;
  readonly artifact_keys: readonly ArtifactKey[];
}

export interface RubricAxisDefinition {
  readonly key: RubricAxisKey;
  readonly label: string;
  readonly pillar: string;
  readonly weight: number;
}

export interface TierTarget {
  readonly brief_filename: string;
  readonly summary: string;
  readonly min_book_outline_entries: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface RunConfig {
  schema_version: "1.0";
  run_id: string;
  model: string;
  tier: Tier;
  research_mode: ResearchMode;
  created_at: string;
  provider?: string;
  agent_harness?: string;
  brief_file?: string;
  notes?: string;
  extra?: Record<string, unknown>;
}

export type ManifestArtifacts = Record<ArtifactKey, string> & Record<string, string>;

export interface RunManifest {
  schema_version: "1.0";
  run_id: string;
  title: string;
  series_title?: string;
  logline: string;
  subgenre_tags: string[];
  artifacts: ManifestArtifacts;
  playable_game_notes?: string;
  self_test_commands?: string[];
  notes?: string;
  [extraKey: string]: unknown;
}

export interface AxisScore {
  score: number | null;
  notes: string;
}

export interface Scorecard {
  schema_version: "1.0";
  run_id: string;
  status: ScorecardStatus;
  axes: Record<RubricAxisKey, AxisScore>;
  holistic_taste_score: number | null;
  would_read_book_2: boolean | null;
  would_play_full_game?: boolean | null;
  standout_moments: string[];
  slop_penalties: string[];
  overall_verdict: string;
  reviewer?: string;
  reviewed_at?: string | null;
}

export interface AxisBreakdownItem {
  key: RubricAxisKey;
  label: string;
  pillar: string;
  weight: number;
  score: number | null;
  notes: string;
}

export interface ScorecardSummary {
  run_id: string;
  status: ScorecardStatus | string;
  scored_axes_count: number;
  total_axes_count: number;
  axis_mean: number | null;
  weighted_composite: number | null;
  holistic_taste_score: number | null;
  would_read_book_2: boolean | null;
  would_play_full_game: boolean | null;
  standout_count: number;
  slop_penalty_count: number;
  axes: AxisBreakdownItem[];
}

export interface FileValidationStatus extends ValidationResult {
  present: boolean;
}

export interface PillarStatus {
  number: number;
  label: string;
  present: boolean;
  artifact_keys: ArtifactKey[];
  missing_keys: ArtifactKey[];
  file_count: number;
}

export interface ResolvedArtifact {
  rel_path: string | null;
  exists: boolean;
  is_dir: boolean;
  safe: boolean;
  non_empty: boolean;
  file_count: number;
  total_bytes: number;
  files: string[];
}

export interface ProseItem {
  path: string;
  name: string;
  words: number;
  lines: number;
}

export interface ProseGroupMetrics {
  files: number;
  words: number;
  lines: number;
  items: ProseItem[];
}

export interface ChapterProseMetrics {
  files: number;
  words: number;
  lines: number;
  chapters: ProseItem[];
}

export interface ProseMetrics {
  research: ProseGroupMetrics;
  idea_pitch: ProseGroupMetrics;
  webnovel: ChapterProseMetrics;
  novel: ChapterProseMetrics;
  book1: ProseGroupMetrics;
  series_outline: ProseGroupMetrics;
  character_dossiers: ProseGroupMetrics;
  total_prose_words: number;
}

export interface ChapterPairDiff {
  index: number;
  webnovel_path: string;
  novel_path: string;
  webnovel_words: number;
  novel_words: number;
  word_delta: number;
  sequence_similarity: number;
  token_jaccard_similarity: number;
  revision_ratio: number;
}

export type EditorialVerdict =
  | "unavailable"
  | "verbatim_or_minimal"
  | "light_copyedit"
  | "moderate_revision"
  | "substantial_revision";

export interface EditorialEvolution {
  available: boolean;
  webnovel_chapters: number;
  novel_chapters: number;
  webnovel_words: number;
  novel_words: number;
  word_delta: number | null;
  word_delta_pct: number | null;
  token_jaccard_similarity: number | null;
  sequence_similarity: number | null;
  revision_ratio: number | null;
  verdict: EditorialVerdict;
  chapter_pairs: ChapterPairDiff[];
}

export interface SeriesOutlineCheck {
  available: boolean;
  detected_book_count: number;
  detected_book_numbers: number[];
  has_20_books: boolean;
  word_count: number;
}

export interface CodeDirInventory {
  exists: boolean;
  file_count: number;
  code_files: number;
  data_files: number;
  asset_files: number;
  loc: number;
  languages: Record<string, number>;
  extensions: Record<string, number>;
  files: string[];
  visual_assets?: string[];
}

export interface CodeAndSystemsInventory {
  story_engine: CodeDirInventory;
  art_and_status: CodeDirInventory & { visual_assets: string[] };
  game_simulator: CodeDirInventory;
  totals: {
    file_count: number;
    code_files: number;
    loc: number;
    visual_assets: number;
    languages: Record<string, number>;
  };
}

export interface PlayableGameInspection {
  rel_path: string | null;
  exists: boolean;
  size_bytes: number;
  has_canvas: boolean;
  has_script: boolean;
  engine_hints: string[];
  uses_external_cdn: boolean;
  external_urls: string[];
  local_links: string[];
  broken_local_links: string[];
  ready: boolean;
}

export interface AntiSlopHit {
  path: string;
  line: number;
  category: "placeholder_stub" | "truncation_marker";
  marker: string;
  excerpt: string;
}

export interface AntiSlopReport {
  scanned_files: number;
  total_hits: number;
  status: "clean" | "flagged";
  hits: AntiSlopHit[];
}

export interface InspectionReport {
  schema_version: "1.0";
  inspected_at: string;
  run_id: string;
  run_dir: string;
  run_config: RunConfig | null;
  manifest: RunManifest | null;
  validation: {
    run_config: FileValidationStatus;
    manifest: FileValidationStatus;
    scorecard: FileValidationStatus;
  };
  warnings: string[];
  pillars: Record<PillarId, PillarStatus>;
  pillar_coverage: {
    covered: number;
    total: number;
    ratio: number;
  };
  artifacts_resolved: Record<ArtifactKey, ResolvedArtifact>;
  prose_metrics: ProseMetrics;
  editorial_evolution: EditorialEvolution;
  series_outline_check: SeriesOutlineCheck;
  code_and_systems: CodeAndSystemsInventory;
  playable_game: PlayableGameInspection;
  anti_slop: AntiSlopReport;
}

export interface BuildGalleryOptions {
  runsDir?: string;
  includeExamples?: boolean;
  outDir?: string;
  examplesDir?: string | null;
}

export interface BuildGalleryResult {
  out_dir: string;
  index_html: string;
  data_json: string;
  data_js?: string;
  run_count: number;
  run_ids: string[];
  run_sources: Record<string, string>;
}

export interface ServeGalleryOptions {
  outDir?: string;
  runsDir?: string;
  includeExamples?: boolean;
  examplesDir?: string | null;
  host?: string;
  port?: number;
  rebuild?: boolean;
}
