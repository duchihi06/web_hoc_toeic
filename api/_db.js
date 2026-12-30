import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { put, get, del, list } from "@vercel/blob";

export const SESSION_COOKIE_NAME = "toeic_session";
const SESSION_DAYS = 30;

let _sql = null;
let _schemaReady = false;

export function hasPostgresUrl() {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

export function hasBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function hasDatabaseUrl() {
  return hasPostgresUrl() || hasBlobStorage();
}

export function getStorageBackendName() {
  if (hasPostgresUrl()) return "Neon Postgres";
  if (hasBlobStorage()) return "Vercel Cloud Storage";
  return "none";
}

function getSql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL chưa được cấu hình.");
  if (!_sql) _sql = neon(url);
  return _sql;
}

export async function ensureSchema() {
  const sql = getSql();
  if (_schemaReady) return sql;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(60) UNIQUE NOT NULL,
      display_name VARCHAR(100) NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash VARCHAR(64) PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      answers JSONB NOT NULL DEFAULT '{}'::jsonb,
      learned_words JSONB NOT NULL DEFAULT '{}'::jsonb,
      writing_drafts JSONB NOT NULL DEFAULT '{}'::jsonb,
      submitted_parts JSONB NOT NULL DEFAULT '{}'::jsonb,
      history_log JSONB NOT NULL DEFAULT '[]'::jsonb,
      preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS submitted_parts JSONB NOT NULL DEFAULT '{}'::jsonb`;
  await sql`ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS history_log JSONB NOT NULL DEFAULT '[]'::jsonb`;
  await sql`ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb`;

  await sql`
    CREATE TABLE IF NOT EXISTS exam_history (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      set_id VARCHAR(60) NOT NULL,
      set_name VARCHAR(200) NOT NULL,
      skill VARCHAR(30) NOT NULL,
      part_code VARCHAR(10) NOT NULL,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      accuracy_pct INTEGER NOT NULL DEFAULT 0,
      score_10 NUMERIC(4,1) NOT NULL DEFAULT 0,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS chat_history (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role VARCHAR(20) NOT NULL,
      content TEXT NOT NULL,
      study_context VARCHAR(300) DEFAULT '',
      model VARCHAR(80) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS exam_catalog (
      set_id VARCHAR(80) PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      year_label VARCHAR(20) DEFAULT '',
      skills JSONB NOT NULL DEFAULT '[]'::jsonb,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  _schemaReady = true;
  return sql;
}

// ===== PRIVATE VERCEL BLOB HELPERS =====
function safeBlobKey(str) {
  return encodeURIComponent(String(str || "").toLowerCase());
}

export async function blobReadJson(pathname) {
  try {
    const res = await get(pathname, { access: "private", useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return text ? JSON.parse(text) : null;
  } catch (err) {
    const msg = String(err?.message || "");
    if (/not found|404/i.test(msg)) return null;
    throw err;
  }
}

export async function blobWriteJson(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json; charset=utf-8"
  });
}

async function blobDeleteSafe(pathname) {
  try { await del(pathname); } catch {}
}

// ===== CRYPTO & COOKIE HELPERS =====
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, originalHex] = storedHash.split(":");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, "hex");
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  });
  return result;
}

export function setSessionCookie(res, rawToken, expiresAt) {
  const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    `Expires=${expiresAt.toUTCString()}`
  ];
  if (isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res) {
  const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
  ];
  if (isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

// ===== 1. USERS & SESSIONS =====
export async function findUserByUsername(username) {
  const uname = String(username || "").trim().toLowerCase();
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const rows = await sql`
      SELECT id, username, display_name, password_hash, created_at
      FROM users WHERE username = ${uname} LIMIT 1
    `;
    const u = rows[0];
    return u ? { id: u.id, username: u.username, displayName: u.display_name, passwordHash: u.password_hash, createdAt: u.created_at } : null;
  }
  if (hasBlobStorage()) {
    return await blobReadJson(`users/${safeBlobKey(uname)}.json`);
  }
  return null;
}

