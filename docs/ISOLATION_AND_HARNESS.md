# Context Isolation, Anti-Cheat Enforcement & Harness Runner Guide

`litrpg-bench` asks candidate models to act like real autonomous software & creative studios: writing code, executing continuity validators and combat simulators, generating SVG/HTML visual assets, and building playable HTML/JS Three.js games. That creates a hard systems challenge: **how do you let an agent freely write and execute code while preventing it from reading sibling runs, peeking at `litrpg-bench`'s rubric/fixtures, stealing API keys, or cloning external repositories?**

`litrpg-bench` solves this across **two first-class execution tracks** sharing the exact same isolated fresh-git sandbox, anti-clone guardrails, live `watch` TUI, post-run integrity audit (`audit/isolation-report.json`), and Taste Review Gallery:

- **Track A — Automated OpenAI-Compatible Runner (`fx.sh`):** Launch local models (Ollama/vLLM), OpenRouter, LiteLLM, or OpenAI-compatible gateways end-to-end via `node src/cli.ts run ...` inside a `--network=none` container with zero API keys inside the sandbox.
- **Track B — ToS-Compliant Interactive First-Party Agent Sandboxes (`sandbox-start` → manual login & kickoff → `sandbox-export`):** Evaluate **Antigravity (`agy` + `/swarm /goal`)**, **Claude Code (`claude` + `/goal`)**, **Codex (`codex` + `/goal`)**, **OpenCode (`opencode`)**, **Oh My Pi (`omp`)**, **Gemini CLI (`gemini`)**, or any custom CLI/IDE agent while 100% respecting provider Terms of Service (you log in interactively yourself—never automating or scraping subscription credentials) and keeping full standalone-git isolation, anti-clone guardrails, live TUI watching, and post-run integrity auditing.

---

## 1. Why Naive Subfolder Runs Leak

Running an AI coding agent directly inside `litrpg-bench/runs/<run-id>/workspace/` without isolation fails across four concrete vectors:

1. **Filesystem Parent Traversal (`..`):** Any shell tool or file-read call can inspect `../run-config.json`, `../../runs/<competing-model>/`, `../../examples/sample-run/`, or `../../docs/TASTE_RUBRIC.md`—giving later runs unfair access to competing outputs or the scoring rubric.
2. **Git Parent Repository Discovery:** Running `git status` or `git log` inside a subdirectory of `litrpg-bench` walks upward until it discovers `litrpg-bench/.git`, immediately exposing commit history, repo structure, fixtures, and any committed sibling runs.
3. **Shared Agent State & Host Credential Exposure:** Reusing the host's `$HOME` / `~/.fx` leaks prior session history and cached auth tokens, while passing raw API keys or ambient environment secrets (`GITHUB_TOKEN`, `GH_TOKEN`, `SSH_AUTH_SOCK`, `AWS_*`, provider keys) into a shell-capable agent exposes them to prompt injection or accidental logging.
4. **Unrestricted Network & Repository Cloning:** Even in a separate directory, unrestricted shell/network access lets a model run `git clone`, `gh repo clone`, or raw-socket HTTP calls bypassing `HTTP_PROXY` to fetch existing stories, game templates, or competing public benchmark submissions.

---

## 2. Defense-in-Depth Isolation Architecture

Both tracks share the same core isolation primitives (implemented across `docker/Containerfile.fx-sandbox`, `src/egress-proxy.ts`, `src/isolation.ts`, `src/fx-runner.ts`, and `src/manual-sandbox.ts`), preserving full freedom to write code, run tests/simulators, and make local git commits inside the workspace:

