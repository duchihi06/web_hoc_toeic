// Vercel Serverless Function: POST /api/chat
// Trợ lý AI TOEIC rất có ích — trả lời ngắn gọn, đúng trọng tâm, định dạng sạch đẹp 100%.

import { metric } from "@vercel/functions";
import { getSessionUser, appendChatMessages } from "./_db.js";

function cleanAiReply(raw) {
  return String(raw || "")
    .replace(/\$\\rightarrow\$|\\rightarrow|\$->\$/g, "→")
    .replace(/\$\\Rightarrow\$|\\Rightarrow|\$=>\$/g, "⇒")
    .replace(/\$\\neq\$|\\neq/g, "≠")
    .replace(/\$\\approx\$|\\approx/g, "≈")
    .replace(/\$([^$\n]{1,40})\$/g, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\_/g, "_")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }

  const startedAt = performance.now();
  const sessionUser = await getSessionUser(req).catch(() => null);
  async function persistTurn(replyText, usedModel) {
    if (!sessionUser || !replyText) return;
    try {
      await appendChatMessages(sessionUser, [
        { role: "user", content: question, context },
        { role: "assistant", content: replyText, context, model: usedModel || "" }
      ]);
    } catch (e) { console.error("persist chat turn error:", e); }
  }

  let body = {};
  if (req.body && typeof req.body === "object") {
    body = req.body;
  } else {
    body = await new Promise((resolve) => {
      let raw = "";
      req.on("data", (c) => { raw += c; if (raw.length > 512 * 1024) req.destroy(); });
      req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); } });
      req.on("error", () => resolve({}));
    });
  }

  const question = String(body.message || "").trim();
  const context = String(body.context || "").trim().slice(0, 1200);
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  if (!question) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: "Vui lòng nhập câu hỏi." }));
  }

  const systemPrompt = [
    "Bạn là 'Trợ lý AI TOEIC rất có ích' — gia sư TOEIC 4 kỹ năng trả lời bằng tiếng Việt CỰC KỲ NGẮN GỌN, SÚC TÍCH, ĐÚNG TRỌNG TÂM.",
    "QUY TẮC BẮT BUỘC:\n" +
    "- Đi thẳng ngay vào câu trả lời ở dòng đầu tiên. KHÔNG chào hỏi rườm rà, KHÔNG dẫn nhập dài dòng, KHÔNG tự ra thêm bài tập thử sức ở cuối trừ khi người học yêu cầu.\n" +
    "- Độ dài mục tiêu: chỉ 4–8 dòng ngắn gọn (khoảng 70–150 từ). Chỉ viết dài hơn nếu người học yêu cầu viết bài luận/email mẫu.\n" +
    "- Khi giải câu trắc nghiệm: (1) Chốt đáp án đúng + dịch nhanh 1 câu, (2) Công thức/dấu hiệu nhận biết 3 giây, (3) Bẫy cần tránh (1 dòng).\n" +
    "- ĐỊNH DẠNG SẠCH: Dùng gạch đầu dòng (- ), chữ đậm (**từ khóa**), mũi tên Unicode (→). TUYỆT ĐỐI KHÔNG dùng LaTeX ($\\rightarrow$), KHÔNG dùng thẻ HTML (<br>), KHÔNG dùng bảng Markdown (|...|), KHÔNG dùng ký tự \\_.",
    context ? `Ngữ cảnh người học đang mở: ${context}` : ""
  ].filter(Boolean).join("\n\n");

  const messages = [
    { role: "system", content: systemPrompt },
    ...history
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, 800) })),
    { role: "user", content: question }
  ];

  // 0. Key4U / OpenAI-compatible provider
  const customKey = process.env.KEY4U_API_KEY || process.env.AI_API_KEY;
  if (customKey) {
    const baseUrl = (process.env.AI_BASE_URL || "https://api.key4u.vn").replace(/\/+$/, "");
    const endpoint = baseUrl.endsWith("/v1") ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
    const model = process.env.AI_MODEL || "gpt-5.4-nano";
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${customKey}`
        },
        body: JSON.stringify({ model, messages, temperature: 0.25, max_tokens: 900 })
      });
      if (r.ok) {
        const d = await r.json();
        const rawReply = d.choices?.[0]?.message?.content;
        if (rawReply) {
          const reply = cleanAiReply(rawReply);
          await persistTurn(reply, model);
          metric("ai_chat.replied", 1, { outcome: "success", provider: "key4u" });
          metric("ai_chat.duration_ms", performance.now() - startedAt, { outcome: "success", provider: "key4u" });
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "key4u", model }));
        }
      }
    } catch (e) {
      console.error("key4u/custom provider error:", e);
    }
  }

  // 1. Vercel AI Gateway
  const gatewayKey = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  const gatewayModel = process.env.AI_GATEWAY_MODEL || "openai/gpt-4o-mini";
  if (gatewayKey) {
    try {
      const r = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${gatewayKey}`
        },
        body: JSON.stringify({ model: gatewayModel, messages, temperature: 0.25, max_tokens: 900 })
      });
      if (r.ok) {
        const d = await r.json();
        const rawReply = d.choices?.[0]?.message?.content;
        if (rawReply) {
          const reply = cleanAiReply(rawReply);
          await persistTurn(reply, gatewayModel);
          metric("ai_chat.replied", 1, { outcome: "success", provider: "ai-gateway" });
          metric("ai_chat.duration_ms", performance.now() - startedAt, { outcome: "success", provider: "ai-gateway" });
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "ai-gateway" }));
        }
      }
    } catch (e) {
      console.error("ai-gateway error:", e);
    }
  }

  // 2. Direct OpenAI API fallback
  if (process.env.OPENAI_API_KEY) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({ model: "gpt-4o-mini", messages, temperature: 0.25, max_tokens: 900 })
      });
      if (r.ok) {
        const d = await r.json();
        const rawReply = d.choices?.[0]?.message?.content;
        if (rawReply) {
          const reply = cleanAiReply(rawReply);
          await persistTurn(reply, "gpt-4o-mini");
          metric("ai_chat.replied", 1, { outcome: "success", provider: "openai" });
          metric("ai_chat.duration_ms", performance.now() - startedAt, { outcome: "success", provider: "openai" });
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "openai" }));
        }
      }
    } catch (e) {
      console.error("openai error:", e);
    }
  }

  // 3. Built-in local TOEIC tutor fallback
  metric("ai_chat.replied", 1, { outcome: "fallback", provider: "local-tutor" });
  metric("ai_chat.duration_ms", performance.now() - startedAt, { outcome: "fallback", provider: "local-tutor" });
  res.statusCode = 200;
  const fallbackReply = buildLocalToeicReply(question, context);
  await persistTurn(fallbackReply, "local-tutor");
  return res.end(JSON.stringify({ reply: fallbackReply, provider: "local-tutor" }));
}

