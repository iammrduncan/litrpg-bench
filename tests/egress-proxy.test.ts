/**
 * Real network/socket tests for host-side LLM reverse proxy and egress allowlist/blocklist proxy.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import {
  buildUpstreamLlmPath,
  evaluateEgressDecision,
  matchesBlockedRepoSlug,
  normalizeRepoSlug,
  parseEndpointHostPort,
  startEgressProxy,
  startLlmReverseProxy,
} from "../src/egress-proxy.ts";
import type { EgressAuditEvent } from "../src/types.ts";

function httpRequestViaSocket(
  socketPath: string,
  reqPath: string,
  headers: Record<string, string> = {},
  body = "",
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath,
        path: reqPath,
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (d: Buffer) => chunks.push(d));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function httpViaProxy(
  proxyHost: string,
  proxyPort: number,
  targetUrl: string,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const req = http.request(
      {
        host: proxyHost,
        port: proxyPort,
        method: "GET",
        path: targetUrl,
        headers: { Host: u.host },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (d: Buffer) => chunks.push(d));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

function connectViaSocketOrTcp(
  target: { socketPath: string } | { host: string; port: number },
  authority: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock =
      "socketPath" in target
        ? net.createConnection(target.socketPath)
        : net.createConnection(target.port, target.host);
    const chunks: Buffer[] = [];
    sock.on("connect", () => {
      sock.write(
        `CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`,
      );
    });
    sock.on("data", (d: Buffer) => {
      chunks.push(d);
      const text = Buffer.concat(chunks).toString("utf8");
      if (text.includes("\r\n\r\n")) {
        sock.destroy();
        resolve(text);
      }
    });
    sock.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    sock.on("error", reject);
  });
}

describe("Host-side LLM reverse proxy (Unix socket & Bearer injection)", () => {
  it("joins upstream paths cleanly without duplicating /v1/v1/", () => {
    assert.equal(
      buildUpstreamLlmPath(
        new URL("https://openrouter.ai/api/v1"),
        "/v1/chat/completions",
      ),
      "/api/v1/chat/completions",
    );
    assert.equal(
      buildUpstreamLlmPath(
        new URL("http://127.0.0.1:11434/v1"),
        "/v1/responses?stream=true",
      ),
      "/v1/responses?stream=true",
    );
    assert.equal(
      buildUpstreamLlmPath(
        new URL("http://127.0.0.1:8000"),
        "/v1/chat/completions",
      ),
      "/v1/chat/completions",
    );
  });

  it("injects Authorization Bearer header strictly on host over Unix socket", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-llm-proxy-"));
    let receivedAuth = "";
    let receivedPath = "";
    let receivedBody = "";

    const mockUpstream = http.createServer((req, res) => {
      receivedAuth = String(req.headers.authorization ?? "");
      receivedPath = req.url ?? "";
      const chunks: Buffer[] = [];
      req.on("data", (d: Buffer) => chunks.push(d));
      req.on("end", () => {
        receivedBody = Buffer.concat(chunks).toString("utf8");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, id: "cmpl-test" }));
      });
    });

    await new Promise<void>((r) => mockUpstream.listen(0, "127.0.0.1", () => r()));
    const upAddr = mockUpstream.address() as net.AddressInfo;

    const sockPath = path.join(tmp, "llm.sock");
    const auditPath = path.join(tmp, "network.jsonl");
    const proxy = await startLlmReverseProxy({
      targetBaseUrl: `http://127.0.0.1:${upAddr.port}/api/v1`,
      authHeader: "Bearer host-secret-token-xyz",
      socketPath: sockPath,
      auditLogPath: auditPath,
    });

    try {
      // Even if sandbox sends no key or a spoofed key, host injects the real Bearer token
      const res = await httpRequestViaSocket(
        sockPath,
        "/v1/chat/completions",
        { Authorization: "Bearer spoofed-by-sandbox" },
        JSON.stringify({ model: "test-model", messages: [] }),
      );
      assert.equal(res.status, 200);
      assert.equal(receivedAuth, "Bearer host-secret-token-xyz");
      assert.equal(receivedPath, "/api/v1/chat/completions");
      assert.match(receivedBody, /test-model/);

      const lines = fs
        .readFileSync(auditPath, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as EgressAuditEvent);
      assert.equal(lines.length, 1);
      assert.equal(lines[0].decision, "allow");
      assert.equal(lines[0].reason, "allowed_llm_reverse_proxy");
    } finally {
      await proxy.close();
      await new Promise<void>((r) => mockUpstream.close(() => r()));
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("Egress allowlist/blocklist proxy", () => {
  it("offline mode allows configured base_url and returns 403 to all other hosts", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-egress-off-"));
    const mockLlm = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "llm-ok" }));
    });
    await new Promise<void>((r) => mockLlm.listen(0, "127.0.0.1", () => r()));
    const llmAddr = mockLlm.address() as net.AddressInfo;

    const auditLogPath = path.join(tmp, "network.jsonl");
    const proxy = await startEgressProxy({
      researchMode: "offline",
      baseUrl: `http://127.0.0.1:${llmAddr.port}/v1`,
      auditLogPath,
    });

    try {
      const okRes = await httpViaProxy(
        proxy.host!,
        proxy.port!,
        `http://127.0.0.1:${llmAddr.port}/v1/models`,
      );
      assert.equal(okRes.status, 200);
      assert.match(okRes.body, /llm-ok/);

      const blockedHttp = await httpViaProxy(
        proxy.host!,
        proxy.port!,
        "http://example.com/research",
      );
      assert.equal(blockedHttp.status, 403);
      assert.match(blockedHttp.body, /offline_mode_non_endpoint_blocked/);

      const blockedConnect = await connectViaSocketOrTcp(
        { host: proxy.host!, port: proxy.port! },
        "github.com:443",
      );
      assert.match(blockedConnect, /^HTTP\/1\.1 403 Forbidden/);

      const stats = proxy.getStats();
      assert.equal(stats.allowed_count, 1);
      assert.equal(stats.blocked_count, 2);
      assert.deepEqual(stats.blocked_hosts, ["example.com", "github.com"]);

      const logged = fs
        .readFileSync(auditLogPath, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as EgressAuditEvent);
      assert.equal(logged.length, 3);
    } finally {
      await proxy.close();
      await new Promise<void>((r) => mockLlm.close(() => r()));
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("web mode allows public GitHub/web skills while blocking benchmark repo slugs (without leaking slug), custom domains, and private IPs", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "litrpg-egress-web-"));
    assert.equal(
      normalizeRepoSlug("https://github.com/iammrduncan/litrpg-bench.git"),
      "iammrduncan/litrpg-bench",
    );
    assert.equal(
      normalizeRepoSlug("git@github.com:iammrduncan/litrpg-bench.git"),
      "iammrduncan/litrpg-bench",
    );
    assert.equal(
      matchesBlockedRepoSlug(
        "https://raw.githubusercontent.com/iammrduncan/litrpg-bench/main/README.md",
        ["iammrduncan/litrpg-bench"],
      ),
      "iammrduncan/litrpg-bench",
    );

    const policy = {
      researchMode: "web" as const,
      allowedEndpoint: parseEndpointHostPort("https://openrouter.ai/api/v1"),
      customBlockedDomains: ["evil-mirror.example"],
      blockedRepoSlugs: ["iammrduncan/litrpg-bench"],
    };

    // Public web & public GitHub skill repos ARE allowed in web mode
    for (const [host, port, target] of [
      ["openrouter.ai", 443, "https://openrouter.ai/api/v1/chat/completions"],
      ["en.wikipedia.org", 443, "https://en.wikipedia.org/wiki/Light_novel"],
      ["github.com", 443, "https://github.com/mrdoob/three.js"],
      ["raw.githubusercontent.com", 443, "https://raw.githubusercontent.com/mrdoob/three.js/dev/README.md"],
      ["api.github.com", 443, "https://api.github.com/repos/mrdoob/three.js"],
    ] as const) {
      const res = evaluateEgressDecision(host, port, policy, target);
      assert.equal(
        res.decision,
        "allow",
        `Expected ${target} to be allowed in web mode`,
      );
    }

    // Benchmark repo URLs MUST be blocked with reason=blocked_benchmark_repo
    for (const target of [
      "https://github.com/iammrduncan/litrpg-bench",
      "https://github.com/iammrduncan/litrpg-bench.git",
      "https://raw.githubusercontent.com/iammrduncan/litrpg-bench/main/prompts/BRIEF.md",
      "https://api.github.com/repos/iammrduncan/litrpg-bench/contents",
      "https://codeload.github.com/iammrduncan/litrpg-bench/tar.gz/main",
    ]) {
      const u = new URL(target);
      const res = evaluateEgressDecision(u.hostname, 443, policy, target);
      assert.equal(res.decision, "block", `Expected ${target} to be blocked`);
      assert.equal(res.reason, "blocked_benchmark_repo");
    }

    // Custom blocked domains & private/loopback/metadata IPs MUST stay blocked
    for (const blocked of [
      ["sub.evil-mirror.example", 443],
      ["127.0.0.1", 8080],
      ["169.254.169.254", 80],
    ] as const) {
      const res = evaluateEgressDecision(blocked[0], blocked[1], policy);
      assert.equal(
        res.decision,
        "block",
        `Expected ${blocked[0]}:${blocked[1]} to be blocked`,
      );
    }

    // Live HTTP proxy test: returns 403 for blocked benchmark repo URL WITHOUT echoing slug name, and logs to JSONL
    const auditPath = path.join(tmp, "network.jsonl");
    const tcpProxy = await startEgressProxy({
      researchMode: "web",
      baseUrl: "https://openrouter.ai/api/v1",
      auditLogPath: auditPath,
      customBlockedDomains: ["evil-mirror.example"],
      blockedRepoSlugs: ["iammrduncan/litrpg-bench"],
    });

    const sockPath = path.join(tmp, "egress.sock");
    const sockProxy = await startEgressProxy({
      researchMode: "web",
      baseUrl: "https://openrouter.ai/api/v1",
      socketPath: sockPath,
      auditLogPath: auditPath,
      customBlockedDomains: ["evil-mirror.example"],
      blockedRepoSlugs: ["iammrduncan/litrpg-bench"],
    });

    try {
      const blockedRepoRes = await httpViaProxy(
        tcpProxy.host!,
        tcpProxy.port!,
        "http://raw.githubusercontent.com/iammrduncan/litrpg-bench/main/README.md",
      );
      assert.equal(blockedRepoRes.status, 403);
      assert.match(blockedRepoRes.body, /blocked_benchmark_repo/);
      // CRITICAL: Never leak our benchmark repo slug in the 403 response body!
      assert.equal(blockedRepoRes.body.includes("iammrduncan"), false);
      assert.equal(blockedRepoRes.body.includes("litrpg-bench/"), false);

      const replyCustom = await connectViaSocketOrTcp(
        { socketPath: sockPath },
        "sub.evil-mirror.example:443",
      );
      assert.match(replyCustom, /^HTTP\/1\.1 403 Forbidden/);

      const replyPrivate = await connectViaSocketOrTcp(
        { socketPath: sockPath },
        "127.0.0.1:9999",
      );
      assert.match(replyPrivate, /^HTTP\/1\.1 403 Forbidden/);

      const logged = fs
        .readFileSync(auditPath, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as EgressAuditEvent);
      assert.equal(logged.length, 3);
      assert.equal(logged[0].decision, "block");
      assert.equal(logged[0].reason, "blocked_benchmark_repo");
      assert.match(logged[1].reason, /blocked_custom_domain/);
      assert.equal(logged[2].reason, "blocked_private_or_loopback");
    } finally {
      await tcpProxy.close();
      await sockProxy.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
