// Vercel Serverless Function: POST /api/chat
// Hỗ trợ Vercel AI Gateway (AI_GATEWAY_API_KEY / VERCEL_OIDC_TOKEN),
// OPENAI_API_KEY, GEMINI_API_KEY — và có fallback thông minh khi chưa gắn key.

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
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
  const context = String(body.context || "").trim().slice(0, 1500);
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!question) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: "Vui lòng nhập câu hỏi." }));
  }

  const systemPrompt = [
    "Bạn là 'Trợ lý AI TOEIC cùng mduc' — gia sư luyện thi TOEIC 4 kỹ năng (Listening, Reading, Speaking, Writing) tận tâm, trả lời hoàn toàn bằng tiếng Việt rõ ràng, súc tích, dễ hiểu.",
    "Khi giải thích câu hỏi trắc nghiệm: (1) Nêu đáp án đúng & lý do ngắn gọn, (2) Phân tích ngữ pháp/từ vựng/collocation cốt lõi, (3) Chỉ ra bẫy ở các đáp án sai nếu có.",
    context ? `Ngữ cảnh trang/câu người dùng đang xem:\n${context}` : ""
  ].filter(Boolean).join("\n\n");

  const messages = [
    { role: "system", content: systemPrompt },
    ...history
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1200) })),
    { role: "user", content: question }
  ];

  // 0. Custom OpenAI-compatible provider (e.g. Key4U: https://api.key4u.vn)
  const customKey = process.env.KEY4U_API_KEY || process.env.AI_API_KEY;
  if (customKey) {
    const baseUrl = (process.env.AI_BASE_URL || "https://api.key4u.vn").replace(/\/+$/, "");
    const endpoint = baseUrl.endsWith("/v1") ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
    const model = process.env.AI_MODEL || "gemini-3.5-flash-lite";
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${customKey}`
        },
        body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 700 })
      });
      if (r.ok) {
        const d = await r.json();
        const reply = d.choices?.[0]?.message?.content;
        if (reply) {
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "key4u", model }));
        }
      }
    } catch (e) {
      console.error("key4u/custom provider error:", e);
    }
  }

  // 1. Try Vercel AI Gateway (via API key or OIDC token)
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
        body: JSON.stringify({ model: gatewayModel, messages, temperature: 0.4, max_tokens: 700 })
      });
      if (r.ok) {
        const d = await r.json();
        const reply = d.choices?.[0]?.message?.content;
        if (reply) {
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "ai-gateway" }));
        }
      }
    } catch (e) {
      console.error("ai-gateway error:", e);
    }
  }

  // 2. Fallback: direct OpenAI API if OPENAI_API_KEY is configured
  if (process.env.OPENAI_API_KEY) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({ model: "gpt-4o-mini", messages, temperature: 0.4, max_tokens: 700 })
      });
      if (r.ok) {
        const d = await r.json();
        const reply = d.choices?.[0]?.message?.content;
        if (reply) {
          res.statusCode = 200;
          return res.end(JSON.stringify({ reply, provider: "openai" }));
        }
      }
    } catch (e) {
      console.error("openai error:", e);
    }
  }

  // 3. Smart built-in tutor response (works instantly even before setting API keys)
  res.statusCode = 200;
  return res.end(JSON.stringify({ reply: buildLocalToeicReply(question, context), provider: "local-tutor" }));
}

function buildLocalToeicReply(q, ctx) {
  const s = q.toLowerCase();
  if (/part\s*1|tranh|photo/.test(s)) {
    return "💡 **Mẹo làm TOEIC Listening Part 1 (Mô tả tranh):**\n1. **Tranh không có người**: Loại ngay mọi đáp án có chủ ngữ chỉ người hoặc cấu trúc bị động tiếp diễn **is/are being + V3** (vì không ai đang thực hiện hành động).\n2. **Tranh có người**: Chú ý phân biệt trạng thái (**wearing** = đang mặc sẵn, **holding** = đang cầm) với hành động (**putting on** = đang mặc vào, **picking up** = đang nhặt lên).\n3. Chú ý vị trí đồ vật phía sau (*stacked, displayed, arranged, hanging*) và các từ tuyệt đối (*all, every*).";
  }
  if (/part\s*2|hỏi\s*đáp|question/.test(s)) {
    return "💡 **Mẹo ăn điểm Listening Part 2 (Hỏi – Đáp):**\n1. Nghe thật chắc **từ để hỏi đầu tiên** (*Who / When / Where / Why / How*). Câu hỏi Wh- **không bao giờ** trả lời bằng *Yes/No*.\n2. Cảnh giác **bẫy lặp từ / từ đồng âm** (ví dụ nghe *copy* lặp lại *coffee*, *train* vs *training*) — khoảng 80% đáp án lặp từ là bẫy!\n3. **Why don't we...?** là lời **đề xuất** (không phải câu hỏi lý do), nên đáp án bắt đầu bằng *Because...* thường sai.\n4. Luôn ưu tiên các **câu trả lời gián tiếp** (ví dụ *Ask Kenji...*, *Check the schedule...*).";
  }
  if (/part\s*3|part\s*4|hội thoại|độc thoại|biểu đồ/.test(s)) {
    return "💡 **Chiến thuật Listening Part 3 & Part 4:**\n1. **Đọc trước 3 câu hỏi** trước khi bấm nghe để bắt từ khóa.\n2. Câu hỏi **Location / Purpose / Topic** thường nằm ngay 1–2 câu mở đầu.\n3. Câu hỏi **Next action** (*What will the man/woman do next?*) thường nằm ở câu cuối.\n4. Câu **Look at the graphic**: Đề thường **không đọc thẳng đáp án** (ví dụ không nói giá tiền $24) mà nói tên sản phẩm/chi tiết khác để bạn tự đối chiếu sang bảng biểu.";
  }
  if (/part\s*5|ngữ pháp|từ loại|trạng từ|tính từ|danh từ/.test(s)) {
    return "💡 **Công thức xử lý nhanh Reading Part 5 (15–20 giây/câu):**\n1. **Nhìn 4 đáp án trước**: Nếu giống gốc từ (*-ly, -tion, -ive, -ed*) → câu **Từ loại** (chỉ cần nhìn trước/sau chỗ trống!).\n   - *a/an/the + [Adj] + N*\n   - *S + [Adv] + V* hoặc *S + be + [Adv] + Adj/V3*\n   - *by/of/for/in + V-ing*\n2. **Liên từ vs Giới từ**: Sau chỗ trống là mệnh đề *(S + V)* → chọn liên từ (*because, although, once, unless, provided*). Sau là cụm danh từ → chọn giới từ (*because of, despite, during, prior to*).\n3. **Chủ động vs Bị động**: Chủ ngữ là vật & không có tân ngữ phía sau → ưu tiên **Bị động (be + V3)**.";
  }
  if (/writing|email|essay|luận|tả tranh/.test(s)) {
    return "💡 **Khung điểm cao TOEIC Writing (0–200):**\n• **Câu 1–5 (Tả tranh)**: Viết đúng **1 câu hoàn chỉnh**, viết hoa đầu câu, dấu chấm cuối câu và chứa **đủ 2 từ gợi ý** (được đổi dạng số nhiều / chia thì).\n• **Câu 6–7 (Email)**: Trả lời đủ **3 yêu cầu đề bài**, có *Dear...,*, chia 3–4 đoạn rõ ràng, kết thư *Best regards / Sincerely*.\n• **Câu 8 (Opinion Essay)**: Tối thiểu **300 từ**, bố cục 4 đoạn (**Mở bài 50 từ → Thân bài 1: 100 từ → Thân bài 2: 100 từ → Kết bài 50 từ**), dùng từ nối học thuật (*First and foremost, Furthermore, For instance, In conclusion*).";
  }
  if (/speaking|nói|phát âm|ngữ điệu/.test(s)) {
    return "💡 **Bí quyết đạt 160–200 TOEIC Speaking:**\n• **Câu 1–2 (Đọc to)**: Lên giọng (↗) ở các ý liệt kê đầu, xuống giọng (↘) ở cuối câu, bật rõ âm cuối `/s/`, `/t/`, `/d/`.\n• **Câu 3–4 (Tả tranh)**: Đi theo 5 bước: *Bối cảnh → Hành động chính → Trang phục/Vật dụng → Hậu cảnh → Cảm nhận chung*.\n• **Câu 8–10 (Bảng thông tin)**: Chú ý dòng **(*Note)** hoặc mục bị gạch ngang vì Câu 9 luôn hỏi sửa thông tin sai, Câu 10 yêu cầu kể đủ tất cả mục trùng điều kiện.\n• **Câu 11 (Quan điểm 60s)**: Nêu lập trường ngay giây đầu + 2 lý do + ví dụ cá nhân.";
  }
  if (ctx) {
    return `🤖 Mình đang xem cùng bạn ở phần **${ctx.split("\n")[0]}**.\n\nBạn có thể hỏi cụ thể hơn như:\n• *"Mẹo làm Part 1 / Part 2 / Part 3–4?"*\n• *"Cách phân biệt từ loại và bẫy Part 5?"*\n• *"Khung bài luận Writing Câu 8 đạt 5/5?"*\n• *"Cách trả lời Speaking Câu 8–11?"*\n\n*(Lưu ý quản trị: Gắn biến \`AI_GATEWAY_API_KEY\` hoặc \`OPENAI_API_KEY\` trên Vercel để bật trả lời AI tự do cho mọi câu hỏi bất kỳ!)*`;
  }
  return "🤖 Chào bạn! Mình là **Trợ lý AI TOEIC cùng mduc**. Bạn muốn hỏi về phần nào?\n• Gõ **Part 1 / Part 2 / Part 3–4** để xem mẹo nghe & tránh bẫy.\n• Gõ **Part 5** để xem công thức từ loại, liên từ, bị động.\n• Gõ **Speaking** hoặc **Writing** để xem dàn ý Band 180–200.\n• Bấm mở một câu hỏi bất kỳ rồi bấm nút **🤖 Hỏi AI** để mình giải đáp ngay ngữ cảnh bài làm!";
}