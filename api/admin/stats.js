import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, isAdminUser, getAdminAnalytics, sendJson } from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });

  const startedAt = performance.now();
  const user = await getSessionUser(req).catch(() => null);
  if (!user) {
    metric("admin.stats_viewed", 1, { outcome: "unauthorized" });
    return sendJson(res, 401, { error: "Vui lòng đăng nhập." });
  }
  if (!isAdminUser(user)) {
    metric("admin.stats_viewed", 1, { outcome: "forbidden" });
    return sendJson(res, 403, { error: "Chỉ quản trị viên mới có quyền xem thống kê này." });
  }

  try {
    const data = await getAdminAnalytics();
    metric("admin.stats_viewed", 1, { outcome: "success" });
    metric("admin.stats_duration_ms", performance.now() - startedAt);
    return sendJson(res, 200, data);
  } catch (err) {
    console.error("admin stats error:", err);
    metric("admin.stats_viewed", 1, { outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi tổng hợp thống kê." });
  }
}