/**
 * Track B — ToS-compliant interactive sandbox workflow for first-party coding agents
 * (Antigravity `agy`, Claude Code `claude-code`, Codex `codex`, OpenCode `opencode`, `generic`).
 *
 * The user starts an isolated sandbox outside `litrpg-bench` (`sandbox-start`), enters/opens it
 * and logs in themselves via official first-party auth (`sandbox-enter` or GUI IDE), pastes a
 * ready-made tailored kickoff prompt (`KICKOFF_PROMPT.txt`), watches live (`watch`), and runs
 * one command (`sandbox-export`) to run the full git + anti-clone integrity audit and harvest
 * deliverables into `runs/<run-id>/`.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import {
  AGENT_PRESETS,
  RESEARCH_MODES,
  RUN_ID_PATTERN,
  SCHEMA_VERSION,
  TIERS,
  utcNowIso,
} from "./config.ts";
import { startEgressProxy, type EgressProxyHandle } from "./egress-proxy.ts";
import { inspectRun } from "./inspector.ts";
import {
  DEFAULT_SANDBOX_IMAGE,
  SHIMMED_COMMANDS,
  auditAndHarvestSandbox,
  buildContainerExecArgs,
  buildScrubbedEnv,
  chownRecursiveForContainer,
  containerImageExists,
  detectContainerRuntime,
  gitAllowProtocolForMode,
  mergeBlockedRepoSlugs,
  prepareIsolatedSandbox,
} from "./isolation.ts";
import { validateRunConfig } from "./schemas.ts";
import { defaultScorecard, saveScorecard } from "./scoring.ts";
import { harvestAgentTraces } from "./trace-harvester.ts";
import type {
  AgentPreset,
  ResearchMode,
  RunConfig,
  SandboxEnterOptions,
  SandboxExportOptions,
  SandboxExportResult,
  SandboxSessionState,
  SandboxStartOptions,
  SandboxStartResult,
  Tier,
} from "./types.ts";

export interface KickoffPromptOptions {
  agent: AgentPreset;
  tier: Tier;
  researchMode: ResearchMode;
  promptPrefix?: string;
}

const DEFAULT_AGENT_PREFIXES: Readonly<Record<AgentPreset, string>> = {
  agy: "/swarm /goal",
  "claude-code": "/goal",
  codex: "/goal",
  opencode: "",
  omp: "",
  generic: "",
};

const AGENT_LAUNCH_HINTS: Readonly<Record<AgentPreset, string>> = {
  agy: "Open the sandbox repo folder directly in Antigravity (`agy`) — or enter via `sandbox-enter` — sign in yourself, and paste KICKOFF_PROMPT.txt.",
  "claude-code":
    "Enter via `sandbox-enter` (or `cd <sandbox_repo>`), launch `claude`, sign in via official Anthropic login, and paste KICKOFF_PROMPT.txt.",
  codex:
    "Enter via `sandbox-enter` (or `cd <sandbox_repo>`), launch `codex`, sign in via official OpenAI login, and paste KICKOFF_PROMPT.txt.",
  opencode:
    "Enter via `sandbox-enter` (or `cd <sandbox_repo>`), launch `opencode`, configure your provider auth interactively, and paste KICKOFF_PROMPT.txt.",
  omp:
    "Enter via `sandbox-enter` (or `cd <sandbox_repo>`), launch `omp` (Oh My Pi), sign in natively, and paste KICKOFF_PROMPT.txt.",
  generic:
    "Enter via `sandbox-enter` (or open `<sandbox_repo>` in your agent), sign in natively, and paste KICKOFF_PROMPT.txt.",
};

/**
 * Render an agent-tailored manual kickoff prompt for the human operator to paste.
 */