export async function createUser({ username, displayName, passwordHash }) {
  const uname = String(username || "").trim().toLowerCase();
  const dname = String(displayName || uname).trim().slice(0, 60);
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const inserted = await sql`
      INSERT INTO users (username, display_name, password_hash)
      VALUES (${uname}, ${dname}, ${passwordHash})
      RETURNING id, username, display_name, created_at
    `;
    const u = inserted[0];
    await sql`
      INSERT INTO user_progress (user_id, answers, learned_words, writing_drafts, submitted_parts, history_log, preferences)
      VALUES (${u.id}, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '[]'::jsonb, '{}'::jsonb)
      ON CONFLICT (user_id) DO NOTHING
    `;
    return { id: u.id, username: u.username, displayName: u.display_name, createdAt: u.created_at };
  }
  if (hasBlobStorage()) {
    const now = new Date().toISOString();
    const userObj = {
      id: "u_" + crypto.randomBytes(8).toString("hex"),
      username: uname,
      displayName: dname,
      passwordHash,
      createdAt: now
    };
    await blobWriteJson(`users/${safeBlobKey(uname)}.json`, userObj);
    await blobWriteJson(`progress/${safeBlobKey(uname)}.json`, {
      answers: {}, learnedWords: {}, writingDrafts: {}, submittedParts: {}, historyLog: [], preferences: {}, updatedAt: now
    });
    await blobWriteJson(`chat/${safeBlobKey(uname)}.json`, { messages: [], updatedAt: now });
    return { id: userObj.id, username: userObj.username, displayName: userObj.displayName, createdAt: now };
  }
  throw new Error("Chưa cấu hình hệ thống lưu trữ đám mây.");
}

