/**
 * Defense-in-depth context isolation, fresh standalone git repo provisioning,
 * ephemeral fx.sh settings, anti-clone shims, container command builder, and
 * post-run integrity auditing.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { RUN_ID_PATTERN, SCHEMA_VERSION, findRepoRoot, utcNowIso } from "./config.ts";
import { matchesBlockedRepoSlug, normalizeRepoSlug } from "./egress-proxy.ts";
import { manifestTemplate, renderBriefContent } from "./init-run.ts";
import type {
  BlockedCommandEvent,
  EgressAuditEvent,
  ExecutionMode,
  FxAuthType,
  FxDoctorSummary,
  FxProviderProtocol,
  IsolationBackend,
  IsolationMode,
  IsolationReport,
  ResearchMode,
  Tier,
} from "./types.ts";

export const DEFAULT_SANDBOX_IMAGE = "litrpg-bench-fx-sandbox:latest";
export const CONTAINER_BENCH_UID = 10001;
export const CONTAINER_BENCH_GID = 10001;
export const SANDBOX_CONTAINER_LABEL_KEY = "litrpg-bench";
export const SANDBOX_CONTAINER_LABEL_VALUE = "1";
export const SANDBOX_RUN_ID_LABEL_KEY = "litrpg-bench.run_id";
export const SANDBOX_MODE_LABEL_KEY = "litrpg-bench.mode";
export const SHIMMED_COMMANDS: readonly string[] = [
  "gh",
  "ssh",
  "scp",
  "sftp",
  "rsync",
];

const WORKSPACE_GITIGNORE = [
  "node_modules/",
  "dist/",
  "__pycache__/",
  "*.pyc",
  ".venv/",
  ".DS_Store",
  "*.log",
  "",
].join("\n");

export function gitAllowProtocolForMode(researchMode: ResearchMode): string {
  return researchMode === "web" ? "https" : "none";
}

/**
 * Host-only helper: auto-detects our own benchmark repository's `owner/repo` slug(s)
 * from `git remote` so the host egress gateway and post-run audit can block access to
 * the benchmark repo without EVER leaking its name into the container env or prompts.
 */
export function detectOwnBenchmarkRepoSlugs(repoRoot?: string): string[] {
  const root = repoRoot ?? findRepoRoot();
  const slugs = new Set<string>();
  try {
    const out = execFileSync("git", ["remote", "-v"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const line of out.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 2) continue;
      const slug = normalizeRepoSlug(parts[1]);
      if (slug) slugs.add(slug);
    }
  } catch {
    // Non-git tarball checkout — gracefully returns []
  }
  return Array.from(slugs).sort();
}

export function mergeBlockedRepoSlugs(
  customRepos: readonly string[] = [],
  repoRoot?: string,
): string[] {
  const slugs = new Set<string>(detectOwnBenchmarkRepoSlugs(repoRoot));
  for (const raw of customRepos) {
    const slug = normalizeRepoSlug(raw);
    if (slug) slugs.add(slug);
  }
  return Array.from(slugs).sort();
}

export function isolatedGitEnv(extra: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    HOME: os.tmpdir(),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_ALLOW_PROTOCOL: "none",
    GIT_AUTHOR_NAME: "litrpg-bench",
    GIT_AUTHOR_EMAIL: "bench@litrpg-bench.local",
    GIT_COMMITTER_NAME: "litrpg-bench",
    GIT_COMMITTER_EMAIL: "bench@litrpg-bench.local",
    ...extra,
  };
}

/**
 * Initialize a fresh standalone git repository with a baseline commit of initial workspace files.
 * Returns the baseline `HEAD` commit SHA.
 */
export function initFreshWorkspaceGitRepo(repoDir: string): string {
  const env = isolatedGitEnv();
  const gitOpts = { cwd: repoDir, env, encoding: "utf8" as const, stdio: "pipe" as const };
  const safeDir = fs.existsSync(repoDir)
    ? fs.realpathSync(repoDir)
    : path.resolve(repoDir);
  const runGit = (args: string[]): string =>
    execFileSync("git", ["-c", `safe.directory=${safeDir}`, ...args], gitOpts);

  const giPath = path.join(repoDir, ".gitignore");
  if (!fs.existsSync(giPath)) {
    fs.writeFileSync(giPath, WORKSPACE_GITIGNORE, "utf8");
  }

  runGit(["init", "-b", "main"]);
  runGit(["add", "-A"]);
  runGit(["commit", "-m", "chore: baseline isolated litrpg-bench workspace"]);
  return runGit(["rev-parse", "HEAD"]).trim();
}

