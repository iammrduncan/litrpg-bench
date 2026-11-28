# Context Isolation, Anti-Cheat Enforcement & `fx.sh` Runner Guide

`litrpg-bench` asks candidate models to act like real autonomous software & creative studios: writing code, executing continuity validators and combat simulators, generating SVG/HTML visual assets, and building playable HTML/JS Three.js games. That creates a hard systems challenge: **how do you let an agent freely write and execute code while preventing it from reading sibling runs, peeking at `litrpg-bench`'s rubric/fixtures, stealing API keys, or cloning external repositories?**

This document details the threat model, container-first kernel-enforced isolation architecture (`--network=none` + host Unix-socket reverse/egress proxies), `fx.sh` OpenAI-compatible harness workflow, live TUI monitoring, and honest security boundaries between `container` and `local` modes.

---

## 1. Why Naive Subfolder Runs Leak

Running an AI coding agent directly inside `litrpg-bench/runs/<run-id>/workspace/` without isolation fails across four concrete vectors:

1. **Filesystem Parent Traversal (`..`):** Any shell tool or file-read call can inspect `../run-config.json`, `../../runs/<competing-model>/`, `../../examples/sample-run/`, or `../../docs/TASTE_RUBRIC.md`—giving later runs unfair access to competing outputs or the scoring rubric.
2. **Git Parent Repository Discovery:** Running `git status` or `git log` inside a subdirectory of `litrpg-bench` walks upward until it discovers `litrpg-bench/.git`, immediately exposing commit history, repo structure, fixtures, and any committed sibling runs.
3. **Shared Agent State & Host Credential Exposure:** Reusing the host's `$HOME` / `~/.fx` leaks prior session history and cached auth tokens, while passing raw API keys or ambient environment secrets (`GITHUB_TOKEN`, `GH_TOKEN`, `SSH_AUTH_SOCK`, `AWS_*`, provider keys) into a shell-capable agent exposes them to prompt injection or accidental logging.
4. **Unrestricted Network & Repository Cloning:** Even in a separate directory, unrestricted shell/network access lets a model run `git clone`, `gh repo clone`, or raw-socket HTTP calls bypassing `HTTP_PROXY` to fetch existing stories, game templates, or competing public benchmark submissions.

---

## 2. Defense-in-Depth Isolation Architecture (Container-First Default)

`node src/cli.ts run ...` defaults to **fail-closed container isolation (`--isolation container`)**, wrapping every run in **seven interlocking layers** (implemented across `docker/Containerfile.fx-sandbox`, `src/egress-proxy.ts`, `src/isolation.ts`, and `src/fx-runner.ts`) while preserving full freedom to write code, run tests/simulators, and make local git commits inside `/workspace`:

```text
Host Machine (litrpg-bench repo + runs/ + host API keys — NEVER mounted into container)
  │
  ├── Host-Side Unix-Socket LLM Reverse Proxy (llm.sock -> src/egress-proxy.ts)
  │     • Injects `Authorization: Bearer <key>` STRICTLY ON THE HOST (zero API keys inside container!)
  │     • Works identically for remote HTTPS endpoints AND local Ollama / vLLM / LiteLLM
  │     • Logs every LLM proxy call to audit/network.jsonl
  │
  ├── Optional Host-Side Unix-Socket Egress Proxy (egress.sock — mounted ONLY in `web` mode)
  │     • `offline` mode (default): egress.sock NOT mounted — true kernel air-gap!
  │     • `web` mode: allows open web research; hard-blocks GitHub/GitLab/Bitbucket/Codeberg/
  │       sr.ht/HuggingFace, custom --block-domain entries, and private/loopback IPs -> audit/network.jsonl
  │
  └── Hardened Container Boundary (`podman`/`docker` via docker/Containerfile.fx-sandbox)
        • `--network=none` (zero raw internet routes — impossible to bypass by unsetting HTTP_PROXY!)
        • Non-root `bench` user, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, cgroup limits
        • Installs latest `fx.sh` natively inside image (`/usr/local/bin/fx`; never mounts host `fx`)
        • `/opt/litrpg-sandbox/entrypoint.mjs` bridges `127.0.0.1:18081 -> /run/litrpg-proxy/llm.sock`
          (and in `web` mode, `127.0.0.1:18080 -> /run/litrpg-proxy/egress.sock`)
        • `/workspace` = fresh standalone `git init -b main` repo (ONLY BRIEF.md + manifest.template.json)
        • `/fx-home/.fx` = ephemeral `0700`/`0600` HOME + FX_HOME (`auth: { type: "none" }`, no real keys)
        • `GIT_ALLOW_PROTOCOL=none` + `/opt/litrpg-shims` blocking `gh`, `ssh`, `scp`, `sftp`, `rsync`
```