export async function createSession(user) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES (${tokenHash}, ${user.id}, ${expiresAt.toISOString()})
    `;
    return { rawToken, expiresAt };
  }
  if (hasBlobStorage()) {
    await blobWriteJson(`sessions/${tokenHash}.json`, {
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      expiresAt: expiresAt.toISOString()
    });
    return { rawToken, expiresAt };
  }
  throw new Error("Chưa cấu hình hệ thống lưu trữ phiên đăng nhập.");
}

export async function getSessionUser(req) {
  if (!hasDatabaseUrl()) return null;
  const cookies = parseCookies(req.headers.cookie || "");
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const rows = await sql`
      SELECT u.id, u.username, u.display_name, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW()
      LIMIT 1
    `;
    const u = rows[0];
    return u ? { id: u.id, username: u.username, displayName: u.display_name } : null;
  }
  if (hasBlobStorage()) {
    const sess = await blobReadJson(`sessions/${tokenHash}.json`);
    if (!sess || !sess.username) return null;
    if (sess.expiresAt && new Date(sess.expiresAt).getTime() <= Date.now()) {
      await blobDeleteSafe(`sessions/${tokenHash}.json`);
      return null;
    }
    return { id: sess.userId, username: sess.username, displayName: sess.displayName || sess.username };
  }
  return null;
}

export async function deleteSessionByRequest(req) {
  if (!hasDatabaseUrl()) return;
  const cookies = parseCookies(req.headers.cookie || "");
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
    return;
  }
  if (hasBlobStorage()) {
    await blobDeleteSafe(`sessions/${tokenHash}.json`);
  }
}

// ===== 2. USER PROGRESS & EXAM HISTORY =====
export async function getUserProgress(user) {
  const empty = { answers: {}, learnedWords: {}, writingDrafts: {}, submittedParts: {}, historyLog: [], preferences: {}, updatedAt: null };
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const rows = await sql`
      SELECT answers, learned_words, writing_drafts, submitted_parts, history_log, preferences, updated_at
      FROM user_progress WHERE user_id = ${user.id} LIMIT 1
    `;
    const row = rows[0];
    if (!row) return empty;
    return {
      answers: row.answers || {},
      learnedWords: row.learned_words || {},
      writingDrafts: row.writing_drafts || {},
      submittedParts: row.submitted_parts || {},
      historyLog: Array.isArray(row.history_log) ? row.history_log : [],
      preferences: row.preferences || {},
      updatedAt: row.updated_at || null
    };
  }
  if (hasBlobStorage()) {
    const data = await blobReadJson(`progress/${safeBlobKey(user.username)}.json`);
    if (!data) return empty;
    return {
      answers: data.answers || {},
      learnedWords: data.learnedWords || {},
      writingDrafts: data.writingDrafts || {},
      submittedParts: data.submittedParts || {},
      historyLog: Array.isArray(data.historyLog) ? data.historyLog : [],
      preferences: data.preferences || {},
      updatedAt: data.updatedAt || null
    };
  }
  return empty;
}

export async function saveUserProgress(user, payload) {
  const answers = payload.answers && typeof payload.answers === "object" ? payload.answers : {};
  const learnedWords = payload.learnedWords && typeof payload.learnedWords === "object" ? payload.learnedWords : {};
  const writingDrafts = payload.writingDrafts && typeof payload.writingDrafts === "object" ? payload.writingDrafts : {};
  const submittedParts = payload.submittedParts && typeof payload.submittedParts === "object" ? payload.submittedParts : {};
  const historyLog = Array.isArray(payload.historyLog) ? payload.historyLog.slice(0, 100) : [];
  const preferences = payload.preferences && typeof payload.preferences === "object" ? payload.preferences : {};
  const savedAt = new Date().toISOString();

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO user_progress (user_id, answers, learned_words, writing_drafts, submitted_parts, history_log, preferences, updated_at)
      VALUES (
        ${user.id},
        ${JSON.stringify(answers)}::jsonb,
        ${JSON.stringify(learnedWords)}::jsonb,
        ${JSON.stringify(writingDrafts)}::jsonb,
        ${JSON.stringify(submittedParts)}::jsonb,
        ${JSON.stringify(historyLog)}::jsonb,
        ${JSON.stringify(preferences)}::jsonb,
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        answers = EXCLUDED.answers,
        learned_words = EXCLUDED.learned_words,
        writing_drafts = EXCLUDED.writing_drafts,
        submitted_parts = EXCLUDED.submitted_parts,
        history_log = EXCLUDED.history_log,
        preferences = EXCLUDED.preferences,
        updated_at = NOW()
    `;
    // Sync newest exam history record into normalized exam_history table
    if (historyLog.length > 0) {
      const h = historyLog[0];
      if (h && h.id && h.setId) {
        await sql`
          INSERT INTO exam_history (id, user_id, set_id, set_name, skill, part_code, correct_count, total_count, accuracy_pct, score_10, submitted_at)
          VALUES (${String(h.id)}, ${user.id}, ${String(h.setId)}, ${String(h.setName || "")}, ${String(h.skill || "")}, ${String(h.partCode || "")}, ${Number(h.correct) || 0}, ${Number(h.total) || 0}, ${Number(h.pct) || 0}, ${Number(h.score10) || 0}, ${h.at || savedAt})
          ON CONFLICT (id) DO NOTHING
        `;
      }
    }
    return savedAt;
  }
  if (hasBlobStorage()) {
    await blobWriteJson(`progress/${safeBlobKey(user.username)}.json`, {
      answers, learnedWords, writingDrafts, submittedParts, historyLog, preferences, updatedAt: savedAt
    });
    return savedAt;
  }
  throw new Error("Chưa kết nối hệ thống lưu trữ.");
}

