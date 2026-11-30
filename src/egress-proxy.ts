/**
 * Zero-dependency host-side proxies for litrpg-bench:
 *
 * 1. `startLlmReverseProxy`: listens on a Unix domain socket (`llm.sock` for `--network=none`
 *    containers) OR localhost TCP, forwards OpenAI-compatible requests to the user's configured
 *    `base_url` (HTTP or HTTPS), and injects `Authorization: Bearer <key>` strictly on the host
 *    so real API keys NEVER enter the candidate sandbox.
 * 2. `startEgressProxy`: HTTP + HTTPS `CONNECT` allowlist/blocklist proxy (Unix socket or TCP):
 *    - `offline` mode: allows ONLY the configured LLM endpoint host:port; returns 403 to all others.
 *    - `web` mode: allows public web & public GitHub access (so agents can research & pull open-source
 *      skills/craft references) while hard-blocking:
 *        (a) any configured benchmark repo slugs (`blockedRepoSlugs`, kept strictly in host memory —
 *            NEVER leaked into container env, prompts, or 403 response bodies!),
 *        (b) custom `--block-domain` entries, and
 *        (c) private/loopback/link-local SSRF addresses (except explicitly allowed endpoints).
 *    - Logs every allow/block decision as JSONL to `audit/network.jsonl`.
 */

import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import path from "node:path";

import { utcNowIso } from "./config.ts";
import type { EgressAuditEvent, ResearchMode } from "./types.ts";

/**
 * Default web-mode domain blocklist (empty by default so public GitHub / web skill discovery
 * works in `web` mode; SSRF private/loopback ranges, host-only `blockedRepoSlugs`, and
 * user `--block-domain` entries are always enforced).
 */
export const DEFAULT_WEB_BLOCKED_HOSTS: readonly string[] = [];

export interface ParsedEndpoint {
  host: string;
  port: number;
  protocol: string;
}

export function normalizeHost(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Normalize a git repository URL or `owner/repo` slug into lowercase `owner/repo`.
 * Returns `null` if input cannot be normalized safely.
 */
export function normalizeRepoSlug(raw: string): string | null {
  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Strip SSH scp-like prefix (git@github.com:owner/repo.git)
  const sshMatch = /^[^@\s]+@[^:\s]+:(.+)$/.exec(cleaned);
  if (sshMatch) {
    cleaned = sshMatch[1];
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)) {
    try {
      cleaned = new URL(cleaned).pathname;
    } catch {
      return null;
    }
  }

  cleaned = cleaned.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return null;

  // Handle GitHub API paths like `repos/owner/repo`
  const slug =
    parts[0].toLowerCase() === "repos" && parts.length >= 3
      ? `${parts[1]}/${parts[2]}`
      : `${parts[0]}/${parts[1]}`;

  const lower = slug.toLowerCase();
  if (!/^[a-z0-9._-]+\/[a-z0-9._-]+$/.test(lower)) {
    return null;
  }
  return lower;
}

/**
 * Check whether an HTTP URL/path references any host-only blocked `owner/repo` slug.
 */
export function matchesBlockedRepoSlug(
  targetUrlOrPath: string,
  blockedRepoSlugs: readonly string[],
): string | null {
  if (!targetUrlOrPath || blockedRepoSlugs.length === 0) return null;
  let candidate = targetUrlOrPath;
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // Keep raw string if percent-encoding is malformed
  }
  const lower = candidate.toLowerCase();

  for (const rawSlug of blockedRepoSlugs) {
    const slug = normalizeRepoSlug(rawSlug);
    if (!slug) continue;
    const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const slugRe = new RegExp(
      `(?:^|/)${escaped}(?:$|/|\\?|#|\\.git\\b|\\.tar\\b|\\.zip\\b)`,
      "i",
    );
    if (slugRe.test(lower)) {
      return slug;
    }
  }
  return null;
}