### Layer-by-Layer Enforcement Details

1. **Container-First Filesystem, Kernel Network & Privilege Hardening (`docker/Containerfile.fx-sandbox`):**
   - Reproducible non-root (`bench`) image bundling Node 22, Python 3, `git`, `curl`, `ripgrep`, `jq`, and the **latest `fx.sh` installed natively inside the image** (`/usr/local/bin/fx`)—never mounting or depending on the host's `fx` binary.
   - Runs with **`--network=none`**, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, and cgroup resource limits (`--memory`, `--cpus`, `--pids-limit`).
   - Mounts **only** the candidate's fresh `repo/` at `/workspace`, ephemeral `home/` at `/fx-home`, and `/run/litrpg-proxy` for Unix socket bridges—so the host `litrpg-bench` repo, `examples/`, `docs/`, sibling `runs/`, and host `$HOME` physically do not exist inside the container.
   - Fails closed by default (`--isolation container`) if the image isn't built yet, instructing you to run `node src/cli.ts sandbox-build` (or pass `--auto-build`, or explicitly opt into `--isolation local`).
2. **Host-Side Unix-Socket LLM Reverse Proxy — Zero API Keys Inside Container (`src/egress-proxy.ts`):**
   - The host binds `llm.sock` (mounted at `/run/litrpg-proxy/llm.sock`), bridged inside the container by `/opt/litrpg-sandbox/entrypoint.mjs` (`127.0.0.1:18081 -> /run/litrpg-proxy/llm.sock`).
   - Inside the container, `$FX_HOME/settings.json` configures `base_url: "http://127.0.0.1:18081/v1"` with `auth: { "type": "none" }`.
   - The host reverse proxy forwards requests to your real OpenAI-compatible `base_url` and **attaches `Authorization: Bearer <key>` strictly on the host**. Even if a model runs `env` or reads `~/.fx/settings.json`, your real API key is never present inside the container!
   - Works identically whether your endpoint is remote HTTPS (OpenRouter, OpenAI-compatible gateways) or host-local (`http://127.0.0.1:11434/v1` Ollama / vLLM) with zero `host.docker.internal` portability headaches.
3. **Kernel-Enforced `offline` vs. Blocklisted `web` Egress (`src/egress-proxy.ts`):**
   - **`offline` mode *(default for `run`)*:** `egress.sock` is **not mounted at all**. Combined with `--network=none`, the container has literally zero route to the internet—only `llm.sock` for LLM inference.
   - **`web` mode:** The host additionally mounts `egress.sock` at `/run/litrpg-proxy/egress.sock` (bridged to `127.0.0.1:18080`, wired via `HTTP_PROXY`/`HTTPS_PROXY=http://127.0.0.1:18080`), while the container **still runs under `--network=none`** (preventing raw-socket bypasses!). The host proxy permits open web research while hard-blocking code-hosting / competing-repo domains (`github.com`, `api.github.com`, `raw.githubusercontent.com`, `gist.github.com`, `codeload.github.com`, `objects.githubusercontent.com`, `gitlab.com`, `bitbucket.org`, `codeberg.org`, `sr.ht`, `git.sr.ht`, `huggingface.co`, plus any repeatable `--block-domain`, plus loopback/private IPs) with HTTP `403 Forbidden`.
   - Every allow and block event is logged to `audit/network.jsonl` and streamed live to the TUI.
