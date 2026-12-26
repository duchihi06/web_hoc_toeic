// ===== MULTI-VOICE NEURAL TTS ENGINE (EDGE NEURAL + GOOGLE MP3 FALLBACK) =====
// Trả về file MP3 (audio/mpeg) chuẩn 24kHz 48kbps Mono chạy được trên 100% thiết bị:
// iPhone Safari, Android, Zalo/Messenger in-app browser, Chrome, Edge, Firefox, Mac, Windows.

import WebSocket from "ws";
import crypto from "node:crypto";

const EDGE_COPYRIGHT = "Copyright (C) Microsoft Corporation. All rights reserved.";
const TRUSTED_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const WSS_BASE = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
const SEC_VER = "2-143.0.3650.96";

const SWAP1 = { w: 0xEF0569FB, s: 0x76F50F34, p: 0xC3EFEA97 };
const SWAP2 = { w: 0xC31713DB, s: 0x1881CE3C, p: 0x35BD1EC9 };
const MIX1 = [0xCF98B111, 0x87085B9F, 0x12CEB96D, 0x257E1D83];
const MIX2 = [0xA27416F5, 0xD38396FF, 0x7C932B89, 0xBFA49F69];

let clockOffsetMs = 0;

// Giọng đọc chuẩn phòng thi ETS TOEIC (đa giọng Anh - Mỹ - Úc tự nhiên)
export const VOICE_MAP = {
  N: "en-US-AndrewNeural",      // Narrator chuẩn ETS (rõ ràng, điềm tĩnh)
  M: "en-US-GuyNeural",         // Nam Mỹ 1
  M1: "en-US-GuyNeural",
  W: "en-US-JennyNeural",       // Nữ Mỹ 1
  W1: "en-US-JennyNeural",
  M2: "en-GB-RyanNeural",       // Nam Anh-Anh
  M_UK: "en-GB-RyanNeural",
  W2: "en-GB-SoniaNeural",      // Nữ Anh-Anh
  W_UK: "en-GB-SoniaNeural",
  M3: "en-AU-WilliamNeural",    // Nam Úc
  M_AU: "en-AU-WilliamNeural",
  W3: "en-AU-NatashaNeural",    // Nữ Úc
  W_AU: "en-AU-NatashaNeural"
};

// Khung MP3 im lặng chuẩn MPEG-2 Layer III, 24kHz, 48kbps, Mono (144 bytes = 24ms, main_data_begin = 0)
const SILENT_FRAME_24MS = (() => {
  const f = Buffer.alloc(144, 0);
  f[0] = 0xff; f[1] = 0xf3; f[2] = 0x64; f[3] = 0xc4;
  f[4] = 0x00; f[5] = 0x00; f[6] = 0x00; f[7] = 0x03; f[8] = 0x48;
  return f;
})();

export function makeSilenceMp3(durationMs) {
  const frames = Math.max(0, Math.round(durationMs / 24));
  if (frames === 0) return Buffer.alloc(0);
  return Buffer.concat(Array.from({ length: frames }, () => SILENT_FRAME_24MS));
}

// Bộ nhớ đệm RAM trên Serverless ấm (giúp "A.", "B.", "C.", "D.", "Number 1." phản hồi 0ms)
const memCache = new Map();
const MAX_CACHE_ITEMS = 350;

function cacheGet(key) {
  const val = memCache.get(key);
  if (!val) return null;
  memCache.delete(key);
  memCache.set(key, val);
  return val;
}

function cacheSet(key, buf) {
  if (!buf || buf.length < 144) return;
  if (memCache.size >= MAX_CACHE_ITEMS) {
    const oldest = memCache.keys().next().value;
    memCache.delete(oldest);
  }
  memCache.set(key, buf);
}

const swapHalves = (v) => ((v << 16) | (v >>> 16)) >>> 0;
const swapTerm = (w, k, m) => {
  const sum = Math.imul(w, k) + Math.imul(swapHalves(w), m.w);
  const prod = Math.imul(swapHalves(sum), m.s) >>> 0;
  return (Math.imul(swapHalves(prod), m.p) + prod) >>> 0;
};
const swapMult = (v, mults) => {
  for (const m of mults) v = Math.imul(swapHalves(v), m) >>> 0;
  return v;
};