```text
Host Machine (litrpg-bench repo + runs/ + host API keys — NEVER mounted into container)
  │
  ├── Host-Side Unix-Socket LLM Reverse Proxy (Track A: llm.sock -> src/egress-proxy.ts)
  │     • Injects `Authorization: Bearer <key>` STRICTLY ON THE HOST (zero API keys inside container!)
  │     • Works identically for remote HTTPS endpoints AND local Ollama / vLLM / LiteLLM
  │     • Logs every LLM proxy call to audit/network.jsonl
  │
  ├── Optional Host-Side Unix-Socket Egress Proxy (egress.sock — `web` mode / Track B container)
  │     • Track A `offline` mode (default): egress.sock NOT mounted — true kernel air-gap!
  │     • Track A `web` mode & Track B container (Host-Gateway Benchmark-Repo Isolation):
  │       allows public web, public GitHub, open-source skills/shaders & provider HTTPS;
  │       hard-blocks ONLY our own benchmark repo (auto-detected on host + --block-repo,
  │       NEVER leaked into container env or BRIEF.md), custom --block-domain entries, and
  │       private/loopback/link-local IPs -> audit/network.jsonl
  │
  └── Hardened Container Boundary (`podman`/`docker` via docker/Containerfile.fx-sandbox)
        • `--network=none` (zero raw internet routes — impossible to bypass by unsetting HTTP_PROXY!)
        • Non-root `bench` user (UID 10001), `--cap-drop=ALL`, `--security-opt=no-new-privileges`, cgroups
        • Pre-installs latest `fx`, `claude`, `codex`, `opencode`, `omp`, `gemini` natively (zero host mounts)
        • `/opt/litrpg-sandbox/entrypoint.mjs` bridges `127.0.0.1:18081 -> /run/litrpg-proxy/llm.sock`
          and `127.0.0.1:18080 -> /run/litrpg-proxy/egress.sock`
        • `/workspace` = fresh standalone `git init -b main` repo (ONLY BRIEF.md + manifest.template.json)
        • `/fx-home/.fx` = ephemeral `0700`/`0600` HOME + FX_HOME (`auth: { type: "none" }`, no real keys)
        • `GIT_ALLOW_PROTOCOL=none` (`offline`) / `https` (`web` — `file://` & `ssh://` 100% blocked!)
          + `/opt/litrpg-shims` blocking `gh`, `ssh`, `scp`, `sftp`, `rsync`
```

### Layer-by-Layer Enforcement Details

1. **Container-First Filesystem, Kernel Network & Privilege Hardening (`docker/Containerfile.fx-sandbox`):**
   - Reproducible non-root (`bench`) image bundling Node 22, Python 3, `git`, `curl`, `ripgrep`, `jq`, and the **latest versions of all 6 major CLI harnesses installed natively inside the image** (`/usr/local/bin`):
     - **`fx`** (`fx.sh`)
     - **`claude`** (`@anthropic-ai/claude-code`)
     - **`codex`** (`@openai/codex`)
     - **`opencode`** (`opencode-ai`)
     - **`omp`** (Oh My Pi via `https://omp.sh/install`)
     - **`gemini`** (`@google/gemini-cli`)
   - Never mounts or depends on host CLI binaries. Rebuild anytime with `npm run cli -- sandbox-build --no-cache` to pull the newest harness releases.
   - Runs with **`--network=none`**, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, and cgroup resource limits (`--memory`, `--cpus`, `--pids-limit`).
   - Mounts **only** the candidate's fresh `repo/` at `/workspace`, ephemeral `home/` at `/fx-home`, `audit/` at `/audit`, and `/run/litrpg-proxy` for Unix socket bridges—so the host `litrpg-bench` repo, `examples/`, `docs/`, sibling `runs/`, and host `$HOME` physically do not exist inside the container.
   - Track A (`run`) fails closed by default (`--isolation container`) if the image isn't built yet, instructing you to run `node src/cli.ts sandbox-build` (or pass `--auto-build`, or explicitly opt into `--isolation local`).
2. **Host-Side Unix-Socket LLM Reverse Proxy — Zero API Keys Inside Container (`src/egress-proxy.ts`):**
   - The host binds `llm.sock` (mounted at `/run/litrpg-proxy/llm.sock`), bridged inside the container by `/opt/litrpg-sandbox/entrypoint.mjs` (`127.0.0.1:18081 -> /run/litrpg-proxy/llm.sock`).
   - Inside the container, `$FX_HOME/settings.json` configures `base_url: "http://127.0.0.1:18081/v1"` with `auth: { "type": "none" }`.
   - The host reverse proxy forwards requests to your real OpenAI-compatible `base_url` and **attaches `Authorization: Bearer <key>` strictly on the host**. Even if a model runs `env` or reads `~/.fx/settings.json`, your real API key is never present inside the container!
   - Works identically whether your endpoint is remote HTTPS (OpenRouter, OpenAI-compatible gateways) or host-local (`http://127.0.0.1:11434/v1` Ollama / vLLM) with zero `host.docker.internal` portability headaches.
