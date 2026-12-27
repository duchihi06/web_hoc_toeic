import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, getUserProgress, saveUserProgress, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  const startedAt = performance.now();
  const methodTag = req.method === "GET" ? "get" : req.method === "PUT" || req.method === "POST" ? "put" : "other";

  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });

  let user;
  try {
    user = await getSessionUser(req);
  } catch (err) {
    console.error("progress auth error:", err);
    metric("progress.synced", 1, { method: methodTag, outcome: "auth_error" });
    return sendJson(res, 500, { error: "Lỗi xác thực tài khoản." });
  }
  if (!user) return sendJson(res, 401, { error: "Bạn chưa đăng nhập." });

  try {
    if (req.method === "GET") {
      const data = await getUserProgress(user);
      metric("progress.synced", 1, { method: "get", outcome: "success" });
      metric("progress.duration_ms", performance.now() - startedAt, { method: "get", outcome: "success" });
      return sendJson(res, 200, data);
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = await readJsonBody(req);
      const savedAt = await saveUserProgress(user, body);
      metric("progress.synced", 1, { method: "put", outcome: "success" });
      metric("progress.duration_ms", performance.now() - startedAt, { method: "put", outcome: "success" });
      return sendJson(res, 200, { ok: true, savedAt });
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error("progress error:", err);
    metric("progress.synced", 1, { method: methodTag, outcome: "error" });
    metric("progress.duration_ms", performance.now() - startedAt, { method: methodTag, outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi lưu/tải tiến trình." });
  }
}