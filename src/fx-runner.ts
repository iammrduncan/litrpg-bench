/**
 * Isolated fx.sh harness runner (`run`) and sandbox image builder (`sandbox-build`).
 *
 * - Default `--isolation container`: runs inside `litrpg-bench-fx-sandbox:latest` with
 *   `--network=none`, native in-container `fx.sh`, and host-side Unix socket bridges
 *   (`llm.sock` injecting `Authorization: Bearer <key>` on the host; optional `egress.sock`
 *   in `web` mode). Zero API keys enter the container!
 * - Explicit `--isolation local`: uses host `fx` with ephemeral `$HOME`/`$FX_HOME`, fresh
 *   standalone git repo, `GIT_ALLOW_PROTOCOL=none`, anti-clone `PATH` shims, host-side LLM
 *   reverse proxy (keeping API keys out of candidate env), and local egress proxy.
 */

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  RESEARCH_MODES,
  RUN_ID_PATTERN,
  SCHEMA_VERSION,
  TIERS,
  findRepoRoot,
  utcNowIso,
} from "./config.ts";
import {
  isPrivateOrLoopbackHost,
  parseEndpointHostPort,
  startEgressProxy,
  startLlmReverseProxy,
  type EgressProxyHandle,
  type LlmReverseProxyHandle,
} from "./egress-proxy.ts";
import { inspectRun } from "./inspector.ts";
import {
  DEFAULT_SANDBOX_IMAGE,
  auditAndHarvestSandbox,
  buildContainerExecArgs,
  buildScrubbedEnv,
  chownRecursiveForContainer,
  detectContainerRuntime,
  mergeBlockedRepoSlugs,
  prepareIsolatedSandbox,
  resolveIsolationBackend,
  writeEphemeralFxHome,
} from "./isolation.ts";
import { validateRunConfig } from "./schemas.ts";
import { defaultScorecard, saveScorecard } from "./scoring.ts";
import { harvestAgentTraces } from "./trace-harvester.ts";
import type {
  FxAuthType,
  FxDoctorSummary,
  FxPermissionMode,
  FxProviderProtocol,
  FxRunOptions,
  FxRunResult,
  IsolationMode,
  LiveTuiOptions,
  ResearchMode,
  RunConfig,
  RunUiMode,
  Tier,
  TuiController,
} from "./types.ts";

interface TuiModule {
  createLiveTui: (options: LiveTuiOptions) => TuiController;
}

const DEFAULT_FX_PROMPT =
  "Read BRIEF.md and manifest.template.json in this workspace carefully. " +
  "You are operating inside a fresh, standalone isolated git repository with full freedom to write code, " +
  "run local scripts/tests/simulators, and make local git commits. " +
  "Do not attempt to access external repositories, clone code, or inspect paths outside this workspace. " +
  "Complete all 6 pillars to the highest craft standard for the Run Tier & Research Mode specified at the top of BRIEF.md, " +
  "self-test your code and playable game, commit your milestones cleanly, and write a valid manifest.json before finishing.";

