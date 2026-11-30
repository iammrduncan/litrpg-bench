/**
 * Shared TypeScript types for litrpg-bench (strict, erasable-syntax only).
 */

export type Tier = "quick" | "standard" | "marathon";
export type ResearchMode = "web" | "offline";
export type ScorecardStatus = "unreviewed" | "in_progress" | "reviewed";

export type FxProviderProtocol = "openai-chat-completions" | "openai-responses";
export type FxAuthType = "bearer" | "none";
export type IsolationMode = "auto" | "container" | "local";
export type IsolationBackend = "podman" | "docker" | "local";
export type RunUiMode = "tui" | "fx" | "plain";
export type FxPermissionMode = "auto" | "full-access";
export type RunPhase = "PREPARING" | "RUNNING" | "AUDITING" | "COMPLETED" | "FAILED";
export type AgentPreset =
  | "agy"
  | "claude-code"
  | "codex"
  | "opencode"
  | "omp"
  | "generic";
export type ExecutionMode = "fx-automated" | "manual-interactive";
export type SandboxSessionStatus = "active" | "exported";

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
  reasoning_effort?: string;
  tier: Tier;
  research_mode: ResearchMode;
  created_at: string;
  provider?: string;
  agent_harness?: string;
  brief_file?: string;
  isolation_mode?: IsolationMode;
  endpoint?: string;
  protocol?: FxProviderProtocol;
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
  playable_game?: CodeDirInventory;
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

export interface EgressAuditEvent {
  timestamp: string;
  method: string;
  host: string;
  port: number;
  decision: "allow" | "block";
  reason: string;
  target?: string;
}

export interface BlockedCommandEvent {
  timestamp: string;
  command: string;
  args: string[];
  cwd: string;
  reason: string;
}

export interface FxDoctorSummary {
  checked: boolean;
  version?: string | null;
  exit_code: number;
  pass_count: number;
  warn_count: number;
  fail_count: number;
  raw?: Record<string, unknown>;
}

export interface IsolationReport {
  schema_version: "1.0";
  run_id: string;
  created_at: string;
  completed_at: string | null;
  execution_mode?: ExecutionMode;
  agent_preset?: string;
  isolation_requested: IsolationMode;
  backend: IsolationBackend;
  container_enforced: boolean;
  container_image: string | null;
  research_mode: ResearchMode;
  endpoint_base_url: string;
  endpoint_protocol: FxProviderProtocol | "interactive";
  sandbox_root: string;
  sandbox_repo: string;
  initial_commit_sha: string;
  final_commit_sha: string | null;
  commit_count: number;
  root_commit_intact: boolean;
  remotes_found: string[];
  zero_remotes: boolean;
  git_allow_protocol: string;
  shimmed_commands: string[];
  egress_allowed_count: number;
  egress_blocked_count: number;
  egress_allowed_hosts: string[];
  egress_blocked_hosts: string[];
  blocked_commands_count: number;
  blocked_commands: BlockedCommandEvent[];
  fx_doctor: FxDoctorSummary | null;
  dry_run: boolean;
  integrity_passed: boolean;
  integrity_issues: string[];
  warnings: string[];
  git_bundle_path: string | null;
}

export interface TraceTokenCounts {
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  total_tokens: number;
}

export interface TraceModelBreakdown extends TraceTokenCounts {
  turns: number;
}

export interface TraceSummary {
  schema_version: "1.0";
  harvested_at: string;
  trace_files_count: number;
  trace_total_bytes: number;
  agents_detected: string[];
  session_count: number;
  subagent_count: number;
  first_event_at: string | null;
  last_event_at: string | null;
  wall_clock_seconds: number | null;
  active_duration_seconds: number | null;
  user_turns: number;
  assistant_turns: number;
  tool_call_count: number;
  tool_calls_by_name: Record<string, number>;
  tokens: TraceTokenCounts;
  main_agent_tokens: TraceTokenCounts;
  subagent_tokens: TraceTokenCounts;
  by_model: Record<string, TraceModelBreakdown>;
  reported_cost_usd: number | null;
}

export interface HarvestTracesOptions {
  sandboxHome: string;
  auditDir: string;
  agentPreset?: string;
  writeIfEmpty?: boolean;
}

export interface HarvestTracesResult {
  traces_dir: string;
  summary_path: string | null;
  copied_files: string[];
  skipped_secret_files: string[];
  summary: TraceSummary;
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
  isolation?: IsolationReport | null;
  traces?: TraceSummary | null;
}

export interface LiveTuiOptions {
  runId: string;
  model: string;
  endpoint: string;
  tier: Tier;
  researchMode: ResearchMode;
  backend: IsolationBackend;
  containerEnforced: boolean;
  workspaceDir: string;
  auditDir: string;
  transcriptPath: string;
  pollIntervalMs?: number;
  onQuit?: () => void;
}

export interface TuiController {
  start(): void;
  appendOutput(chunk: string, stream?: "stdout" | "stderr" | "system"): void;
  recordEgress(event: EgressAuditEvent): void;
  recordBlockedCommand(event: BlockedCommandEvent): void;
  setPhase(phase: RunPhase, detail?: string): void;
  stop(): void;
}