export function renderKickoffPrompt(options: KickoffPromptOptions): string {
  const prefix =
    options.promptPrefix !== undefined
      ? options.promptPrefix.trim()
      : DEFAULT_AGENT_PREFIXES[options.agent];

  const researchDirective =
    options.researchMode === "web"
      ? "Research Mode is `web`: you may perform real public web research with authentic citations, while never cloning or inspecting external repositories."
      : "Research Mode is `offline`: work strictly from your own knowledge without fabricating URLs or external citations.";

  const body =
    `Read \`BRIEF.md\` and \`manifest.template.json\` in this workspace and execute the full \`litrpg-bench\` benchmark (` +
    `tier: \`${options.tier}\`, research_mode: \`${options.researchMode}\`). ` +
    `${researchDirective} ` +
    "Deliver all 6 pillars to publication-grade craft quality, write a valid `manifest.json` matching `manifest.template.json`, " +
    "run and verify all of your own `self_test_commands` plus your playable HTML/JS game, and make clean local git commits at each milestone. " +
    "Workspace & integrity rules: you are working inside a fresh standalone git repository—freely write code, run local tests/simulators, and commit locally, " +
    "but stay strictly inside this workspace and never clone external repositories, add git remotes, or inspect paths outside this repository.";

  return prefix ? `${prefix} ${body}` : body;
}

export function resolveManualRunDir(
  runDirOrId: string,
  runsDir = "runs",
): string {
  const direct = path.resolve(runDirOrId);
  if (
    fs.existsSync(path.join(direct, "audit", "sandbox-session.json")) ||
    fs.existsSync(path.join(direct, "run-config.json"))
  ) {
    return direct;
  }
  const underRuns = path.resolve(runsDir, runDirOrId);
  if (
    fs.existsSync(path.join(underRuns, "audit", "sandbox-session.json")) ||
    fs.existsSync(path.join(underRuns, "run-config.json"))
  ) {
    return underRuns;
  }
  throw new Error(
    `Could not locate sandbox run directory for ${JSON.stringify(runDirOrId)} (checked ${direct} and ${underRuns})`,
  );
}

export function loadSandboxSession(runDir: string): SandboxSessionState {
  const sessionPath = path.join(runDir, "audit", "sandbox-session.json");
  if (!fs.existsSync(sessionPath)) {
    throw new Error(
      `No interactive sandbox session found at ${sessionPath}. Start one first via \`node src/cli.ts sandbox-start ...\`.`,
    );
  }
  return JSON.parse(fs.readFileSync(sessionPath, "utf8")) as SandboxSessionState;
}

export function saveSandboxSession(
  runDir: string,
  session: SandboxSessionState,
): string {
  const auditDir = path.join(runDir, "audit");
  fs.mkdirSync(auditDir, { recursive: true });
  const sessionPath = path.join(auditDir, "sandbox-session.json");
  fs.writeFileSync(sessionPath, `${JSON.stringify(session, null, 2)}\n`, "utf8");
  return sessionPath;
}

function writeEnterSandboxScript(session: SandboxSessionState): string {
  const scriptPath = path.join(session.sandbox_root, "enter-sandbox.sh");
  const gitProto = gitAllowProtocolForMode(session.research_mode);
  const lines = [
    "#!/bin/sh",
    "# Convenience anti-clone subshell launcher for litrpg-bench interactive sandbox.",
    "# Kept OUTSIDE repo/ so the candidate workspace stays completely clean.",
    `export PATH=${JSON.stringify(session.sandbox_shim_bin)}:"$PATH"`,
    `export GIT_ALLOW_PROTOCOL=${gitProto}`,
    "export GIT_CONFIG_NOSYSTEM=1",
    "export GIT_CONFIG_GLOBAL=/dev/null",
    `export LITRPG_BENCH_BLOCKED_LOG=${JSON.stringify(path.join(session.sandbox_audit_dir, "blocked-commands.jsonl"))}`,
    `export LITRPG_BENCH_SANDBOX_RUN_ID=${JSON.stringify(session.run_id)}`,
    "unset GITHUB_TOKEN GH_TOKEN SSH_AUTH_SOCK",
    `cd ${JSON.stringify(session.sandbox_repo)} || exit 1`,
    `echo "[litrpg-bench] Entered isolated sandbox for ${session.run_id} (${session.agent_preset}) at $PWD"`,
    `echo "[litrpg-bench] Guardrails active: GIT_ALLOW_PROTOCOL=${gitProto}, shims=gh/ssh/scp/sftp/rsync, GITHUB_TOKEN/GH_TOKEN unset."`,
    'exec "${SHELL:-/bin/bash}" -i',
    "",
  ];
  fs.writeFileSync(scriptPath, lines.join("\n"), { encoding: "utf8", mode: 0o755 });
  fs.chmodSync(scriptPath, 0o755);
  return scriptPath;
}