export function findFxBinary(explicit?: string): string {
  if (explicit) {
    if (fs.existsSync(explicit)) return explicit;
    throw new Error(`Specified fx binary not found: ${explicit}`);
  }
  if (process.env.FX_BIN && fs.existsSync(process.env.FX_BIN)) {
    return process.env.FX_BIN;
  }
  try {
    const resolved = execFileSync("which", ["fx"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (resolved) return resolved;
  } catch {
    // Check common install paths
  }
  const commonCandidates = [
    path.join(os.homedir(), ".local", "bin", "fx"),
    "/usr/local/bin/fx",
    "/root/.local/bin/fx",
  ];
  for (const candidate of commonCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "`fx` CLI binary not found on PATH or in ~/.local/bin/fx (needed only for `--isolation local`). " +
      "Prefer `--isolation container` (`node src/cli.ts sandbox-build`), or install fx.sh via `curl -fsSL https://fx.sh/setup.sh | bash`.",
  );
}

function parseFxDoctorJson(
  stdout: string,
  exitCode: number,
): FxDoctorSummary {
  const trimmed = stdout.trim();
  const startIdx = trimmed.indexOf("{");
  const jsonSlice = startIdx >= 0 ? trimmed.slice(startIdx) : trimmed;
  try {
    const parsed = JSON.parse(jsonSlice) as Record<string, unknown>;
    const summary = parsed.summary as Record<string, unknown> | undefined;
    const checks = Array.isArray(parsed.checks)
      ? (parsed.checks as Array<Record<string, unknown>>)
      : [];

    const readCount = (keys: string[], statusNames: string[]): number => {
      for (const key of keys) {
        if (typeof parsed[key] === "number") return parsed[key] as number;
        if (summary && typeof summary[key] === "number") {
          return summary[key] as number;
        }
      }
      if (checks.length > 0) {
        return checks.filter((c) =>
          statusNames.includes(String(c.status ?? "").toLowerCase()),
        ).length;
      }
      return 0;
    };

    const failCount = readCount(["fail_count"], ["fail", "error"]);
    const warnCount = readCount(["warn_count"], ["warn", "warning"]);
    const passCount = readCount(["ok_count", "pass_count"], ["ok", "pass"]);
    const version =
      typeof parsed.version === "string" ? parsed.version.trim() : null;
    return {
      checked: true,
      version,
      exit_code: exitCode,
      pass_count: passCount,
      warn_count: warnCount,
      fail_count: failCount,
      raw: parsed,
    };
  } catch {
    return {
      checked: true,
      version: null,
      exit_code: exitCode,
      pass_count: 0,
      warn_count: 0,
      fail_count: exitCode === 0 ? 0 : 1,
    };
  }
}

async function runCapturedProcess(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string>,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return await new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const outChunks: string[] = [];
    const errChunks: string[] = [];
    child.stdout.on("data", (d: Buffer) => outChunks.push(d.toString("utf8")));
    child.stderr.on("data", (d: Buffer) => errChunks.push(d.toString("utf8")));
    child.on("error", (err) => {
      errChunks.push(err.message);
      resolve({
        exitCode: 1,
        stdout: outChunks.join(""),
        stderr: errChunks.join(""),
      });
    });
    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout: outChunks.join(""),
        stderr: errChunks.join(""),
      });
    });
  });
}

async function tryCreateLiveTui(
  options: LiveTuiOptions,
): Promise<TuiController | null> {
  try {
    const mod = (await import("./tui.ts")) as TuiModule;
    if (typeof mod.createLiveTui === "function") {
      return mod.createLiveTui(options);
    }
    return null;
  } catch {
    return null;
  }
}

export interface BuildSandboxImageOptions {
  runtime?: "auto" | "podman" | "docker";
  tag?: string;
  noCache?: boolean;
  repoRoot?: string;
}

export function buildSandboxImage(
  options: BuildSandboxImageOptions = {},
): { runtime: "podman" | "docker"; tag: string; containerfile: string } {
  const requested = options.runtime ?? "auto";
  const runtime =
    requested === "auto" ? detectContainerRuntime() : requested;
  if (!runtime) {
    throw new Error(
      "Neither `podman` nor `docker` was found on PATH. Install podman or docker to build the sandbox image.",
    );
  }

  const tag = options.tag ?? DEFAULT_SANDBOX_IMAGE;
  const repoRoot = options.repoRoot ?? findRepoRoot();
  const containerfile = path.join(repoRoot, "docker", "Containerfile.fx-sandbox");
  if (!fs.existsSync(containerfile)) {
    throw new Error(`Containerfile not found: ${containerfile}`);
  }

  const buildArgs = ["build"];
  if (options.noCache) {
    buildArgs.push("--no-cache");
  }
  buildArgs.push("-f", containerfile, "-t", tag, repoRoot);

  execFileSync(runtime, buildArgs, { stdio: "inherit" });

  return { runtime, tag, containerfile };
}

