import {
  clean,
  json,
  randomToken,
  requestMeta,
  sessionCookie,
  sign,
  validEmail,
  verifyTurnstile,
  MAX_AGE,
} from "../_lib/utils.js";

// POST /api/signup — the entry form.
export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.json();
  } catch {
    return json({ ok: false, error: "Please send the form as JSON." }, 400);
  }

  // Honeypot: a real browser never fills this hidden field.
  if (clean(form.website, 10)) {
    return json({ ok: true, next: "/how-tos/" }); // silently accept, store nothing
  }

  // The D1 binding has not been attached to this deployment yet. Say so plainly
  // instead of throwing and showing the visitor a Cloudflare error page.
  if (!env.DB) {
    return json(
      {
        ok: false,
        error:
          "The sign-up form is not connected yet. Please try again shortly, or email help@techmadesimple.help and I will add you by hand.",
      },
      503
    );
  }

  const firstName = clean(form.first_name, 60);
  const lastName = clean(form.last_name, 60);
  const email = clean(form.email, 254).toLowerCase();

  if (!firstName) return json({ ok: false, error: "Please enter your first name." }, 400);
  if (!validEmail(email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);

  if (!(await verifyTurnstile(request, env, form.turnstile_token))) {
    return json({ ok: false, error: "The security check did not pass. Please try again." }, 400);
  }

  const consent = form.consent === true || form.consent === "yes" || form.consent === "on";
  const now = new Date().toISOString();
  const meta = requestMeta(request);

  const existing = await env.DB.prepare(
    "SELECT id, first_name, consent, unsubscribed_at FROM subscribers WHERE email = ?"
  )
    .bind(email)
    .first();

  if (existing) {
    // Returning visitor. The address is already on the list, so sign them in on this
    // device too. Sending them to a "welcome back" page without a cookie left anyone
    // who joined on a laptop unable to use the site from their phone.
    if (consent && !existing.consent) {
      await env.DB.prepare(
        "UPDATE subscribers SET consent = 1, consent_at = ?, updated_at = ?, unsubscribed_at = NULL WHERE id = ?"
      )
        .bind(now, now, existing.id)
        .run();
    }
    const returningCookie = await sign(env.SESSION_SECRET, {
      sub: existing.id,
      exp: Date.now() + MAX_AGE * 1000,
    });
    return json(
      { ok: true, returning: true, next: "/how-tos/" },
      200,
      { "set-cookie": sessionCookie(returningCookie) }
    );
  }

  const accessToken = randomToken();
  const unsubToken = randomToken();

  const result = await env.DB.prepare(
    `INSERT INTO subscribers
       (first_name, last_name, email, consent, consent_at, updated_at, source, ip, user_agent, access_token, unsub_token)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      firstName,
      lastName || null,
      email,
      consent ? 1 : 0,
      consent ? now : null,
      now,
      clean(form.source, 60) || null,
      meta.ip,
      meta.ua,
      accessToken,
      unsubToken
    )
    .run();

  const id = result.meta?.last_row_id;
  if (!id) return json({ ok: false, error: "Could not save your details. Please try again." }, 500);

  const cookie = await sign(env.SESSION_SECRET, { sub: id, exp: Date.now() + MAX_AGE * 1000 });

  return json(
    {
      ok: true,
      next: "/how-tos/",
      access_link: `/api/enter?k=${accessToken}`,
      unsubscribe_link: `/unsubscribe.html?t=${unsubToken}`,
    },
    200,
    { "set-cookie": sessionCookie(cookie) }
  );
}

// Anything other than POST.
export async function onRequestGet() {
  return json({ ok: false, error: "Method not allowed." }, 405);
}
