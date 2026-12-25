import {
  hasDatabaseUrl,
  ensureSchema,
  hashPassword,
  createSession,
  setSessionCookie,
  readJsonBody,
  sendJson
} from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }
  if (!hasDatabaseUrl()) {
    return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu (DATABASE_URL). Vui lòng gắn Neon Postgres trên Vercel." });
  }

  try {
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.displayName || body.username || "").trim().slice(0, 60);
    const password = String(body.password || "");

    if (!/^[a-z0-9._@-]{3,50}$/.test(username)) {
      return sendJson(res, 400, { error: "Tên đăng nhập từ 3–50 ký tự (chữ không dấu, số, dấu . _ @ -)." });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: "Mật khẩu phải có ít nhất 6 ký tự." });
    }

    const sql = await ensureSchema();
    const existing = await sql`SELECT id FROM users WHERE username = ${username} LIMIT 1`;
    if (existing.length > 0) {
      return sendJson(res, 409, { error: "Tên đăng nhập này đã có người sử dụng." });
    }

    const passwordHash = hashPassword(password);
    const inserted = await sql`
      INSERT INTO users (username, display_name, password_hash)
      VALUES (${username}, ${displayName || username}, ${passwordHash})
      RETURNING id, username, display_name, created_at
    `;
    const user = inserted[0];

    await sql`
      INSERT INTO user_progress (user_id, answers, learned_words, writing_drafts)
      VALUES (${user.id}, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb)
      ON CONFLICT (user_id) DO NOTHING
    `;

    const { rawToken, expiresAt } = await createSession(user.id);
    setSessionCookie(res, rawToken, expiresAt);

    return sendJson(res, 201, {
      user: { id: user.id, username: user.username, displayName: user.display_name }
    });
  } catch (err) {
    console.error("register error:", err);
    return sendJson(res, 500, { error: "Lỗi máy chủ khi đăng ký tài khoản." });
  }
}