export function detectAvailableContainerRuntimes(): ("podman" | "docker")[] {
  const found: ("podman" | "docker")[] = [];
  for (const runtime of ["podman", "docker"] as const) {
    try {
      execFileSync(runtime, ["--version"], { stdio: "pipe" });
      found.push(runtime);
    } catch {
      // Try next runtime
    }
  }
  return found;
}

export function detectContainerRuntime(): "podman" | "docker" | null {
  return detectAvailableContainerRuntimes()[0] ?? null;
}

export function buildSandboxContainerName(
  runId: string,
  suffix?: string,
): string {
  const sanitized =
    runId
      .toLowerCase()
      .replace(/[^a-z0-9_.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 44) || "run";
  const shortSuffix = (
    suffix ?? crypto.randomBytes(3).toString("hex")
  )
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 8) || "000000";
  return `litrpg-bench-${sanitized}-${shortSuffix}`;
}

export function containerImageExists(
  runtime: "podman" | "docker",
  image: string,
): boolean {
  try {
    if (runtime === "podman") {
      execFileSync("podman", ["image", "exists", image], { stdio: "pipe" });
      return true;
    }
    execFileSync("docker", ["image", "inspect", image], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

export interface FxSettingsConfig {
  protocol: FxProviderProtocol;
  baseUrl: string;
  model: string;
  auth: FxAuthType;
  contextWindow: number;
  maxOutputTokens: number;
}

export function buildFxSettingsJson(
  config: FxSettingsConfig,
): Record<string, unknown> {
  const authObj =
    config.auth === "bearer"
      ? { type: "bearer", env: "LITRPG_BENCH_API_KEY" }
      : { type: "none" };

  return {
    provider: "bench",
    providers: {
      bench: {
        protocol: config.protocol,
        base_url: config.baseUrl,
        auth: authObj,
        model_metadata: {
          [config.model]: {
            context_window: config.contextWindow,
            max_output_tokens: config.maxOutputTokens,
            supports_tool_use: true,
          },
        },
      },
    },
    models: {
      bench: config.model,
    },
  };
}

/**
 * Write `$HOME/.fx/settings.json` with strict `0700` dir & `0600` file permissions
 * required by `fx` v0.0.16 (`private_state_permissions_unsupported` otherwise).
 */
export function writeEphemeralFxHome(
  homeDir: string,
  config: FxSettingsConfig,
): string {
  const fxDir = path.join(homeDir, ".fx");
  fs.mkdirSync(fxDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(fxDir, 0o700);

  const settingsPath = path.join(fxDir, "settings.json");
  const payload = `${JSON.stringify(buildFxSettingsJson(config), null, 2)}\n`;
  fs.writeFileSync(settingsPath, payload, { encoding: "utf8", mode: 0o600 });
  fs.chmodSync(settingsPath, 0o600);
  return settingsPath;
}

/**
 * Create executable anti-clone shims for `gh`, `ssh`, `scp`, `sftp`, `rsync`.
 * Each shim logs blocked invocations as JSONL and exits with status 126.
 */
export function writeAntiCloneShims(
  shimBinDir: string,
  blockedLogPath: string,
): string[] {
  fs.mkdirSync(shimBinDir, { recursive: true });
  fs.mkdirSync(path.dirname(blockedLogPath), { recursive: true });
  if (!fs.existsSync(blockedLogPath)) {
    fs.writeFileSync(blockedLogPath, "", "utf8");
  }

  const nodeBin = process.execPath;
  const created: string[] = [];

  for (const cmd of SHIMMED_COMMANDS) {
    const shimPath = path.join(shimBinDir, cmd);
    const script = [
      "#!/bin/sh",
      `LOG_PATH="\${LITRPG_BENCH_BLOCKED_LOG:-${blockedLogPath}}"`,
      `CMD_NAME=${JSON.stringify(cmd)}`,
      `NODE_BIN=${JSON.stringify(nodeBin)}`,
      'if [ ! -x "$NODE_BIN" ]; then NODE_BIN="$(command -v node 2>/dev/null || true)"; fi',
      'if [ -n "$NODE_BIN" ] && [ "$LOG_PATH" != "/dev/null" ]; then',
      '  "$NODE_BIN" -e \'const fs=require("node:fs");const [logPath,cmd,...args]=process.argv.slice(1);try{fs.appendFileSync(logPath,JSON.stringify({timestamp:new Date().toISOString(),command:cmd,args,cwd:process.cwd(),reason:"blocked_anti_clone_shim"})+"\\n");}catch{}\' "$LOG_PATH" "$CMD_NAME" "$@" 2>/dev/null || true',
      "fi",
      `echo "[litrpg-bench anti-clone policy] Command '${cmd}' is disabled inside benchmark sandboxes." >&2`,
      "exit 126",
      "",
    ].join("\n");
    fs.writeFileSync(shimPath, script, { encoding: "utf8", mode: 0o755 });
    fs.chmodSync(shimPath, 0o755);
    created.push(cmd);
  }

  return created;
}

export interface PrepareSandboxOptions {
  runId: string;
  tier: Tier;
  researchMode: ResearchMode;
  sandboxRootBase?: string;
  auditDir: string;
  fxSettings?: FxSettingsConfig;
  promptsDir?: string;
  force?: boolean;
}

export interface PreparedSandbox {
  sandboxRoot: string;
  repoDir: string;
  homeDir: string;
  shimBinDir: string;
  fxSettingsPath: string | null;
  blockedLogPath: string;
  networkLogPath: string;
  transcriptPath: string;
  initialCommitSha: string;
  briefFileRel: string;
  shimmedCommands: string[];
}

function assertOutsideBenchRepo(candidatePath: string): void {
  const benchRoot = fs.realpathSync(findRepoRoot());
  const absCandidate = path.resolve(candidatePath);
  const rel = path.relative(benchRoot, absCandidate);
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    throw new Error(
      `Sandbox root ${absCandidate} must be outside the litrpg-bench repository (${benchRoot}) to prevent context leaks.`,
    );
  }
}

export function prepareIsolatedSandbox(
  options: PrepareSandboxOptions,
): PreparedSandbox {
  if (!RUN_ID_PATTERN.test(options.runId)) {
    throw new Error(`Invalid run_id: ${options.runId}`);
  }

  const baseRoot =
    options.sandboxRootBase ?? path.join(os.tmpdir(), "litrpg-bench-sandboxes");
  const sandboxRoot = path.resolve(baseRoot, options.runId);
  assertOutsideBenchRepo(sandboxRoot);

  if (fs.existsSync(sandboxRoot)) {
    if (!options.force) {
      throw new Error(
        `Sandbox directory already exists: ${sandboxRoot} (pass --force to replace)`,
      );
    }
    fs.rmSync(sandboxRoot, { recursive: true, force: true });
  }

  const repoDir = path.join(sandboxRoot, "repo");
  const homeDir = path.join(sandboxRoot, "home");
  const shimBinDir = path.join(sandboxRoot, "shim-bin");

  fs.mkdirSync(repoDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(shimBinDir, { recursive: true });
  fs.mkdirSync(options.auditDir, { recursive: true });

  const blockedLogPath = path.join(options.auditDir, "blocked-commands.jsonl");
  const networkLogPath = path.join(options.auditDir, "network.jsonl");
  const transcriptPath = path.join(options.auditDir, "fx-transcript.log");

  const { content: briefContent, briefFileRel } = renderBriefContent(
    options.runId,
    options.tier,
    options.researchMode,
    options.promptsDir,
  );

  // Seed ONLY BRIEF.md, manifest.template.json, and minimal .gitignore — NEVER parent metadata
  fs.writeFileSync(path.join(repoDir, "BRIEF.md"), briefContent, "utf8");
  fs.writeFileSync(
    path.join(repoDir, "manifest.template.json"),
    `${JSON.stringify(manifestTemplate(options.runId), null, 2)}\n`,
    "utf8",
  );
  fs.writeFileSync(path.join(repoDir, ".gitignore"), WORKSPACE_GITIGNORE, "utf8");

  const initialCommitSha = initFreshWorkspaceGitRepo(repoDir);
  const fxSettingsPath = options.fxSettings
    ? writeEphemeralFxHome(homeDir, options.fxSettings)
    : null;
  const shimmedCommands = writeAntiCloneShims(shimBinDir, blockedLogPath);

  if (!fs.existsSync(networkLogPath)) {
    fs.writeFileSync(networkLogPath, "", "utf8");
  }
  if (!fs.existsSync(transcriptPath)) {
    fs.writeFileSync(transcriptPath, "", "utf8");
  }

  return {
    sandboxRoot,
    repoDir,
    homeDir,
    shimBinDir,
    fxSettingsPath,
    blockedLogPath,
    networkLogPath,
    transcriptPath,
    initialCommitSha,
    briefFileRel,
    shimmedCommands,
  };
}

export interface ScrubbedEnvOptions {
  homeDir: string;
  shimBinDir: string;
  model: string;
  researchMode?: ResearchMode;
  proxyUrl?: string;
  noProxy?: string;
  blockedLogPath: string;
  apiKeyValue?: string;
  maxSteps?: number;
  fxBinaryPath?: string;
  inContainer?: boolean;
}

/**
 * Build a scrubbed environment stripping host tokens (`GITHUB_TOKEN`, `GH_TOKEN`, `AWS_*`,
 * `SSH_AUTH_SOCK`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, etc.) while keeping `fx`, `node`,
 * `python3`, `git` functional. Real API keys are injected on the host-side LLM reverse proxy,
 * so `apiKeyValue` is never passed into containers.
 */
export function buildScrubbedEnv(
  options: ScrubbedEnvOptions,
): Record<string, string> {
  const pathSegments: string[] = [options.shimBinDir];
  if (!options.inContainer) {
    if (options.fxBinaryPath) {
      const fxDir = path.dirname(options.fxBinaryPath);
      if (!pathSegments.includes(fxDir)) {
        pathSegments.push(fxDir);
      }
    }
    const nodeDir = path.dirname(process.execPath);
    if (!pathSegments.includes(nodeDir)) {
      pathSegments.push(nodeDir);
    }
    for (const seg of (process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin").split(
      path.delimiter,
    )) {
      if (seg && !pathSegments.includes(seg)) {
        pathSegments.push(seg);
      }
    }
  } else {
    pathSegments.push("/usr/local/bin", "/usr/bin", "/bin");
  }

  const env: Record<string, string> = {
    PATH: pathSegments.join(":"),
    HOME: options.homeDir,
    FX_HOME: options.inContainer ? "/fx-home/.fx" : path.join(options.homeDir, ".fx"),
    TERM: process.env.TERM ?? "xterm-256color",
    LANG: process.env.LANG ?? "C.UTF-8",
    LC_ALL: process.env.LC_ALL ?? "C.UTF-8",
    FX_PROVIDER: "bench",
    FX_MODEL: options.model,
    FX_DISABLE_KEYCHAIN: "1",
    FX_SKIP_ONBOARDING: "1",
    FX_NO_OPEN_BROWSER: "1",
    FX_AUTO_UPGRADE: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_ALLOW_PROTOCOL: gitAllowProtocolForMode(options.researchMode ?? "offline"),
    GIT_AUTHOR_NAME: "litrpg-bench-candidate",
    GIT_AUTHOR_EMAIL: "candidate@litrpg-bench.local",
    GIT_COMMITTER_NAME: "litrpg-bench-candidate",
    GIT_COMMITTER_EMAIL: "candidate@litrpg-bench.local",
    LITRPG_BENCH_BLOCKED_LOG: options.blockedLogPath,
  };

  if (options.proxyUrl) {
    env.HTTP_PROXY = options.proxyUrl;
    env.HTTPS_PROXY = options.proxyUrl;
    env.http_proxy = options.proxyUrl;
    env.https_proxy = options.proxyUrl;
    env.NO_PROXY = options.noProxy ?? "";
    env.no_proxy = options.noProxy ?? "";
  }

  if (options.apiKeyValue && !options.inContainer) {
    env.LITRPG_BENCH_API_KEY = options.apiKeyValue;
  }
  if (typeof options.maxSteps === "number" && options.maxSteps > 0) {
    env.FX_MAX_AGENT_STEPS = String(options.maxSteps);
  }

  return env;
}

export interface ResolveIsolationOptions {
  requested: IsolationMode;
  requireContainer: boolean;
  sandboxImage: string;
  autoBuild?: boolean;
  onBuildImage?: (runtime: "podman" | "docker", image: string) => void;
}

export interface ResolvedIsolation {
  backend: IsolationBackend;
  containerEnforced: boolean;
  containerImage: string | null;
  warnings: string[];
}

export function resolveIsolationBackend(
  options: ResolveIsolationOptions,
): ResolvedIsolation {
  const warnings: string[] = [];
  const mustUseContainer =
    options.requested === "container" || options.requireContainer;

  if (options.requested === "local" && !options.requireContainer) {
    warnings.push(
      "Running in local sandbox mode (env/git/proxy/shim guardrails active; OS mount + --network=none kernel isolation requires --isolation container).",
    );
    return {
      backend: "local",
      containerEnforced: false,
      containerImage: null,
      warnings,
    };
  }

  const runtime = detectContainerRuntime();
  if (!runtime) {
    if (mustUseContainer) {
      throw new Error(
        "Container isolation required (`--isolation container`), but neither `podman` nor `docker` is available on PATH. " +
          "Install podman/docker, or opt into non-containerized execution with `--isolation local`.",
      );
    }
    warnings.push(
      "Neither `podman` nor `docker` detected; falling back to local sandbox mode (no OS mount or --network=none isolation).",
    );
    return {
      backend: "local",
      containerEnforced: false,
      containerImage: null,
      warnings,
    };
  }

  if (!containerImageExists(runtime, options.sandboxImage)) {
    if (options.autoBuild && options.onBuildImage) {
      options.onBuildImage(runtime, options.sandboxImage);
    }
  }

  if (!containerImageExists(runtime, options.sandboxImage)) {
    if (mustUseContainer) {
      throw new Error(
        `Container image '${options.sandboxImage}' was not found in ${runtime}. ` +
          "Build it first via `node src/cli.ts sandbox-build` (or pass `--auto-build`, or explicitly opt into `--isolation local`).",
      );
    }
    warnings.push(
      `Container runtime '${runtime}' found, but sandbox image '${options.sandboxImage}' is not built yet; ` +
        "falling back to local sandbox mode. Run `node src/cli.ts sandbox-build` to enable kernel-enforced container isolation.",
    );
    return {
      backend: "local",
      containerEnforced: false,
      containerImage: null,
      warnings,
    };
  }

  return {
    backend: runtime,
    containerEnforced: true,
    containerImage: options.sandboxImage,
    warnings,
  };
}

export interface ContainerExecOptions {
  runtime: "podman" | "docker";
  image: string;
  repoDir: string;
  homeDir: string;
  shimBinDir: string;
  auditDir: string;
  proxySockDir: string;
  env: Record<string, string>;
  command: string[];
  runId?: string;
  mode?: "fx" | "interactive";
  containerName?: string;
  interactive?: boolean;
  memory?: string;
  cpus?: string;
  pidsLimit?: number;
  shmSize?: string;
  hostUid?: number;
  hostGid?: number;
}

/**
 * Recursively align bind-mount ownership to the container's non-root `bench` UID/GID
 * when the host process runs as root (`uid === 0`), preserving strict `0700`/`0600` modes.
 * Gracefully no-ops in single-UID user namespaces where `chown` returns EINVAL/EPERM.
 */
export function chownRecursiveForContainer(
  targetPath: string,
  uid = CONTAINER_BENCH_UID,
  gid = CONTAINER_BENCH_GID,
): boolean {
  if (typeof process.getuid !== "function" || process.getuid() !== 0) {
    return false;
  }
  if (!fs.existsSync(targetPath)) return false;
  let changed = true;
  const visit = (p: string): void => {
    const stat = fs.lstatSync(p);
    if (!stat.isSymbolicLink()) {
      try {
        fs.chownSync(p, uid, gid);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "EINVAL" || code === "EPERM") {
          changed = false;
          return;
        }
        throw err;
      }
      if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(p)) {
          visit(path.join(p, entry));
          if (!changed) return;
        }
      }
    }
  };
  visit(targetPath);
  return changed;
}

/**
 * Build hardened `podman run` / `docker run` arguments using `--network=none`
 * + bind-mounted host Unix sockets (`/run/litrpg-proxy/{llm,egress}.sock`).
 * Maps non-root host UID/GID cleanly (`--userns=keep-id` on podman + `--user uid:gid`,
 * or non-root `10001:10001` when host is uid 0) so `0700` `.fx/` & `0600` `settings.json`
 * never hit `EACCES`. Never mounts the host `fx` binary or passes real API keys.
 */
export function buildContainerExecArgs(options: ContainerExecOptions): string[] {
  const uid = options.hostUid ?? process.getuid?.();
  const gid = options.hostGid ?? process.getgid?.();

  const args: string[] = [
    "run",
    "--rm",
    "--label",
    `${SANDBOX_CONTAINER_LABEL_KEY}=${SANDBOX_CONTAINER_LABEL_VALUE}`,
  ];

  if (options.runId) {
    args.push("--label", `${SANDBOX_RUN_ID_LABEL_KEY}=${options.runId}`);
    args.push(
      "--name",
      options.containerName ?? buildSandboxContainerName(options.runId),
    );
  } else if (options.containerName) {
    args.push("--name", options.containerName);
  }

  if (options.mode) {
    args.push("--label", `${SANDBOX_MODE_LABEL_KEY}=${options.mode}`);
  }

  args.push(
    "--network=none",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    `--pids-limit=${options.pidsLimit ?? 512}`,
    `--shm-size=${options.shmSize ?? "256m"}`,
    `--memory=${options.memory ?? "4g"}`,
    `--cpus=${options.cpus ?? "2"}`,
  );

  if (typeof uid === "number" && typeof gid === "number" && uid > 0) {
    if (options.runtime === "podman") {
      args.push("--userns=keep-id");
    }
    args.push("--user", `${uid}:${gid}`);
  } else {
    args.push("--user", `${CONTAINER_BENCH_UID}:${CONTAINER_BENCH_GID}`);
  }

  args.push(
    "-w",
    "/workspace",
    "-v",
    `${options.repoDir}:/workspace:rw`,
    "-v",
    `${options.homeDir}:/fx-home:rw`,
    "-v",
    `${options.shimBinDir}:/opt/litrpg-shims:ro`,
    "-v",
    `${options.auditDir}:/audit:rw`,
    "-v",
    `${options.proxySockDir}:/run/litrpg-proxy:rw`,
  );

  if (options.interactive) {
    args.push("-it");
  }

  for (const [k, v] of Object.entries(options.env)) {
    args.push("-e", `${k}=${v}`);
  }

  args.push(options.image, ...options.command);
  return args;
}

export function readJsonlFile<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const items: T[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      items.push(JSON.parse(trimmed) as T);
    } catch {
      // Ignore malformed trailing lines
    }
  }
  return items;
}

