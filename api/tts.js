// ===== VERCEL SERVERLESS ENDPOINT: /api/tts =====
// Tạo luồng âm thanh MP3 chuẩn phòng thi ETS TOEIC (phân vai Nam/Nữ/Narrator + đọc rõ A, B, C, D + khoảng nghỉ chuẩn).
// Tương thích 100% thiết bị & trình duyệt (kể cả Safari iOS, Zalo/Messenger WebView, Android, Windows, Mac).

import { metric } from "@vercel/functions";
import { synthesizeSegmentsToMp3 } from "./_tts_engine.js";

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "X-Segment-Timings, X-TTS-Engine, X-Total-Duration-Ms");
}

function decodeBatchParam(b64) {
  const norm = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/");
  const json = Buffer.from(norm, "base64").toString("utf8");
  return JSON.parse(json);
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const startedAt = performance.now();
  try {
    let segments = [];
    let ratePct = 0;

    if (req.method === "GET" || req.method === "HEAD") {
      const { batch, text, role = "N", rate = "0", pause = "0", tag = "" } = req.query || {};
      ratePct = Math.max(-35, Math.min(35, Number(rate) || 0));
      if (batch) {
        const parsed = decodeBatchParam(batch);
        if (Array.isArray(parsed)) {
          segments = parsed.map((x) => ({
            text: x.t ?? x.text ?? "",
            role: x.r ?? x.role ?? "N",
            pauseMs: x.p ?? x.pauseMs ?? 350,
            tag: x.g ?? x.tag ?? ""
          }));
        } else if (parsed && Array.isArray(parsed.s)) {
          ratePct = Math.max(-35, Math.min(35, Number(parsed.rate) || ratePct));
          segments = parsed.s.map((x) => ({
            text: x.t ?? x.text ?? "",
            role: x.r ?? x.role ?? "N",
            pauseMs: x.p ?? x.pauseMs ?? 350,
            tag: x.g ?? x.tag ?? ""
          }));
        }
      } else if (text) {
        segments = [{ text: String(text), role: String(role), pauseMs: Number(pause) || 0, tag: String(tag) }];
      }
    } else if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      ratePct = Math.max(-35, Math.min(35, Number(body.ratePct ?? body.rate ?? 0) || 0));
      const rawSegs = Array.isArray(body.segments) ? body.segments : [];
      segments = rawSegs.map((x) => ({
        text: x.t ?? x.text ?? "",
        role: x.r ?? x.role ?? "N",
        pauseMs: x.p ?? x.pauseMs ?? 350,
        tag: x.g ?? x.tag ?? ""
      }));
    } else {
      return res.status(405).json({ error: "Method not allowed" });
    }

    if (!segments.length) {
      return res.status(400).json({ error: "Missing segments or text" });
    }

    const { mp3, timings, totalMs, engine } = await synthesizeSegmentsToMp3(segments, ratePct);

    metric("tts.synthesized", 1, { outcome: "success", engine });
    metric("tts.duration_ms", performance.now() - startedAt, { outcome: "success", engine });

    if (req.method === "GET" || req.method === "HEAD") {
      // Cache vĩnh viễn trên Vercel Edge CDN để mọi lượt nghe sau tải tức thì (< 30ms)
      res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    } else {
      res.setHeader("Cache-Control", "public, max-age=86400");
    }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", String(mp3.length));
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("X-TTS-Engine", engine);
    res.setHeader("X-Total-Duration-Ms", String(totalMs || 0));
    // Giới hạn kích thước header an toàn < 4KB
    const slimTimings = JSON.stringify(timings.map((t) => [t.startMs, t.endMs, t.tag]));
    if (slimTimings.length < 3800) {
      res.setHeader("X-Segment-Timings", slimTimings);
    }
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(mp3);
  } catch (err) {
    metric("tts.synthesized", 1, { outcome: "error", engine: "none" });
    metric("tts.duration_ms", performance.now() - startedAt, { outcome: "error", engine: "none" });
    console.error("TTS error:", err);
    return res.status(500).json({ error: "Không thể tạo âm thanh lúc này.", detail: err?.message || "unknown" });
  }
}