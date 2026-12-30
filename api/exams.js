import arenaHandler from "./_arena_handler.js";
import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, getExamCatalog, upsertExamCatalogItem, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  if (String(req.url || "").includes("__arena=1")) return arenaHandler(req, res);
  const startedAt = performance.now();
  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });

  try {
    if (req.method === "GET") {
      const items = await getExamCatalog();
      metric("exams_catalog.op", 1, { method: "get", outcome: "success" });
      metric("exams_catalog.duration_ms", performance.now() - startedAt, { method: "get" });
      return sendJson(res, 200, { count: items.length, items });
    }
    if (req.method === "POST" || req.method === "PUT") {
      const user = await getSessionUser(req).catch(() => null);
      if (!user) return sendJson(res, 401, { error: "Bạn cần đăng nhập để lưu đề/dữ liệu đầu vào." });
      const body = await readJsonBody(req);
      const saved = await upsertExamCatalogItem(user, body);
      metric("exams_catalog.op", 1, { method: "put", outcome: "success" });
      return sendJson(res, 200, { ok: true, item: saved });
    }
    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error("exams catalog error:", err);
    metric("exams_catalog.op", 1, { method: req.method?.toLowerCase() || "other", outcome: "error" });
    return sendJson(res, 500, { error: err?.message || "Lỗi máy chủ kho đề." });
  }
}