function buildLocalToeicReply(q, ctx) {
  const s = q.toLowerCase();
  if (/part\s*1|tranh|photo/.test(s)) {
    return "**Mẹo Listening Part 1 (Mô tả tranh):**\n- **Tranh không người:** Loại ngay chủ ngữ người & câu có **is/are being + V3**.\n- **Tranh có người:** Phân biệt trạng thái (**wearing** = đang mặc sẵn) ≠ hành động (**putting on** = đang mặc vào).\n- Cảnh giác từ tuyệt đối (*all, every*) và vị trí vật phụ phía sau.";
  }
  if (/part\s*2|hỏi\s*đáp|question/.test(s)) {
    return "**Mẹo Listening Part 2 (Hỏi – Đáp):**\n- Bắt chắc từ đầu câu (**Who / When / Where / Why / How**) → loại ngay đáp án *Yes/No*.\n- Tránh **bẫy lặp từ / đồng âm** (*train* ≠ *training*, *copy* ≠ *coffee*).\n- **Why don't we...?** là lời rủ/đề xuất → ưu tiên *Good idea / Sounds great*, loại *Because*.";
  }
  if (/part\s*3|part\s*4|hội thoại|độc thoại|biểu đồ/.test(s)) {
    return "**Mẹo Listening Part 3 & 4:**\n- Đọc trước 3 câu hỏi trước khi băng chạy.\n- Câu đầu thường ở 2 dòng thoại đầu; câu *do next* nằm ở cuối bài.\n- Câu **biểu đồ/bản đồ**: Nghe thông tin gián tiếp (tên món/khung giờ) rồi dóng sang cột bên cạnh để chọn.";
  }
  if (/part\s*5|ngữ pháp|từ loại|trạng từ|tính từ|danh từ/.test(s)) {
    return "**Công thức 3 giây Reading Part 5:**\n- **Từ loại:** `a/an/the + Adj + N` • `be + Adv + V3/Adj` • `Giới từ + V-ing/N`.\n- **Liên từ vs Giới từ:** Sau chỗ trống có `S + V chia thì` → chọn **Although / Because / While**; chỉ có `Cụm N / V-ing` → chọn **Despite / Because of / During**.\n- **Chủ ngữ vật + không có tân ngữ sau V** → chọn **Bị động (be + V3)**.";
  }
  if (/writing|email|essay|luận|tả tranh/.test(s)) {
    return "**Khung ăn điểm TOEIC Writing:**\n- **Câu 1–5 (Tả tranh):** 1 câu hoàn chỉnh, dùng đủ **2 từ gợi ý**, đúng ngữ pháp.\n- **Câu 6–7 (Email):** Mở đầu *Dear...,*, trả lời đủ **3 yêu cầu**, kết thư *Best regards,*.\n- **Câu 8 (Essay ≥ 300 từ):** 4 đoạn rõ ràng (*Mở bài nêu quan điểm → Lý do 1 + ví dụ → Lý do 2 + ví dụ → Kết bài*).";
  }
  if (/speaking|nói|phát âm|ngữ điệu/.test(s)) {
    return "**Bí quyết TOEIC Speaking 160–200:**\n- **Câu 1–2:** Ngắt nghỉ đúng dấu phẩy, bật rõ âm cuối.\n- **Câu 3–4 (Tả tranh):** *Tổng quan → Hành động chính → Chi tiết phụ → Bối cảnh*.\n- **Câu 8–10 (Lịch trình):** Chú ý dòng `(*Note)` để sửa thông tin sai ở Câu 9.\n- **Câu 11 (60s):** Chốt quan điểm ngay câu đầu + 2 lý do + 1 ví dụ ngắn.";
  }
  return `**Trợ lý AI TOEIC rất có ích** sẵn sàng hỗ trợ${ctx ? ` (${ctx})` : ""}!\n- Dán câu hỏi trắc nghiệm bạn đang phân vân để mình giải nhanh trong 4 dòng.\n- Hoặc hỏi gọn: *Phân biệt despite/although*, *Mẹo Part 2*, *Dàn ý Writing Câu 8*.`;
}