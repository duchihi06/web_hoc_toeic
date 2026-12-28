import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, recordVisitorPing, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!hasDatabaseUrl()) return sendJson(res, 200, { ok: false });

  try {
    const body = await readJsonBody(req);
    const user = await getSessionUser(req).catch(() => null);
    await recordVisitorPing({
      visitorId: body.visitorId,
      username: user ? user.username : null,
      view: body.view || "dashboard"
    });
    metric("track.ping", 1, { visitor_type: user ? "registered" : "guest" });
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error("track error:", err);
    return sendJson(res, 200, { ok: false });
  }
}