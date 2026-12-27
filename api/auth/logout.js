import { deleteSessionByRequest, clearSessionCookie, sendJson } from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    await deleteSessionByRequest(req);
  } catch (err) {
    console.error("logout error:", err);
  }
  clearSessionCookie(res);
  return sendJson(res, 200, { ok: true });
}