3. **Kernel-Enforced `offline` vs. Host-Gateway Benchmark-Repo Isolation in `web` Mode (`src/egress-proxy.ts`):**
   - **`offline` mode *(default for Track A `run`)*:** `egress.sock` is **not mounted at all**. Combined with `--network=none` and `GIT_ALLOW_PROTOCOL=none`, the container has literally zero route to the internet—only `llm.sock` for LLM inference.
   - **`web` mode (and Track B container sessions):** The host mounts `egress.sock` at `/run/litrpg-proxy/egress.sock` (bridged to `127.0.0.1:18080`, wired via `HTTP_PROXY`/`HTTPS_PROXY=http://127.0.0.1:18080`), while the container **still runs under `--network=none`** (preventing raw-socket bypasses!).
     - **Public GitHub & Web Skill Discovery Allowed:** Agents can freely browse docs, community showcases, and public GitHub repositories to fetch open-source agent skills, Three.js shader/rendering craft libraries, and dependencies.
     - **Host-Gateway Benchmark-Repo Blocking (Zero Streisand Leak):** On startup, the host automatically detects this benchmark repository's `owner/repo` slug from `git remote get-url origin` and merges any repeatable `--block-repo <owner/repo>` flags strictly in host memory—**never passing blocked repo slugs into container environment variables or `BRIEF.md`**. Any HTTP/proxy request matching a blocked benchmark repo URL/path returns `HTTP 403 Forbidden` (`blocked_benchmark_repo`), alongside hard blocks on loopback/private/link-local IP ranges and any custom `--block-domain` entries.
   - Every allow and block event is logged to `audit/network.jsonl` and streamed live to the TUI.
4. **Fresh Standalone Git Repository Outside `litrpg-bench`:**
   - Provisioned under `<os.tmpdir()>/litrpg-bench-sandboxes/<run-id>/repo/` (override via `--sandbox-root`).
   - Seeded strictly with `BRIEF.md` (Run Context header baked in—zero `../run-config.json`, benchmark URLs, or harness-file references!), `manifest.template.json`, and a minimal `.gitignore`.
   - Initialized via `git init -b main` with a clean baseline commit (`initial_commit_sha`). Even manual `init-run` initializes a standalone git repo inside `workspace/` by default (disable with `--no-git`).
5. **Anti-Cheat Git Protocol Enforcement & `PATH` Shims:**
   - In **`offline` mode**, `GIT_ALLOW_PROTOCOL=none` blocks ALL remote and local git transports (`git clone`/`fetch`/`pull`/`ls-remote`).
   - In **`web` mode**, `GIT_ALLOW_PROTOCOL=https` permits public HTTPS fetches (e.g., pulling open-source skill repos or libraries) while keeping **`file://` and `ssh://` 100% blocked** so local host repositories and SSH endpoints can never be touched—and local `git status`, `git add`, `git commit`, `git diff`, and `git log` always work normally.
   - Executable shims in `/opt/litrpg-shims` and `shim-bin/` intercept `gh`, `ssh`, `scp`, `sftp`, and `rsync` (preventing host-auth snooping or SSH transfers), append structured events to `audit/blocked-commands.jsonl`, and exit `126`.
   - During post-run harvesting (`auditAndHarvestSandbox`), the host also verifies that neither workspace `.gitmodules` nor `audit/network.jsonl` referenced any blocked benchmark repo slug.
6. **Ephemeral `fx v0.0.18` State & Scrubbed Environment:**
   - Track A sets **both** `HOME` and `FX_HOME` (`0700` `.fx/` directory + `0600` `settings.json`), `FX_DISABLE_KEYCHAIN=1`, `FX_SKIP_ONBOARDING=1`, `FX_NO_OPEN_BROWSER=1`, `FX_AUTO_UPGRADE=0`, `FX_PROVIDER=bench`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, and strips host tokens (`GITHUB_TOKEN`, `GH_TOKEN`, `SSH_AUTH_SOCK`, `AWS_*`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, etc.).