4. **Fresh Standalone Git Repository Outside `litrpg-bench`:**
   - Provisioned under `<os.tmpdir()>/litrpg-bench-sandboxes/<run-id>/repo/` (override via `--sandbox-root`).
   - Seeded strictly with `BRIEF.md` (Run Context header baked in—zero `../run-config.json` or harness-file references!), `manifest.template.json`, and a minimal `.gitignore`.
   - Initialized via `git init -b main` with a clean baseline commit (`initial_commit_sha`). Even manual `init-run` initializes a standalone git repo inside `workspace/` by default (disable with `--no-git`).
5. **Anti-Clone Git Protocol Enforcement (`GIT_ALLOW_PROTOCOL=none`) & `PATH` Shims:**
   - `GIT_ALLOW_PROTOCOL=none` blocks ALL `git clone`, `git fetch`, `git pull`, and `git ls-remote` transports (including `file://`!) while keeping local `git status`, `git add`, `git commit`, `git diff`, and `git log` 100% functional.
   - Executable shims in `/opt/litrpg-shims` and `shim-bin/` intercept `gh`, `ssh`, `scp`, `sftp`, and `rsync`, append structured events to `audit/blocked-commands.jsonl`, and exit `126`.
6. **Ephemeral `fx v0.0.18` State & Scrubbed Environment:**
   - Sets **both** `HOME` and `FX_HOME` (`0700` `.fx/` directory + `0600` `settings.json`), `FX_DISABLE_KEYCHAIN=1`, `FX_SKIP_ONBOARDING=1`, `FX_NO_OPEN_BROWSER=1`, `FX_AUTO_UPGRADE=0`, `FX_PROVIDER=bench`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, and strips host tokens (`GITHUB_TOKEN`, `GH_TOKEN`, `SSH_AUTH_SOCK`, `AWS_*`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, etc.).
7. **Post-Run Harvest & Integrity Audit (`runs/<run-id>/audit/`):**
   - Harvests the finished workspace safely back into `runs/<run-id>/workspace/`, exports `audit/workspace.bundle` and `audit/git-commits.log`, and writes `audit/isolation-report.json` recording:
     - `backend` (`podman` | `docker` | `local`), `container_enforced`, `container_image`
     - `initial_commit_sha`, `final_commit_sha`, `commit_count`, `root_commit_intact`
     - `remotes_found` and `zero_remotes`
     - `egress_allowed_count`, `egress_blocked_count`, `egress_allowed_hosts`, `egress_blocked_hosts`
     - `blocked_commands_count`, `blocked_commands`, `fx_doctor` (`version`, `pass_count`, `warn_count`, `fail_count`), and `integrity_passed` / `integrity_issues`
   - `node src/cli.ts inspect <run-dir>` automatically attaches `audit/isolation-report.json` to `inspection.json`, and the Taste Review Gallery renders an **Isolation & Anti-Cheat Audit Badge** (sanitizing host paths) on every run card, in the Comparison Matrix, and inside the Run Inspector.

---

## 3. Running Candidate Models with `fx.sh` + OpenAI-Compatible Endpoints

### Step 1: Build (or Refresh) the Sandbox Container Image

Build `litrpg-bench-fx-sandbox:latest` once (auto-detects `podman` or `docker`). Use `--no-cache` anytime to pull the freshest `fx.sh` release into the image:

```bash
node src/cli.ts sandbox-build
# Pull latest fx.sh release without cache or pick an explicit runtime/tag:
node src/cli.ts sandbox-build --runtime podman --tag litrpg-bench-fx-sandbox:latest --no-cache
```

