import { hasDatabaseUrl, ensureSchema, getSessionUser, readJsonBody, sendJson } from "./_db.js";

export default async function handler(req, res) {
  if (!hasDatabaseUrl()) {
    return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });
  }

  let user;
  try {
    user = await getSessionUser(req);
  } catch (err) {
    console.error("progress auth error:", err);
    return sendJson(res, 500, { error: "Lỗi xác thực tài khoản." });
  }
  if (!user) {
    return sendJson(res, 401, { error: "Bạn chưa đăng nhập." });
  }

  try {
    const sql = await ensureSchema();

    if (req.method === "GET") {
      const rows = await sql`
        SELECT answers, learned_words, writing_drafts, updated_at
        FROM user_progress
        WHERE user_id = ${user.id}
        LIMIT 1
      `;
      const row = rows[0] || { answers: {}, learned_words: {}, writing_drafts: {}, updated_at: null };
      return sendJson(res, 200, {
        answers: row.answers || {},
        learnedWords: row.learned_words || {},
        writingDrafts: row.writing_drafts || {},
        updatedAt: row.updated_at
      });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = await readJsonBody(req);
      const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
      const learnedWords = body.learnedWords && typeof body.learnedWords === "object" ? body.learnedWords : {};
      const writingDrafts = body.writingDrafts && typeof body.writingDrafts === "object" ? body.writingDrafts : {};

      await sql`
        INSERT INTO user_progress (user_id, answers, learned_words, writing_drafts, updated_at)
        VALUES (
          ${user.id},
          ${JSON.stringify(answers)}::jsonb,
          ${JSON.stringify(learnedWords)}::jsonb,
          ${JSON.stringify(writingDrafts)}::jsonb,
          NOW()
        )
        ON CONFLICT (user_id) DO UPDATE SET
          answers = EXCLUDED.answers,
          learned_words = EXCLUDED.learned_words,
          writing_drafts = EXCLUDED.writing_drafts,
          updated_at = NOW()
      `;

      return sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error("progress error:", err);
    return sendJson(res, 500, { error: "Lỗi máy chủ khi lưu/tải tiến trình." });
  }
}