// ===== 3. AI CHATBOT HISTORY (PER-USER) =====
export async function getChatHistory(user, limit = 60) {
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const rows = await sql`
      SELECT role, content, study_context, model, created_at
      FROM chat_history
      WHERE user_id = ${user.id}
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit}
    `;
    return rows.reverse().map((r) => ({
      role: r.role,
      content: r.content,
      context: r.study_context || "",
      model: r.model || "",
      at: r.created_at
    }));
  }
  if (hasBlobStorage()) {
    const data = await blobReadJson(`chat/${safeBlobKey(user.username)}.json`);
    const msgs = Array.isArray(data?.messages) ? data.messages : [];
    return msgs.slice(-limit);
  }
  return [];
}

export async function appendChatMessages(user, newMessages) {
  const clean = (Array.isArray(newMessages) ? newMessages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 4000),
      context: String(m.context || "").slice(0, 300),
      model: String(m.model || "").slice(0, 80),
      at: m.at || new Date().toISOString()
    }));
  if (!clean.length) return;

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    for (const m of clean) {
      await sql`
        INSERT INTO chat_history (user_id, role, content, study_context, model, created_at)
        VALUES (${user.id}, ${m.role}, ${m.content}, ${m.context}, ${m.model}, ${m.at})
      `;
    }
    return;
  }
  if (hasBlobStorage()) {
    const cur = await getChatHistory(user, 100);
    const merged = [...cur, ...clean].slice(-100);
    await blobWriteJson(`chat/${safeBlobKey(user.username)}.json`, {
      messages: merged,
      updatedAt: new Date().toISOString()
    });
  }
}

export async function clearChatHistory(user) {
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    await sql`DELETE FROM chat_history WHERE user_id = ${user.id}`;
    return;
  }
  if (hasBlobStorage()) {
    await blobWriteJson(`chat/${safeBlobKey(user.username)}.json`, {
      messages: [],
      updatedAt: new Date().toISOString()
    });
  }
}

// ===== 4. EXAM CATALOG & CUSTOM INPUT DATA =====
export async function getExamCatalog() {
  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    const rows = await sql`
      SELECT set_id, title, year_label, skills, payload, updated_at
      FROM exam_catalog
      ORDER BY updated_at DESC
    `;
    return rows.map((r) => ({
      setId: r.set_id,
      title: r.title,
      yearLabel: r.year_label,
      skills: r.skills || [],
      payload: r.payload || {},
      updatedAt: r.updated_at
    }));
  }
  if (hasBlobStorage()) {
    const data = await blobReadJson("catalog/exams.json");
    return Array.isArray(data?.items) ? data.items : [];
  }
  return [];
}