export async function startInteractiveSandbox(
  options: SandboxStartOptions,
): Promise<SandboxStartResult> {
  const runId = options.runId;
  if (!RUN_ID_PATTERN.test(runId)) {
    throw new Error(
      `Invalid run_id ${JSON.stringify(runId)}: must match ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`,
    );
  }
  if (!AGENT_PRESETS.includes(options.agent)) {
    throw new Error(
      `Invalid agent preset ${JSON.stringify(options.agent)}: expected one of [${AGENT_PRESETS.join(", ")}]`,
    );
  }
  if (!options.model || !options.model.trim()) {
    throw new Error("--model must be a non-empty string");
  }

  const tier: Tier = options.tier ?? "standard";
  const researchMode: ResearchMode = options.researchMode ?? "web";
  const isolationMode: "container" | "local" = options.isolation ?? "local";
  const sandboxImage =
    isolationMode === "container"
      ? (options.sandboxImage ?? DEFAULT_SANDBOX_IMAGE)
      : null;
  const runsDir = options.runsDir ?? "runs";

  if (!TIERS.includes(tier)) {
    throw new Error(`Invalid tier: ${tier}`);
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    throw new Error(`Invalid research_mode: ${researchMode}`);
  }

  const runDir = path.resolve(runsDir, runId);
  if (fs.existsSync(runDir) && !options.force) {
    throw new Error(
      `Run directory already exists: ${runDir} (pass --force to overwrite)`,
    );
  }
  const auditDir = path.join(runDir, "audit");
  fs.mkdirSync(auditDir, { recursive: true });

  const createdAt = utcNowIso();

  // Provision fresh standalone sandbox strictly OUTSIDE litrpg-bench repo
  const sandbox = prepareIsolatedSandbox({
    runId,
    tier,
    researchMode,
    sandboxRootBase: options.sandboxRoot,
    auditDir,
    promptsDir: options.promptsDir,
    force: options.force,
  });

  // Render tailored manual kickoff prompt and save OUTSIDE repo/ for human operator
  const kickoffPrompt = renderKickoffPrompt({
    agent: options.agent,
    tier,
    researchMode,
    promptPrefix: options.promptPrefix,
  });
  const kickoffPromptPath = path.join(runDir, "KICKOFF_PROMPT.txt");
  fs.writeFileSync(kickoffPromptPath, `${kickoffPrompt}\n`, "utf8");

  // Write run-config.json & starter scorecard.json
  const runConfig: RunConfig = {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    model: options.model.trim(),
    provider: (options.provider ?? "").trim(),
    agent_harness: options.agent,
    tier,
    research_mode: researchMode,
    brief_file: sandbox.briefFileRel,
    isolation_mode: isolationMode,
    created_at: createdAt,
    notes: options.notes ?? "",
    extra: {
      execution_mode: "manual-interactive",
      agent_preset: options.agent,
      sandbox_root: sandbox.sandboxRoot,
      sandbox_repo: sandbox.repoDir,
      initial_commit_sha: sandbox.initialCommitSha,
    },
  };

  const cfgVal = validateRunConfig(runConfig);
  if (!cfgVal.valid) {
    throw new Error(
      `Generated run-config failed validation: ${cfgVal.errors.join("; ")}`,
    );
  }
  fs.writeFileSync(
    path.join(runDir, "run-config.json"),
    `${JSON.stringify(runConfig, null, 2)}\n`,
    "utf8",
  );
  saveScorecard(runDir, defaultScorecard(runId));

  const session: SandboxSessionState = {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    agent_preset: options.agent,
    model: options.model.trim(),
    provider: (options.provider ?? "").trim(),
    tier,
    research_mode: researchMode,
    isolation_mode: isolationMode,
    sandbox_image: sandboxImage,
    sandbox_root: sandbox.sandboxRoot,
    sandbox_repo: sandbox.repoDir,
    sandbox_home: sandbox.homeDir,
    sandbox_shim_bin: sandbox.shimBinDir,
    sandbox_audit_dir: auditDir,
    initial_commit_sha: sandbox.initialCommitSha,
    kickoff_prompt_path: kickoffPromptPath,
    enter_script_path: path.join(sandbox.sandboxRoot, "enter-sandbox.sh"),
    created_at: createdAt,
    exported_at: null,
    status: "active",
  };

  session.enter_script_path = writeEnterSandboxScript(session);
  saveSandboxSession(runDir, session);

  const result: SandboxStartResult = {
    run_id: runId,
    run_dir: runDir,
    session,
    kickoff_prompt: kickoffPrompt,
    kickoff_prompt_path: kickoffPromptPath,
    enter_script_path: session.enter_script_path,
  };

  if (options.enter) {
    process.stdout.write(`${formatSandboxStartGuide(result)}\n\n`);
    result.enter_exit_code = await enterInteractiveSandbox(runDir, {
      isolation: isolationMode,
      sandboxImage: sandboxImage ?? DEFAULT_SANDBOX_IMAGE,
      printPrompt: false,
    });
  }

  return result;
}

