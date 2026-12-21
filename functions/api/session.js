import { currentUser, json } from "../_lib/utils.js";

// GET /api/session — who am I, for the dashboard header.
export async function onRequestGet({ request, env }) {
  const user = await currentUser(request, env);
  if (!user) return json({ ok: false, signed_in: false }, 401);
  return json({
    ok: true,
    signed_in: true,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    consent: !!user.consent,
  });
}