7. **Post-Run Harvest, Integrity Audit & Sanitized Trace Telemetry (`runs/<run-id>/audit/`):**
   - Both Track A (`run`) and Track B (`sandbox-export`) automatically harvest the finished workspace cleanly back into `runs/<run-id>/workspace/`, export `audit/workspace.bundle` and `audit/git-commits.log`, harvest sanitized agent session traces, and write `audit/isolation-report.json` recording:
     - `execution_mode` (`"fx-automated"` | `"manual-interactive"`), `agent_preset` (`"fx.sh"` | `"agy"` | `"claude-code"` | `"codex"` | `"opencode"` | `"omp"` | `"generic"`)
     - `backend` (`podman` | `docker` | `local`), `container_enforced`, `container_image`
     - `initial_commit_sha`, `final_commit_sha`, `commit_count`, `root_commit_intact`
     - `remotes_found` and `zero_remotes`
     - `egress_allowed_count`, `egress_blocked_count`, `egress_allowed_hosts`, `egress_blocked_hosts`
     - `blocked_commands_count`, `blocked_commands`, `fx_doctor` (`version`, `pass_count`, `warn_count`, `fail_count`), and `integrity_passed` / `integrity_issues`
   - **Sanitized Session Traces & Token/Time Analytics (`audit/agent-traces/` & `audit/trace-summary.json`):**
     - Automatically scans the ephemeral sandbox `$HOME` before cleanup across `claude`, `codex`, `opencode`, `omp`, `gemini`, and `fx`, copying matched session logs into `audit/agent-traces/<agent>/...` while **strictly excluding all credential, auth, token, OAuth, `.env`, key, PEM, and `settings.json` files** (credentials never leave the ephemeral sandbox!).
     - Computes `audit/trace-summary.json` with deduplicated token counts (`total`, `output`, `thinking`, `input`, `cache_read`, `cache_creation`, main vs. subagent split, per-model breakdown), **active working time vs. wall-clock time** (capping idle pauses >10 min), turns, subagent count, and tool-call counts.
     - Backfill or re-harvest any kept sandbox (`--keep-sandbox`) anytime with `npm run cli -- harvest-traces <run-id> [--sandbox-home <dir>] [--runs-dir runs]`.
   - `npm run cli -- inspect <run-dir>` automatically attaches both `audit/isolation-report.json` and `audit/trace-summary.json` to `inspection.json` (and prints `reasoning_effort` on the `Model:` line when set via `--effort` / `--reasoning-effort` on `init-run`, `sandbox-start`, or `run`), and the Taste Review Gallery displays **Isolation & Anti-Cheat Audit Badges**, **Reasoning Effort**, **Tokens, Active Time, Words, and Code LOC** on Overview cards, the Comparison Matrix, and inside the Run Inspector (masking model names and reasoning effort in Blind Mode, and sanitizing host paths).

---

## 3. Track A — Automated `fx.sh` Runner + OpenAI-Compatible Endpoints

### Step 1: Build (or Refresh) the Sandbox Container Image

Build `litrpg-bench-fx-sandbox:latest` once (auto-detects `podman` or `docker`). Use `--no-cache` anytime to pull the freshest `fx`, `claude`, `codex`, `opencode`, `omp`, and `gemini` releases into the image:

```bash
node src/cli.ts sandbox-build
# Pull latest harness releases without cache or pick an explicit runtime/tag:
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

## 4. Track B — ToS-Compliant Interactive First-Party Agents (`agy`, `claude-code`, `codex`, `opencode`, `omp`)

Many flagship coding agents are accessed through first-party apps/CLIs and consumer subscriptions whose Terms of Service forbid headless credential automation or third-party token scraping. **Track B** gives you a 100% ToS-compliant, isolated workflow in three commands:

1. **`sandbox-start`** creates a fresh standalone git repository strictly outside `litrpg-bench` (seeded with ONLY `BRIEF.md`, `manifest.template.json`, `.gitignore`, and a recorded baseline commit), saves `runs/<run-id>/KICKOFF_PROMPT.txt` (outside the candidate's repo!), records `runs/<run-id>/audit/sandbox-session.json`, and creates a convenience `enter-sandbox.sh` script.
2. **You enter the sandbox (`sandbox-enter` or open `<sandbox_repo>` directly in your agent), log in interactively yourself**, and paste `KICKOFF_PROMPT.txt`. While it works, open a second terminal and run `node src/cli.ts watch runs/<run-id>` (which auto-discovers the active sandbox automatically!).
3. **`sandbox-export`** runs the full post-run integrity audit (root-commit ancestry, zero remotes, blocked-command & network audit logs, `execution_mode: "manual-interactive"`, `agent_preset`), exports `workspace/` + `audit/workspace.bundle` + `audit/isolation-report.json`, runs `inspectRun(..., { write: true })`, and cleans up the temp sandbox (unless `--keep-sandbox` is passed)—making the run appear seamlessly side-by-side with Track A `fx.sh` runs in the Taste Review Gallery!

### Agent-Tailored Kickoff Prompt Presets (`KICKOFF_PROMPT.txt`)

| `--agent` Preset | Default Prefix | Behavior |
| :--- | :--- | :--- |
| **`agy`** | `/swarm /goal` | Launches Antigravity's autonomous swarm/goal execution against `BRIEF.md` inside the isolated repo. |
| **`claude-code`** | `/goal` | Launches Claude Code's goal loop against `BRIEF.md` inside the isolated repo. |
| **`codex`** | `/goal` | Launches Codex's goal loop against `BRIEF.md` inside the isolated repo. |
| **`opencode`** | *(none)* | Clean autonomous goal prompt directing OpenCode to read `BRIEF.md`, build all 6 pillars, self-test, and commit locally. |
| **`omp`** | *(none)* | Clean autonomous goal prompt tailored for **Oh My Pi (`omp`)** to read `BRIEF.md`, build all 6 pillars, self-test, and commit locally. |
| **`generic`** | *(none)* | Agent-agnostic autonomous prompt (override any preset's prefix via `--prompt-prefix "<text>"`). |

### Step-by-Step Recipes for Each First-Party Agent

#### 1. Antigravity (`agy` + `/swarm /goal`)
```bash
# 1. Provision isolated standalone git sandbox + tailored /swarm /goal kickoff prompt
node src/cli.ts sandbox-start agy-gemini-std \
  --agent agy \
  --model gemini-4 \
  --provider google \
  --tier standard \
  --research-mode web