*(You can also pass `--auto-build` to `litrpg-bench run` to build the container image automatically if it does not exist yet.)*

### Step 2: Verify Setup with a Zero-Cost `--dry-run`

`--dry-run` provisions the isolated sandbox, starts the host reverse/egress proxies, writes ephemeral `0700`/`0600` `fx` settings, runs `fx doctor --json`, verifies git/shim isolation, and writes `audit/isolation-report.json`—without spending LLM tokens:

```bash
# Container dry-run (default --isolation container; requires built sandbox image or --auto-build):
node src/cli.ts run smoke-check \
  --model test-model \
  --base-url http://127.0.0.1:11434/v1 \
  --auth none \
  --tier quick \
  --research-mode offline \
  --dry-run

# Explicit local-sandbox dry-run (uses host `fx` binary when container image is unavailable):
node src/cli.ts run smoke-local \
  --model test-model \
  --base-url http://127.0.0.1:11434/v1 \
  --auth none \
  --tier quick \
  --research-mode offline \
  --isolation local \
  --dry-run
```

### Step 3: Launch Real Runs Against Any OpenAI-Compatible Endpoint

#### OpenRouter (Container Default, Kernel Air-Gapped `offline` Mode, Host-Injected Bearer Auth)
```bash
export OPENROUTER_API_KEY="sk-or-..."

node src/cli.ts run openrouter-sonnet-std \
  --model anthropic/claude-sonnet-4 \
  --provider openrouter \
  --base-url https://openrouter.ai/api/v1 \
  --auth bearer \
  --api-key-env OPENROUTER_API_KEY \
  --tier standard \
  --research-mode offline \
  --command-timeout 120 \
  --ui tui
```

#### Local Ollama (Unauthenticated Local Endpoint via Host Unix-Socket Bridge)
```bash
node src/cli.ts run ollama-qwen-quick \
  --model qwen2.5-coder:32b \
  --provider ollama \
  --base-url http://127.0.0.1:11434/v1 \
  --auth none \
  --context-window 65536 \
  --max-output-tokens 8192 \
  --tier quick \
  --research-mode offline \
  --ui tui
```

#### vLLM / LiteLLM / Custom OpenAI Responses API Gateway (`web` Research Mode)
```bash
export GATEWAY_API_KEY="..."

node src/cli.ts run gateway-gpt-web \
  --model gpt-5 \
  --provider custom-gateway \
  --base-url https://llm.example.internal/v1 \
  --protocol openai-responses \
  --auth bearer \
  --api-key-env GATEWAY_API_KEY \
  --tier standard \
  --research-mode web \
  --block-domain pastebin.com \
  --block-domain gist.example.org \
  --effort high \
  --max-steps 200 \
  --command-timeout 180 \
  --ui tui
```

### Safety Guard for `--permission-mode full-access`
By default, `run` passes `--permission-mode auto` to `fx`. Passing `--permission-mode full-access` is **only permitted inside a container** unless you explicitly opt into host risk with `--allow-host-full-access`.

---

## 4. Watching Runs Live via TUI

`litrpg-bench` supports three live execution UI modes plus an attachable standalone watcher (`src/tui.ts`):

