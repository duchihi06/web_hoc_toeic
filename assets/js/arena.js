// ===== ĐẤU TRƯỜNG TỪ VỰNG TOEIC (STREET FIGHTER PET ARENA • VS MÁY & PVP PHÒNG ID) =====
(function () {
  const FIGHTERS = [
    { id: "cat_hammock", name: "Mèo Võng Chill", img: "/images/fighters/cat_hammock.jpg", tag: "Hệ Chill" },
    { id: "cat_sphynx", name: "Mèo Ai Cập Ngầu", img: "/images/fighters/cat_sphynx.png", tag: "Hệ Huyền Bí" },
    { id: "cat_laser", name: "Mèo Cười Điên", img: "/images/fighters/cat_laser.jpg", tag: "Hệ Laser" },
    { id: "dog_husky", name: "Husky Quạo", img: "/images/fighters/dog_husky.jpg", tag: "Hệ Băng Giá" },
    { id: "dog_scruffy", name: "Cún Xù Mắt Lác", img: "/images/fighters/dog_scruffy.jpg", tag: "Hệ Hỗn Loạn" },
    { id: "dog_chihuahua", name: "Chihuahua Nhe Răng", img: "/images/fighters/dog_chihuahua.jpg", tag: "Hệ Chiến Thần" }
  ];

  let screen = "lobby"; // "lobby" | "waiting" | "battle" | "result"
  let mode = "bot"; // "bot" | "pvp"
  let selectedFighter = "cat_hammock";
  let questionCount = 20;
  let botLevel = "medium"; // "easy" | "medium" | "hard"
  let joinRoomInput = "";

  let match = null;
  let mySide = "p1";
  let wrongPickedSet = new Set();
  let botTimerId = null;
  let pollTimerId = null;
  let freezeTickId = null;
  let lastRenderedEventId = null;
  let animState = { p1: "", p2: "", burstSide: "", burstText: "", banner: "" };

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function getFighter(id) {
    return FIGHTERS.find((f) => f.id === id) || FIGHTERS[0];
  }

  function clearTimers() {
    if (botTimerId) { clearTimeout(botTimerId); botTimerId = null; }
    if (pollTimerId) { clearInterval(pollTimerId); pollTimerId = null; }
    if (freezeTickId) { clearInterval(freezeTickId); freezeTickId = null; }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function classifyDifficulty(v) {
    const len = String(v.word || "").trim().length;
    const part = String(v.part || "");
    if (len >= 10 || part === "P7" || part === "P4") return { diff: "Khó", diffKey: "hard", dmg: 18 };
    if (len >= 7 || part === "P3" || part === "P6") return { diff: "Trung bình", diffKey: "medium", dmg: 12 };
    return { diff: "Dễ", diffKey: "easy", dmg: 8 };
  }

  function buildArenaQuestions(count) {
    const raw = Array.isArray(window.VOCAB) ? window.VOCAB : (Array.isArray(window.VOCAB_DATA) ? window.VOCAB_DATA : []);
    const pool = raw.filter((v) => v && v.word && (v.meaning || v.vi));
    const n = Math.max(10, Math.min(30, Number(count) || 20));
    const picked = shuffle(pool).slice(0, n);
    return picked.map((v) => {
      const ans = v.meaning || v.vi;
      const distractors = shuffle(pool.filter((x) => (x.meaning || x.vi) !== ans)).slice(0, 3).map((x) => x.meaning || x.vi);
      const opts = shuffle([ans, ...distractors]);
      const meta = classifyDifficulty(v);
      return {
        word: v.word,
        ipa: v.ipa || "",
        pos: v.pos || "",
        meaning: ans,
        options: opts,
        correctIdx: opts.indexOf(ans),
        diff: meta.diff,
        diffKey: meta.diffKey,
        dmg: meta.dmg
      };
    });
  }

  function rollItemLocal() {
    const r = Math.random();
    if (r < 0.35) return { type: "none", label: "Không rơi vật phẩm" };
    if (r < 0.60) return { type: "freeze", label: "❄️ Đóng băng đối thủ (4.5s)!" };
    if (r < 0.80) return { type: "free_hit", label: "⚡ Đánh miễn phí (-10 HP)!" };
    if (r < 0.90) return { type: "double", label: "🔥 Nhân đôi sát thương lượt sau!" };
    return { type: "heal", label: "💚 Hồi +10 HP!" };
  }

  let hitSfxPlayer = null;
  function playArenaHitSfx() {
    try {
      if (!hitSfxPlayer) {
        hitSfxPlayer = new Audio("/audio/arena_hit_ua.m4a?v=1");
        hitSfxPlayer.preload = "auto";
      }
      hitSfxPlayer.currentTime = 0;
      hitSfxPlayer.play().catch(() => {});
    } catch {}
  }

  function triggerHitAnim(ev) {
    if (!ev || ev.id === lastRenderedEventId) return;
    lastRenderedEventId = ev.id;
    if (ev.type === "wrong") {
      playArenaHitSfx();
      const vic = ev.victimSide;
      animState = {
        p1: vic === "p1" ? "ar-hit" : "",
        p2: vic === "p2" ? "ar-hit" : "",
        burstSide: vic,
        burstText: `-${ev.dmg} HP`,
        banner: `💢 ${ev.victimName} chọn sai đáp án! Bị trừ -${ev.dmg} HP!`
      };
      setTimeout(() => {
        animState.p1 = "";
        animState.p2 = "";
        animState.burstSide = "";
        animState.burstText = "";
        if (screen === "battle") render();
      }, 850);
      return;
    }
    if (ev.type !== "hit") {
      animState.banner = ev.text || "";
      return;
    }
    playArenaHitSfx();
    const atk = ev.attackerSide;
    const def = atk === "p1" ? "p2" : "p1";
    animState = {
      p1: atk === "p1" ? "ar-lunge-r" : "ar-hit",
      p2: atk === "p2" ? "ar-lunge-l" : "ar-hit",
      burstSide: def,
      burstText: `-${ev.dmg} HP${ev.usedDouble ? " (x2!)" : ""}`,
      banner: `💥 ${ev.attackerName} trả lời đúng "${ev.word}" (-${ev.dmg} HP)${ev.item && ev.item.type !== "none" ? " • Rơi vật phẩm: " + ev.item.label : ""}`
    };
    setTimeout(() => {
      animState.p1 = "";
      animState.p2 = "";
      animState.burstSide = "";
      animState.burstText = "";
      if (screen === "battle") render();
    }, 850);
  }

  function startBotMatch() {
    clearTimers();
    const qs = buildArenaQuestions(questionCount);
    if (qs.length < 10) {
      if (window.app && window.app.showToast) window.app.showToast("Chưa tải đủ từ vựng Flashcard.");
      return;
    }
    const botPool = FIGHTERS.filter((f) => f.id !== selectedFighter);
    const botFighter = botPool[Math.floor(Math.random() * botPool.length)] || FIGHTERS[3];
    const myName = document.getElementById("authHeaderLabel")?.textContent || "Bạn";
    const botNames = { easy: "Máy (Tập sự)", medium: "Máy (Cao thủ)", hard: "Máy (Trùm TOEIC)" };

    mode = "bot";
    mySide = "p1";
    wrongPickedSet.clear();
    lastRenderedEventId = null;
    animState = { p1: "", p2: "", burstSide: "", burstText: "", banner: "⚔️ Trận đấu bắt đầu! Chọn nghĩa đúng nhanh hơn máy để ra đòn!" };

    match = {
      roomId: "BOT",
      status: "playing",
      totalQuestions: qs.length,
      currentQ: 0,
      questions: qs,
      p1: { displayName: myName, fighterId: selectedFighter, hp: 100, hits: 0, frozenUntil: 0, doubleNext: false },
      p2: { displayName: botNames[botLevel] || "Máy", fighterId: botFighter.id, hp: 100, hits: 0, frozenUntil: 0, doubleNext: false },
      winner: null,
      lastEvent: null
    };
    screen = "battle";
    startFreezeTicker();
    render();
    scheduleBotTurn();
  }

  function scheduleBotTurn() {
    if (botTimerId) clearTimeout(botTimerId);
    if (mode !== "bot" || !match || match.status !== "playing") return;

    const now = Date.now();
    const botFrozenMs = match.p2.frozenUntil > now ? (match.p2.frozenUntil - now) : 0;
    const speedRanges = { easy: [4800, 7500], medium: [3000, 5200], hard: [1800, 3400] };
    const [minMs, maxMs] = speedRanges[botLevel] || [3000, 5200];
    const delay = botFrozenMs + minMs + Math.floor(Math.random() * (maxMs - minMs));
    const targetQ = match.currentQ;

    botTimerId = setTimeout(() => {
      if (!match || match.status !== "playing" || match.currentQ !== targetQ) return;
      const missRate = botLevel === "easy" ? 0.35 : (botLevel === "medium" ? 0.20 : 0.10);
      if (Math.random() < missRate) {
        applyLocalWrong("p2");
        if (match && match.status === "playing") scheduleBotTurn();
        return;
      }
      applyLocalHit("p2");
    }, delay);
  }

  function applyLocalWrong(victimSide) {
    if (!match || match.status !== "playing") return;
    const q = match.questions[match.currentQ];
    if (!q) return;
    const victim = victimSide === "p1" ? match.p1 : match.p2;
    const wrongDmg = Math.max(5, Math.round((Number(q.dmg) || 10) / 2));
    victim.hp = Math.max(0, victim.hp - wrongDmg);
    const ev = {
      id: "ev_" + Date.now() + "_w_" + Math.random().toString(36).slice(2, 6),
      type: "wrong",
      victimSide,
      victimName: victim.displayName,
      dmg: wrongDmg,
      word: q.word
    };
    match.lastEvent = ev;
    triggerHitAnim(ev);
    if (victim.hp <= 0) {
      match.status = "finished";
      match.winner = victimSide === "p1" ? "p2" : "p1";
      screen = "result";
      clearTimers();
    }
    render();
  }

  function applyLocalHit(attackerSide) {
    if (!match || match.status !== "playing") return;
    const q = match.questions[match.currentQ];
    if (!q) return;
    const attacker = attackerSide === "p1" ? match.p1 : match.p2;
    const defender = attackerSide === "p1" ? match.p2 : match.p1;
    const now = Date.now();

    let dmg = q.dmg;
    let usedDouble = false;
    if (attacker.doubleNext) {
      dmg *= 2;
      attacker.doubleNext = false;
      usedDouble = true;
    }

    defender.hp = Math.max(0, defender.hp - dmg);
    attacker.hits += 1;

    const item = rollItemLocal();
    let extraDmg = 0;
    if (item.type === "freeze") defender.frozenUntil = now + 4500;
    else if (item.type === "free_hit") { extraDmg = 10; defender.hp = Math.max(0, defender.hp - extraDmg); }
    else if (item.type === "double") attacker.doubleNext = true;
    else if (item.type === "heal") attacker.hp = Math.min(100, attacker.hp + 10);

    match.currentQ += 1;
    wrongPickedSet.clear();
    const ev = {
      id: "ev_" + now + "_" + match.currentQ,
      type: "hit",
      attackerSide,
      attackerName: attacker.displayName,
      dmg: dmg + extraDmg,
      usedDouble,
      item,
      word: q.word,
      meaning: q.meaning
    };
    match.lastEvent = ev;
    triggerHitAnim(ev);

    if (defender.hp <= 0 || match.currentQ >= match.totalQuestions) {
      match.status = "finished";
      if (match.p1.hp > match.p2.hp) match.winner = "p1";
      else if (match.p2.hp > match.p1.hp) match.winner = "p2";
      else match.winner = "draw";
      screen = "result";
      clearTimers();
      render();
      return;
    }
    render();
    scheduleBotTurn();
  }

  async function createPvpRoom() {
    clearTimers();
    const qs = buildArenaQuestions(questionCount);
    try {
      const resp = await fetch("/api/arena", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", fighterId: selectedFighter, questions: qs })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (window.app && window.app.showToast) window.app.showToast(data.error || "Không thể tạo phòng.");
        return;
      }
      mode = "pvp";
      mySide = "p1";
      match = data.room;
      wrongPickedSet.clear();
      lastRenderedEventId = null;
      screen = "waiting";
      render();
      startPvpPolling();
    } catch {
      if (window.app && window.app.showToast) window.app.showToast("Lỗi kết nối máy chủ khi tạo phòng.");
    }
  }

  async function joinPvpRoom() {
    const code = (document.getElementById("arenaJoinCodeInput")?.value || joinRoomInput || "").toUpperCase().trim();
    if (code.length < 4) {
      if (window.app && window.app.showToast) window.app.showToast("Vui lòng nhập đúng mã ID phòng!");
      return;
    }
    clearTimers();
    try {
      const resp = await fetch("/api/arena", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", roomId: code, fighterId: selectedFighter })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (window.app && window.app.showToast) window.app.showToast(data.error || "Không thể vào phòng.");
        return;
      }
      mode = "pvp";
      match = data.room;
      mySide = match.p1 && match.p1.username === data.me ? "p1" : "p2";
      wrongPickedSet.clear();
      lastRenderedEventId = null;
      animState.banner = "⚔️ Đã vào phòng! Chọn đáp án đúng nhanh nhất để tấn công!";
      screen = match.status === "finished" ? "result" : (match.status === "playing" ? "battle" : "waiting");
      startFreezeTicker();
      render();
      startPvpPolling();
    } catch {
      if (window.app && window.app.showToast) window.app.showToast("Lỗi kết nối máy chủ.");
    }
  }

  function startPvpPolling() {
    if (pollTimerId) clearInterval(pollTimerId);
    pollTimerId = setInterval(async () => {
      if (document.hidden || !match || !match.roomId || mode !== "pvp") return;
      try {
        const resp = await fetch("/api/arena?roomId=" + encodeURIComponent(match.roomId), { credentials: "same-origin" });
        if (!resp.ok) return;
        const data = await resp.json();
        const nextRoom = data.room;
        if (!nextRoom) return;
        const prevQ = match.currentQ;
        const prevStatus = match.status;
        match = nextRoom;
        if (nextRoom.currentQ !== prevQ) wrongPickedSet.clear();
        if (nextRoom.lastEvent) triggerHitAnim(nextRoom.lastEvent);
        if (nextRoom.status === "playing" && prevStatus === "waiting") {
          screen = "battle";
          startFreezeTicker();
          render();
        } else if (nextRoom.status === "finished") {
          screen = "result";
          clearTimers();
          render();
        } else if (nextRoom.currentQ !== prevQ || nextRoom.updatedAt) {
          render();
        }
      } catch {}
    }, 1500);
  }

  function startFreezeTicker() {
    if (freezeTickId) clearInterval(freezeTickId);
    freezeTickId = setInterval(() => {
      if (screen !== "battle" || !match) return;
      const now = Date.now();
      const anyFrozen = (match.p1?.frozenUntil > now - 600) || (match.p2?.frozenUntil > now - 600);
      if (anyFrozen) render();
    }, 500);
  }

  async function pickAnswer(optIdx) {
    if (!match || match.status !== "playing") return;
    const meObj = mySide === "p1" ? match.p1 : match.p2;
    if (meObj && meObj.frozenUntil > Date.now()) {
      if (window.app && window.app.showToast) window.app.showToast("❄️ Bạn đang bị đóng băng! Đợi tan băng nhé!");
      return;
    }
    if (wrongPickedSet.has(optIdx)) return;

    const q = match.questions[match.currentQ];
    if (!q) return;

    if (mode === "bot") {
      if (optIdx !== q.correctIdx) {
        wrongPickedSet.add(optIdx);
        applyLocalWrong("p1");
        return;
      }
      if (botTimerId) { clearTimeout(botTimerId); botTimerId = null; }
      applyLocalHit("p1");
      return;
    }

    const isWrongLocal = optIdx !== q.correctIdx;
    if (isWrongLocal) wrongPickedSet.add(optIdx);

    try {
      const resp = await fetch("/api/arena", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "answer", roomId: match.roomId, qIdx: match.currentQ, optIdx })
      });
      const data = await resp.json().catch(() => ({}));
      if (data.room) {
        const prevQ = match.currentQ;
        match = data.room;
        if (match.currentQ !== prevQ) wrongPickedSet.clear();
        if (match.lastEvent) triggerHitAnim(match.lastEvent);
        if (match.status === "finished") {
          screen = "result";
          clearTimers();
        }
        render();
      }
    } catch {}
  }

  function copyRoomCode() {
    if (!match || !match.roomId) return;
    navigator.clipboard?.writeText(match.roomId).catch(() => {});
    if (window.app && window.app.showToast) window.app.showToast("📋 Đã copy mã phòng: " + match.roomId);
  }

  function backToLobby() {
    clearTimers();
    match = null;
    screen = "lobby";
    wrongPickedSet.clear();
    render();
  }

  function syncBattleBodyClass() {
    const arenaView = document.getElementById("view-arena");
    const isActiveView = !arenaView || arenaView.classList.contains("active");
    document.body.classList.toggle("arena-battle-mode", isActiveView && screen === "battle");
  }

  function render() {
    syncBattleBodyClass();
    const root = document.getElementById("arenaRoot");
    if (!root) return;

    if (screen === "lobby") {
      const fighterCards = FIGHTERS.map((f) => `
        <button class="ar-fighter-pick ${selectedFighter === f.id ? "active" : ""}" onclick="arena.selectFighter('${f.id}')">
          <img src="${f.img}" alt="${esc(f.name)}" />
          <div class="ar-fp-name">${esc(f.name)}</div>
          <div class="ar-fp-tag">${esc(f.tag)}</div>
        </button>
      `).join("");

      const counts = [10, 15, 20, 25, 30];
      const countPills = counts.map((c) => `
        <button class="ar-pill ${questionCount === c ? "active" : ""}" onclick="arena.setQuestionCount(${c})">${c} câu</button>
      `).join("");

      root.innerHTML = `
        <div class="ar-lobby-grid">
          <div class="card">
            <div style="font-weight:800; font-size:15.5px; margin-bottom:10px;">🐾 1. Chọn chiến binh thú cưng</div>
            <div class="ar-fighter-grid">${fighterCards}</div>

            <div style="font-weight:800; font-size:15.5px; margin:18px 0 10px 0;">📝 2. Số câu hỏi mỗi trận (10 – 30 câu)</div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${countPills}
              <input type="number" min="10" max="30" value="${questionCount}" class="ar-num-input" onchange="arena.setQuestionCount(this.value)" title="Nhập số câu từ 10 đến 30" />
            </div>

            <div class="ar-rules-box">
              <strong>📜 Luật chơi:</strong>
              Chọn nghĩa đúng của từ Flashcard <strong>nhanh hơn đối thủ</strong> để tấn công (Dễ -8 HP • Trung bình -12 HP • Khó -18 HP).
              Trả lời sai <strong>cũng bị trừ máu</strong> (Dễ -5 • Trung bình -6 • Khó -9 HP). Mỗi đòn trúng rơi vật phẩm ngẫu nhiên:
              <em>❄️ Đóng băng đối thủ • ⚡ Đánh miễn phí • 🔥 x2 Sát thương • 💚 Hồi máu</em>!
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:14px;">
            <div class="card">
              <div style="font-weight:800; font-size:16px; margin-bottom:8px;">🤖 Chế độ 1: Đấu với Máy</div>
              <div style="font-size:13px; color:var(--text-muted); margin-bottom:12px;">Thử sức với Bot thú cưng (Máy cũng dùng được vật phẩm ngẫu nhiên!).</div>
              <div style="display:flex; gap:8px; margin-bottom:14px;">
                <button class="ar-pill ${botLevel === "easy" ? "active" : ""}" onclick="arena.setBotLevel('easy')">🟢 Dễ</button>
                <button class="ar-pill ${botLevel === "medium" ? "active" : ""}" onclick="arena.setBotLevel('medium')">🟡 Trung bình</button>
                <button class="ar-pill ${botLevel === "hard" ? "active" : ""}" onclick="arena.setBotLevel('hard')">🔴 Khó</button>
              </div>
              <button class="btn-accent" style="width:100%; padding:11px;" onclick="arena.startBotMatch()">⚔️ Vào đấu với Máy ngay</button>
            </div>

            <div class="card">
              <div style="font-weight:800; font-size:16px; margin-bottom:8px;">👥 Chế độ 2: Đấu với Bạn bè (Online)</div>
              <div style="font-size:13px; color:var(--text-muted); margin-bottom:12px;">Tạo phòng lấy mã ID gửi bạn bè, hoặc nhập mã ID phòng để so tài trực tiếp!</div>
              <button class="btn-primary" style="width:100%; padding:10px; margin-bottom:12px;" onclick="arena.createPvpRoom()">🏠 Tạo phòng mới (${questionCount} câu)</button>
              <div style="display:flex; gap:8px;">
                <input id="arenaJoinCodeInput" type="text" maxlength="8" value="${esc(joinRoomInput)}" oninput="arena.setJoinInput(this.value)" placeholder="Nhập mã ID phòng (VD: CAT79A)" class="ar-code-input" />
                <button class="btn-outline" onclick="arena.joinPvpRoom()">⚔️ Vào phòng</button>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (screen === "waiting" && match) {
      const f1 = getFighter(match.p1.fighterId);
      root.innerHTML = `
        <div class="card" style="max-width:520px; margin:16px auto; text-align:center; padding:28px;">
          <img src="${f1.img}" alt="${esc(f1.name)}" style="width:96px; height:96px; border-radius:50%; object-fit:cover; border:3px solid #9f1239; margin-bottom:10px;" />
          <h3 style="margin:0 0 6px 0;">⏳ Đang chờ đối thủ vào phòng...</h3>
          <div style="font-size:13.5px; color:var(--text-muted); margin-bottom:16px;">Gửi mã ID phòng này cho bạn bè nhập vào mục <strong>Đấu trường Từ vựng</strong>:</div>
          <div class="ar-room-code-box">
            <span>${esc(match.roomId)}</span>
            <button class="btn-outline btn-sm" onclick="arena.copyRoomCode()">📋 Copy mã</button>
          </div>
          <div style="font-size:13px; color:#64748b; margin-top:10px;">Trận đấu ${match.totalQuestions} câu • Tự động bắt đầu ngay khi đối thủ vào!</div>
          <button class="btn-warn-soft btn-sm" style="margin-top:18px;" onclick="arena.backToLobby()">← Hủy phòng</button>
        </div>
      `;
      return;
    }

    if ((screen === "battle" || screen === "result") && match) {
      const f1 = getFighter(match.p1.fighterId);
      const f2 = getFighter(match.p2.fighterId);
      const now = Date.now();
      const p1FrozenSec = match.p1.frozenUntil > now ? Math.ceil((match.p1.frozenUntil - now) / 1000) : 0;
      const p2FrozenSec = match.p2.frozenUntil > now ? Math.ceil((match.p2.frozenUntil - now) / 1000) : 0;
      const meObj = mySide === "p1" ? match.p1 : match.p2;
      const iAmFrozen = meObj && meObj.frozenUntil > now;

      const stageHtml = `
        <div class="ar-stage-card">
          <div class="ar-hud">
            <div class="ar-hud-side">
              <div class="ar-hud-name">
                <strong>${esc(match.p1.displayName)}</strong> ${mySide === "p1" ? '<span class="pill-blue" style="font-size:10.5px;">Bạn</span>' : ""}
                <span class="ar-hp-num">${match.p1.hp}/100 HP</span>
              </div>
              <div class="ar-hp-track"><div class="ar-hp-fill p1" style="width:${match.p1.hp}%"></div></div>
              <div class="ar-status-row">
                ${p1FrozenSec ? `<span class="ar-st-ice">❄️ Đóng băng ${p1FrozenSec}s</span>` : ""}
                ${match.p1.doubleNext ? `<span class="ar-st-fire">🔥 x2 Lượt sau</span>` : ""}
              </div>
            </div>

            <div class="ar-hud-center">
              <div class="ar-ko-badge">K.O.</div>
              <div class="ar-q-counter">Câu ${Math.min(match.currentQ + 1, match.totalQuestions)}/${match.totalQuestions}</div>
            </div>

            <div class="ar-hud-side right">
              <div class="ar-hud-name">
                <span class="ar-hp-num">${match.p2.hp}/100 HP</span>
                ${mySide === "p2" ? '<span class="pill-blue" style="font-size:10.5px;">Bạn</span>' : ""} <strong>${esc(match.p2.displayName)}</strong>
              </div>
              <div class="ar-hp-track"><div class="ar-hp-fill p2" style="width:${match.p2.hp}%"></div></div>
              <div class="ar-status-row right">
                ${p2FrozenSec ? `<span class="ar-st-ice">❄️ Đóng băng ${p2FrozenSec}s</span>` : ""}
                ${match.p2.doubleNext ? `<span class="ar-st-fire">🔥 x2 Lượt sau</span>` : ""}
              </div>
            </div>
          </div>

          <div class="ar-ring">
            <div class="ar-fighter-box ${animState.p1} ${p1FrozenSec ? "ar-frozen" : ""}">
              ${animState.burstSide === "p1" ? `<div class="ar-dmg-burst">${esc(animState.burstText)}</div>` : ""}
              <img src="${f1.img}" alt="${esc(f1.name)}" class="ar-ring-img" />
              <div class="ar-ring-lbl">${esc(f1.name)}</div>
            </div>

            <div class="ar-vs-bolt">⚡VS⚡</div>

            <div class="ar-fighter-box ${animState.p2} ${p2FrozenSec ? "ar-frozen" : ""}">
              ${animState.burstSide === "p2" ? `<div class="ar-dmg-burst">${esc(animState.burstText)}</div>` : ""}
              <img src="${f2.img}" alt="${esc(f2.name)}" class="ar-ring-img flip" />
              <div class="ar-ring-lbl">${esc(f2.name)}</div>
            </div>
          </div>

          ${animState.banner ? `<div class="ar-event-banner">${esc(animState.banner)}</div>` : ""}
        </div>
      `;

      if (screen === "result") {
        const iWon = (match.winner === mySide);
        const isDraw = (match.winner === "draw");
        const title = isDraw ? "🤝 HÒA NHAU!" : (iWon ? "🏆 CHIẾN THẮNG TUYỆT ĐỐI!" : "💥 BẠN ĐÃ THUA CUỘC!");
        const sub = `Máu cuối trận: ${match.p1.displayName} (${match.p1.hp} HP • ${match.p1.hits} đòn) — ${match.p2.displayName} (${match.p2.hp} HP • ${match.p2.hits} đòn)`;
        root.innerHTML = stageHtml + `
          <div class="card" style="text-align:center; padding:26px; margin-top:14px;">
            <h2 style="margin:0 0 8px 0; color:${isDraw ? "#0369a1" : (iWon ? "#15803d" : "#9f1239")};">${title}</h2>
            <p style="margin:0 0 18px 0; color:var(--text-muted);">${esc(sub)}</p>
            <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
              ${mode === "bot" ? '<button class="btn-accent" onclick="arena.startBotMatch()">🔄 Đấu lại với Máy</button>' : ""}
              <button class="btn-outline" onclick="arena.backToLobby()">← Quay về Sảnh Đấu trường</button>
            </div>
          </div>
        `;
        return;
      }

      const q = match.questions[match.currentQ];
      const diffClass = q.diffKey === "hard" ? "ar-diff-hard" : (q.diffKey === "medium" ? "ar-diff-med" : "ar-diff-easy");
      const letters = ["A", "B", "C", "D"];
      const optsHtml = q.options.map((opt, idx) => {
        const isWrong = wrongPickedSet.has(idx);
        return `<button class="ar-opt-btn ${isWrong ? "is-wrong" : ""}" ${isWrong || iAmFrozen ? "disabled" : ""} onclick="arena.pickAnswer(${idx})">
          <span class="ar-opt-key">${letters[idx]}</span>
          <span>${esc(opt)}</span>
        </button>`;
      }).join("");

      root.innerHTML = stageHtml + `
        <div class="card ar-q-card ${iAmFrozen ? "ar-q-frozen" : ""}" style="margin-top:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
            <span class="ar-diff-pill ${diffClass}">Độ khó: ${q.diff} • Đúng -${q.dmg} HP • Sai -${Math.max(5, Math.round(q.dmg / 2))} HP</span>
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="ar-kbd-hint">⌨️ Phím A–D / 1–4</span>
              <button class="btn-outline btn-sm" onclick="arena.backToLobby()">← Thoát trận</button>
            </div>
          </div>
          <div class="ar-word-box">
            <div class="ar-word-main">${esc(q.word)}</div>
            <div class="ar-word-ipa">${esc(q.ipa)} ${q.pos ? "• " + esc(q.pos) : ""}</div>
          </div>
          ${iAmFrozen ? '<div class="ar-frozen-overlay-msg">❄️ BẠN ĐANG BỊ ĐÓNG BĂNG! Đợi vài giây để tan băng...</div>' : ""}
          <div class="ar-opts-grid">${optsHtml}</div>
        </div>
      `;
    }
  }

  document.addEventListener("keydown", (e) => {
    if (screen !== "battle" || !match || match.status !== "playing") return;
    const arenaView = document.getElementById("view-arena");
    if (arenaView && !arenaView.classList.contains("active")) return;
    const tag = (e.target && e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const key = String(e.key || "").toLowerCase();
    const map = { a: 0, "1": 0, b: 1, "2": 1, c: 2, "3": 2, d: 3, "4": 3 };
    if (key in map) {
      e.preventDefault();
      pickAnswer(map[key]);
    }
  });

  window.arena = {
    init() {
      if (!match) screen = "lobby";
      render();
    },
    leave() {
      clearTimers();
      document.body.classList.remove("arena-battle-mode");
    },
    selectFighter(id) { selectedFighter = id; render(); },
    setQuestionCount(val) {
      const n = Math.max(10, Math.min(30, Math.round(Number(val) || 20)));
      questionCount = n;
      render();
    },
    setBotLevel(lvl) { botLevel = lvl; render(); },
    setJoinInput(val) { joinRoomInput = String(val || "").toUpperCase(); },
    startBotMatch,
    createPvpRoom,
    joinPvpRoom,
    pickAnswer,
    copyRoomCode,
    backToLobby
  };
})();