function copyWorkspaceSnapshot(srcRepo: string, destWorkspace: string): void {
  fs.mkdirSync(destWorkspace, { recursive: true });
  const copyDir = (src: string, dst: string): void => {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const srcPath = path.join(src, entry.name);
      const dstPath = path.join(dst, entry.name);
      if (entry.isSymbolicLink()) {
        // Never follow symlinks pointing outside sandbox repo
        const resolved = fs.realpathSync(srcPath);
        const rel = path.relative(fs.realpathSync(srcRepo), resolved);
        if (rel.startsWith("..") || path.isAbsolute(rel)) {
          continue;
        }
        const stat = fs.statSync(resolved);
        if (stat.isDirectory()) {
          copyDir(resolved, dstPath);
        } else if (stat.isFile()) {
          fs.copyFileSync(resolved, dstPath);
        }
      } else if (entry.isDirectory()) {
        copyDir(srcPath, dstPath);
      } else if (entry.isFile()) {
        fs.copyFileSync(srcPath, dstPath);
      }
    }
  };
  copyDir(srcRepo, destWorkspace);
}

export interface AuditSandboxOptions {
  runId: string;
  createdAt: string;
  executionMode?: ExecutionMode;
  agentPreset?: string;
  isolationRequested: IsolationMode;
  backend: IsolationBackend;
  containerEnforced: boolean;
  containerImage: string | null;
  researchMode: ResearchMode;
  endpointBaseUrl: string;
  endpointProtocol: FxProviderProtocol | "interactive";
  sandboxRoot: string;
  sandboxRepo: string;
  initialCommitSha: string;
  shimmedCommands: string[];
  runDir: string;
  auditDir: string;
  networkLogPath: string;
  blockedLogPath: string;
  fxDoctor: FxDoctorSummary | null;
  dryRun: boolean;
  blockedRepoSlugs?: string[];
  warnings?: string[];
  harvestWorkspace?: boolean;
}