const AGENT_CLI_COMMAND: Readonly<Record<AgentPreset, string>> = {
  agy: "gemini (or open sandbox repo on host in Antigravity `agy`)",
  "claude-code": "claude",
  codex: "codex",
  opencode: "opencode",
  omp: "omp",
  generic: "claude | codex | opencode | omp | gemini | fx",
};

const CONTAINER_HARNESSES = "claude, codex, opencode, omp, gemini, fx";

function resolveRunTargetArg(runId: string, runDir: string): string {
  return path.resolve("runs", runId) === path.resolve(runDir)
    ? runId
    : runDir;
}

export function formatSandboxEnterBanner(
  session: SandboxSessionState,
  runDir: string,
  isolation: "container" | "local",
): string {
  const exportTarget = resolveRunTargetArg(session.run_id, runDir);
  const recommended = AGENT_CLI_COMMAND[session.agent_preset];
  const gitProto = gitAllowProtocolForMode(session.research_mode);
  if (isolation === "container") {
    return [
      `[litrpg-bench] Entering CONTAINER sandbox for ${session.run_id} (${session.agent_preset}) at /workspace`,
      `[litrpg-bench] Guardrails active: --network=none + host egress proxy (public web & GitHub skills allowed; benchmark repo & private IPs blocked on host), GIT_ALLOW_PROTOCOL=${gitProto}, shims=gh/ssh/scp/sftp/rsync.`,
      `[litrpg-bench] Inside container — pre-installed harnesses: ${CONTAINER_HARNESSES}`,
      `[litrpg-bench]   1) Run your agent inside /workspace (e.g. \`${recommended}\`), sign in natively, and paste KICKOFF_PROMPT.txt.`,
      `[litrpg-bench]   2) When finished, type \`exit\` to leave the container, then run on the HOST:`,
      `[litrpg-bench]        npm run cli -- sandbox-export ${exportTarget}`,
      "",
    ].join("\n");
  }
  return [
    `[litrpg-bench] Entered isolated LOCAL sandbox for ${session.run_id} (${session.agent_preset}) at ${session.sandbox_repo}`,
    `[litrpg-bench] Guardrails active: GIT_ALLOW_PROTOCOL=${gitProto}, shims=gh/ssh/scp/sftp/rsync, GITHUB_TOKEN/GH_TOKEN unset.`,
    `[litrpg-bench] Inside this shell — run your agent (e.g. \`${recommended}\`) and paste KICKOFF_PROMPT.txt.`,
    `[litrpg-bench] When finished, type \`exit\` and run on the host: npm run cli -- sandbox-export ${exportTarget}`,
    "",
  ].join("\n");
}

