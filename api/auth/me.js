import { hasDatabaseUrl, getStorageBackendName, getSessionUser, isAdminUser, sendJson } from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const dbReady = hasDatabaseUrl();
  const storage = getStorageBackendName();
  if (!dbReady) {
    return sendJson(res, 200, { dbReady: false, storage, user: null });
  }
  try {
    const user = await getSessionUser(req);
    return sendJson(res, 200, {
      dbReady: true,
      storage,
      user: user ? { id: user.id, username: user.username, displayName: user.displayName, isAdmin: isAdminUser(user) } : null
    });
  } catch (err) {
    console.error("me error:", err);
    return sendJson(res, 200, { dbReady: true, storage, user: null, warning: "Không đọc được phiên đăng nhập." });
  }
}