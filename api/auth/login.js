import { metric } from "@vercel/functions";
import {
  hasDatabaseUrl,
  findUserByUsername,
  verifyPassword,
  createSession,
  setSessionCookie,
  readJsonBody,
  isAdminUser,
  sendJson
} from "../_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối hệ thống lưu trữ tài khoản." });

  const startedAt = performance.now();
  try {
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return sendJson(res, 400, { error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." });
    }

    const user = await findUserByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      metric("auth.login", 1, { outcome: "invalid_credentials" });
      return sendJson(res, 401, { error: "Sai tên đăng nhập hoặc mật khẩu." });
    }

    const { rawToken, expiresAt } = await createSession(user);
    setSessionCookie(res, rawToken, expiresAt);

    metric("auth.login", 1, { outcome: "success" });
    metric("auth.duration_ms", performance.now() - startedAt, { action: "login", outcome: "success" });
    return sendJson(res, 200, {
      user: { id: user.id, username: user.username, displayName: user.displayName, isAdmin: isAdminUser(user) }
    });
  } catch (err) {
    console.error("login error:", err);
    metric("auth.login", 1, { outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi đăng nhập." });
  }
}