import {
  hasDatabaseUrl,
  ensureSchema,
  verifyPassword,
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
    return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu (DATABASE_URL)." });
  }

  try {
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return sendJson(res, 400, { error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." });
    }

    const sql = await ensureSchema();
    const rows = await sql`
      SELECT id, username, display_name, password_hash
      FROM users
      WHERE username = ${username}
      LIMIT 1
    `;
    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendJson(res, 401, { error: "Sai tên đăng nhập hoặc mật khẩu." });
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    setSessionCookie(res, rawToken, expiresAt);

    return sendJson(res, 200, {
      user: { id: user.id, username: user.username, displayName: user.display_name }
    });
  } catch (err) {
    console.error("login error:", err);
    return sendJson(res, 500, { error: "Lỗi máy chủ khi đăng nhập." });
  }
}