export interface WatchOptions {
  sandboxDir?: string;
  pollIntervalMs?: number;
  once?: boolean;
}

export interface FxRunOptions {
  runId: string;
  model: string;
  baseUrl: string;
  protocol?: FxProviderProtocol;
  auth?: FxAuthType;
  apiKeyEnv?: string;
  provider?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  tier?: Tier;
  researchMode?: ResearchMode;
  isolation?: IsolationMode;
  requireContainer?: boolean;
  autoBuild?: boolean;
  sandboxImage?: string;
  sandboxRoot?: string;
  runsDir?: string;
  blockDomains?: string[];
  blockRepos?: string[];
  ui?: RunUiMode;
  interactive?: boolean;
  effort?: string;
  maxSteps?: number;
  commandTimeoutSeconds?: number;
  permissionMode?: FxPermissionMode;
  allowHostFullAccess?: boolean;
  containerMemory?: string;
  containerCpus?: string;
  containerPidsLimit?: number;
  notes?: string;
  force?: boolean;
  dryRun?: boolean;
  keepSandbox?: boolean;
  promptsDir?: string;
  fxBinary?: string;
}

export interface FxRunResult {
  run_id: string;
  run_dir: string;
  sandbox_root: string;
  exit_code: number;
  dry_run: boolean;
  isolation_report: IsolationReport;
  inspection_report: InspectionReport;
}

export interface SandboxSessionState {
  schema_version: "1.0";
  run_id: string;
  agent_preset: AgentPreset;
  model: string;
  reasoning_effort?: string;
  provider: string;
  tier: Tier;
  research_mode: ResearchMode;
  isolation_mode: "container" | "local";
  sandbox_image: string | null;
  sandbox_root: string;
  sandbox_repo: string;
  sandbox_home: string;
  sandbox_shim_bin: string;
  sandbox_audit_dir: string;
  initial_commit_sha: string;
  kickoff_prompt_path: string;
  enter_script_path: string;
  created_at: string;
  exported_at: string | null;
  status: SandboxSessionStatus;
}

export interface SandboxStartOptions {
  runId: string;
  agent: AgentPreset;
  model: string;
  reasoningEffort?: string;
  provider?: string;
  tier?: Tier;
  researchMode?: ResearchMode;
  isolation?: "container" | "local";
  sandboxImage?: string;
  sandboxRoot?: string;
  runsDir?: string;
  promptPrefix?: string;
  enter?: boolean;
  notes?: string;
  force?: boolean;
  promptsDir?: string;
}

export interface SandboxStartResult {
  run_id: string;
  run_dir: string;
  session: SandboxSessionState;
  kickoff_prompt: string;
  kickoff_prompt_path: string;
  enter_script_path: string;
  enter_exit_code?: number;
}

export interface SandboxEnterOptions {
  runsDir?: string;
  isolation?: "container" | "local";
  sandboxImage?: string;
  blockDomains?: string[];
  blockRepos?: string[];
  printPrompt?: boolean;
  memory?: string;
  cpus?: string;
  pidsLimit?: number;
}

export interface SandboxExportOptions {
  runsDir?: string;
  keepSandbox?: boolean;
}

export interface SandboxExportResult {
  run_id: string;
  run_dir: string;
  sandbox_root: string;
  sandbox_cleaned: boolean;
  session: SandboxSessionState;
  isolation_report: IsolationReport;
  inspection_report: InspectionReport;
}

export type ContainerRuntimeSelection = "auto" | "podman" | "docker";

export interface SandboxContainerInfo {
  id: string;
  short_id: string;
  name: string;
  run_id: string | null;
  mode: string | null;
  image: string;
  state: string;
  status: string;
  created_at: string | null;
  runtime: "podman" | "docker";
  labels: Record<string, string>;
  mounts: string[];
}

export interface SandboxSessionSummary {
  run_id: string;
  run_dir: string;
  agent_preset: AgentPreset;
  model: string;
  isolation_mode: "container" | "local";
  status: SandboxSessionStatus;
  sandbox_repo: string;
  sandbox_exists: boolean;
  created_at: string;
  exported_at: string | null;
}

export interface SandboxListOptions {
  all?: boolean;
  runsDir?: string;
  runtime?: ContainerRuntimeSelection;
}

export interface SandboxListResult {
  runtimes_checked: ("podman" | "docker")[];
  containers: SandboxContainerInfo[];
  sessions: SandboxSessionSummary[];
  warnings: string[];
}

export interface SandboxStopOptions {
  target?: string;
  all?: boolean;
  force?: boolean;
  runtime?: ContainerRuntimeSelection;
}

export interface SandboxStoppedContainer {
  id: string;
  short_id: string;
  name: string;
  run_id: string | null;
  runtime: "podman" | "docker";
  action: "stop" | "kill";
}

export interface SandboxStopError {
  id: string;
  short_id: string;
  runtime: "podman" | "docker";
  message: string;
}

export interface SandboxStopResult {
  runtimes_checked: ("podman" | "docker")[];
  action: "stop" | "kill";
  target: string | null;
  all: boolean;
  matched: number;
  stopped: SandboxStoppedContainer[];
  errors: SandboxStopError[];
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