| Mode | Invocation | Best For |
| :--- | :--- | :--- |
| **Live Split-Pane Benchmark TUI *(Default)*** | `node src/cli.ts run ... --ui tui` | Watching `fx ask` stream output in the left scrollable pane (`↑/↓` or `j/k` scroll, `p` pause/resume, `r` refresh, `q` quit) while monitoring the right `TELEMETRY & AUDIT` sidebar (live 6-pillar checklist, files/commits/words/anti-slop counts, emerald `CONTAINER` vs amber `LOCAL-SANDBOX` badge, and bright-red alerts on any blocked egress/command). Automatically adapts to compact layout on `<96`-col terminals and falls back cleanly on non-TTY stdout. |
| **Native `fx` Terminal / Interactive TUI** | `node src/cli.ts run ... --ui fx` *(or add `--interactive`)* | Raw `fx` terminal streaming, or with `--interactive`, launching `fx v0.0.18`'s native interactive TUI (`fx --no-additional-dirs --provider bench --model <id> --permission-mode <mode> "<prompt>"`) with the initial benchmark prompt already submitted. |
| **Plain Log Streaming** | `node src/cli.ts run ... --ui plain` | CI pipelines, non-TTY shells, or redirecting logs cleanly into files. |
| **Attachable Watcher (Second Terminal)** | `node src/cli.ts watch runs/<run-id>` | Monitoring any active or completed run from another terminal window (tails `audit/fx-transcript.log`, `audit/network.jsonl`, `audit/blocked-commands.jsonl`, `audit/isolation-report.json`, and workspace metrics; supports `--sandbox-dir <dir>`, `--interval <ms>`, and `--once` single-frame snapshot). |

---

## 5. Honest Security Boundaries (`container` vs. `local` Fallback)

Security transparency matters. Know **exactly** what the default `--isolation container` mode guarantees compared to explicit opt-in `--isolation local`:

| Protection Vector | `container` Mode *(Default — `podman` / `docker`)* | `local` Mode *(Explicit Opt-In — Host Process)* |
| :--- | :--- | :--- |
| **`fx.sh` Binary Source** | **Latest `fx.sh` installed natively inside container image** (zero host `fx` mount) | Uses host-installed `fx` binary |
| **Host Filesystem & Sibling Runs Isolation** | **OS-Enforced** (mount namespace—`litrpg-bench`, sibling `runs/`, host `$HOME` do not exist inside container) | **Not OS-Enforced** (a script reading absolute host paths allowed by your UID can still access them) |
| **Network Isolation (`offline` & `web`)** | **Kernel-Enforced `--network=none`** (zero raw internet routes! Only host-proxied `llm.sock`, plus `egress.sock` blocklist proxy in `web` mode—impossible to bypass by unsetting `HTTP_PROXY` or opening raw sockets) | **Best-Effort Proxy** (`HTTP_PROXY`/`HTTPS_PROXY` honored by `fx`, `curl`, and standard HTTP clients, but raw sockets ignoring proxy env vars are not firewall-blocked on host) |
| **API Key Protection** | **Zero API Keys Inside Container** (`Authorization: Bearer` injected strictly on the host by `llm.sock` reverse proxy) | Host TCP reverse proxy also injects Bearer auth on the host side (`settings.json` stores no real key) |
| **Fresh Standalone Git Repo Outside `litrpg-bench`** | Enforced (`repo/` mounted as `/workspace`, zero parent `.git`) | Enforced (`repo/` created under `--sandbox-root` outside `litrpg-bench`) |
| **Anti-Clone Git (`GIT_ALLOW_PROTOCOL=none`) & Shims** | Enforced inside container env + baked-in `/opt/litrpg-shims` (`gh`/`ssh`/`scp`/`sftp`/`rsync`) | Enforced via scrubbed env & prepended `PATH` shims (direct `/usr/bin/ssh` or unsetting env in a subshell could bypass on host) |
| **Capabilities & Resource Caps** | **OS-Enforced** (`--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--memory`, `--cpus`, `--pids-limit`) | Not enforced by container runtime |
| **Post-Run Audit (`isolation-report.json`)** | Enforced (`container_enforced: true`, commit ancestry, zero-remotes, proxy & shim logs) | Enforced (`container_enforced: false` clearly flagged in report, TUI amber badge & Gallery badge) |

> **Recommendation:** Keep the default **`--isolation container`** (build once via `node src/cli.ts sandbox-build`, or pass `--auto-build`) for every serious cross-model comparison or `--permission-mode full-access` run. Use `--isolation local` only for rapid development/testing on trusted hosts when no container runtime is available.
