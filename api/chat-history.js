import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, getChatHistory, appendChatMessages, clearChatHistory, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  const startedAt = performance.now();
  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });

  const user = await getSessionUser(req).catch(() => null);
  if (!user) return sendJson(res, 401, { error: "Bạn chưa đăng nhập." });

  try {
    if (req.method === "GET") {
      const messages = await getChatHistory(user, 60);
      metric("chat_history.op", 1, { method: "get", outcome: "success" });
      metric("chat_history.duration_ms", performance.now() - startedAt, { method: "get" });
      return sendJson(res, 200, { messages });
    }
    if (req.method === "POST" || req.method === "PUT") {
      const body = await readJsonBody(req);
      await appendChatMessages(user, body.messages || []);
      metric("chat_history.op", 1, { method: "put", outcome: "success" });
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "DELETE") {
      await clearChatHistory(user);
      metric("chat_history.op", 1, { method: "delete", outcome: "success" });
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error("chat-history error:", err);
    metric("chat_history.op", 1, { method: req.method?.toLowerCase() || "other", outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi xử lý lịch sử chat." });
  }
}