# 2. Enter the guarded local shell (prints KICKOFF_PROMPT.txt; or open the printed sandbox_repo path in agy)
node src/cli.ts sandbox-enter agy-gemini-std --print-prompt
# Inside the guarded shell: launch `agy`, log in interactively if needed, and paste KICKOFF_PROMPT.txt (/swarm /goal ...)

# 3. (Optional, second terminal) Watch live pillar progress, commits & anti-cheat alerts
node src/cli.ts watch runs/agy-gemini-std

# 4. When finished, audit & export into runs/agy-gemini-std/ (cleans up temp sandbox automatically)
node src/cli.ts sandbox-export agy-gemini-std
```

#### 2. Claude Code (`claude` + `/goal`) — Pre-Installed Inside Container!
```bash
# ON THE HOST: start container sandbox & drop straight into /workspace (--enter)
# Record thinking/reasoning level via --effort / --reasoning-effort (e.g. low, medium, high, xhigh, max)
node src/cli.ts sandbox-start claude-opus-std \
  --agent claude-code \
  --model claude-opus-4 \
  --provider anthropic \
  --effort max \
  --tier standard \
  --research-mode web \
  --isolation container \
  --enter

# INSIDE the container shell (/workspace):
#   1. Run `claude` (pre-installed inside the image) and authenticate interactively via your own account.
#   2. Paste the printed KICKOFF_PROMPT.txt (`/goal ...`).
#   3. When finished, quit `claude` and type `exit` to return to your host terminal.

# (Optional, second HOST terminal) Watch progress live:
node src/cli.ts watch runs/claude-opus-std

# BACK ON THE HOST (after `exit` from container shell): audit & export into runs/claude-opus-std/
node src/cli.ts sandbox-export claude-opus-std
```
*(Prefer your host-installed `claude` binary/login? Omit `--isolation container` to use the default `--isolation local` guarded shell.)*

#### 3. Codex (`codex` + `/goal`) — Pre-Installed Inside Container!
```bash
# ON THE HOST: container-isolated interactive shell (`codex` pre-installed, `--network=none` +
# host `egress.sock` allowing public web/GitHub skills & OpenAI HTTPS while host-gateway-blocking our benchmark repo)
node src/cli.ts sandbox-start codex-gpt5-std \
  --agent codex \
  --model gpt-5 \
  --provider openai \
  --tier standard \
  --research-mode web \
  --isolation container \
  --enter

# INSIDE the container shell (/workspace): run `codex`, log in interactively, paste KICKOFF_PROMPT.txt (`/goal ...`),
# then `exit` when done. (Or re-enter later with extra blocked domains/repos:
# `node src/cli.ts sandbox-enter codex-gpt5-std --isolation container --block-domain pastebin.com --block-repo org/private-eval --print-prompt`)