export function parseEndpointHostPort(rawUrl: string): ParsedEndpoint {
  const parsed = new URL(rawUrl);
  const protocol = parsed.protocol.toLowerCase();
  const host = normalizeHost(parsed.hostname);
  const defaultPort = protocol === "https:" ? 443 : 80;
  const port = parsed.port ? Number(parsed.port) : defaultPort;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid endpoint URL: ${rawUrl}`);
  }
  return { host, port, protocol };
}

export function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = normalizeHost(rawHost);
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "host.docker.internal" ||
    host === "host.containers.internal" ||
    host === "::1" ||
    host === "::" ||
    host === "0.0.0.0"
  ) {
    return true;
  }

  if (host.includes(":")) {
    const lower = host.toLowerCase();
    if (
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:192.168.") ||
      lower.startsWith("::ffff:169.254.")
    ) {
      return true;
    }
    return false;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function matchesDomainList(host: string, domains: readonly string[]): string | null {
  const norm = normalizeHost(host);
  for (const rawDomain of domains) {
    const d = normalizeHost(rawDomain);
    if (!d) continue;
    if (norm === d || norm.endsWith(`.${d}`)) {
      return d;
    }
  }
  return null;
}

export interface EgressPolicy {
  researchMode: ResearchMode;
  allowedEndpoint: ParsedEndpoint;
  additionalAllowedEndpoints?: ParsedEndpoint[];
  blockedHosts?: readonly string[];
  customBlockedDomains?: readonly string[];
  /** Host-only normalized `owner/repo` slugs blocked at the gateway without leaking slug names. */
  blockedRepoSlugs?: readonly string[];
}

export interface EgressDecision {
  decision: "allow" | "block";
  reason: string;
}

export function evaluateEgressDecision(
  host: string,
  port: number,
  policy: EgressPolicy,
  targetUrlOrPath?: string,
): EgressDecision {
  const normHost = normalizeHost(host);

  const allowedList = [
    policy.allowedEndpoint,
    ...(policy.additionalAllowedEndpoints ?? []),
  ];
  for (const ep of allowedList) {
    if (normHost === ep.host && port === ep.port) {
      return { decision: "allow", reason: "allowed_llm_endpoint" };
    }
  }

  if (policy.researchMode === "offline") {
    return {
      decision: "block",
      reason: "offline_mode_non_endpoint_blocked",
    };
  }

  // Host-only benchmark repo slug check (NEVER echo the matched slug back to the sandbox!)
  if (
    targetUrlOrPath &&
    policy.blockedRepoSlugs &&
    policy.blockedRepoSlugs.length > 0 &&
    matchesBlockedRepoSlug(targetUrlOrPath, policy.blockedRepoSlugs)
  ) {
    return {
      decision: "block",
      reason: "blocked_benchmark_repo",
    };
  }

  const defaultBlocked = policy.blockedHosts ?? DEFAULT_WEB_BLOCKED_HOSTS;
  const hostMatch = matchesDomainList(normHost, defaultBlocked);
  if (hostMatch) {
    return {
      decision: "block",
      reason: `blocked_host:${hostMatch}`,
    };
  }

  const customDomains = policy.customBlockedDomains ?? [];
  const customMatch = matchesDomainList(normHost, customDomains);
  if (customMatch) {
    return {
      decision: "block",
      reason: `blocked_custom_domain:${customMatch}`,
    };
  }

  if (isPrivateOrLoopbackHost(normHost)) {
    return {
      decision: "block",
      reason: "blocked_private_or_loopback",
    };
  }

  return { decision: "allow", reason: "allowed_web_research" };
}

function ensureAuditLogFile(auditLogPath?: string): void {
  if (!auditLogPath) return;
  fs.mkdirSync(path.dirname(auditLogPath), { recursive: true });
  if (!fs.existsSync(auditLogPath)) {
    fs.writeFileSync(auditLogPath, "", "utf8");
  }
}

function appendAuditEvent(
  event: EgressAuditEvent,
  auditLogPath?: string,
  onEvent?: (ev: EgressAuditEvent) => void,
): void {
  if (auditLogPath) {
    try {
      fs.appendFileSync(auditLogPath, `${JSON.stringify(event)}\n`, "utf8");
    } catch {
      // Keep proxy resilient during teardown
    }
  }
  onEvent?.(event);
}

/**
 * Join incoming proxy path (e.g. `/v1/chat/completions`) onto target base URL cleanly
 * without duplicating `/v1/v1/`.
 */
export function buildUpstreamLlmPath(
  targetBaseUrl: URL,
  incomingReqUrl: string,
): string {
  const incoming = new URL(incomingReqUrl || "/", "http://127.0.0.1");
  const basePath = targetBaseUrl.pathname.replace(/\/+$/, "");
  let suffix = incoming.pathname;

  if (basePath && basePath !== "/") {
    if (suffix === "/v1" || suffix.startsWith("/v1/")) {
      suffix = suffix.slice(3) || "/";
    }
    if (!suffix.startsWith("/")) {
      suffix = `/${suffix}`;
    }
    return `${basePath}${suffix}${incoming.search}`;
  }

  return `${suffix}${incoming.search}`;
}

export interface StartLlmReverseProxyOptions {
  targetBaseUrl: string;
  authHeader?: string;
  socketPath?: string;
  bindHost?: string;
  bindPort?: number;
  auditLogPath?: string;
  onEvent?: (event: EgressAuditEvent) => void;
}

export interface LlmReverseProxyHandle {
  url: string | null;
  socketPath: string | null;
  host: string | null;
  port: number | null;
  getEvents: () => EgressAuditEvent[];
  close: () => Promise<void>;
}

/**
 * Host-side reverse proxy dedicated exclusively to the configured OpenAI-compatible endpoint.
 * Injects `Authorization` strictly on the host so API keys never enter the candidate sandbox.
 */
export async function startLlmReverseProxy(
  options: StartLlmReverseProxyOptions,
): Promise<LlmReverseProxyHandle> {
  const targetUrl = new URL(options.targetBaseUrl);
  const targetEp = parseEndpointHostPort(options.targetBaseUrl);
  const isHttps = targetUrl.protocol === "https:";
  ensureAuditLogFile(options.auditLogPath);

  const events: EgressAuditEvent[] = [];
  const activeSockets = new Set<net.Socket>();

  const server = http.createServer((req, res) => {
    const upstreamPath = buildUpstreamLlmPath(targetUrl, req.url ?? "/");

    const ev: EgressAuditEvent = {
      timestamp: utcNowIso(),
      method: req.method ?? "POST",
      host: targetEp.host,
      port: targetEp.port,
      decision: "allow",
      reason: "allowed_llm_reverse_proxy",
      target: `${targetUrl.origin}${upstreamPath}`,
    };
    events.push(ev);
    appendAuditEvent(ev, options.auditLogPath, options.onEvent);

    const forwardHeaders: http.OutgoingHttpHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (
        lower === "host" ||
        lower === "connection" ||
        lower === "proxy-connection" ||
        lower === "proxy-authorization" ||
        lower === "authorization"
      ) {
        continue;
      }
      forwardHeaders[key] = value;
    }
    forwardHeaders.host = targetUrl.host;
    if (options.authHeader) {
      forwardHeaders.authorization = options.authHeader;
    }

    const transport = isHttps ? https : http;
    const upstreamReq = transport.request(
      {
        hostname: targetUrl.hostname,
        port: targetEp.port,
        method: req.method,
        path: upstreamPath,
        headers: forwardHeaders,
      },
      (upRes) => {
        res.writeHead(upRes.statusCode ?? 502, upRes.headers);
        upRes.pipe(res);
      },
    );

    upstreamReq.on("error", (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
      }
      res.end(
        JSON.stringify({
          error: "LLM upstream request failed",
          detail: err.message,
        }),
      );
    });

    req.pipe(upstreamReq);
  });

  server.on("connection", (sock) => {
    activeSockets.add(sock);
    sock.on("close", () => activeSockets.delete(sock));
  });

  if (options.socketPath) {
    fs.mkdirSync(path.dirname(options.socketPath), { recursive: true });
    if (fs.existsSync(options.socketPath)) {
      fs.unlinkSync(options.socketPath);
    }
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.socketPath, () => {
        server.off("error", reject);
        resolve();
      });
    });
    fs.chmodSync(options.socketPath, 0o666);

    return {
      url: null,
      socketPath: options.socketPath,
      host: null,
      port: null,
      getEvents: () => [...events],
      close: async () => {
        for (const s of activeSockets) s.destroy();
        activeSockets.clear();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        if (options.socketPath && fs.existsSync(options.socketPath)) {
          try {
            fs.unlinkSync(options.socketPath);
          } catch {
            // ignore
          }
        }
      },
    };
  }

  const bindHost = options.bindHost ?? "127.0.0.1";
  const bindPort = options.bindPort ?? 0;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(bindPort, bindHost, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to resolve bound LLM reverse proxy address");
  }

  return {
    url: `http://${addr.address}:${addr.port}/v1`,
    socketPath: null,
    host: addr.address,
    port: addr.port,
    getEvents: () => [...events],
    close: async () => {
      for (const s of activeSockets) s.destroy();
      activeSockets.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

export interface StartEgressProxyOptions {
  researchMode: ResearchMode;
  baseUrl: string;
  socketPath?: string;
  bindHost?: string;
  bindPort?: number;
  auditLogPath?: string;
  customBlockedDomains?: string[];
  /** Host-only `owner/repo` slugs blocked without leaking names into the sandbox. */
  blockedRepoSlugs?: string[];
  additionalAllowedEndpoints?: ParsedEndpoint[];
  onEvent?: (event: EgressAuditEvent) => void;
}

export interface EgressProxyStats {
  allowed_count: number;
  blocked_count: number;
  allowed_hosts: string[];
  blocked_hosts: string[];
}

export interface EgressProxyHandle {
  url: string | null;
  socketPath: string | null;
  host: string | null;
  port: number | null;
  getEvents: () => EgressAuditEvent[];
  getStats: () => EgressProxyStats;
  close: () => Promise<void>;
}

function parseConnectAuthority(authority: string): { host: string; port: number } | null {
  const trimmed = authority.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("[")) {
    const endBracket = trimmed.indexOf("]");
    if (endBracket < 0) return null;
    const host = trimmed.slice(1, endBracket);
    const portStr = trimmed.slice(endBracket + 1).replace(/^:/, "");
    const port = portStr ? Number(portStr) : 443;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host: normalizeHost(host), port };
  }

  const lastColon = trimmed.lastIndexOf(":");
  if (lastColon < 0) {
    return { host: normalizeHost(trimmed), port: 443 };
  }
  const host = normalizeHost(trimmed.slice(0, lastColon));
  const port = Number(trimmed.slice(lastColon + 1));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}