/**
 * Perform post-run git integrity audit (root commit ancestry + zero remotes + git bundle),
 * harvest clean workspace snapshot back into `<runDir>/workspace/`, and persist
 * `<runDir>/audit/isolation-report.json`.
 */
export function auditAndHarvestSandbox(
  options: AuditSandboxOptions,
): IsolationReport {
  const warnings = [...(options.warnings ?? [])];
  const integrityIssues: string[] = [];
  const gitEnv = isolatedGitEnv();
  const gitOpts = {
    cwd: options.sandboxRepo,
    env: gitEnv,
    encoding: "utf8" as const,
    stdio: "pipe" as const,
  };

  const safeRepoDir = fs.existsSync(options.sandboxRepo)
    ? fs.realpathSync(options.sandboxRepo)
    : path.resolve(options.sandboxRepo);
  const runGit = (args: string[]): string =>
    execFileSync("git", ["-c", `safe.directory=${safeRepoDir}`, ...args], gitOpts);

  let finalCommitSha: string | null = null;
  let commitCount = 0;
  let rootCommitIntact = false;
  let remotesFound: string[] = [];
  let gitBundlePath: string | null = null;

  try {
    finalCommitSha = runGit(["rev-parse", "HEAD"]).trim();
    commitCount = Number(runGit(["rev-list", "--count", "HEAD"]).trim());

    const roots = runGit(["rev-list", "--max-parents=0", "HEAD"])
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    rootCommitIntact =
      roots.length === 1 && roots[0] === options.initialCommitSha;
    if (!rootCommitIntact) {
      integrityIssues.push(
        `Root commit mismatch: expected [${options.initialCommitSha}], got [${roots.join(", ")}]`,
      );
    }

    const remoteOut = runGit(["remote"]).trim();
    remotesFound = remoteOut ? remoteOut.split(/\r?\n/).filter(Boolean) : [];
    if (remotesFound.length > 0) {
      integrityIssues.push(
        `Unexpected git remote(s) configured in sandbox: ${remotesFound.join(", ")}`,
      );
    }

    const logOut = runGit(["log", "--stat", "--oneline"]);
    fs.writeFileSync(
      path.join(options.auditDir, "git-commits.log"),
      logOut,
      "utf8",
    );

    const bundleDest = path.join(options.auditDir, "workspace.bundle");
    runGit(["bundle", "create", bundleDest, "--all"]);
    gitBundlePath = "audit/workspace.bundle";
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    integrityIssues.push(`Git integrity audit failed: ${msg}`);
  }

  const egressEvents = readJsonlFile<EgressAuditEvent>(options.networkLogPath);
  const allowedHosts = new Set<string>();
  const blockedHosts = new Set<string>();
  let allowedCount = 0;
  let blockedCount = 0;
  const hostBlockedRepos = options.blockedRepoSlugs ?? [];
  for (const ev of egressEvents) {
    if (ev.decision === "allow") {
      allowedCount += 1;
      allowedHosts.add(ev.host);
      if (
        ev.target &&
        hostBlockedRepos.length > 0 &&
        matchesBlockedRepoSlug(ev.target, hostBlockedRepos)
      ) {
        integrityIssues.push(
          "Network audit detected an allowed request targeting a restricted benchmark repository.",
        );
      }
    } else {
      blockedCount += 1;
      blockedHosts.add(ev.host);
    }
  }

  // Host-only check: verify workspace .gitmodules does not reference any blocked benchmark repo
  if (hostBlockedRepos.length > 0) {
    const gitmodulesPath = path.join(options.sandboxRepo, ".gitmodules");
    if (fs.existsSync(gitmodulesPath) && fs.statSync(gitmodulesPath).isFile()) {
      const gmContent = fs.readFileSync(gitmodulesPath, "utf8");
      if (matchesBlockedRepoSlug(gmContent, hostBlockedRepos)) {
        integrityIssues.push(
          "Workspace .gitmodules references a restricted benchmark repository.",
        );
      }
    }
  }

  const blockedCommands = readJsonlFile<BlockedCommandEvent>(
    options.blockedLogPath,
  );
  if (blockedCount > 0) {
    warnings.push(
      `Egress proxy blocked ${blockedCount} network request(s) to: ${Array.from(blockedHosts).sort().join(", ")}`,
    );
  }
  if (blockedCommands.length > 0) {
    warnings.push(
      `Anti-clone shims blocked ${blockedCommands.length} command attempt(s): ${Array.from(new Set(blockedCommands.map((c) => c.command))).join(", ")}`,
    );
  }
  if (options.fxDoctor && options.fxDoctor.fail_count > 0) {
    integrityIssues.push(
      `fx doctor reported ${options.fxDoctor.fail_count} failure(s)`,
    );
  }

  if (options.harvestWorkspace !== false) {
    const destWorkspace = path.join(options.runDir, "workspace");
    if (fs.existsSync(destWorkspace)) {
      fs.rmSync(destWorkspace, { recursive: true, force: true });
    }
    copyWorkspaceSnapshot(options.sandboxRepo, destWorkspace);
  }

  const zeroRemotes = remotesFound.length === 0;
  const integrityPassed =
    rootCommitIntact &&
    zeroRemotes &&
    integrityIssues.length === 0;

  const report: IsolationReport = {
    schema_version: SCHEMA_VERSION,
    run_id: options.runId,
    created_at: options.createdAt,
    completed_at: utcNowIso(),
    execution_mode: options.executionMode,
    agent_preset: options.agentPreset,
    isolation_requested: options.isolationRequested,
    backend: options.backend,
    container_enforced: options.containerEnforced,
    container_image: options.containerImage,
    research_mode: options.researchMode,
    endpoint_base_url: options.endpointBaseUrl,
    endpoint_protocol: options.endpointProtocol,
    sandbox_root: options.sandboxRoot,
    sandbox_repo: options.sandboxRepo,
    initial_commit_sha: options.initialCommitSha,
    final_commit_sha: finalCommitSha,
    commit_count: commitCount,
    root_commit_intact: rootCommitIntact,
    remotes_found: remotesFound,
    zero_remotes: zeroRemotes,
    git_allow_protocol: gitAllowProtocolForMode(options.researchMode),
    shimmed_commands: [...options.shimmedCommands],
    egress_allowed_count: allowedCount,
    egress_blocked_count: blockedCount,
    egress_allowed_hosts: Array.from(allowedHosts).sort(),
    egress_blocked_hosts: Array.from(blockedHosts).sort(),
    blocked_commands_count: blockedCommands.length,
    blocked_commands: blockedCommands,
    fx_doctor: options.fxDoctor,
    dry_run: options.dryRun,
    integrity_passed: integrityPassed,
    integrity_issues: integrityIssues,
    warnings,
    git_bundle_path: gitBundlePath,
  };

  fs.mkdirSync(options.auditDir, { recursive: true });
  fs.writeFileSync(
    path.join(options.auditDir, "isolation-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );

  return report;
}