# BACK ON THE HOST (after `exit`): audit & export into runs/codex-gpt5-std/
node src/cli.ts sandbox-export codex-gpt5-std
```

#### 4. Oh My Pi (`omp`), OpenCode (`opencode`) & Gemini CLI (`gemini`) — Pre-Installed Inside Container!
```bash
# Oh My Pi (`--agent omp`), OpenCode (`--agent opencode`), or Gemini CLI (`--agent generic --provider google`):
npm run cli -- sandbox-start omp-std \
  --agent omp \
  --model claude-sonnet-4 \
  --tier standard \
  --research-mode web \
  --isolation container \
  --enter

# INSIDE the container shell (/workspace): launch `omp` (or `opencode` / `gemini` / `fx`),
# authenticate interactively, paste the printed KICKOFF_PROMPT.txt, then type `exit`.

# (Second HOST terminal) Watch live, then BACK ON THE HOST after `exit` run export:
npm run cli -- watch runs/omp-std
npm run cli -- sandbox-export omp-std
```

### Managing Running Sandbox Containers (`sandbox-list` & `sandbox-stop`)

Every benchmark container launched by Track A (`run`) or Track B (`sandbox-enter`) is tagged with `--label litrpg-bench=1` and `--label litrpg-bench.run_id=<run-id>` (and legacy `litrpg-bench-fx-sandbox` containers are discovered too). Inspect or stop running containers cleanly from any host terminal:

```bash
# List active benchmark containers + active sandbox-session.json runs
npm run cli -- sandbox-list
# Include stopped containers or output JSON:
npm run cli -- sandbox-list --all --json --runs-dir runs --runtime auto

# Stop all containers for a specific run ID (or pass a container ID / name):
npm run cli -- sandbox-stop claude-opus-std