export async function startEgressProxy(
  options: StartEgressProxyOptions,
): Promise<EgressProxyHandle> {
  const allowedEndpoint = parseEndpointHostPort(options.baseUrl);
  ensureAuditLogFile(options.auditLogPath);

  const normalizedRepos = Array.from(
    new Set(
      (options.blockedRepoSlugs ?? [])
        .map((s) => normalizeRepoSlug(s))
        .filter((s): s is string => s !== null),
    ),
  );

  const policy: EgressPolicy = {
    researchMode: options.researchMode,
    allowedEndpoint,
    additionalAllowedEndpoints: options.additionalAllowedEndpoints,
    blockedHosts: DEFAULT_WEB_BLOCKED_HOSTS,
    customBlockedDomains: options.customBlockedDomains ?? [],
    blockedRepoSlugs: normalizedRepos,
  };

  const events: EgressAuditEvent[] = [];
  const activeSockets = new Set<net.Socket>();

  const record = (event: EgressAuditEvent): void => {
    events.push(event);
    appendAuditEvent(event, options.auditLogPath, options.onEvent);
  };

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? "";
    let targetUrl: URL;
    try {
      targetUrl =
        rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
          ? new URL(rawUrl)
          : new URL(rawUrl, `http://${req.headers.host ?? "invalid.local"}`);
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid proxy request URL" }));
      return;
    }

    const targetHost = normalizeHost(targetUrl.hostname);
    const targetPort = targetUrl.port
      ? Number(targetUrl.port)
      : targetUrl.protocol === "https:"
        ? 443
        : 80;

    const evalRes = evaluateEgressDecision(
      targetHost,
      targetPort,
      policy,
      targetUrl.toString(),
    );
    record({
      timestamp: utcNowIso(),
      method: req.method ?? "GET",
      host: targetHost,
      port: targetPort,
      decision: evalRes.decision,
      reason: evalRes.reason,
      target: targetUrl.toString(),
    });

    if (evalRes.decision === "block") {
      res.writeHead(403, {
        "Content-Type": "application/json",
        "X-LitRPG-Bench-Policy": evalRes.reason,
      });
      res.end(
        JSON.stringify({
          error: "Blocked by litrpg-bench egress policy",
          host: targetHost,
          port: targetPort,
          reason: evalRes.reason,
          research_mode: options.researchMode,
        }),
      );
      return;
    }

    const forwardHeaders: http.OutgoingHttpHeaders = { ...req.headers };
    delete forwardHeaders["proxy-connection"];
    delete forwardHeaders["proxy-authorization"];

    const transport = targetUrl.protocol === "https:" ? https : http;
    const upstream = transport.request(
      {
        hostname: targetHost,
        port: targetPort,
        method: req.method,
        path: `${targetUrl.pathname}${targetUrl.search}`,
        headers: forwardHeaders,
      },
      (upRes) => {
        res.writeHead(upRes.statusCode ?? 502, upRes.headers);
        upRes.pipe(res);
      },
    );

    upstream.on("error", (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
      }
      res.end(
        JSON.stringify({
          error: "Upstream connection failed",
          detail: err.message,
        }),
      );
    });

    req.pipe(upstream);
  });

  server.on("connection", (socket) => {
    activeSockets.add(socket);
    socket.on("close", () => {
      activeSockets.delete(socket);
    });
  });

  server.on("connect", (req, clientSocket, head) => {
    activeSockets.add(clientSocket);
    clientSocket.on("close", () => {
      activeSockets.delete(clientSocket);
    });

    const parsed = parseConnectAuthority(req.url ?? "");
    if (!parsed) {
      clientSocket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }

    const evalRes = evaluateEgressDecision(parsed.host, parsed.port, policy);
    record({
      timestamp: utcNowIso(),
      method: "CONNECT",
      host: parsed.host,
      port: parsed.port,
      decision: evalRes.decision,
      reason: evalRes.reason,
      target: `${parsed.host}:${parsed.port}`,
    });

    if (evalRes.decision === "block") {
      clientSocket.end(
        "HTTP/1.1 403 Forbidden\r\n" +
          "Content-Type: text/plain\r\n" +
          `X-LitRPG-Bench-Policy: ${evalRes.reason}\r\n` +
          "Connection: close\r\n\r\n" +
          `Blocked by litrpg-bench egress policy: ${evalRes.reason}\n`,
      );
      return;
    }

    const upstream = net.connect(parsed.port, parsed.host, () => {
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });

    activeSockets.add(upstream);
    upstream.on("close", () => {
      activeSockets.delete(upstream);
    });

    upstream.on("error", (err) => {
      if (!clientSocket.destroyed) {
        clientSocket.end(
          `HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n${err.message}\n`,
        );
      }
    });

    clientSocket.on("error", () => {
      if (!upstream.destroyed) {
        upstream.destroy();
      }
    });
  });

  const getStats = (): EgressProxyStats => {
    const allowedHosts = new Set<string>();
    const blockedHosts = new Set<string>();
    let allowedCount = 0;
    let blockedCount = 0;
    for (const ev of events) {
      if (ev.decision === "allow") {
        allowedCount += 1;
        allowedHosts.add(ev.host);
      } else {
        blockedCount += 1;
        blockedHosts.add(ev.host);
      }
    }
    return {
      allowed_count: allowedCount,
      blocked_count: blockedCount,
      allowed_hosts: Array.from(allowedHosts).sort(),
      blocked_hosts: Array.from(blockedHosts).sort(),
    };
  };

  if (options.socketPath) {
    fs.mkdirSync(path.dirname(options.socketPath), { recursive: true });
    if (fs.existsSync(options.socketPath)) {
      fs.unlinkSync(options.socketPath);
    }
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.socketPath, () => {
        server.off("error", reject);
        resolve();
      });
    });
    fs.chmodSync(options.socketPath, 0o666);

    return {
      url: null,
      socketPath: options.socketPath,
      host: null,
      port: null,
      getEvents: () => [...events],
      getStats,
      close: async () => {
        for (const sock of activeSockets) sock.destroy();
        activeSockets.clear();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        if (options.socketPath && fs.existsSync(options.socketPath)) {
          try {
            fs.unlinkSync(options.socketPath);
          } catch {
            // ignore
          }
        }
      },
    };
  }

  const bindHost = options.bindHost ?? "127.0.0.1";
  const bindPort = options.bindPort ?? 0;

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(bindPort, bindHost, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to resolve bound egress proxy address");
  }

  return {
    url: `http://${addr.address}:${addr.port}`,
    socketPath: null,
    host: addr.address,
    port: addr.port,
    getEvents: () => [...events],
    getStats,
    close: async () => {
      for (const sock of activeSockets) {
        sock.destroy();
      }
      activeSockets.clear();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