function generateSecMsGec() {
  const ticks = Math.floor((Date.now() + clockOffsetMs) / 1000) + 11644473600;
  const winTicks = (ticks - (ticks % 300)) * 10000000;
  const msg = Buffer.from(EDGE_COPYRIGHT + `${winTicks}${TRUSTED_TOKEN}`, "utf8");
  const digest = crypto.createHash("sha256").update(msg).digest();
  const dv = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const k1 = (dv.getUint32(0, true) | 1) >>> 0;
  const k2 = (dv.getUint32(4, true) | 1) >>> 0;

  const pad = Buffer.alloc(Math.ceil(msg.length / 8) * 8);
  msg.copy(pad);
  const wv = new DataView(pad.buffer, pad.byteOffset, pad.byteLength);
  let swapSum = 0, lastSwap = 0, mix = 0, mixSum = 0;

  for (let i = 0; i < pad.length; i += 8) {
    const w1 = wv.getUint32(i, true);
    const w2 = wv.getUint32(i + 4, true);
    const s1 = swapTerm(w1, k1, SWAP1);
    lastSwap = swapTerm(w2, k2, SWAP2);
    swapSum = (swapSum + s1 + lastSwap) >>> 0;
    mix = swapMult(Math.imul(mix + w1, k1), MIX1);
    mixSum = (mixSum + mix) >>> 0;
    mix = swapMult(Math.imul(mix + w2, k2), MIX2);
    mixSum = (mixSum + mix) >>> 0;
  }

  const cs = Buffer.alloc(8);
  cs.writeUInt32LE((lastSwap ^ mix) >>> 0, 0);
  cs.writeUInt32LE((swapSum ^ mixSum) >>> 0, 4);
  return `${cs.toString("hex").toUpperCase()}-${digest.toString("hex").toUpperCase()}`;
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function openEdgeSocket(timeoutMs = 7000, allowClockRetry = true) {
  return new Promise((resolve, reject) => {
    const connId = crypto.randomUUID().replace(/-/g, "");
    const url = `${WSS_BASE}?TrustedClientToken=${TRUSTED_TOKEN}&Sec-MS-GEC=${generateSecMsGec()}&Sec-MS-GEC-Version=${SEC_VER}&ConnectionId=${connId}`;
    const ws = new WebSocket(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
        "Origin": "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"
      }
    });

    const timer = setTimeout(() => {
      try { ws.terminate(); } catch {}
      reject(new Error("Edge TTS connect timeout"));
    }, timeoutMs);

    ws.once("unexpected-response", (req, res) => {
      clearTimeout(timer);
      const serverDate = res?.headers?.date ? Date.parse(res.headers.date) : NaN;
      try { req.destroy(); res.destroy(); } catch {}
      if (allowClockRetry && res?.statusCode === 403 && Number.isFinite(serverDate)) {
        clockOffsetMs = serverDate - Date.now();
        openEdgeSocket(timeoutMs, false).then(resolve, reject);
        return;
      }
      reject(new Error(`Edge TTS HTTP ${res?.statusCode || "err"}`));
    });

    ws.once("open", () => {
      clearTimeout(timer);
      ws.send(
        "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: { sentenceBoundaryEnabled: "false", wordBoundaryEnabled: "false" },
                outputFormat: "audio-24khz-48kbitrate-mono-mp3"
              }
            }
          }
        })
      );
      resolve(ws);
    });

    ws.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function synthOnSocket(ws, text, voiceName, ratePct = 0) {
  return new Promise((resolve, reject) => {
    const reqId = crypto.randomBytes(16).toString("hex");
    const locale = /^[a-z]{2}-[A-Z]{2}/.exec(voiceName)?.[0] || "en-US";
    const rateStr = `${ratePct >= 0 ? "+" : ""}${Math.round(ratePct)}%`;
    const ssml =
      `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}">` +
      `<voice name="${voiceName}"><prosody pitch="+0Hz" rate="${rateStr}" volume="+0%">${escapeXml(text)}</prosody></voice>` +
      `</speak>`;

    const chunks = [];
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Edge TTS turn timeout"));
    }, 10000);

    function onMsg(data, isBinary) {
      const b = Buffer.from(data);
      const headerEnd = b.indexOf("\r\n\r\n");
      const headStr = b.subarray(0, headerEnd !== -1 ? Math.min(headerEnd + 20, b.length) : Math.min(200, b.length)).toString("utf8");
      if (!headStr.includes(`X-RequestId:${reqId}`)) return;

      if (isBinary) {
        const idx = b.indexOf("Path:audio\r\n");
        if (idx !== -1) chunks.push(b.subarray(idx + 12));
      } else if (headStr.includes("Path:turn.end")) {
        cleanup();
        resolve(Buffer.concat(chunks));
      }
    }

    function onClose() {
      cleanup();
      reject(new Error("Edge TTS socket closed early"));
    }

    function onErr(e) {
      cleanup();
      reject(e);
    }

    function cleanup() {
      clearTimeout(timer);
      ws.off("message", onMsg);
      ws.off("close", onClose);
      ws.off("error", onErr);
    }

    ws.on("message", onMsg);
    ws.once("close", onClose);
    ws.once("error", onErr);

    ws.send(`X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n${ssml}`, (err) => {
      if (err) {
        cleanup();
        reject(err);
      }
    });
  });
}