# Stop (or force-kill) every running benchmark container:
npm run cli -- sandbox-stop --all
npm run cli -- sandbox-stop --all --force --runtime podman
```

> **Where to Run What (`Inside Container` vs. `Back on Host`):**
> - **Inside the sandbox shell (`/workspace`):** Run your chosen pre-installed agent CLI (`claude`, `codex`, `opencode`, `omp`, `gemini`, or `fx`), log in interactively, and paste `KICKOFF_PROMPT.txt`. `npm run cli` / `node src/cli.ts` is **not** inside `/workspace` because the host `litrpg-bench` repo is intentionally unmounted!
> - **Back on the host (after `exit`):** Run `npm run cli -- sandbox-export <run-id>` (and `watch` from a second host terminal) from your `litrpg-bench` checkout to audit commits/egress, harvest `workspace/`, and run `inspect`.
> - **Local vs. Container Mode in Track B:** `sandbox-start` defaults to `--isolation local` so host-installed tools (such as `agy`) and existing host logins work immediately inside a guarded subshell (`GIT_ALLOW_PROTOCOL=none`, `shim-bin` first on `PATH`, `GITHUB_TOKEN`/`GH_TOKEN`/`SSH_AUTH_SOCK` stripped). Pass `--isolation container` whenever using the pre-installed container harnesses (`claude`, `codex`, `opencode`, `omp`, `gemini`, `fx`) for full OS mount-namespace + `--network=none` + `egress.sock` enforcement!

---

## 5. Watching Runs Live via TUI

`litrpg-bench` supports three live execution UI modes for Track A plus an attachable standalone watcher (`src/tui.ts`) that works seamlessly across **both Track A and Track B**:

| Mode | Invocation | Best For |
| :--- | :--- | :--- |
| **Live Split-Pane Benchmark TUI *(Track A Default)*** | `node src/cli.ts run ... --ui tui` | Watching `fx ask` stream output in the left scrollable pane (`↑/↓` or `j/k` scroll, `p` pause/resume, `r` refresh, `q` quit) while monitoring the right `TELEMETRY & AUDIT` sidebar (live 6-pillar checklist, files/commits/words/anti-slop counts, emerald `CONTAINER` vs amber `LOCAL-SANDBOX` badge, and bright-red alerts on any blocked egress/command). Automatically adapts to compact layout on `<96`-col terminals and falls back cleanly on non-TTY stdout. |
| **Native `fx` Terminal / Interactive TUI** | `node src/cli.ts run ... --ui fx` *(or add `--interactive`)* | Raw `fx` terminal streaming, or with `--interactive`, launching `fx v0.0.18`'s native interactive TUI (`fx --no-additional-dirs --provider bench --model <id> --permission-mode <mode> "<prompt>"`) with the initial benchmark prompt already submitted. |
| **Plain Log Streaming** | `node src/cli.ts run ... --ui plain` | CI pipelines, non-TTY shells, or redirecting logs cleanly into files. |
| **Attachable Watcher (Track A & Track B)** | `node src/cli.ts watch runs/<run-id>` | Monitoring any active or completed run from a second terminal window. Automatically discovers active Track B sandboxes from `audit/sandbox-session.json` (no `--sandbox-dir` flag needed!), tails `audit/fx-transcript.log`, `audit/network.jsonl`, `audit/blocked-commands.jsonl`, `audit/isolation-report.json`, and live workspace metrics; supports `--sandbox-dir <dir>`, `--interval <ms>`, and `--once` single-frame snapshot. |

---

## 6. Honest Security Boundaries (`container` vs. `local`)

Security transparency matters. Know **exactly** what `--isolation container` guarantees compared to `--isolation local` across both tracks:

| Protection Vector | `container` Mode *(Track A Default — `podman` / `docker`)* | `local` Mode *(Track B Default / Track A Explicit Opt-In)* |
| :--- | :--- | :--- |
| **Agent Binary & Auth** | Pre-installs latest `fx`, `claude`, `codex`, `opencode`, `omp`, and `gemini` natively inside the container image (zero host binary mounts). Ephemeral `/fx-home` keeps interactive logins scoped to the sandbox. | Uses host-installed `fx` / `agy` / `claude` / `codex` / `opencode` / `omp` / `gemini` binaries and native host interactive logins. |
| **Host Filesystem & Sibling Runs Isolation** | **OS-Enforced** (mount namespace—`litrpg-bench`, sibling `runs/`, host `$HOME` do not exist inside container) | **Not OS-Enforced** (a script reading absolute host paths allowed by your UID can still access them) |
| **Network Isolation (`offline` & `web`)** | **Kernel-Enforced `--network=none`** (zero raw internet routes! `offline` mounts ONLY `llm.sock`; `web` mounts `egress.sock` allowing public web/GitHub skills while host-gateway-blocking our own benchmark repo, `--block-repo`, `--block-domain`, and private/loopback IPs—impossible to bypass via raw sockets) | Track A: best-effort `HTTP_PROXY`/`HTTPS_PROXY` (raw sockets ignoring proxy env vars are not firewall-blocked on host). Track B local: relies on host network + git/shim guardrails so native first-party OAuth/apps work seamlessly. |
| **API Key Protection** | **Zero API Keys Inside Container** (Track A injects `Authorization: Bearer` strictly on the host via `llm.sock`) | Track A injects Bearer auth on host TCP reverse proxy; Track B strips `GITHUB_TOKEN`/`GH_TOKEN`/`SSH_AUTH_SOCK` while preserving your native first-party interactive login. |
| **Fresh Standalone Git Repo Outside `litrpg-bench`** | Enforced (`repo/` mounted as `/workspace`, zero parent `.git`) | Enforced (`repo/` created under `--sandbox-root` outside `litrpg-bench`) |
| **Git Protocol & `PATH` Shims** | Enforced inside container env (`GIT_ALLOW_PROTOCOL=none` in `offline`, `https` in `web` blocking `file://`/`ssh://`) + baked-in `/opt/litrpg-shims` (`gh`/`ssh`/`scp`/`sftp`/`rsync`) | Enforced via scrubbed env & prepended `PATH` shims (direct `/usr/bin/ssh` or unsetting env in a subshell could bypass on host) |
| **Capabilities & Resource Caps** | **OS-Enforced** (`--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--memory`, `--cpus`, `--pids-limit`) | Not enforced by container runtime |
| **Post-Run Audit (`isolation-report.json`)** | Enforced (`container_enforced: true`, `execution_mode`, `agent_preset`, commit ancestry, zero-remotes, proxy & shim logs) | Enforced (`container_enforced: false` clearly flagged in report, TUI amber badge & Gallery badge) |

> **Recommendation:** For Track A (`fx.sh`), keep the default **`--isolation container`** (build once via `node src/cli.ts sandbox-build`, or pass `--auto-build`) for every serious cross-model comparison or `--permission-mode full-access` run. For Track B first-party interactive agents, start with `--isolation local` for frictionless ToS-compliant host logins inside a fresh standalone git + anti-clone sandbox, or add `--isolation container` when running containerized first-party CLIs.
