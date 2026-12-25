import { hasDatabaseUrl, getSessionUser, sendJson } from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }
  const dbReady = hasDatabaseUrl();
  if (!dbReady) {
    return sendJson(res, 200, { dbReady: false, user: null });
  }
  try {
    const user = await getSessionUser(req);
    return sendJson(res, 200, {
      dbReady: true,
      user: user ? { id: user.id, username: user.username, displayName: user.display_name } : null
    });
  } catch (err) {
    console.error("me error:", err);
    return sendJson(res, 200, { dbReady: true, user: null, warning: "Không đọc được phiên đăng nhập." });
  }
}