import { metric } from "@vercel/functions";
import { hasDatabaseUrl, ensureSchema, getSessionUser, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  const startedAt = performance.now();
  const methodTag = req.method === "GET" ? "get" : req.method === "PUT" || req.method === "POST" ? "put" : "other";

  if (!hasDatabaseUrl()) {
    return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });
  }

  let user;
  try {
    user = await getSessionUser(req);
  } catch (err) {
    console.error("progress auth error:", err);
    metric("progress.synced", 1, { method: methodTag, outcome: "auth_error" });
    metric("progress.duration_ms", performance.now() - startedAt, { method: methodTag, outcome: "auth_error" });
    return sendJson(res, 500, { error: "Lỗi xác thực tài khoản." });
  }
  if (!user) {
    return sendJson(res, 401, { error: "Bạn chưa đăng nhập." });
  }

  try {
    const sql = await ensureSchema();

    if (req.method === "GET") {
      const rows = await sql`
        SELECT answers, learned_words, writing_drafts, submitted_parts, updated_at
        FROM user_progress
        WHERE user_id = ${user.id}
        LIMIT 1
      `;
      const row = rows[0] || { answers: {}, learned_words: {}, writing_drafts: {}, submitted_parts: {}, updated_at: null };
      metric("progress.synced", 1, { method: "get", outcome: "success" });
      metric("progress.duration_ms", performance.now() - startedAt, { method: "get", outcome: "success" });
      return sendJson(res, 200, {
        answers: row.answers || {},
        learnedWords: row.learned_words || {},
        writingDrafts: row.writing_drafts || {},
        submittedParts: row.submitted_parts || {},
        updatedAt: row.updated_at
      });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = await readJsonBody(req);
      const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
      const learnedWords = body.learnedWords && typeof body.learnedWords === "object" ? body.learnedWords : {};
      const writingDrafts = body.writingDrafts && typeof body.writingDrafts === "object" ? body.writingDrafts : {};
      const submittedParts = body.submittedParts && typeof body.submittedParts === "object" ? body.submittedParts : {};

      await sql`
        INSERT INTO user_progress (user_id, answers, learned_words, writing_drafts, submitted_parts, updated_at)
        VALUES (
          ${user.id},
          ${JSON.stringify(answers)}::jsonb,
          ${JSON.stringify(learnedWords)}::jsonb,
          ${JSON.stringify(writingDrafts)}::jsonb,
          ${JSON.stringify(submittedParts)}::jsonb,
          NOW()
        )
        ON CONFLICT (user_id) DO UPDATE SET
          answers = EXCLUDED.answers,
          learned_words = EXCLUDED.learned_words,
          writing_drafts = EXCLUDED.writing_drafts,
          submitted_parts = EXCLUDED.submitted_parts,
          updated_at = NOW()
      `;

      metric("progress.synced", 1, { method: "put", outcome: "success" });
      metric("progress.duration_ms", performance.now() - startedAt, { method: "put", outcome: "success" });
      return sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error("progress error:", err);
    metric("progress.synced", 1, { method: methodTag, outcome: "error" });
    metric("progress.duration_ms", performance.now() - startedAt, { method: methodTag, outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi lưu/tải tiến trình." });
  }
}