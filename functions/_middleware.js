// Gate for the how-to section.
// Every request passes through here: security headers first, then the gate.
// Anything under /how-tos/ needs a signed-in subscriber (same entry requirement
// and same subscriber list as Follower Hub — one signup covers both sites).

import { currentUser, redirect } from "./_lib/utils.js";

const GATED = [/^\/how-tos(\/|$)/];

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  // Collapse repeated slashes before anything else. Pages resolves `//how-tos/...` to the same
  // file, but the gate regex below only matches a single leading slash — so a doubled or tripled
  // slash used to serve gated articles (and their images) to anonymous visitors. Send those URLs
  // to the canonical path and gate that instead.
  const path = url.pathname.replace(/\/{2,}/g, "/");
  if (path !== url.pathname) {
    return redirect(path + (url.search || ""));
  }

  if (GATED.some((re) => re.test(path))) {
    const user = await currentUser(request, env);
    if (!user) {
      const back = encodeURIComponent(path + (url.search || ""));
      return redirect(`/signin?next=${back}`);
    }
  }

  const res = await next();

  const headers = new Headers(res.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-frame-options", "DENY");
  headers.set("permissions-policy", "geolocation=(), microphone=(), camera=(), interest-cohort=()");
  if (path.startsWith("/assets/")) {
    // Versioned URLs (?v=<content hash>) can be cached hard; anything else revalidates.
    headers.set(
      "cache-control",
      url.searchParams.has("v")
        ? "public, max-age=31536000, immutable"
        : "public, max-age=0, must-revalidate"
    );
  } else {
    headers.set("cache-control", "no-store");
  }
  return new Response(res.body, { status: res.status, headers });
}