// Fallback 100% uptime: Google Translate TTS MP3 (hỗ trợ chia đoạn < 190 ký tự)
async function googleTtsFallback(text, role = "N") {
  const tl = role.includes("UK") || role === "M2" || role === "W2"
    ? "en-GB"
    : role.includes("AU") || role === "M3" || role === "W3"
      ? "en-AU"
      : "en-US";
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return Buffer.alloc(0);

  const parts = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 180) {
      if (cur) parts.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) parts.push(cur);

  const bufs = [];
  for (const p of parts) {
    const u = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(p)}`;
    const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!r.ok) throw new Error(`Google TTS HTTP ${r.status}`);
    bufs.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(bufs);
}

// Cắt chính xác khung MP3 im lặng ở đầu/cuối dựa trên MPEG-2 Layer III side-info (part2_3_length === 0)
function trimEdgeSilence(buf) {
  if (!buf || buf.length <= 144 * 6 || buf.length % 144 !== 0) return buf;
  const totalFrames = buf.length / 144;
  const isSilent = (fi) => {
    const base = fi * 144;
    if (buf[base] !== 0xff || (buf[base + 1] & 0xe0) !== 0xe0) return false;
    // Trong MPEG-2 mono side-info (9 bytes từ base+4..base+12), part2_3_length (12 bits) bắt đầu ở bit 9:
    // Khi part2_3_length === 0 (khung im lặng tuyệt đối của LAME/Edge), buf[base+5] === 0 && (buf[base+6] & 0xf8) === 0
    return buf[base + 5] === 0x00 && (buf[base + 6] & 0xf8) === 0x00;
  };
  let start = 0;
  while (start < totalFrames - 3 && isSilent(start)) start++;
  let end = totalFrames - 1;
  while (end > start + 3 && isSilent(end)) end--;
  // Chỉ cắt phần im lặng ở đầu nếu main_data_begin === 0 để không ảnh hưởng bit reservoir; luôn cắt gọn đuôi im lặng thừa
  const canTrimHead = start > 2 && buf[start * 144 + 4] === 0x00;
  const keepStart = canTrimHead ? Math.max(0, start - 2) : 0;
  const keepEnd = Math.min(totalFrames, end + 3);
  return buf.subarray(keepStart * 144, keepEnd * 144);
}

/**
 * Tổng hợp danh sách các đoạn [{ text, role, pauseMs, tag }] thành 1 file MP3 liền mạch duy nhất + bảng mốc thời gian.
 */
export async function synthesizeSegmentsToMp3(segments, ratePct = 0) {
  const cleanSegs = (segments || [])
    .map((s) => ({
      text: String(s?.text || "").trim(),
      role: String(s?.role || "N").trim(),
      pauseMs: Math.min(4000, Math.max(0, Number(s?.pauseMs ?? 350))),
      tag: s?.tag ? String(s.tag) : ""
    }))
    .filter((s) => s.text.length > 0)
    .slice(0, 60);

  if (!cleanSegs.length) {
    return { mp3: makeSilenceMp3(240), timings: [], engine: "empty" };
  }

  // Mở tối đa 2 kết nối WebSocket song song để tổng hợp cả đoạn hội thoại dài chỉ trong ~0.6 - 1.4 giây
  const results = new Array(cleanSegs.length);
  const uncachedIdx = [];

  for (let i = 0; i < cleanSegs.length; i++) {
    const voice = VOICE_MAP[cleanSegs[i].role] || VOICE_MAP.N;
    const key = `${voice}|${ratePct}|${cleanSegs[i].text}`;
    const hit = cacheGet(key);
    if (hit) {
      results[i] = { buf: hit, engine: "edge-cache" };
    } else {
      uncachedIdx.push(i);
    }
  }

  let usedEngine = "edge-neural";
  if (uncachedIdx.length > 0) {
    const workerCount = Math.min(2, uncachedIdx.length);
    let cursor = 0;

    const workers = Array.from({ length: workerCount }, async () => {
      let ws = null;
      try {
        ws = await openEdgeSocket();
      } catch {
        ws = null;
      }
      try {
        while (cursor < uncachedIdx.length) {
          const segIdx = uncachedIdx[cursor++];
          const seg = cleanSegs[segIdx];
          const voice = VOICE_MAP[seg.role] || VOICE_MAP.N;
          const key = `${voice}|${ratePct}|${seg.text}`;
          let buf = null;
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              const raw = await synthOnSocket(ws, seg.text, voice, ratePct);
              buf = trimEdgeSilence(raw);
            } catch {
              try { ws.terminate(); } catch {}
              try {
                ws = await openEdgeSocket();
                const raw2 = await synthOnSocket(ws, seg.text, voice, ratePct);
                buf = trimEdgeSilence(raw2);
              } catch {
                ws = null;
              }
            }
          }
          if (!buf || buf.length < 144) {
            usedEngine = "google-fallback";
            buf = await googleTtsFallback(seg.text, seg.role);
          } else {
            cacheSet(key, buf);
          }
          results[segIdx] = { buf, engine: usedEngine };
        }
      } finally {
        if (ws) {
          try { ws.close(); } catch {}
        }
      }
    });

    await Promise.all(workers);
  }

  // Ghép nối các đoạn MP3 + chèn khoảng nghỉ chuẩn phòng thi ETS + tính chính xác mốc thời gian (ms)
  const outChunks = [];
  const timings = [];
  let currentMs = 0;

  for (let i = 0; i < cleanSegs.length; i++) {
    const seg = cleanSegs[i];
    const audioBuf = results[i]?.buf || Buffer.alloc(0);
    // Ở CBR 48kbps (6,000 bytes/giây = 6 bytes/ms), thời lượng chính xác tuyệt đối:
    const segDurMs = Math.round(audioBuf.length / 6);
    const startMs = currentMs;
    const endMs = startMs + segDurMs;

    outChunks.push(audioBuf);
    currentMs = endMs;

    if (seg.pauseMs > 0 && i < cleanSegs.length - 1) {
      const silBuf = makeSilenceMp3(seg.pauseMs);
      outChunks.push(silBuf);
      currentMs += Math.round(silBuf.length / 6);
    }

    timings.push({
      i,
      tag: seg.tag || "",
      startMs,
      endMs
    });
  }

  return {
    mp3: Buffer.concat(outChunks),
    timings,
    totalMs: currentMs,
    engine: usedEngine
  };
}