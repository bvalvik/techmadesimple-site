// Shared helpers for the Follower Hub Pages Functions.
// No external dependencies: WebCrypto only.

export const COOKIE = "fh_session";
export const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

export function redirect(location, headers = {}) {
  return new Response(null, { status: 302, headers: { location, ...headers } });
}

export function validEmail(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (s.length < 5 || s.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s);
}

export function clean(v, max = 80) {
  if (typeof v !== "string") return "";
  // Strip control characters, collapse whitespace, cap length.
  return v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function randomToken(bytes = 24) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function b64url(buf) {
  const s = btoa(String.fromCharCode(...new Uint8Array(buf)));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  return Uint8Array.from(atob(s + pad), (c) => c.charCodeAt(0));
}

async function key(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function sign(secret, payload) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  const data = new TextEncoder().encode(text);
  const sig = await crypto.subtle.sign("HMAC", await key(secret), data);
  return `${b64url(data)}.${b64url(sig)}`;
}

export async function unsign(secret, token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  try {
    const data = fromB64url(payload);
    const ok = await crypto.subtle.verify("HMAC", await key(secret), fromB64url(sig), data);
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}

export function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

export function sessionCookie(value, maxAge = MAX_AGE) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

/** Returns the subscriber row for this request, or null. */
export async function currentUser(request, env) {
  if (!env.SESSION_SECRET) return null;
  const raw = readCookie(request, COOKIE);
  if (!raw) return null;
  const claims = await unsign(env.SESSION_SECRET, raw);
  if (!claims || !claims.sub) return null;
  if (claims.exp && Date.now() > claims.exp) return null;
  const row = await env.DB.prepare(
    "SELECT id, first_name, last_name, email, consent, unsubscribed_at FROM subscribers WHERE id = ?"
  )
    .bind(claims.sub)
    .first();
  if (!row || row.unsubscribed_at) return null;
  return row;
}

/** Client IP and user agent, kept as the consent audit trail. */
export function requestMeta(request) {
  return {
    ip:
      request.headers.get("cf-connecting-ip") ||
      (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
      null,
    ua: clean(request.headers.get("user-agent") || "", 300) || null,
  };
}

/** Optional Cloudflare Turnstile check. Skipped when no secret is configured. */
export async function verifyTurnstile(request, env, token) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) body.append("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const out = await res.json().catch(() => ({}));
  return out.success === true;
}
