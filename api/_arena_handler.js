import crypto from "crypto";
import { metric } from "@vercel/functions";
import { hasDatabaseUrl, getSessionUser, blobReadJson, blobWriteJson, readJsonBody, sendJson } from "./_db.js";

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return code;
}

function rollRandomItem() {
  const r = Math.random();
  if (r < 0.35) return { type: "none", label: "Không rơi vật phẩm" };
  if (r < 0.60) return { type: "freeze", label: "❄️ Đóng băng đối thủ (4.5s)!" };
  if (r < 0.80) return { type: "free_hit", label: "⚡ Đánh miễn phí (-10 HP)!" };
  if (r < 0.90) return { type: "double", label: "🔥 Nhân đôi sát thương lượt sau!" };
  return { type: "heal", label: "💚 Hồi +10 HP!" };
}

function roomBlobPath(roomId) {
  const clean = String(roomId || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return clean ? `arena/rooms/${clean}.json` : null;
}

export default async function handler(req, res) {
  if (!hasDatabaseUrl()) return sendJson(res, 503, { error: "Chưa kết nối cơ sở dữ liệu." });

  const user = await getSessionUser(req).catch(() => null);
  if (!user) return sendJson(res, 401, { error: "Vui lòng đăng nhập để vào Đấu trường." });

  // GET /api/arena?roomId=XXXXXX -> poll room state
  if (req.method === "GET") {
    const url = new URL(req.url, "http://localhost");
    const roomId = (url.searchParams.get("roomId") || "").toUpperCase().trim();
    const path = roomBlobPath(roomId);
    if (!path) return sendJson(res, 400, { error: "Thiếu mã phòng." });
    const room = await blobReadJson(path);
    if (!room) return sendJson(res, 404, { error: "Không tìm thấy phòng với mã này." });
    return sendJson(res, 200, { room, me: user.username });
  }

  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });

  try {
    const body = await readJsonBody(req);
    const action = body.action;

    if (action === "create") {
      const questions = Array.isArray(body.questions) ? body.questions.slice(0, 30) : [];
      if (questions.length < 10) return sendJson(res, 400, { error: "Cần từ 10 đến 30 câu hỏi." });
      const roomId = makeRoomCode();
      const now = Date.now();
      const room = {
        roomId,
        status: "waiting",
        createdAt: now,
        updatedAt: now,
        totalQuestions: questions.length,
        currentQ: 0,
        questions,
        p1: {
          username: user.username,
          displayName: user.displayName || user.username,
          fighterId: String(body.fighterId || "cat_hammock").slice(0, 32),
          hp: 100,
          hits: 0,
          frozenUntil: 0,
          doubleNext: false
        },
        p2: null,
        lastEvent: null,
        winner: null
      };
      await blobWriteJson(roomBlobPath(roomId), room);
      metric("arena.match_created", 1, { mode: "pvp" });
      return sendJson(res, 201, { room, me: user.username });
    }

    const roomId = String(body.roomId || "").toUpperCase().trim();
    const path = roomBlobPath(roomId);
    if (!path) return sendJson(res, 400, { error: "Mã phòng không hợp lệ." });
    const room = await blobReadJson(path);
    if (!room) return sendJson(res, 404, { error: "Không tìm thấy phòng đấu này." });

    if (action === "join") {
      if (room.p1.username === user.username) {
        return sendJson(res, 200, { room, me: user.username });
      }
      if (room.p2 && room.p2.username !== user.username) {
        return sendJson(res, 409, { error: "Phòng này đã đủ 2 người chơi rồi!" });
      }
      room.p2 = {
        username: user.username,
        displayName: user.displayName || user.username,
        fighterId: String(body.fighterId || "dog_husky").slice(0, 32),
        hp: 100,
        hits: 0,
        frozenUntil: 0,
        doubleNext: false
      };
      room.status = "playing";
      room.updatedAt = Date.now();
      room.lastEvent = {
        id: "ev_" + Date.now(),
        type: "start",
        text: `⚔️ ${room.p2.displayName} đã vào phòng! Trận đấu bắt đầu!`
      };
      await blobWriteJson(path, room);
      metric("arena.match_joined", 1, { mode: "pvp" });
      return sendJson(res, 200, { room, me: user.username });
    }

    if (action === "answer") {
      if (room.status !== "playing") return sendJson(res, 200, { room, me: user.username });
      const qIdx = Number(body.qIdx);
      const optIdx = Number(body.optIdx);
      if (qIdx !== room.currentQ) {
        return sendJson(res, 200, { room, me: user.username, stale: true });
      }
      const isP1 = room.p1 && room.p1.username === user.username;
      const isP2 = room.p2 && room.p2.username === user.username;
      if (!isP1 && !isP2) return sendJson(res, 403, { error: "Bạn không ở trong phòng này." });

      const attacker = isP1 ? room.p1 : room.p2;
      const defender = isP1 ? room.p2 : room.p1;
      const now = Date.now();
      if (attacker.frozenUntil && now < attacker.frozenUntil) {
        return sendJson(res, 200, { room, me: user.username, frozen: true });
      }

      const q = room.questions[room.currentQ];
      if (!q) return sendJson(res, 200, { room, me: user.username });

      // Wrong answer -> deduct HP from the player who chose wrong!
      if (optIdx !== q.correctIdx) {
        const wrongDmg = Math.max(5, Math.round((Number(q.dmg) || 10) / 2));
        attacker.hp = Math.max(0, attacker.hp - wrongDmg);
        room.updatedAt = now;
        room.lastEvent = {
          id: "ev_" + now + "_w_" + Math.random().toString(36).slice(2, 6),
          type: "wrong",
          victimSide: isP1 ? "p1" : "p2",
          victimName: attacker.displayName,
          dmg: wrongDmg,
          word: q.word
        };
        if (attacker.hp <= 0) {
          room.status = "finished";
          room.winner = isP1 ? "p2" : "p1";
        }
        await blobWriteJson(path, room);
        return sendJson(res, 200, { room, me: user.username, wrong: true });
      }

      // First correct answer! Calculate damage based on difficulty + doubleNext
      let dmg = Number(q.dmg) || 10;
      let usedDouble = false;
      if (attacker.doubleNext) {
        dmg *= 2;
        attacker.doubleNext = false;
        usedDouble = true;
      }

      defender.hp = Math.max(0, defender.hp - dmg);
      attacker.hits = (attacker.hits || 0) + 1;

      // Roll random item drop
      const item = rollRandomItem();
      let extraDmg = 0;
      if (item.type === "freeze") {
        defender.frozenUntil = now + 4500;
      } else if (item.type === "free_hit") {
        extraDmg = 10;
        defender.hp = Math.max(0, defender.hp - extraDmg);
      } else if (item.type === "double") {
        attacker.doubleNext = true;
      } else if (item.type === "heal") {
        attacker.hp = Math.min(100, attacker.hp + 10);
      }

      room.currentQ += 1;
      room.updatedAt = now;
      room.lastEvent = {
        id: "ev_" + now + "_" + room.currentQ,
        type: "hit",
        attackerSide: isP1 ? "p1" : "p2",
        attackerName: attacker.displayName,
        dmg: dmg + extraDmg,
        usedDouble,
        item,
        word: q.word,
        meaning: q.meaning
      };

      if (defender.hp <= 0 || room.currentQ >= room.totalQuestions) {
        room.status = "finished";
        if (room.p1.hp > room.p2.hp) room.winner = "p1";
        else if (room.p2.hp > room.p1.hp) room.winner = "p2";
        else room.winner = "draw";
      }

      await blobWriteJson(path, room);
      return sendJson(res, 200, { room, me: user.username, hit: true });
    }

    return sendJson(res, 400, { error: "Hành động không hợp lệ." });
  } catch (err) {
    console.error("arena api error:", err);
    return sendJson(res, 500, { error: "Lỗi máy chủ Đấu trường." });
  }
}
