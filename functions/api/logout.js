import { clearCookie, json } from "../_lib/utils.js";

// POST /api/logout
export async function onRequestPost() {
  return json({ ok: true }, 200, { "set-cookie": clearCookie() });
}

export async function onRequestGet() {
  return json({ ok: false, error: "Method not allowed." }, 405);
}
