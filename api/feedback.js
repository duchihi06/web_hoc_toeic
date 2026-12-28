import { metric } from "@vercel/functions";
import {
  hasDatabaseUrl,
  getSessionUser,
  isAdminUser,
  addFeedback,
  getAllFeedback,
  markFeedbackRead,
  deleteFeedback,
  readJsonBody,
  sendJson
} from "./_db.js";

export default async function handler(req, res) {
  if (!hasDatabaseUrl()) {
    return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });
  }

  // POST /api/feedback — Người dùng (đã đăng nhập hoặc khách) gửi góp ý
  if (req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const user = await getSessionUser(req).catch(() => null);
      const item = await addFeedback({
        username: user ? user.username : null,
        displayName: user ? user.displayName : (body.senderName || "Khách vãng lai"),
        category: body.category || "other",
        rating: body.rating,
        message: body.message,
        page: body.page || "dashboard"
      });
      metric("feedback.submitted", 1, { category: item.category, outcome: "success" });
      return sendJson(res, 201, { ok: true, id: item.id });
    } catch (err) {
      metric("feedback.submitted", 1, { outcome: "error" });
      return sendJson(res, 400, { error: err.message || "Không thể gửi góp ý." });
    }
  }

  // GET / PATCH / DELETE — CHỈ ADMIN (@mduc) ĐƯỢC PHÉP ĐỌC / QUẢN LÝ FEEDBACK
  const user = await getSessionUser(req).catch(() => null);
  if (!user) {
    metric("feedback.admin_viewed", 1, { outcome: "unauthorized" });
    return sendJson(res, 401, { error: "Vui lòng đăng nhập." });
  }
  if (!isAdminUser(user)) {
    metric("feedback.admin_viewed", 1, { outcome: "forbidden" });
    return sendJson(res, 403, { error: "Chỉ quản trị viên mới có quyền đọc phản hồi." });
  }

  if (req.method === "GET") {
    try {
      const data = await getAllFeedback();
      metric("feedback.admin_viewed", 1, { outcome: "success" });
      return sendJson(res, 200, data);
    } catch (err) {
      console.error("feedback GET error:", err);
      return sendJson(res, 500, { error: "Lỗi máy chủ khi tải phản hồi." });
    }
  }

  if (req.method === "PATCH") {
    try {
      const body = await readJsonBody(req);
      const result = await markFeedbackRead(body.id || "ALL");
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: "Không thể cập nhật trạng thái." });
    }
  }

  if (req.method === "DELETE") {
    try {
      const body = await readJsonBody(req);
      if (!body.id) return sendJson(res, 400, { error: "Thiếu mã phản hồi." });
      const result = await deleteFeedback(body.id);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: "Không thể xóa phản hồi." });
    }
  }

  return sendJson(res, 405, { error: "Method not allowed" });
}