export async function upsertExamCatalogItem(user, item) {
  const setId = String(item.setId || "").trim().slice(0, 80);
  const title = String(item.title || "").trim().slice(0, 200);
  if (!setId || !title) throw new Error("Thiếu setId hoặc title.");
  const yearLabel = String(item.yearLabel || "").trim().slice(0, 20);
  const skills = Array.isArray(item.skills) ? item.skills.slice(0, 10) : [];
  const payload = item.payload && typeof item.payload === "object" ? item.payload : {};
  const now = new Date().toISOString();

  if (hasPostgresUrl()) {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO exam_catalog (set_id, title, year_label, skills, payload, created_by, updated_at)
      VALUES (${setId}, ${title}, ${yearLabel}, ${JSON.stringify(skills)}::jsonb, ${JSON.stringify(payload)}::jsonb, ${user?.id || null}, NOW())
      ON CONFLICT (set_id) DO UPDATE SET
        title = EXCLUDED.title,
        year_label = EXCLUDED.year_label,
        skills = EXCLUDED.skills,
        payload = EXCLUDED.payload,
        updated_at = NOW()
    `;
    return { setId, title, yearLabel, skills, updatedAt: now };
  }
  if (hasBlobStorage()) {
    const list = await getExamCatalog();
    const idx = list.findIndex((x) => x.setId === setId);
    const entry = { setId, title, yearLabel, skills, payload, createdBy: user?.username || "system", updatedAt: now };
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    await blobWriteJson("catalog/exams.json", { items: list.slice(0, 200), updatedAt: now });
    return { setId, title, yearLabel, skills, updatedAt: now };
  }
  throw new Error("Chưa kết nối hệ thống lưu trữ.");
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) req.destroy();
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

export function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}
// ===== 5. ADMIN ROLE & VISITOR ANALYTICS (ỔN ĐỊNH VS VÃNG LAI) =====
export function isAdminUser(user) {
  if (!user || !user.username) return false;
  const raw = String(process.env.ADMIN_USERNAMES || "mduc").replace(/["']/g, "");
  const allow = raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return allow.includes(String(user.username).trim().toLowerCase());
}

function getTodayDateStr() {
  // Múi giờ Việt Nam UTC+7
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export async function recordVisitorPing({ visitorId, username, view }) {
  const vid = String(visitorId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  if (!vid) return;
  const nowIso = new Date().toISOString();
  const today = getTodayDateStr();
  const uname = username ? String(username).trim().toLowerCase() : null;
  const cleanView = String(view || "dashboard").slice(0, 40);

  if (hasBlobStorage()) {
    const store = (await blobReadJson("analytics/visitors.json")) || { visitors: {} };
    const map = store.visitors && typeof store.visitors === "object" ? store.visitors : {};
    const cur = map[vid] || {
      vid,
      firstSeen: nowIso,
      lastSeen: nowIso,
      visits: 0,
      activeDays: [],
      username: null,
      lastView: cleanView
    };
    const lastMs = cur.lastSeen ? new Date(cur.lastSeen).getTime() : 0;
    if (Date.now() - lastMs > 20 * 60 * 1000 || cur.visits === 0) {
      cur.visits = (cur.visits || 0) + 1;
    }
    cur.lastSeen = nowIso;
    cur.lastView = cleanView;
    if (uname) cur.username = uname;
    if (!Array.isArray(cur.activeDays)) cur.activeDays = [];
    if (!cur.activeDays.includes(today)) {
      cur.activeDays.push(today);
      if (cur.activeDays.length > 60) cur.activeDays = cur.activeDays.slice(-60);
    }
    map[vid] = cur;

    // Giữ tối đa 2000 visitor gần nhất để file JSON luôn gọn nhanh
    const keys = Object.keys(map);
    if (keys.length > 2000) {
      keys
        .sort((a, b) => new Date(map[b].lastSeen || 0) - new Date(map[a].lastSeen || 0))
        .slice(2000)
        .forEach((k) => delete map[k]);
    }
    await blobWriteJson("analytics/visitors.json", { visitors: map, updatedAt: nowIso });
  }
}

export async function getAdminAnalytics() {
  const nowMs = Date.now();
  const today = getTodayDateStr();
  const ms15m = 15 * 60 * 1000;
  const ms7d = 7 * 24 * 60 * 60 * 1000;

  let visitorMap = {};
  const userRows = [];

  if (hasBlobStorage()) {
    const vStore = (await blobReadJson("analytics/visitors.json")) || { visitors: {} };
    visitorMap = vStore.visitors && typeof vStore.visitors === "object" ? vStore.visitors : {};

    // Map username -> aggregated visitor activity
    const byUserVisit = {};
    Object.values(visitorMap).forEach((v) => {
      if (!v || !v.username) return;
      const u = String(v.username).toLowerCase();
      if (!byUserVisit[u]) byUserVisit[u] = { lastSeen: null, activeDays: new Set(), visits: 0 };
      if (v.lastSeen && (!byUserVisit[u].lastSeen || v.lastSeen > byUserVisit[u].lastSeen)) {
        byUserVisit[u].lastSeen = v.lastSeen;
      }
      (v.activeDays || []).forEach((d) => byUserVisit[u].activeDays.add(d));
      byUserVisit[u].visits += Number(v.visits) || 1;
    });

    const listed = await list({ prefix: "users/" });
    const userBlobs = (listed.blobs || []).filter((b) => b.pathname.endsWith(".json"));

    const loaded = await Promise.all(
      userBlobs.map(async (b) => {
        const uObj = await blobReadJson(b.pathname);
        if (!uObj || !uObj.username) return null;
        const uname = String(uObj.username).toLowerCase();
        const [prog, chat] = await Promise.all([
          blobReadJson(`progress/${safeBlobKey(uname)}.json`),
          blobReadJson(`chat/${safeBlobKey(uname)}.json`)
        ]);
        const answersCount = Object.keys(prog?.answers || {}).length;
        const submittedCount = Object.keys(prog?.submittedParts || {}).filter((k) => prog.submittedParts[k]).length;
        const vocabLearned = Object.keys(prog?.learnedWords || {}).filter((k) => prog.learnedWords[k]).length;
        const historyCount = Array.isArray(prog?.historyLog) ? prog.historyLog.length : 0;
        const chatTurns = Array.isArray(chat?.messages) ? Math.floor(chat.messages.length / 2) : 0;

        const vInfo = byUserVisit[uname];
        const daysSet = new Set(vInfo ? Array.from(vInfo.activeDays) : []);
        if (uObj.createdAt) daysSet.add(String(uObj.createdAt).slice(0, 10));
        if (prog?.updatedAt) daysSet.add(String(prog.updatedAt).slice(0, 10));
        (prog?.historyLog || []).forEach((h) => { if (h?.at) daysSet.add(String(h.at).slice(0, 10)); });

        const candidateTimes = [vInfo?.lastSeen, prog?.updatedAt, chat?.updatedAt, uObj.createdAt].filter(Boolean);
        const lastActiveAt = candidateTimes.sort().pop() || uObj.createdAt || null;
        const lastActiveMs = lastActiveAt ? new Date(lastActiveAt).getTime() : 0;
        const isOnline = nowMs - lastActiveMs <= ms15m;
        const activeDaysCount = daysSet.size;

        // Tiêu chí phân loại: User đang dùng ổn định vs User vãng lai
        const isStable = activeDaysCount >= 2 || answersCount >= 10 || submittedCount >= 1 || vocabLearned >= 5;

        return {
          username: uname,
          displayName: uObj.displayName || uname,
          isAdmin: isAdminUser({ username: uname }),
          segment: isStable ? "stable" : "casual",
          isOnline,
          answersCount,
          submittedCount: Math.max(submittedCount, historyCount),
          vocabLearned,
          chatTurns,
          activeDaysCount,
          visits: vInfo?.visits || 1,
          createdAt: uObj.createdAt || null,
          lastActiveAt
        };
      })
    );

    loaded.filter(Boolean).forEach((r) => userRows.push(r));
  }

  userRows.sort((a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0));

  // Thống kê khách vãng lai chưa đăng nhập
  const allVisitors = Object.values(visitorMap);
  const guestVisitors = allVisitors.filter((v) => !v.username);
  const onlineGuests = guestVisitors.filter((v) => v.lastSeen && nowMs - new Date(v.lastSeen).getTime() <= ms15m).length;
  const todayGuests = guestVisitors.filter((v) => Array.isArray(v.activeDays) && v.activeDays.includes(today)).length;
  const last7dGuests = guestVisitors.filter((v) => v.lastSeen && nowMs - new Date(v.lastSeen).getTime() <= ms7d).length;

  const stableUsers = userRows.filter((u) => u.segment === "stable").length;
  const casualUsers = userRows.filter((u) => u.segment === "casual").length;
  const onlineUsers = userRows.filter((u) => u.isOnline).length;
  const totalVisitors = allVisitors.length;
  const registeredDevices = allVisitors.filter((v) => Boolean(v.username)).length;
  const conversionRate = totalVisitors ? Math.round((registeredDevices / totalVisitors) * 100) : 0;

  const feedbackData = await getAllFeedback().catch(() => ({ total: 0, unreadCount: 0, items: [] }));

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      totalUsers: userRows.length,
      stableUsers,
      casualUsers,
      totalGuests: guestVisitors.length,
      totalTransient: guestVisitors.length + casualUsers,
      onlineNow: onlineUsers + onlineGuests,
      onlineUsers,
      onlineGuests,
      todayGuests,
      last7dGuests,
      totalVisitors,
      conversionRate
    },
    users: userRows,
    feedback: feedbackData
  };
}

// ===== 6. PRIVATE USER FEEDBACK (AI CŨNG GỬI ĐƯỢC • CHỈ ADMIN ĐỌC ĐƯỢC) =====
const FEEDBACK_BLOB_PATH = "feedback/items.json";

export async function addFeedback({ username, displayName, category, rating, message, page }) {
  const cleanMsg = String(message || "").trim().slice(0, 1500);
  if (cleanMsg.length < 3) throw new Error("Nội dung góp ý quá ngắn (tối thiểu 3 ký tự).");

  const allowedCats = new Set(["bug", "feature", "content", "other"]);
  const cleanCat = allowedCats.has(category) ? category : "other";
  const numRating = Number(rating);
  const cleanRating = Number.isInteger(numRating) && numRating >= 1 && numRating <= 5 ? numRating : 5;

  const item = {
    id: "fb_" + Date.now().toString(36) + "_" + crypto.randomBytes(4).toString("hex"),
    username: username ? String(username).trim().toLowerCase() : null,
    displayName: displayName ? String(displayName).trim().slice(0, 60) : (username || "Khách vãng lai"),
    category: cleanCat,
    rating: cleanRating,
    message: cleanMsg,
    page: String(page || "dashboard").slice(0, 40),
    createdAt: new Date().toISOString(),
    isRead: false
  };

  if (hasBlobStorage()) {
    const store = (await blobReadJson(FEEDBACK_BLOB_PATH)) || { items: [] };
    const items = Array.isArray(store.items) ? store.items : [];
    items.unshift(item);
    if (items.length > 500) items.length = 500;
    await blobWriteJson(FEEDBACK_BLOB_PATH, { items, updatedAt: item.createdAt });
    return item;
  }
  throw new Error("Chưa kết nối kho lưu trữ góp ý.");
}

export async function getAllFeedback() {
  if (!hasBlobStorage()) return { total: 0, unreadCount: 0, items: [] };
  const store = (await blobReadJson(FEEDBACK_BLOB_PATH)) || { items: [] };
  const items = Array.isArray(store.items) ? store.items : [];
  const unreadCount = items.filter((x) => !x.isRead).length;
  return { total: items.length, unreadCount, items };
}

export async function markFeedbackRead(id) {
  if (!hasBlobStorage()) return { ok: false };
  const store = (await blobReadJson(FEEDBACK_BLOB_PATH)) || { items: [] };
  const items = Array.isArray(store.items) ? store.items : [];
  let changed = false;
  for (const it of items) {
    if (id === "ALL" || it.id === id) {
      if (!it.isRead) {
        it.isRead = true;
        changed = true;
      }
    }
  }
  if (changed) {
    await blobWriteJson(FEEDBACK_BLOB_PATH, { items, updatedAt: new Date().toISOString() });
  }
  return { ok: true, unreadCount: items.filter((x) => !x.isRead).length };
}

export async function deleteFeedback(id) {
  if (!hasBlobStorage()) return { ok: false };
  const store = (await blobReadJson(FEEDBACK_BLOB_PATH)) || { items: [] };
  const items = Array.isArray(store.items) ? store.items : [];
  const next = items.filter((it) => it.id !== id);
  await blobWriteJson(FEEDBACK_BLOB_PATH, { items: next, updatedAt: new Date().toISOString() });
  return { ok: true, total: next.length, unreadCount: next.filter((x) => !x.isRead).length };
}