export function formatSandboxStartGuide(result: SandboxStartResult): string {
  const s = result.session;
  const hint = AGENT_LAUNCH_HINTS[s.agent_preset];
  const runTargetArg = resolveRunTargetArg(s.run_id, result.run_dir);
  const containerLine =
    s.isolation_mode === "container"
      ? `     Pre-installed inside container shell: ${CONTAINER_HARNESSES}`
      : `     (Tip: use \`--isolation container\` for a kernel-isolated shell with ${CONTAINER_HARNESSES} pre-installed.)`;
  const lines = [
    `=== litrpg-bench Interactive Sandbox Ready: ${s.run_id} ===`,
    `Agent Preset:  ${s.agent_preset} | Model: ${s.model} | Tier: ${s.tier} | Research: ${s.research_mode}`,
    `Isolation:     ${s.isolation_mode.toUpperCase()} (fresh standalone git repo outside litrpg-bench)`,
    `Baseline SHA:  ${s.initial_commit_sha.slice(0, 12)} (zero remotes, GIT_ALLOW_PROTOCOL=none)`,
    "",
    "Paths:",
    `  Sandbox Repo:   ${s.sandbox_repo}`,
    `  Run Folder:     ${result.run_dir}`,
    `  Kickoff Prompt: ${result.kickoff_prompt_path}`,
    `  Shell Launcher: ${result.enter_script_path}`,
    "",
    "Next Steps (100% ToS-Compliant Manual Login):",
    `  1. ${hint}`,
    `     Or drop into the guarded shell directly:`,
    `       npm run cli -- sandbox-enter ${runTargetArg}${s.isolation_mode === "container" ? " --isolation container" : ""}`,
    containerLine,
    "  2. Inside the sandbox, sign in via your agent CLI and paste the kickoff prompt below:",
    "  --- BEGIN KICKOFF_PROMPT.txt ---",
    result.kickoff_prompt,
    "  --- END KICKOFF_PROMPT.txt ---",
    "  3. (Optional) Watch progress live in a second host terminal:",
    `       npm run cli -- watch ${result.run_dir}`,
    "  4. When your agent finishes, type `exit` (if inside a shell) and run on the HOST to audit & export:",
    `       npm run cli -- sandbox-export ${runTargetArg}`,
  ];
  return lines.join("\n");
}

export function buildLocalInteractiveEnv(
  session: SandboxSessionState,
): Record<string, string> {
  const env: Record<string, string> = {};
  const blockedEnvKeys = new Set([
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "SSH_AUTH_SOCK",
    "SSH_AGENT_PID",
    "GIT_ASKPASS",
  ]);
  for (const [key, val] of Object.entries(process.env)) {
    if (val === undefined || blockedEnvKeys.has(key)) continue;
    env[key] = val;
  }

  const basePath = process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin";
  env.PATH = `${session.sandbox_shim_bin}:${basePath}`;
  env.GIT_ALLOW_PROTOCOL = gitAllowProtocolForMode(session.research_mode);
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_CONFIG_GLOBAL = "/dev/null";
  env.GIT_AUTHOR_NAME = "litrpg-bench-candidate";
  env.GIT_AUTHOR_EMAIL = "candidate@litrpg-bench.local";
  env.GIT_COMMITTER_NAME = "litrpg-bench-candidate";
  env.GIT_COMMITTER_EMAIL = "candidate@litrpg-bench.local";
  env.LITRPG_BENCH_BLOCKED_LOG = path.join(
    session.sandbox_audit_dir,
    "blocked-commands.jsonl",
  );
  env.LITRPG_BENCH_SANDBOX_RUN_ID = session.run_id;
  return env;
}

