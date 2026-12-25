import {
  SESSION_COOKIE_NAME,
  hasDatabaseUrl,
  ensureSchema,
  parseCookies,
  hashToken,
  clearSessionCookie,
  sendJson
} from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }
  try {
    if (hasDatabaseUrl()) {
      const cookies = parseCookies(req.headers.cookie || "");
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        const sql = await ensureSchema();
        await sql`DELETE FROM sessions WHERE token_hash = ${hashToken(rawToken)}`;
      }
    }
  } catch (err) {
    console.error("logout error:", err);
  }
  clearSessionCookie(res);
  return sendJson(res, 200, { ok: true });
}