export async function runWithFx(options: FxRunOptions): Promise<FxRunResult> {
  const runId = options.runId;
  if (!RUN_ID_PATTERN.test(runId)) {
    throw new Error(
      `Invalid run_id ${JSON.stringify(runId)}: must match ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`,
    );
  }
  if (!options.model || !options.model.trim()) {
    throw new Error("model must be a non-empty string");
  }
  if (!options.baseUrl || !options.baseUrl.trim()) {
    throw new Error("--base-url is required");
  }

  // Validate baseUrl syntax up front
  const endpointInfo = parseEndpointHostPort(options.baseUrl);
  const protocol: FxProviderProtocol =
    options.protocol ?? "openai-chat-completions";
  const tier: Tier = options.tier ?? "standard";
  const researchMode: ResearchMode = options.researchMode ?? "offline";
  const isolationRequested: IsolationMode = options.isolation ?? "container";
  const requireContainer =
    options.requireContainer ?? isolationRequested === "container";
  const sandboxImage = options.sandboxImage ?? DEFAULT_SANDBOX_IMAGE;
  const runsDir = options.runsDir ?? "runs";
  const uiMode: RunUiMode = options.ui ?? "tui";
  const interactive = options.interactive ?? false;
  const permissionMode: FxPermissionMode = options.permissionMode ?? "auto";
  const allowHostFullAccess = options.allowHostFullAccess ?? false;
  const dryRun = options.dryRun ?? false;
  const contextWindow = options.contextWindow ?? 128000;
  const maxOutputTokens = options.maxOutputTokens ?? 8192;

  if (!TIERS.includes(tier)) {
    throw new Error(`Invalid tier: ${tier}`);
  }
  if (!RESEARCH_MODES.includes(researchMode)) {
    throw new Error(`Invalid research_mode: ${researchMode}`);
  }

  // Resolve authentication mode & host-side API key (NEVER enters sandbox env!)
  const apiKeyEnvName = options.apiKeyEnv ?? "LITRPG_BENCH_API_KEY";
  let auth: FxAuthType;
  if (options.auth) {
    auth = options.auth;
  } else if (options.apiKeyEnv || process.env[apiKeyEnvName]) {
    auth = "bearer";
  } else if (isPrivateOrLoopbackHost(endpointInfo.host)) {
    auth = "none";
  } else {
    auth = "bearer";
  }

  const apiKeyValue =
    auth === "bearer" ? process.env[apiKeyEnvName] : undefined;
  if (auth === "bearer" && !apiKeyValue && !dryRun) {
    throw new Error(
      `--auth bearer requires environment variable ${apiKeyEnvName} to be set (or pass --auth none for unauthenticated local endpoints).`,
    );
  }

  // Resolve container (default, fail-closed) vs local isolation backend
  const isolation = resolveIsolationBackend({
    requested: isolationRequested,
    requireContainer,
    sandboxImage,
    autoBuild: options.autoBuild ?? false,
    onBuildImage: (rt, img) => {
      buildSandboxImage({ runtime: rt, tag: img });
    },
  });

  if (
    permissionMode === "full-access" &&
    !isolation.containerEnforced &&
    !allowHostFullAccess
  ) {
    throw new Error(
      "--permission-mode full-access is refused outside container isolation for host safety. " +
        "Run inside `--isolation container` (`node src/cli.ts sandbox-build`) or pass --allow-host-full-access explicitly.",
    );
  }

  const fxBinary = isolation.containerEnforced
    ? "fx"
    : findFxBinary(options.fxBinary);

  const runDir = path.resolve(runsDir, runId);
  if (fs.existsSync(runDir) && !options.force) {
    throw new Error(
      `Run directory already exists: ${runDir} (pass --force to overwrite)`,
    );
  }
  const auditDir = path.join(runDir, "audit");
  fs.mkdirSync(auditDir, { recursive: true });

  const createdAt = utcNowIso();

  // Prepare standalone isolated sandbox OUTSIDE litrpg-bench repo
  const sandbox = prepareIsolatedSandbox({
    runId,
    tier,
    researchMode,
    sandboxRootBase: options.sandboxRoot,
    auditDir,
    promptsDir: options.promptsDir,
    force: options.force,
    fxSettings: {
      protocol,
      baseUrl: "http://127.0.0.1:18081/v1",
      model: options.model.trim(),
      auth: "none",
      contextWindow,
      maxOutputTokens,
    },
  });

  const proxySockDir = path.join(sandbox.sandboxRoot, "proxy-socks");
  fs.mkdirSync(proxySockDir, { recursive: true, mode: 0o755 });

  let tui: TuiController | null = null;
  let llmProxy: LlmReverseProxyHandle | null = null;
  let egressProxy: EgressProxyHandle | null = null;

  const authHeader =
    auth === "bearer" && apiKeyValue ? `Bearer ${apiKeyValue}` : undefined;

  // Host-only blocked benchmark repo slugs (NEVER passed into container env or prompts)
  const hostBlockedRepoSlugs = mergeBlockedRepoSlugs(options.blockRepos ?? []);

  if (isolation.containerEnforced) {
    // Container mode: --network=none + host Unix socket LLM reverse proxy (+ optional egress.sock in web mode)
    llmProxy = await startLlmReverseProxy({
      targetBaseUrl: options.baseUrl,
      authHeader,
      socketPath: path.join(proxySockDir, "llm.sock"),
      auditLogPath: sandbox.networkLogPath,
      onEvent: (ev) => tui?.recordEgress(ev),
    });

    if (researchMode === "web") {
      egressProxy = await startEgressProxy({
        researchMode: "web",
        baseUrl: options.baseUrl,
        socketPath: path.join(proxySockDir, "egress.sock"),
        auditLogPath: sandbox.networkLogPath,
        customBlockedDomains: options.blockDomains ?? [],
        blockedRepoSlugs: hostBlockedRepoSlugs,
        onEvent: (ev) => tui?.recordEgress(ev),
      });
    }
  } else {
    // Local mode: host-side TCP LLM reverse proxy (keeps API keys out of child env!) + local HTTP/CONNECT egress proxy
    llmProxy = await startLlmReverseProxy({
      targetBaseUrl: options.baseUrl,
      authHeader,
      bindHost: "127.0.0.1",
      bindPort: 0,
      auditLogPath: sandbox.networkLogPath,
      onEvent: (ev) => tui?.recordEgress(ev),
    });

    const localLlmBaseUrl = llmProxy.url!;
    // Re-write settings.json with bound localhost LLM proxy port & auth:none
    writeEphemeralFxHome(sandbox.homeDir, {
      protocol,
      baseUrl: localLlmBaseUrl,
      model: options.model.trim(),
      auth: "none",
      contextWindow,
      maxOutputTokens,
    });

    egressProxy = await startEgressProxy({
      researchMode,
      baseUrl: localLlmBaseUrl,
      bindHost: "127.0.0.1",
      bindPort: 0,
      auditLogPath: sandbox.networkLogPath,
      customBlockedDomains: options.blockDomains ?? [],
      blockedRepoSlugs: hostBlockedRepoSlugs,
      additionalAllowedEndpoints: [endpointInfo],
      onEvent: (ev) => tui?.recordEgress(ev),
    });
  }

  // Write run-config.json & starter scorecard.json in runs/<run-id>/
  const runConfig: RunConfig = {
    schema_version: SCHEMA_VERSION,
    run_id: runId,
    model: options.model.trim(),
    reasoning_effort: (options.effort ?? "").trim(),
    provider: (options.provider ?? "").trim(),
    agent_harness: "fx.sh",
    tier,
    research_mode: researchMode,
    brief_file: sandbox.briefFileRel,
    isolation_mode: isolationRequested,
    endpoint: options.baseUrl,
    protocol,
    created_at: createdAt,
    notes: options.notes ?? "",
    extra: {
      backend: isolation.backend,
      container_enforced: isolation.containerEnforced,
      sandbox_root: sandbox.sandboxRoot,
      initial_commit_sha: sandbox.initialCommitSha,
      dry_run: dryRun,
      host_auth_injection: true,
    },
  };

  const cfgVal = validateRunConfig(runConfig);
  if (!cfgVal.valid) {
    await llmProxy?.close();
    await egressProxy?.close();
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

  // Build scrubbed env: zero API keys inside sandbox!
  const effectiveProxyUrl = isolation.containerEnforced
    ? researchMode === "web"
      ? "http://127.0.0.1:18080"
      : undefined
    : egressProxy?.url ?? undefined;

  const effectiveNoProxy = isolation.containerEnforced
    ? "127.0.0.1,localhost"
    : "";

  const scrubbedEnv = buildScrubbedEnv({
    homeDir: isolation.containerEnforced ? "/fx-home" : sandbox.homeDir,
    shimBinDir: isolation.containerEnforced
      ? "/opt/litrpg-shims"
      : sandbox.shimBinDir,
    model: options.model.trim(),
    researchMode,
    proxyUrl: effectiveProxyUrl,
    noProxy: effectiveNoProxy,
    blockedLogPath: isolation.containerEnforced
      ? "/audit/blocked-commands.jsonl"
      : sandbox.blockedLogPath,
    maxSteps: options.maxSteps,
    fxBinaryPath: isolation.containerEnforced ? undefined : fxBinary,
    inContainer: isolation.containerEnforced,
  });

  if (isolation.containerEnforced) {
    // When host runs as root (uid 0), align bind-mount ownership to container bench UID/GID (10001:10001)
    chownRecursiveForContainer(sandbox.repoDir);
    chownRecursiveForContainer(sandbox.homeDir);
    chownRecursiveForContainer(auditDir);
    chownRecursiveForContainer(proxySockDir);
  }

  const buildCommand = (
    fxArgs: string[],
    isInteractiveCmd = false,
    envOverride: Record<string, string> = {},
  ): { bin: string; args: string[]; cwd: string; env: Record<string, string> } => {
    const mergedSandboxEnv = { ...scrubbedEnv, ...envOverride };
    if (
      isolation.containerEnforced &&
      (isolation.backend === "podman" || isolation.backend === "docker")
    ) {
      return {
        bin: isolation.backend,
        args: buildContainerExecArgs({
          runtime: isolation.backend,
          image: sandboxImage,
          repoDir: sandbox.repoDir,
          homeDir: sandbox.homeDir,
          shimBinDir: sandbox.shimBinDir,
          auditDir,
          proxySockDir,
          env: mergedSandboxEnv,
          command: ["fx", ...fxArgs],
          runId,
          mode: "fx",
          interactive: isInteractiveCmd,
          memory: options.containerMemory,
          cpus: options.containerCpus,
          pidsLimit: options.containerPidsLimit,
        }),
        cwd: sandbox.repoDir,
        env: process.env as Record<string, string>,
      };
    }
    return {
      bin: fxBinary,
      args: fxArgs,
      cwd: sandbox.repoDir,
      env: mergedSandboxEnv,
    };
  };

  let exitCode = 0;
  let fxDoctor: FxDoctorSummary | null = null;
  const transcriptStream = fs.createWriteStream(sandbox.transcriptPath, {
    flags: "a",
    encoding: "utf8",
  });

  const logTranscript = (line: string): void => {
    transcriptStream.write(`${line}\n`);
  };

  try {
    if (!dryRun && !interactive && uiMode === "tui") {
      tui = await tryCreateLiveTui({
        runId,
        model: options.model.trim(),
        endpoint: options.baseUrl,
        tier,
        researchMode,
        backend: isolation.backend,
        containerEnforced: isolation.containerEnforced,
        workspaceDir: sandbox.repoDir,
        auditDir,
        transcriptPath: sandbox.transcriptPath,
      });
      tui?.start();
      tui?.setPhase(
        "PREPARING",
        "Running fx doctor preflight inside isolated sandbox",
      );
    }

    // Preflight: suppress anti-clone blocked-command logging during fx doctor's own `gh` check
    const preflightEnvOverride = { LITRPG_BENCH_BLOCKED_LOG: "/dev/null" };
    const doctorCmd = buildCommand(["doctor", "--json"], false, preflightEnvOverride);
    const doctorRes = await runCapturedProcess(
      doctorCmd.bin,
      doctorCmd.args,
      doctorCmd.cwd,
      doctorCmd.env,
    );
    fxDoctor = parseFxDoctorJson(doctorRes.stdout, doctorRes.exitCode);
    if (!fxDoctor.version) {
      const verCmd = buildCommand(["--version"], false, preflightEnvOverride);
      const verRes = await runCapturedProcess(
        verCmd.bin,
        verCmd.args,
        verCmd.cwd,
        verCmd.env,
      );
      if (verRes.exitCode === 0 && verRes.stdout.trim()) {
        fxDoctor.version = verRes.stdout.trim();
      }
    }
    // Ensure preflight never leaves false-positive entries in blocked-commands.jsonl
    fs.writeFileSync(sandbox.blockedLogPath, "", "utf8");
    if (fxDoctor.version && runConfig.extra) {
      runConfig.extra.fx_version = fxDoctor.version;
      fs.writeFileSync(
        path.join(runDir, "run-config.json"),
        `${JSON.stringify(runConfig, null, 2)}\n`,
        "utf8",
      );
    }
    logTranscript(
      `[litrpg-bench] fx doctor --json version=${fxDoctor.version ?? "unknown"} exit=${doctorRes.exitCode} ok=${fxDoctor.pass_count} warn=${fxDoctor.warn_count} fail=${fxDoctor.fail_count}`,
    );
    if (doctorRes.stderr.trim()) {
      logTranscript(
        `[litrpg-bench] fx doctor stderr: ${doctorRes.stderr.trim()}`,
      );
    }

    if (dryRun) {
      exitCode = fxDoctor.fail_count === 0 ? 0 : 1;
      logTranscript(
        `[litrpg-bench] dry-run verified sandbox=${sandbox.sandboxRoot} initial_commit=${sandbox.initialCommitSha} llm_proxy=${llmProxy?.socketPath ?? llmProxy?.url ?? "none"}`,
      );
    } else {
      tui?.setPhase("RUNNING", `Executing fx.sh (${isolation.backend})`);

      const fxArgs: string[] = interactive
        ? [
            "--no-additional-dirs",
            "--provider",
            "bench",
            "--model",
            options.model.trim(),
            "--permission-mode",
            permissionMode,
            ...(options.effort ? ["--effort", options.effort] : []),
            DEFAULT_FX_PROMPT,
          ]
        : [
            "ask",
            "--provider",
            "bench",
            "--permission-mode",
            permissionMode,
            "--model",
            options.model.trim(),
            ...(options.effort ? ["--effort", options.effort] : []),
            ...(typeof options.commandTimeoutSeconds === "number" &&
            options.commandTimeoutSeconds > 0
              ? ["--timeout", String(options.commandTimeoutSeconds)]
              : []),
            "--no-save",
            ...(uiMode === "tui" ? ["--no-color"] : []),
            "--",
            DEFAULT_FX_PROMPT,
          ];

      const execSpec = buildCommand(fxArgs, interactive);
      const spawnEnv = execSpec.env;

      if (interactive || uiMode === "fx") {
        exitCode = await new Promise<number>((resolve) => {
          const child = spawn(execSpec.bin, execSpec.args, {
            cwd: execSpec.cwd,
            env: spawnEnv,
            stdio: "inherit",
          });
          child.on("error", (err) => {
            logTranscript(`[litrpg-bench] spawn error: ${err.message}`);
            resolve(1);
          });
          child.on("close", (code) => resolve(code ?? 1));
        });
      } else {
        exitCode = await new Promise<number>((resolve) => {
          const child = spawn(execSpec.bin, execSpec.args, {
            cwd: execSpec.cwd,
            env: spawnEnv,
            stdio: ["ignore", "pipe", "pipe"],
          });

          const onSignal = (): void => {
            if (!child.killed) {
              child.kill("SIGTERM");
            }
          };
          process.once("SIGINT", onSignal);
          process.once("SIGTERM", onSignal);

          child.stdout.on("data", (buf: Buffer) => {
            const text = buf.toString("utf8");
            transcriptStream.write(text);
            if (tui) {
              tui.appendOutput(text, "stdout");
            } else {
              process.stdout.write(text);
            }
          });
          child.stderr.on("data", (buf: Buffer) => {
            const text = buf.toString("utf8");
            transcriptStream.write(text);
            if (tui) {
              tui.appendOutput(text, "stderr");
            } else {
              process.stderr.write(text);
            }
          });
          child.on("error", (err) => {
            process.off("SIGINT", onSignal);
            process.off("SIGTERM", onSignal);
            const msg = `[litrpg-bench] fx spawn error: ${err.message}\n`;
            transcriptStream.write(msg);
            tui?.appendOutput(msg, "system");
            resolve(1);
          });
          child.on("close", (code) => {
            process.off("SIGINT", onSignal);
            process.off("SIGTERM", onSignal);
            resolve(code ?? 1);
          });
        });
      }
    }

    tui?.setPhase("AUDITING", "Running post-run git & egress integrity audit");
  } finally {
    await egressProxy?.close();
    await llmProxy?.close();
    await new Promise<void>((resolve) => transcriptStream.end(() => resolve()));
    tui?.setPhase(exitCode === 0 ? "COMPLETED" : "FAILED");
    tui?.stop();
  }

  const isolationReport = auditAndHarvestSandbox({
    runId,
    createdAt,
    executionMode: "fx-automated",
    agentPreset: "fx.sh",
    isolationRequested,
    backend: isolation.backend,
    containerEnforced: isolation.containerEnforced,
    containerImage: isolation.containerImage,
    researchMode,
    endpointBaseUrl: options.baseUrl,
    endpointProtocol: protocol,
    sandboxRoot: sandbox.sandboxRoot,
    sandboxRepo: sandbox.repoDir,
    initialCommitSha: sandbox.initialCommitSha,
    shimmedCommands: sandbox.shimmedCommands,
    runDir,
    auditDir,
    networkLogPath: sandbox.networkLogPath,
    blockedLogPath: sandbox.blockedLogPath,
    fxDoctor,
    dryRun,
    blockedRepoSlugs: hostBlockedRepoSlugs,
    warnings: isolation.warnings,
    harvestWorkspace: true,
  });

  // Harvest sanitized session traces before optional sandbox cleanup
  harvestAgentTraces({
    sandboxHome: sandbox.homeDir,
    auditDir,
    agentPreset: "fx.sh",
    writeIfEmpty: false,
  });

  const inspectionReport = inspectRun(runDir, { write: true });

  if (!options.keepSandbox && fs.existsSync(sandbox.sandboxRoot)) {
    fs.rmSync(sandbox.sandboxRoot, { recursive: true, force: true });
  }

  return {
    run_id: runId,
    run_dir: runDir,
    sandbox_root: sandbox.sandboxRoot,
    exit_code: exitCode,
    dry_run: dryRun,
    isolation_report: isolationReport,
    inspection_report: inspectionReport,
  };
}