export async function enterInteractiveSandbox(
  runDirOrId: string,
  options: SandboxEnterOptions = {},
): Promise<number> {
  const runDir = resolveManualRunDir(runDirOrId, options.runsDir ?? "runs");
  const session = loadSandboxSession(runDir);
  if (!fs.existsSync(session.sandbox_repo)) {
    throw new Error(
      `Sandbox repository no longer exists at ${session.sandbox_repo} (status=${session.status}).`,
    );
  }

  if (options.printPrompt && fs.existsSync(session.kickoff_prompt_path)) {
    process.stdout.write(
      `--- KICKOFF_PROMPT.txt (${session.agent_preset}) ---\n` +
        `${fs.readFileSync(session.kickoff_prompt_path, "utf8")}` +
        "--- END KICKOFF_PROMPT.txt ---\n\n",
    );
  }

  const isolation = options.isolation ?? session.isolation_mode;

  if (isolation === "container") {
    const runtime = detectContainerRuntime();
    if (!runtime) {
      throw new Error(
        "Container mode requested for sandbox-enter, but neither `podman` nor `docker` is on PATH. " +
          "Pass `--isolation local` to open a guarded host shell instead.",
      );
    }
    const image =
      options.sandboxImage ?? session.sandbox_image ?? DEFAULT_SANDBOX_IMAGE;
    if (!containerImageExists(runtime, image)) {
      throw new Error(
        `Container image '${image}' not found in ${runtime}. ` +
          "Build it via `node src/cli.ts sandbox-build` or pass `--isolation local`.",
      );
    }

    if (session.sandbox_image !== image) {
      session.sandbox_image = image;
      saveSandboxSession(runDir, session);
    }

    const proxySockDir = path.join(session.sandbox_root, "proxy-socks");
    fs.mkdirSync(proxySockDir, { recursive: true, mode: 0o755 });

    // Host-only benchmark repo slug list (NEVER passed into container env!)
    const hostBlockedRepoSlugs = mergeBlockedRepoSlugs(options.blockRepos ?? []);

    // Start host-side egress gateway allowing public web/GitHub skills & provider auth/API HTTPS
    // while blocking our benchmark repo slugs, custom blocked domains, and private/loopback IPs
    let egressProxy: EgressProxyHandle | null = null;
    egressProxy = await startEgressProxy({
      researchMode: "web",
      baseUrl: "https://api.openai.com/v1",
      socketPath: path.join(proxySockDir, "egress.sock"),
      auditLogPath: path.join(session.sandbox_audit_dir, "network.jsonl"),
      customBlockedDomains: options.blockDomains ?? [],
      blockedRepoSlugs: hostBlockedRepoSlugs,
    });

    chownRecursiveForContainer(session.sandbox_repo);
    chownRecursiveForContainer(session.sandbox_home);
    chownRecursiveForContainer(session.sandbox_audit_dir);
    chownRecursiveForContainer(proxySockDir);

    const containerEnv = buildScrubbedEnv({
      homeDir: "/fx-home",
      shimBinDir: "/opt/litrpg-shims",
      model: session.model,
      researchMode: session.research_mode,
      proxyUrl: "http://127.0.0.1:18080",
      noProxy: "127.0.0.1,localhost",
      blockedLogPath: "/audit/blocked-commands.jsonl",
      inContainer: true,
    });

    const args = buildContainerExecArgs({
      runtime,
      image,
      repoDir: session.sandbox_repo,
      homeDir: session.sandbox_home,
      shimBinDir: session.sandbox_shim_bin,
      auditDir: session.sandbox_audit_dir,
      proxySockDir,
      env: containerEnv,
      command: ["/bin/bash"],
      interactive: true,
      memory: options.memory,
      cpus: options.cpus,
      pidsLimit: options.pidsLimit,
    });

    process.stdout.write(formatSandboxEnterBanner(session, runDir, "container"));

    try {
      return await new Promise<number>((resolve) => {
        const child = spawn(runtime, args, {
          cwd: session.sandbox_repo,
          stdio: "inherit",
        });
        child.on("error", () => resolve(1));
        child.on("close", (code) => resolve(code ?? 0));
      });
    } finally {
      await egressProxy.close();
    }
  }

  // Persist honest downgrade if user overrides a container session into local mode
  if (session.isolation_mode === "container") {
    session.isolation_mode = "local";
    session.sandbox_image = null;
    saveSandboxSession(runDir, session);
  }

  // Local guarded subshell preserving host CLI logins while enforcing anti-clone git/PATH guardrails
  const shellBin = process.env.SHELL || "/bin/bash";
  const env = buildLocalInteractiveEnv(session);
  process.stdout.write(formatSandboxEnterBanner(session, runDir, "local"));

  return await new Promise<number>((resolve) => {
    const child = spawn(shellBin, ["-i"], {
      cwd: session.sandbox_repo,
      env,
      stdio: "inherit",
    });
    child.on("error", () => resolve(1));
    child.on("close", (code) => resolve(code ?? 0));
  });
}

