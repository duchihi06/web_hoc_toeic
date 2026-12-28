import { metric } from "@vercel/functions";
import {
  hasDatabaseUrl,
  findUserByUsername,
  createUser,
  hashPassword,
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
    const displayName = String(body.displayName || body.username || "").trim().slice(0, 60);
    const password = String(body.password || "");

    if (!/^[a-z0-9._@-]{3,50}$/.test(username)) {
      return sendJson(res, 400, { error: "Tên đăng nhập từ 3–50 ký tự (chữ không dấu, số, dấu . _ @ -)." });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: "Mật khẩu phải có ít nhất 6 ký tự." });
    }

    const existing = await findUserByUsername(username);
    if (existing) {
      metric("auth.register", 1, { outcome: "conflict" });
      return sendJson(res, 409, { error: "Tên đăng nhập này đã có người sử dụng." });
    }

    const passwordHash = hashPassword(password);
    const user = await createUser({ username, displayName: displayName || username, passwordHash });
    const { rawToken, expiresAt } = await createSession(user);
    setSessionCookie(res, rawToken, expiresAt);

    metric("auth.register", 1, { outcome: "success" });
    metric("auth.duration_ms", performance.now() - startedAt, { action: "register", outcome: "success" });
    return sendJson(res, 201, {
      user: { id: user.id, username: user.username, displayName: user.displayName, isAdmin: isAdminUser(user) }
    });
  } catch (err) {
    console.error("register error:", err);
    metric("auth.register", 1, { outcome: "error" });
    return sendJson(res, 500, { error: "Lỗi máy chủ khi đăng ký tài khoản." });
  }
}