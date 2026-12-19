/**
 * BetaChat — Cloudflare Pages ADVANCED-MODE worker (v89, route A for drag-and-drop).
 *
 * WHY THIS FILE EXISTS
 *   Cloudflare's dashboard drag-and-drop uploader cannot compile a `functions/`
 *   directory, so `functions/api/[[path]].js` only deploys with Wrangler.
 *   A root `_worker.js` IS supported by both Wrangler and drag-and-drop, and in
 *   advanced mode it receives every request — so the same proxy runs, and static
 *   assets are served through env.ASSETS.
 *
 *   browser → POST /api/<name> → this worker → https://betachatvt.netlify.app/.netlify/functions/<name>
 *
 * RULES OF THIS FILE
 *   • Transport only, never authorization: every handler verifies the Firebase ID token.
 *   • Not an open proxy: fixed https upstream, exact 13-name allowlist, POST only.
 *   • No secrets. Nothing from the Netlify environment is copied here.
 *
 * KEEP IN SYNC: the guards below are the same ones in functions/api/[[path]].js.
 * verify-v89.cjs fails if the two allowlists or constants ever diverge.
 */

const ALLOWED = new Set([
  "media-sign",
  "media-delete",
  "media-migrate",
  "resolve-email",
  "claim-key",
  "owner-tools",
  "audit-log",
  "send-scheduled-broadcasts",
  "send-notification",
  "admin-block",
  "bot-ai-reply",
  "link-preview",
  "owner-delete"
]);

const DEFAULT_UPSTREAM = "https://betachatvt.netlify.app";
const MAX_BODY_BYTES = 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 55000;

function json(status, data, extra) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  if (extra) for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(JSON.stringify(data), { status, headers });
}

function withStaticSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("x-frame-options", "DENY");
  headers.set(
    "content-security-policy-report-only",
    "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function upstreamBase(env) {
  const raw = (env && env.BETACHAT_UPSTREAM) || DEFAULT_UPSTREAM;
  let url;
  try {
    url = new URL(String(raw).trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !url.hostname) return null;
  if (url.username || url.password) return null;
  if (url.pathname !== "/" || url.search || url.hash) return null;
  return url.origin;
}

function clientIp(request) {
  const direct = request.headers.get("cf-connecting-ip");
  if (direct) return direct.trim();
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0].trim() || "";
}

async function proxyApi(request, env, url, name) {
  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed" }, { allow: "POST" });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return json(403, { error: "Bad origin" });

  if (!ALLOWED.has(name)) return json(404, { error: "Not found" });

  const base = upstreamBase(env);
  if (!base) {
    console.error("betachat worker: invalid BETACHAT_UPSTREAM");
    return json(500, { error: "Proxy misconfigured" });
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared && declared > MAX_BODY_BYTES) return json(413, { error: "Payload too large" });

  let body;
  try {
    body = await request.arrayBuffer();
  } catch {
    return json(400, { error: "Bad request" });
  }
  if (body.byteLength > MAX_BODY_BYTES) return json(413, { error: "Payload too large" });

  const headers = new Headers();
  headers.set("content-type", request.headers.get("content-type") || "application/json");
  const accept = request.headers.get("accept");
  if (accept) headers.set("accept", accept);
  headers.set("x-forwarded-proto", "https");
  const ip = clientIp(request);
  if (ip) {
    headers.set("x-forwarded-for", ip);
    headers.set("x-real-ip", ip);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetch(`${base}/.netlify/functions/${name}`, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timer);
    if (err && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return json(504, { error: "Upstream timeout" });
    }
    console.error("betachat worker: upstream fetch failed", err && err.message);
    return json(502, { error: "Upstream unavailable" });
  }
  clearTimeout(timer);

  const out = new Headers();
  out.set("content-type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
  out.set("cache-control", "no-store");
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const rest = url.pathname.slice("/api/".length);
      const segments = rest.split("/").filter(Boolean);
      if (segments.length !== 1) return json(404, { error: "Not found" });
      return proxyApi(request, env, url, segments[0]);
    }

    // Everything else is the existing static site — untouched.
    if (!env || !env.ASSETS) return new Response("Not found", { status: 404 });
    const assetResponse = await env.ASSETS.fetch(request);
    return withStaticSecurityHeaders(assetResponse);
  }
};