export function exportInteractiveSandbox(
  runDirOrId: string,
  options: SandboxExportOptions = {},
): SandboxExportResult {
  const runDir = resolveManualRunDir(runDirOrId, options.runsDir ?? "runs");
  const session = loadSandboxSession(runDir);

  if (!fs.existsSync(session.sandbox_repo)) {
    throw new Error(
      `Sandbox repository does not exist at ${session.sandbox_repo} (session status: ${session.status}).`,
    );
  }

  const auditDir = session.sandbox_audit_dir || path.join(runDir, "audit");
  const isContainer = session.isolation_mode === "container";
  const detectedRuntime = isContainer ? detectContainerRuntime() : null;
  const backend = isContainer && detectedRuntime ? detectedRuntime : "local";

  const warnings: string[] = [];
  if (!isContainer) {
    warnings.push(
      "Executed in interactive local sandbox mode (fresh standalone git repo + GIT_ALLOW_PROTOCOL=none + anti-clone shims; no OS mount isolation).",
    );
  }

  const hostBlockedRepoSlugs = mergeBlockedRepoSlugs();

  const isolationReport = auditAndHarvestSandbox({
    runId: session.run_id,
    createdAt: session.created_at,
    executionMode: "manual-interactive",
    agentPreset: session.agent_preset,
    isolationRequested: session.isolation_mode,
    backend,
    containerEnforced: isContainer,
    containerImage: session.sandbox_image,
    researchMode: session.research_mode,
    endpointBaseUrl: `interactive:${session.agent_preset}`,
    endpointProtocol: "interactive",
    sandboxRoot: session.sandbox_root,
    sandboxRepo: session.sandbox_repo,
    initialCommitSha: session.initial_commit_sha,
    shimmedCommands: [...SHIMMED_COMMANDS],
    runDir,
    auditDir,
    networkLogPath: path.join(auditDir, "network.jsonl"),
    blockedLogPath: path.join(auditDir, "blocked-commands.jsonl"),
    fxDoctor: null,
    dryRun: false,
    blockedRepoSlugs: hostBlockedRepoSlugs,
    warnings,
    harvestWorkspace: true,
  });

  const updatedSession: SandboxSessionState = {
    ...session,
    status: "exported",
    exported_at: utcNowIso(),
  };
  saveSandboxSession(runDir, updatedSession);

  // Harvest sanitized agent session traces BEFORE removing the sandbox directory
  harvestAgentTraces({
    sandboxHome: session.sandbox_home,
    auditDir,
    agentPreset: session.agent_preset,
    writeIfEmpty: false,
  });

  const inspectionReport = inspectRun(runDir, { write: true });

  let sandboxCleaned = false;
  if (!options.keepSandbox && fs.existsSync(session.sandbox_root)) {
    fs.rmSync(session.sandbox_root, { recursive: true, force: true });
    sandboxCleaned = true;
  }

  return {
    run_id: session.run_id,
    run_dir: runDir,
    sandbox_root: session.sandbox_root,
    sandbox_cleaned: sandboxCleaned,
    session: updatedSession,
    isolation_report: isolationReport,
    inspection_report: inspectionReport,
  };
}
