// ===== LOGIC ỨNG DỤNG ÔN THI TOEIC 4 KỸ NĂNG ETS & FLASHCARD =====
(function () {
  const STORAGE_KEY = "toeic_4skills_ets_white_v1";

  const defaultState = {
    currentView: "dashboard",
    currentSetId: "ets2024_t1",
    listenPart: "P1",
    readPart: "P5",
    speakTabIdx: 0,
    writeTabIdx: 0,
    answers: {},       // { [uid]: chosenIndex }
    learnedWords: {},  // { [wordId]: true }
    writingDrafts: {}  // { [taskId]: text }
  };

  let state = loadState();
  let filteredVocab = [];
  let fcIndex = 0;
  let fcFlipped = false;

  // Audio TTS state
  let activeAudioBtnId = null;
  let audioQueueToken = 0;
  let cachedVoices = [];

  // Timers & Recorder
  let readingSeconds = 75 * 60;
  let readingTimerId = null;
  let swTimerId = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let activeRecId = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultState));
      return Object.assign(JSON.parse(JSON.stringify(defaultState)), JSON.parse(raw));
    } catch (e) {
      return JSON.parse(JSON.stringify(defaultState));
    }
  }

  // ===== TÀI KHOẢN & ĐỒNG BỘ DATABASE (NEON POSTGRES TRÊN VERCEL) =====
  let currentUser = null;
  let dbApiAvailable = false;
  let authMode = "login";
  let syncTimerId = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
    updateGlobalStats();
    if (currentUser && dbApiAvailable) {
      if (syncTimerId) clearTimeout(syncTimerId);
      syncTimerId = setTimeout(() => syncToCloud(false), 600);
    }
  }

  function updateAuthHeaderUI() {
    const btn = document.getElementById("authHeaderBtn");
    const lbl = document.getElementById("authHeaderLabel");
    if (!btn || !lbl) return;
    if (currentUser) {
      btn.classList.add("logged-in");
      lbl.textContent = currentUser.displayName || currentUser.username;
      btn.title = "Đã đăng nhập & lưu tiến trình trên Database";
    } else {
      btn.classList.remove("logged-in");
      lbl.textContent = "Đăng nhập";
      btn.title = "Đăng nhập hoặc đăng ký để lưu tiến trình lên Database";
    }
  }

  function setAuthError(msg) {
    const el = document.getElementById("authErrorMsg");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
    } else {
      el.classList.remove("hidden");
      el.textContent = msg;
    }
  }

  function setAuthTab(mode) {
    authMode = mode;
    setAuthError("");
    document.getElementById("authTabLogin")?.classList.toggle("active", mode === "login");
    document.getElementById("authTabRegister")?.classList.toggle("active", mode === "register");
    document.getElementById("authDisplayNameField")?.classList.toggle("hidden", mode !== "register");
    const submitBtn = document.getElementById("authSubmitBtn");
    if (submitBtn) {
      submitBtn.textContent = mode === "register" ? "✨ Tạo tài khoản mới" : "🔑 Đăng nhập ngay";
    }
  }

  function openAuthModal() {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    setAuthError("");
    const loggedOut = document.getElementById("authLoggedOutBox");
    const loggedIn = document.getElementById("authLoggedInBox");
    const notice = document.getElementById("authDbNotice");

    if (currentUser) {
      loggedOut?.classList.add("hidden");
      loggedIn?.classList.remove("hidden");
      const nEl = document.getElementById("authProfileName");
      const uEl = document.getElementById("authProfileUser");
      if (nEl) nEl.textContent = currentUser.displayName || currentUser.username;
      if (uEl) uEl.textContent = "@" + currentUser.username;
    } else {
      loggedOut?.classList.remove("hidden");
      loggedIn?.classList.add("hidden");
      setAuthTab(authMode);
      if (notice && !dbApiAvailable) {
        notice.innerHTML = "ℹ️ Đang mở ở chế độ <strong>cục bộ (offline)</strong>. Sau khi bạn đưa web lên <strong>Vercel + gắn Neon Postgres</strong>, mọi người sẽ đăng ký/đăng nhập và lưu dữ liệu trực tiếp vào Database 24/7!";
      }
    }
    modal.classList.remove("hidden");
  }

  function closeAuthModal() {
    document.getElementById("authModal")?.classList.add("hidden");
  }

  async function checkAuthSession() {
    try {
      const resp = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (!resp.ok) {
        dbApiAvailable = false;
        updateAuthHeaderUI();
        return;
      }
      const data = await resp.json();
      dbApiAvailable = Boolean(data.dbReady);
      currentUser = data.user || null;
      updateAuthHeaderUI();
      if (currentUser) {
        await pullProgressFromCloud();
      }
    } catch {
      dbApiAvailable = false;
      currentUser = null;
      updateAuthHeaderUI();
    }
  }

  async function pullProgressFromCloud() {
    try {
      const resp = await fetch("/api/progress", { credentials: "same-origin" });
      if (!resp.ok) return;
      const remote = await resp.json();
      // Merge cloud progress with any local unsaved progress
      state.answers = Object.assign({}, state.answers, remote.answers || {});
      state.learnedWords = Object.assign({}, state.learnedWords, remote.learnedWords || {});
      state.writingDrafts = Object.assign({}, state.writingDrafts, remote.writingDrafts || {});
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
      updateGlobalStats();
      if (state.currentView === "listening") loadListeningPart(state.listenPart, true);
      if (state.currentView === "reading") loadReadingPart(state.readPart, true);
      if (state.currentView === "writing") renderWritingView();
      if (state.currentView === "vocab") refreshVocabView();
    } catch {}
  }

  async function syncToCloud(showMessage) {
    if (!currentUser || !dbApiAvailable) return;
    const statusEl = document.getElementById("authSyncStatus");
    try {
      const resp = await fetch("/api/progress", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: state.answers,
          learnedWords: state.learnedWords,
          writingDrafts: state.writingDrafts
        })
      });
      if (resp.ok) {
        if (statusEl) {
          const t = new Date().toLocaleTimeString("vi-VN");
          statusEl.textContent = `☁️ Đã đồng bộ lên Database lúc ${t}.`;
        }
        if (showMessage) showToast("☁️ Đã lưu tiến trình lên Database thành công!");
      }
    } catch {
      if (showMessage) showToast("Không thể kết nối máy chủ để đồng bộ.");
    }
  }

  async function submitAuthForm() {
    const username = (document.getElementById("authUsername")?.value || "").trim();
    const displayName = (document.getElementById("authDisplayName")?.value || "").trim();
    const password = document.getElementById("authPassword")?.value || "";
    setAuthError("");

    if (!dbApiAvailable) {
      setAuthError("Chế độ máy cá nhân (server.ps1) chưa kết nối Database. Hãy triển khai lên Vercel và gắn Neon Postgres để bật đăng nhập online.");
      return;
    }

    const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    const submitBtn = document.getElementById("authSubmitBtn");
    if (submitBtn) submitBtn.disabled = true;

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, displayName, password })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAuthError(data.error || "Đăng nhập thất bại. Vui lòng thử lại.");
        return;
      }

      currentUser = data.user;
      updateAuthHeaderUI();
      if (authMode === "register") {
        await syncToCloud(false);
        showToast("🎉 Tạo tài khoản & lưu tiến trình lên Database thành công!");
      } else {
        await pullProgressFromCloud();
        showToast(`👋 Xin chào ${currentUser.displayName || currentUser.username}!`);
      }
      openAuthModal();
    } catch {
      setAuthError("Không thể kết nối máy chủ xác thực.");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function logoutAccount() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {}
    currentUser = null;
    updateAuthHeaderUI();
    closeAuthModal();
    showToast("Đã đăng xuất khỏi tài khoản.");
  }

  function showToast(msg) {
    const wrap = document.getElementById("toastContainer");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ===== QUẢN LÝ GIỌNG ĐỌC TEXT-TO-SPEECH TIẾNG ANH =====
  function refreshVoices() {
    if (!("speechSynthesis" in window)) return;
    cachedVoices = window.speechSynthesis.getVoices() || [];
  }

  if ("speechSynthesis" in window) {
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function pickEnglishVoice(role) {
    if (!cachedVoices.length) refreshVoices();
    const enVoices = cachedVoices.filter((v) => /^en(-|_)/i.test(v.lang));
    if (!enVoices.length) return null;

    const femaleRx = /zira|jenny|aria|samantha|victoria|karen|susan|hazel|female|google us english/i;
    const maleRx = /david|mark|guy|ryan|daniel|george|james|alex|male|uk english male/i;

    if (role === "W") {
      return enVoices.find((v) => femaleRx.test(v.name)) || enVoices[0];
    }
    if (role === "M") {
      return enVoices.find((v) => maleRx.test(v.name)) || enVoices[enVoices.length > 1 ? 1 : 0];
    }
    return enVoices.find((v) => /natural|online|google|david|zira/i.test(v.name)) || enVoices[0];
  }

  function getAudioSpeed() {
    const sel = document.getElementById("listenSpeedSelect");
    return sel ? parseFloat(sel.value) || 1.0 : 1.0;
  }

  function setAudioBanner(html) {
    const el = document.getElementById("audioLiveStatus");
    if (el) el.innerHTML = html;
  }

  function updateAudioButtonUI(btnId, isPlaying) {
    document.querySelectorAll(".btn-audio-main[data-abtn]").forEach((btn) => {
      const orig = btn.getAttribute("data-orig-label") || "▶ Bấm để nghe";
      if (btn.getAttribute("data-abtn") === btnId && isPlaying) {
        btn.classList.add("playing");
        btn.innerHTML = "⏹ Đang phát... (Bấm để dừng)";
      } else {
        btn.classList.remove("playing");
        btn.innerHTML = orig;
      }
    });
  }

  function stopAudio() {
    audioQueueToken++;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (activeAudioBtnId) {
      updateAudioButtonUI(activeAudioBtnId, false);
      activeAudioBtnId = null;
    }
    setAudioBanner('🔈 Đã sẵn sàng. Bấm nút <strong>"▶ Bấm để nghe"</strong> ở câu bất kỳ để phát Audio.');
  }

  function playSegments(btnId, segments, forceRestart) {
    if (!("speechSynthesis" in window)) {
      showToast("Trình duyệt không hỗ trợ đọc giọng nói (Web Speech API).");
      return;
    }
    if (!forceRestart && activeAudioBtnId === btnId) {
      stopAudio();
      return;
    }

    stopAudio();
    const myToken = ++audioQueueToken;
    activeAudioBtnId = btnId;
    updateAudioButtonUI(btnId, true);

    const rate = getAudioSpeed();
    let idx = 0;

    function nextSeg() {
      if (myToken !== audioQueueToken) return;
      if (idx >= segments.length) {
        updateAudioButtonUI(btnId, false);
        activeAudioBtnId = null;
        setAudioBanner("✅ Đã phát xong đoạn nghe. Bạn có thể chọn đáp án hoặc bấm <strong>🔁 Nghe lại</strong>.");
        return;
      }

      const seg = segments[idx++];
      setAudioBanner(`🔊 Đang phát: <strong>${seg.label || "Audio tiếng Anh"}</strong>`);

      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = "en-US";
      const voice = pickEnglishVoice(seg.role || "N");
      if (voice) u.voice = voice;
      u.rate = rate;
      if (seg.role === "M") u.pitch = 0.88;
      else if (seg.role === "W") u.pitch = 1.12;
      else u.pitch = 1.0;

      u.onend = () => {
        if (myToken !== audioQueueToken) return;
        setTimeout(nextSeg, seg.pauseMs || 420);
      };
      u.onerror = () => {
        if (myToken !== audioQueueToken) return;
        nextSeg();
      };
      window.speechSynthesis.speak(u);
    }

    nextSeg();
  }

  function speakSingleText(text, role) {
    playSegments("__single__", [{ text: text, role: role || "N", label: "Phát câu tiếng Anh" }], true);
  }

  // ===== ĐIỀU HƯỚNG & THỐNG KÊ =====
  function navigate(viewName) {
    stopAudio();
    state.currentView = viewName;
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById("view-" + viewName);
    if (target) target.classList.add("active");

    document.getElementById("sidebar")?.classList.remove("open"); document.querySelectorAll("#mainNav .sb-item, #mainNav .nav-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-view") === viewName);
    });

    if (viewName === "dashboard") renderHomeCourseCards();
    if (viewName === "syllabus") renderSyllabus();
    if (viewName === "listening") loadListeningPart(state.listenPart);
    if (viewName === "reading") loadReadingPart(state.readPart);
    if (viewName === "speaking") renderSpeakingView();
    if (viewName === "writing") renderWritingView();
    if (viewName === "vocab") refreshVocabView();
    if (viewName === "ai") renderAiMessages();
    updateGlobalStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getAnswerTruthMap() {
    const map = {};
    Object.keys(window.ETS_SETS || {}).forEach((setKey) => {
      const s = window.ETS_SETS[setKey];
      ["P1", "P2"].forEach((p) => {
        ((s.listening[p] && s.listening[p].items) || []).forEach((it) => {
          map[`${setKey}_${it.id}`] = it.answer;
        });
      });
      ["P3", "P4"].forEach((p) => {
        ((s.listening[p] && s.listening[p].sets) || []).forEach((st) => {
          st.questions.forEach((q) => {
            map[`${setKey}_${st.id}_${q.no}`] = q.answer;
          });
        });
      });
      ((s.reading.P5 && s.reading.P5.items) || []).forEach((it) => {
        map[`${setKey}_R5_${it.no}`] = it.answer;
      });
      ["P6", "P7"].forEach((p) => {
        ((s.reading[p] && s.reading[p].sets) || []).forEach((st) => {
          st.questions.forEach((q) => {
            map[`${setKey}_${st.id}_${q.no}`] = q.answer;
          });
        });
      });
    });
    return map;
  }

  function updateGlobalStats() {
    const truth = getAnswerTruthMap();
    const answeredKeys = Object.keys(state.answers).filter((k) => k in truth);
    const totalDone = answeredKeys.length;
    const correctCnt = answeredKeys.filter((k) => state.answers[k] === truth[k]).length;
    const pct = totalDone ? Math.round((correctCnt / totalDone) * 100) : 0;

    const totalVocab = (window.VOCAB || []).length;
    const learnedCnt = Object.keys(state.learnedWords).filter((id) => state.learnedWords[id]).length;

    const elTopQ = document.getElementById("topQuestionsDone");
    const elTopW = document.getElementById("topWordsLearned");
    const elDashDone = document.getElementById("dashDoneCount");
    const elDashPct = document.getElementById("dashCorrectPct");
    const elDashVocab = document.getElementById("dashVocabCount");

    if (elTopQ) elTopQ.textContent = totalDone;
    if (elTopW) elTopW.textContent = learnedCnt;
    if (elDashDone) elDashDone.textContent = totalDone;
    if (elDashPct) elDashPct.textContent = pct + "%";
    if (elDashVocab) elDashVocab.textContent = `${learnedCnt} / ${totalVocab}`;
    const sbDone = document.getElementById("sbDoneCount");
    const sbPct = document.getElementById("sbCorrectPct");
    const sbVoc = document.getElementById("sbVocabCount");
    if (sbDone) sbDone.textContent = totalDone;
    if (sbPct) sbPct.textContent = pct + "%";
    if (sbVoc) sbVoc.textContent = `${learnedCnt} / ${totalVocab}`;
  }

  function resetAllProgress() {
    if (!confirm("Bạn có chắc muốn xóa kết quả đã chọn để luyện lại bộ đề từ đầu? (Bản nháp Writing vẫn được giữ)")) return;
    state.answers = {};
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart);
    if (state.currentView === "reading") loadReadingPart(state.readPart);
    showToast("Đã đặt lại toàn bộ đáp án trắc nghiệm!");
  }

  // ===== CHỌN BỘ ĐỀ ETS (ETS 2024 / ETS 2020) =====
  function initSetDropdowns() {
    const sets = Object.values(window.ETS_SETS || {});
    ["listenSetSelect", "readSetSelect"].forEach((selId) => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      sel.innerHTML = sets.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
      sel.value = state.currentSetId;
    });
  }

  function switchEtsSet(setId) {
    if (!window.ETS_SETS[setId]) return;
    stopAudio();
    state.currentSetId = setId;
    ["listenSetSelect", "readSetSelect"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = setId;
    });
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart);
    if (state.currentView === "reading") loadReadingPart(state.readPart);
    showToast("Đã chuyển sang " + window.ETS_SETS[setId].name);
  }

  function getCurrentSet() {
    return window.ETS_SETS[state.currentSetId] || Object.values(window.ETS_SETS)[0];
  }

  // ===== LIGHTBOX PHÓNG TO HÌNH ẢNH SẮC NÉT =====
  function openLightbox(src, caption) {
    const box = document.getElementById("imageLightbox");
    const img = document.getElementById("lightboxImg");
    const cap = document.getElementById("lightboxCaption");
    if (!box || !img) return;
    img.src = src;
    if (cap) cap.textContent = caption || "";
    box.classList.remove("hidden");
  }

  function closeLightbox() {
    const box = document.getElementById("imageLightbox");
    if (box) box.classList.add("hidden");
  }

  // ===== RENDER TRẮC NGHIỆM DÙNG CHUNG =====
  const LETTERS = ["A", "B", "C", "D"];

  function renderMcqOptions(uid, options, viOptions, correctIdx, explainHtml, hideUntilAnswered, extraViBox) {
    const chosen = state.answers[uid];
    const isAnswered = typeof chosen === "number";
    const peek = document.getElementById("peekTranscriptToggle")?.checked;
    const shouldHideText = hideUntilAnswered && !isAnswered && !peek;

    const rowsHtml = options.map((optText, idx) => {
      const letter = LETTERS[idx];
      let cls = "mcq-opt";
      if (isAnswered) {
        if (idx === correctIdx) cls += " correct";
        else if (idx === chosen) cls += " wrong";
      }
      const labelHtml = shouldHideText
        ? `<span><strong>(${letter})</strong> <i>Nghe Audio và bấm chọn đáp án (${letter})</i></span>`
        : `<span><strong>(${letter})</strong> ${escapeHtml(optText)}</span>` +
          (isAnswered && viOptions && viOptions[idx] ? `<span class="mcq-vi-sub">↳ ${escapeHtml(viOptions[idx])}</span>` : "");

      const miniAudioBtn = (!shouldHideText || isAnswered)
        ? `<button class="btn-audio-mini" title="Nghe riêng phương án ${letter}" data-say="${escapeHtml(optText)}" onclick="app.speakDataAttr(this)">🔊</button>`
        : "";

      return `<div class="mcq-row">
        <button class="${cls}" ${isAnswered ? "disabled" : ""} onclick="app.selectMcq('${uid}', ${idx})">${labelHtml}</button>
        ${miniAudioBtn}
      </div>`;
    }).join("");

    const afterHtml = isAnswered ? `
      ${extraViBox ? `<div class="vi-trans-box"><strong>🇻🇳 Dịch nghĩa:</strong> ${extraViBox}</div>` : ""}
      <div class="explain-box">
        <strong>${chosen === correctIdx ? "✅ Chính xác!" : `❌ Chưa đúng (Đáp án đúng là ${LETTERS[correctIdx]})`} — Giải thích chi tiết:</strong><br/>
        ${explainHtml}
        <div style="margin-top:8px;">
          <button class="btn-outline btn-sm" onclick="app.retryMcq('${uid}')">↺ Làm lại câu này</button>
        </div>
      </div>
    ` : "";

    return `<div class="mcq-list">${rowsHtml}</div>${afterHtml}`;
  }

  function selectMcq(uid, chosenIdx) {
    state.answers[uid] = chosenIdx;
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart, true);
    if (state.currentView === "reading") loadReadingPart(state.readPart, true);
  }

  function retryMcq(uid) {
    delete state.answers[uid];
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart, true);
    if (state.currentView === "reading") loadReadingPart(state.readPart, true);
  }

  function speakDataAttr(btnEl) {
    const txt = btnEl.getAttribute("data-say");
    const role = btnEl.getAttribute("data-role") || "N";
    if (txt) speakSingleText(txt, role);
  }

  // ===== LISTENING (PART 1 – PART 4) =====
  function loadListeningPart(partCode, preserveScroll) {
    if (!preserveScroll) stopAudio();
    state.listenPart = partCode;
    document.querySelectorAll("#listeningPartTabs .part-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-part") === partCode);
    });

    const curSet = getCurrentSet();
    const pData = curSet.listening[partCode];
    const guideEl = document.getElementById("listeningGuideBox");
    const container = document.getElementById("listeningContainer");
    if (!pData || !container) return;

    if (guideEl) {
      guideEl.innerHTML = `<strong>📌 ${escapeHtml(pData.title)}</strong><br/>${escapeHtml(pData.guide)}`;
    }

    if (partCode === "P1") {
      container.innerHTML = pData.items.map((it) => {
        const uid = `${curSet.id}_${it.id}`;
        const abtn = `abtn_${uid}`;
        const playLabel = `▶ Bấm để nghe Câu ${it.no} (4 phương án A–D)`;
        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${it.no} • Part 1</span>
            <span class="pill-blue">${escapeHtml(curSet.badge)} • Ảnh gốc sắc nét</span>
          </div>
          <div class="exam-photo-wrap">
            <img class="exam-photo" src="${it.img}" alt="TOEIC Listening Part 1 Question ${it.no}" onclick="app.openLightbox('${it.img}', 'Listening Part 1 – Câu ${it.no} (${escapeHtml(curSet.badge)})')" />
            <div class="zoom-caption">🔍 Bấm trực tiếp vào bức ảnh để phóng to toàn màn hình</div>
          </div>
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="${abtn}" data-orig-label="${playLabel}" onclick="app.playListeningItem('P1', '${it.id}', false)">${playLabel}</button>
            <button class="btn-audio-replay" onclick="app.playListeningItem('P1', '${it.id}', true)">🔁 Nghe lại từ đầu</button>
          </div>
          ${renderMcqOptions(uid, it.options, it.viOptions, it.answer, it.explain, true, "")}
        </div>`;
      }).join("");
    } else if (partCode === "P2") {
      container.innerHTML = pData.items.map((it) => {
        const uid = `${curSet.id}_${it.id}`;
        const isAnswered = typeof state.answers[uid] === "number";
        const peek = document.getElementById("peekTranscriptToggle")?.checked;
        const abtn = `abtn_${uid}`;
        const playLabel = `▶ Bấm để nghe Câu ${it.no} (Hỏi – Đáp)`;
        const qDisplay = (isAnswered || peek)
          ? `<div class="q-stem">Câu hỏi: "${escapeHtml(it.q)}" ${it.viQ ? `<div class="mcq-vi-sub">↳ ${escapeHtml(it.viQ)}</div>` : ""}</div>`
          : `<div class="q-stem" style="color:var(--text-muted); font-weight:600;">🎧 Câu hỏi được ẩn chữ như đề thi thật — Hãy bấm nút Nghe bên dưới!</div>`;
        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${it.no} • Part 2</span>
            <span class="pill-gray">Question – Response (3 lựa chọn)</span>
          </div>
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="${abtn}" data-orig-label="${playLabel}" onclick="app.playListeningItem('P2', '${it.id}', false)">${playLabel}</button>
            <button class="btn-audio-replay" onclick="app.playListeningItem('P2', '${it.id}', true)">🔁 Nghe lại</button>
            ${(isAnswered || peek) ? `<button class="btn-audio-mini" data-say="${escapeHtml(it.q)}" onclick="app.speakDataAttr(this)">🔊 Nghe riêng câu hỏi</button>` : ""}
          </div>
          ${qDisplay}
          ${renderMcqOptions(uid, it.options, it.viOptions, it.answer, it.explain, true, "")}
        </div>`;
      }).join("");
    } else {
      // Part 3 & Part 4
      container.innerHTML = pData.sets.map((st) => {
        const abtn = `abtn_${curSet.id}_${st.id}`;
        const kindLabel = partCode === "P3" ? "Hội thoại" : "Bài độc thoại";
        const playLabel = `▶ Bấm để nghe ${kindLabel} (Câu ${st.range})`;

        let graphicBlock = "";
        if (st.graphicImg) {
          graphicBlock = `<div class="exam-photo-wrap">
            <div style="font-weight:700; margin-bottom:6px; color:var(--primary);">📊 ${escapeHtml(st.graphicTitle || "Hình ảnh / Biểu đồ đi kèm")}</div>
            <img class="exam-graphic-img" src="${st.graphicImg}" alt="Graphic ${st.range}" onclick="app.openLightbox('${st.graphicImg}', '${escapeHtml(st.graphicTitle || "Biểu đồ câu " + st.range)}')" />
            <div class="zoom-caption">🔍 Bấm vào biểu đồ/bản đồ để phóng to cực nét</div>
          </div>`;
        } else if (st.graphic) {
          graphicBlock = `<div class="doc-box"><div style="font-weight:700; margin-bottom:6px; color:var(--primary);">📊 ${escapeHtml(st.graphicTitle || "Bảng thông tin đi kèm")}</div>${st.graphic}</div>`;
        }

        const scriptHtml = st.script.map((ln) => {
          const spName = ln.sp === "M" ? "Nam (M)" : ln.sp === "W" ? "Nữ (W)" : "Người nói";
          return `<div class="script-line">
            <div>
              <span class="sp-badge sp-${ln.sp}">${spName}</span>
              <span>${escapeHtml(ln.t)}</span>
              ${ln.vi ? `<div class="mcq-vi-sub" style="margin-top:3px;">↳ ${escapeHtml(ln.vi)}</div>` : ""}
            </div>
            <button class="btn-audio-mini" data-say="${escapeHtml(ln.t)}" data-role="${ln.sp}" onclick="app.speakDataAttr(this)">🔊 Nghe</button>
          </div>`;
        }).join("");

        const qsHtml = st.questions.map((qObj) => {
          const uid = `${curSet.id}_${st.id}_${qObj.no}`;
          return `<div class="sub-q-block">
            <div class="q-stem">${qObj.no}. ${escapeHtml(qObj.q)}</div>
            ${renderMcqOptions(uid, qObj.options, null, qObj.answer, qObj.explain, false, "")}
          </div>`;
        }).join('<hr class="sub-q-divider" />');

        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${st.range} • ${partCode}</span>
            <span class="pill-blue">${escapeHtml(curSet.badge)} • ${st.graphicImg || st.graphic ? "Có Biểu đồ / Bản đồ" : kindLabel}</span>
          </div>
          ${graphicBlock}
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="${abtn}" data-orig-label="${playLabel}" onclick="app.playListeningSet('${partCode}', '${st.id}', false)">${playLabel}</button>
            <button class="btn-audio-replay" onclick="app.playListeningSet('${partCode}', '${st.id}', true)">🔁 Nghe lại từ đầu</button>
            <span class="audio-hint-text">${partCode === "P3" ? "Tự động đọc phân vai giọng Nam & Nữ" : "Giọng đọc thông báo chuẩn phòng thi"}</span>
          </div>
          ${qsHtml}
          <details class="transcript-box">
            <summary>📜 Bấm để xem Lời thoại Audio (Transcript) & Dịch song ngữ Câu ${st.range}</summary>
            <div style="margin-top:10px;">${scriptHtml}</div>
          </details>
        </div>`;
      }).join("");
    }
  }

  function playListeningItem(partCode, itemId, forceRestart) {
    const curSet = getCurrentSet();
    const item = (curSet.listening[partCode]?.items || []).find((x) => x.id === itemId);
    if (!item) return;
    const btnId = `abtn_${curSet.id}_${item.id}`;
    const segs = [];

    if (partCode === "P1") {
      segs.push({ text: `Number ${item.no}. Look at the picture marked number ${item.no}.`, role: "N", label: `Câu ${item.no} – Giới thiệu`, pauseMs: 450 });
      item.options.forEach((opt, i) => {
        segs.push({ text: `${LETTERS[i]}. ${opt}`, role: i % 2 === 0 ? "W" : "M", label: `Câu ${item.no} – Phương án (${LETTERS[i]})`, pauseMs: 650 });
      });
    } else if (partCode === "P2") {
      segs.push({ text: `Number ${item.no}. ${item.q}`, role: "M", label: `Câu ${item.no} – Đọc câu hỏi`, pauseMs: 700 });
      item.options.forEach((opt, i) => {
        segs.push({ text: `${LETTERS[i]}. ${opt}`, role: "W", label: `Câu ${item.no} – Phương án (${LETTERS[i]})`, pauseMs: 600 });
      });
    }
    playSegments(btnId, segs, forceRestart);
  }

  function playListeningSet(partCode, setId, forceRestart) {
    const curSet = getCurrentSet();
    const st = (curSet.listening[partCode]?.sets || []).find((x) => x.id === setId);
    if (!st) return;
    const btnId = `abtn_${curSet.id}_${st.id}`;
    const intro = partCode === "P3"
      ? `Questions ${st.range.replace("–", " through ")} refer to the following conversation.`
      : `Questions ${st.range.replace("–", " through ")} refer to the following talk.`;

    const segs = [{ text: intro, role: "N", label: `Giới thiệu Câu ${st.range}`, pauseMs: 600 }];
    st.script.forEach((ln, idx) => {
      const roleName = ln.sp === "M" ? "Giọng Nam" : ln.sp === "W" ? "Giọng Nữ" : "Người độc thoại";
      segs.push({ text: ln.t, role: ln.sp, label: `Câu ${st.range} – Lượt ${idx + 1} (${roleName})`, pauseMs: 450 });
    });
    st.questions.forEach((q) => {
      segs.push({ text: `Number ${q.no}. ${q.q}`, role: "N", label: `Đọc câu hỏi ${q.no}`, pauseMs: 700 });
    });
    playSegments(btnId, segs, forceRestart);
  }
  // ===== READING (PART 5 – PART 7) =====
  function loadReadingPart(partCode, preserveScroll) {
    state.readPart = partCode;
    document.querySelectorAll("#readingPartTabs .part-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-part") === partCode);
    });

    const curSet = getCurrentSet();
    const pData = curSet.reading[partCode];
    const guideEl = document.getElementById("readingGuideBox");
    const container = document.getElementById("readingContainer");
    if (!pData || !container) return;

    if (guideEl) {
      guideEl.innerHTML = `<strong>📌 ${escapeHtml(pData.title)}</strong><br/>${escapeHtml(pData.guide)}`;
    }

    let partTotal = 0;
    let partCorrect = 0;

    if (partCode === "P5") {
      container.innerHTML = pData.items.map((it) => {
        const uid = `${curSet.id}_R5_${it.no}`;
        partTotal++;
        if (state.answers[uid] === it.answer) partCorrect++;
        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${it.no} • Part 5</span>
            <span class="pill-blue">${escapeHtml(it.tag || "Ngữ pháp & Từ vựng ETS")}</span>
          </div>
          <div class="q-stem">${it.no}. ${escapeHtml(it.q)}</div>
          ${renderMcqOptions(uid, it.options, null, it.answer, it.explain, false, it.vi ? escapeHtml(it.vi) : "")}
        </div>`;
      }).join("");
    } else {
      container.innerHTML = pData.sets.map((st) => {
        const qsHtml = st.questions.map((qObj) => {
          const uid = `${curSet.id}_${st.id}_${qObj.no}`;
          partTotal++;
          if (state.answers[uid] === qObj.answer) partCorrect++;
          return `<div class="sub-q-block">
            <div class="q-stem">${qObj.no}. ${escapeHtml(qObj.q)}</div>
            ${renderMcqOptions(uid, qObj.options, null, qObj.answer, qObj.explain, false, "")}
          </div>`;
        }).join('<hr class="sub-q-divider" />');

        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${st.range} • ${partCode}</span>
            <span class="pill-blue">${escapeHtml(st.type || "Reading Passage")}</span>
          </div>
          <div class="doc-box">${st.passage}</div>
          ${st.viPassage ? `<details class="transcript-box" style="margin-bottom:14px;"><summary>🇻🇳 Bấm xem bản dịch Tiếng Việt toàn bài đọc (Câu ${st.range})</summary><div style="margin-top:8px; color:var(--text-body);">${escapeHtml(st.viPassage)}</div></details>` : ""}
          ${qsHtml}
        </div>`;
      }).join("");
    }

    const scoreEl = document.getElementById("readingPartScore");
    if (scoreEl) {
      scoreEl.textContent = `Đúng: ${partCorrect} / ${partTotal} câu trong phần này`;
    }
  }

  function formatMMSS(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function toggleReadingTimer() {
    const btn = document.getElementById("readingTimerBtn");
    const txt = document.getElementById("readingTimerText");
    if (readingTimerId) {
      clearInterval(readingTimerId);
      readingTimerId = null;
      if (btn) btn.textContent = "▶ Tiếp tục bấm giờ";
      return;
    }
    if (btn) btn.textContent = "⏸ Tạm dừng";
    readingTimerId = setInterval(() => {
      if (readingSeconds > 0) {
        readingSeconds--;
        if (txt) txt.textContent = formatMMSS(readingSeconds);
      } else {
        clearInterval(readingTimerId);
        readingTimerId = null;
        showToast("⏰ Đã hết 75 phút làm bài Reading!");
      }
    }, 1000);
  }

  function resetReadingTimer() {
    if (readingTimerId) {
      clearInterval(readingTimerId);
      readingTimerId = null;
    }
    readingSeconds = 75 * 60;
    const txt = document.getElementById("readingTimerText");
    const btn = document.getElementById("readingTimerBtn");
    if (txt) txt.textContent = "75:00";
    if (btn) btn.textContent = "▶ Bắt đầu bấm giờ";
  }

  // ===== SPEAKING (ĐỦ 11 CÂU CHIA 5 PHẦN CHUẨN IIG) =====
  function renderSpeakingView() {
    const groups = (window.SW_DATA && window.SW_DATA.speaking) || [];
    const tabsEl = document.getElementById("speakingTabs");
    const cont = document.getElementById("speakingContainer");
    if (!tabsEl || !cont || !groups.length) return;

    tabsEl.innerHTML = groups.map((g, idx) =>
      `<button class="part-tab ${idx === state.speakTabIdx ? "active" : ""}" onclick="app.selectSpeakingTab(${idx})">${escapeHtml(g.tabLabel)}</button>`
    ).join("");

    const grp = groups[state.speakTabIdx] || groups[0];

    const itemsHtml = grp.items.map((it, iIdx) => {
      const uid = `${grp.id}_${iIdx}`;
      const timerDispId = `spk_timer_${uid}`;
      const recBoxId = `spk_rec_${uid}`;

      return `<div class="q-card">
        <div class="q-header">
          <span class="q-num-badge">${escapeHtml(it.no)}</span>
          <span class="pill-gray">Chuẩn bị: ${it.prepSec}s • Trả lời: ${it.speakSec}s</span>
        </div>

        ${it.img ? `<div class="exam-photo-wrap">
          <img class="exam-photo" src="${it.img}" alt="${escapeHtml(it.no)}" onclick="app.openLightbox('${it.img}', 'TOEIC Speaking – ${escapeHtml(it.no)}')" />
          <div class="zoom-caption">🔍 Bấm vào tranh để phóng to rõ nét</div>
        </div>` : ""}

        ${it.markedText ? `
          <div class="doc-box" style="font-size:15.5px;">${it.markedText}</div>
          <div class="audio-bar">
            <button class="btn-audio-main" data-say="${escapeHtml(it.rawText)}" onclick="app.speakDataAttr(this)">🔊 Bấm nghe giọng đọc mẫu chuẩn</button>
          </div>
          <div class="vi-trans-box"><strong>🇻🇳 Nghĩa đoạn văn:</strong> ${escapeHtml(it.viText)}</div>
          ${it.ipaNotes ? `<div class="explain-box"><strong>🎯 Từ cần chú ý trọng âm & âm cuối:</strong><br/>• ${it.ipaNotes.map(escapeHtml).join("<br/>• ")}</div>` : ""}
        ` : ""}

        ${it.promptEn ? `
          <div class="audio-bar">
            <button class="btn-audio-main" data-say="${escapeHtml(it.promptEn)}" onclick="app.speakDataAttr(this)">▶ Bấm nghe câu hỏi (${escapeHtml(it.no)})</button>
            ${it.hidePromptByDefault ? `<button class="btn-outline btn-sm" onclick="document.getElementById('prm_${uid}').classList.toggle('hidden')">👁️ Hiện / Ẩn chữ câu hỏi</button>` : ""}
          </div>
          <div id="prm_${uid}" class="${it.hidePromptByDefault ? "hidden" : ""}">
            <div class="q-stem">❓ ${escapeHtml(it.promptEn)}</div>
            <div class="mcq-vi-sub" style="margin-bottom:8px;">↳ ${escapeHtml(it.promptVi)}</div>
          </div>
        ` : ""}

        <div class="sw-timer-bar">
          <span>⏱️ Đồng hồ luyện nói: <strong id="${timerDispId}" class="mono-timer">${it.speakSec}s</strong></span>
          <button class="btn-outline btn-sm" onclick="app.startSwCountdown(${it.prepSec}, '${timerDispId}', 'Chuẩn bị')">⏳ Đếm chuẩn bị (${it.prepSec}s)</button>
          <button class="btn-primary btn-sm" onclick="app.startSwCountdown(${it.speakSec}, '${timerDispId}', 'Trả lời')">🎙️ Đếm giờ nói (${it.speakSec}s)</button>
          <button class="btn-secondary btn-sm" id="recBtn_${uid}" onclick="app.toggleVoiceRecord('${uid}')">🎤 Thu âm giọng bạn</button>
        </div>
        <div id="${recBoxId}" style="margin-top:6px;"></div>

        ${it.vocab ? `<div class="vi-trans-box"><strong>💡 Cụm từ vựng ăn điểm nên dùng:</strong><br/>• ${it.vocab.map(escapeHtml).join("<br/>• ")}</div>` : ""}

        ${it.sampleEn ? `
          <details class="transcript-box">
            <summary>🌟 Xem Bài nói mẫu đạt Band 180–200 & Bấm nghe mẫu (${escapeHtml(it.no)})</summary>
            <div style="margin-top:10px;">
              <button class="btn-audio-main btn-sm" style="margin-bottom:10px;" data-say="${escapeHtml(it.sampleEn)}" onclick="app.speakDataAttr(this)">🔊 Nghe bài nói mẫu</button>
              <p style="margin:0 0 8px; font-weight:600;">${escapeHtml(it.sampleEn)}</p>
              <div class="mcq-vi-sub"><strong>Dịch mẫu:</strong> ${escapeHtml(it.sampleVi)}</div>
            </div>
          </details>
        ` : ""}
      </div>`;
    }).join("");

    cont.innerHTML = `
      <div class="guide-banner">
        <strong>📌 ${escapeHtml(grp.title)}</strong><br/>
        ${escapeHtml(grp.criteria)}
        ${grp.scenario ? `<div style="margin-top:6px; color:var(--primary); font-weight:600;">🎧 Tình huống: ${escapeHtml(grp.scenario)}</div>` : ""}
      </div>
      ${grp.scheduleHtml ? grp.scheduleHtml : ""}
      ${itemsHtml}
    `;
  }

  function selectSpeakingTab(idx) {
    stopAudio();
    state.speakTabIdx = idx;
    saveState();
    renderSpeakingView();
  }

  function startSwCountdown(seconds, dispId, label) {
    if (swTimerId) clearInterval(swTimerId);
    let rem = seconds;
    const el = document.getElementById(dispId);
    if (el) el.textContent = `${label}: ${rem}s`;
    swTimerId = setInterval(() => {
      rem--;
      if (rem >= 0) {
        if (el) el.textContent = `${label}: ${rem}s`;
      } else {
        clearInterval(swTimerId);
        swTimerId = null;
        if (el) el.textContent = `Hết giờ ${label}!`;
        showToast(`⏰ Hết thời gian ${label} (${seconds}s)!`);
      }
    }, 1000);
  }

  async function toggleVoiceRecord(uid) {
    const btn = document.getElementById(`recBtn_${uid}`);
    const out = document.getElementById(`spk_rec_${uid}`);
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Trình duyệt không hỗ trợ thu âm Micro.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      activeRecId = uid;
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        const targetBox = document.getElementById(`spk_rec_${activeRecId}`);
        const targetBtn = document.getElementById(`recBtn_${activeRecId}`);
        if (targetBtn) targetBtn.textContent = "🎤 Thu âm lại";
        if (targetBox) {
          targetBox.innerHTML = `<div style="display:flex; align-items:center; gap:10px; padding:8px 12px; border:1px solid var(--success-border); background:var(--success-soft); border-radius:10px;">
            <strong style="color:var(--success); font-size:13px;">✅ Bản thu của bạn:</strong>
            <audio controls src="${url}" style="height:34px;"></audio>
          </div>`;
        }
      };
      mediaRecorder.start();
      if (btn) btn.textContent = "⏹ Đang thu... Bấm để dừng";
      if (out) out.innerHTML = `<span style="color:var(--danger); font-size:13px; font-weight:700;">🔴 Đang thu âm Micro... Hãy nói to rõ ràng!</span>`;
    } catch (err) {
      showToast("Không thể mở Micro. Vui lòng cấp quyền Micro cho trình duyệt.");
    }
  }

  // ===== WRITING (ĐỦ 8 CÂU CHIA 3 PHẦN CHUẨN IIG) =====
  function renderWritingView() {
    const groups = (window.SW_DATA && window.SW_DATA.writing) || [];
    const tabsEl = document.getElementById("writingTabs");
    const cont = document.getElementById("writingContainer");
    if (!tabsEl || !cont || !groups.length) return;

    tabsEl.innerHTML = groups.map((g, idx) =>
      `<button class="part-tab ${idx === state.writeTabIdx ? "active" : ""}" onclick="app.selectWritingTab(${idx})">${escapeHtml(g.tabLabel)}</button>`
    ).join("");

    const grp = groups[state.writeTabIdx] || groups[0];
    let bodyHtml = "";

    if (grp.type === "pictures") {
      bodyHtml = grp.items.map((it) => {
        const draft = state.writingDrafts[it.id] || "";
        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">${escapeHtml(it.no)} • Tả tranh</span>
            <span class="kw-badge">Từ bắt buộc: ${escapeHtml(it.kwDisplay)}</span>
          </div>
          <div class="exam-photo-wrap">
            <img class="exam-photo" src="${it.img}" alt="${escapeHtml(it.no)}" onclick="app.openLightbox('${it.img}', 'TOEIC Writing – ${escapeHtml(it.no)} (${escapeHtml(it.kwDisplay)})')" />
            <div class="zoom-caption">🔍 Bấm vào ảnh để phóng to • Gợi ý: ${escapeHtml(it.hint)}</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <input type="text" class="writing-input-line" id="in_${it.id}" value="${escapeHtml(draft)}" placeholder="Nhập 1 câu tiếng Anh hoàn chỉnh chứa đủ 2 từ (${escapeHtml(it.kwDisplay)})..." oninput="app.saveWritingDraft('${it.id}', this.value)" />
          </div>
          <div style="margin-top:10px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <button class="btn-primary btn-sm" onclick="app.checkPictureSentence('${it.id}')">✅ Kiểm tra câu & Mở đáp án mẫu</button>
          </div>
          <div id="fb_${it.id}"></div>
        </div>`;
      }).join("");
    } else if (grp.type === "emails") {
      bodyHtml = grp.items.map((it) => {
        const draft = state.writingDrafts[it.id] || "";
        const wc = countWords(draft);
        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">${escapeHtml(it.no)} • Viết Email</span>
            <span class="pill-blue">Mục tiêu: ${it.minWords}–140 từ</span>
          </div>
          ${it.promptBox}
          <div class="explain-box" style="margin-bottom:12px;">${it.directions}</div>
          <textarea class="writing-textarea" rows="8" id="in_${it.id}" placeholder="Dear ...," oninput="app.saveWritingDraft('${it.id}', this.value)">${escapeHtml(draft)}</textarea>
          <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <span>📝 Số từ hiện tại: <strong id="wc_${it.id}">${wc}</strong> từ</span>
            <button class="btn-primary btn-sm" onclick="app.checkEmailOrEssay('${it.id}', 'email')">✅ Kiểm tra 3 yêu cầu & Xem Email mẫu 4/4</button>
          </div>
          <div id="fb_${it.id}"></div>
        </div>`;
      }).join("");
    } else if (grp.type === "essay") {
      const it = grp.item;
      const draft = state.writingDrafts[it.id] || "";
      const wc = countWords(draft);
      bodyHtml = `<div class="q-card">
        <div class="q-header">
          <span class="q-num-badge">${escapeHtml(it.no)}</span>
          <span class="pill-blue">Chuẩn Band 190–200: ≥ 300 từ</span>
        </div>
        <div class="doc-box">
          <p style="font-weight:700; font-size:15.5px;">${escapeHtml(it.promptEn)}</p>
          <div class="mcq-vi-sub">↳ ${escapeHtml(it.promptVi)}</div>
        </div>
        <div class="vi-trans-box" style="margin-bottom:12px;">
          <strong>🧭 Dàn ý 4 đoạn ăn trọn điểm 5/5:</strong><br/>
          ${it.outline.map((o) => `<div style="margin-top:4px;">• ${o}</div>`).join("")}
        </div>
        <textarea class="writing-textarea" rows="13" id="in_${it.id}" placeholder="Viết bài luận 4 đoạn (~300 từ) của bạn tại đây..." oninput="app.saveWritingDraft('${it.id}', this.value)">${escapeHtml(draft)}</textarea>
        <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <span>📝 Số từ hiện tại: <strong id="wc_${it.id}">${wc}</strong> / 300 từ</span>
          <button class="btn-primary btn-sm" onclick="app.checkEmailOrEssay('${it.id}', 'essay')">✅ Chấm cấu trúc bài luận & Xem bài mẫu 5/5</button>
        </div>
        <div id="fb_${it.id}"></div>
      </div>`;
    }

    cont.innerHTML = `
      <div class="guide-banner">
        <strong>📌 ${escapeHtml(grp.title)}</strong><br/>
        ${grp.criteria}
      </div>
      <div class="sw-timer-bar">
        <span>⏱️ Đồng hồ phần này: <strong id="wrtTimerDisp" class="mono-timer">${grp.totalMinutes}:00</strong></span>
        <button class="btn-outline btn-sm" onclick="app.startSwCountdown(${grp.totalMinutes * 60}, 'wrtTimerDisp', 'Còn lại')">▶ Bắt đầu đếm ngược ${grp.totalMinutes} phút</button>
      </div>
      ${bodyHtml}
    `;
  }

  function selectWritingTab(idx) {
    state.writeTabIdx = idx;
    saveState();
    renderWritingView();
  }

  function countWords(str) {
    const t = String(str || "").trim();
    return t ? t.split(/\s+/).length : 0;
  }

  function saveWritingDraft(id, val) {
    state.writingDrafts[id] = val;
    saveState();
    const wcEl = document.getElementById(`wc_${id}`);
    if (wcEl) wcEl.textContent = countWords(val);
  }

  function matchesKeywordRoot(sentence, kw) {
    const lower = sentence.toLowerCase();
    const root = kw.toLowerCase().trim();
    if (lower.includes(root)) return true;
    // y -> ies / ied (carry -> carries / carried)
    if (root.endsWith("y") && lower.includes(root.slice(0, -1) + "i")) return true;
    // e -> ing (examine -> examining)
    if (root.endsWith("e") && lower.includes(root.slice(0, -1) + "ing")) return true;
    return false;
  }

  function checkPictureSentence(itemId) {
    const grp = window.SW_DATA.writing.find((g) => g.type === "pictures");
    const it = grp.items.find((x) => x.id === itemId);
    const fb = document.getElementById(`fb_${itemId}`);
    if (!it || !fb) return;

    const val = (state.writingDrafts[itemId] || "").trim();
    const checks = [];
    if (!val) {
      checks.push("❌ Bạn chưa nhập câu trả lời.");
    } else {
      checks.push(/^[A-Z]/.test(val) ? "✅ Đã viết hoa chữ cái đầu câu." : "⚠️ Cần viết hoa chữ cái đầu tiên của câu.");
      checks.push(/[.!]$/.test(val) ? "✅ Đã có dấu chấm kết thúc câu." : "⚠️ Cuối câu cần có dấu chấm (.).");
      checks.push(countWords(val) >= 7 ? `✅ Độ dài câu tốt (${countWords(val)} từ).` : "⚠️ Câu hơi ngắn, nên viết từ 8–15 từ có đầy đủ giới từ chỉ vị trí.");
      it.keywords.forEach((kw) => {
        checks.push(matchesKeywordRoot(val, kw) ? `✅ Đã sử dụng đúng từ khóa "${kw}".` : `❌ Thiếu từ khóa bắt buộc "${kw}".`);
      });
    }

    fb.innerHTML = `<div class="explain-box">
      <strong>📋 Kết quả kiểm tra tự động:</strong><br/>
      ${checks.join("<br/>")}
      <hr class="sub-q-divider" />
      <strong>🌟 3 Câu mẫu chuẩn điểm tối đa (3/3 điểm):</strong><br/>
      ${it.samples.map((s, i) => `${i + 1}. <b>${escapeHtml(s)}</b> <button class="btn-audio-mini" data-say="${escapeHtml(s)}" onclick="app.speakDataAttr(this)">🔊</button>`).join("<br/>")}
      <div style="margin-top:6px;">💡 ${it.explain}</div>
    </div>`;
  }

  function checkEmailOrEssay(itemId, mode) {
    const fb = document.getElementById(`fb_${itemId}`);
    if (!fb) return;
    const val = (state.writingDrafts[itemId] || "").trim();
    const wc = countWords(val);
    const paras = val ? val.split(/\n\s*\n/).filter(Boolean).length : 0;
    let it = null;

    if (mode === "email") {
      const grp = window.SW_DATA.writing.find((g) => g.type === "emails");
      it = grp.items.find((x) => x.id === itemId);
    } else {
      it = window.SW_DATA.writing.find((g) => g.type === "essay").item;
    }

    const notes = [];
    if (mode === "email") {
      notes.push(/dear|hello/i.test(val) ? "✅ Có lời chào mở đầu Email chuyên nghiệp." : "⚠️ Thiếu lời chào mở đầu (Ví dụ: Dear Ms. Morris,).");
      notes.push(/regards|sincerely|best/i.test(val) ? "✅ Có lời kết thư lịch sự." : "⚠️ Thiếu lời kết thư (Ví dụ: Best regards, / Sincerely,).");
      notes.push(wc >= it.minWords ? `✅ Độ dài đạt chuẩn (${wc} từ).` : `⚠️ Bài viết hiện có ${wc} từ (nên viết ít nhất ${it.minWords}–130 từ để giải quyết đủ 3 ý).`);
      notes.push(paras >= 3 ? `✅ Chia bố cục đoạn rõ ràng (${paras} đoạn).` : "⚠️ Nên tách thành 3–4 đoạn ngắn bằng dòng trống để giám khảo dễ chấm.");
    } else {
      notes.push(wc >= 300 ? `✅ Độ dài xuất sắc (${wc} từ — đạt chuẩn Band 5/5 ≥ 300 từ).` : `⚠️ Hiện tại ${wc} từ (Bài luận Câu 8 nên đạt tối thiểu 300 từ để lấy điểm tối đa).`);
      notes.push(paras >= 4 ? `✅ Bố cục chuẩn ${paras} đoạn văn.` : `⚠️ Hiện có ${paras} đoạn (Nên chia đúng 4 đoạn: Mở bài – Thân bài 1 – Thân bài 2 – Kết bài).`);
      const hasLinkers = /(first|furthermore|moreover|however|for instance|for example|in conclusion|therefore)/i.test(val);
      notes.push(hasLinkers ? "✅ Có sử dụng từ nối học thuật (transition words)." : "⚠️ Hãy bổ sung từ nối như First and foremost, Furthermore, For instance, In conclusion.");
    }

    fb.innerHTML = `<div class="explain-box">
      <strong>📋 Nhận xét tự động cho bài viết của bạn:</strong><br/>
      ${notes.join("<br/>")}
      <hr class="sub-q-divider" />
      <strong>🌟 Bài mẫu đạt điểm tối đa (${mode === "email" ? "4/4 điểm" : "5/5 điểm – 320+ từ"}):</strong>
      <pre style="white-space:pre-wrap; font-family:inherit; background:var(--surface-soft); border:1px solid var(--border); padding:12px; border-radius:9px; margin:8px 0;">${escapeHtml(it.sampleEn)}</pre>
      <div class="mcq-vi-sub"><strong>Bản dịch tham khảo:</strong><br/><span style="white-space:pre-line;">${escapeHtml(it.sampleVi)}</span></div>
    </div>`;
  }

  // ===== FLASHCARD TỪ VỰNG 3D (FLASHCARD 3D) =====
  function pickVocabTopic(topic) { const sel = document.getElementById('vocabTopicFilter'); if (sel) sel.value = topic; onVocabFilterChange(); }

  function onVocabFilterChange() {
    const partVal = document.getElementById("vocabPartFilter")?.value || "ALL";
    const topicVal = document.getElementById("vocabTopicFilter")?.value || "ALL";
    const statusVal = document.getElementById("vocabStatusFilter")?.value || "ALL";

    filteredVocab = (window.VOCAB || []).filter((v) => {
      if (partVal !== "ALL" && v.part !== partVal) return false;
      if (topicVal !== "ALL" && v.topic !== topicVal) return false;
      const isLearned = !!state.learnedWords[v.id];
      if (statusVal === "LEARNED" && !isLearned) return false;
      if (statusVal === "UNLEARNED" && isLearned) return false;
      return true;
    });

    fcIndex = 0;
    fcFlipped = false;
    renderCurrentFlashcard();
    renderVocabQuickList();
  }

  function refreshVocabView() {
    if (!filteredVocab.length) onVocabFilterChange();
    else {
      renderCurrentFlashcard();
      renderVocabQuickList();
    }
  }

  function renderCurrentFlashcard() {
    const badgeCnt = document.getElementById("vocabCountBadge");
    if (badgeCnt) badgeCnt.textContent = filteredVocab.length;

    const inner = document.getElementById("flashcardInner");
    if (inner) inner.classList.toggle("flipped", fcFlipped);

    if (!filteredVocab.length) {
      document.getElementById("fcIndexLabel").textContent = "0 / 0";
      document.getElementById("fcWord").textContent = "Không có thẻ nào";
      document.getElementById("fcIpa").textContent = "Hãy đổi bộ lọc ở thanh phía trên";
      document.getElementById("fcMeaning").textContent = "Không có thẻ khớp bộ lọc";
      return;
    }

    if (fcIndex >= filteredVocab.length) fcIndex = 0;
    if (fcIndex < 0) fcIndex = filteredVocab.length - 1;
    const card = filteredVocab[fcIndex];
    const isLearned = !!state.learnedWords[card.id];

    document.getElementById("fcIndexLabel").textContent = `Thẻ ${fcIndex + 1} / ${filteredVocab.length}`;
    const mBadge = document.getElementById("fcMasteryBadge");
    mBadge.textContent = isLearned ? "✅ Đã thuộc" : "📌 Chưa thuộc";
    mBadge.className = "status-pill" + (isLearned ? " learned" : "");

    document.getElementById("fcPartTag").textContent = card.part;
    document.getElementById("fcTopicTag").textContent = card.topic;
    document.getElementById("fcWord").textContent = card.word;
    document.getElementById("fcIpa").textContent = `${card.ipa} • (${card.pos})`;
    document.getElementById("fcBackWord").textContent = `${card.word} (${card.pos}) — ${card.ipa}`;
    document.getElementById("fcMeaning").textContent = card.meaning;
    document.getElementById("fcExEn").textContent = `"${card.exEn}"`;
    document.getElementById("fcExVi").textContent = card.exVi;
    document.getElementById("fcTip").textContent = `💡 Mẹo thi ETS: ${card.tip}`;
  }

  function flipFlashcard() {
    if (!filteredVocab.length) return;
    fcFlipped = !fcFlipped;
    const inner = document.getElementById("flashcardInner");
    if (inner) inner.classList.toggle("flipped", fcFlipped);
  }

  function nextFlashcard() {
    if (!filteredVocab.length) return;
    fcFlipped = false;
    fcIndex = (fcIndex + 1) % filteredVocab.length;
    renderCurrentFlashcard();
  }

  function prevFlashcard() {
    if (!filteredVocab.length) return;
    fcFlipped = false;
    fcIndex = (fcIndex - 1 + filteredVocab.length) % filteredVocab.length;
    renderCurrentFlashcard();
  }

  function shuffleFlashcards() {
    for (let i = filteredVocab.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = filteredVocab[i];
      filteredVocab[i] = filteredVocab[j];
      filteredVocab[j] = tmp;
    }
    fcIndex = 0;
    fcFlipped = false;
    renderCurrentFlashcard();
    renderVocabQuickList();
    showToast("🔀 Đã xáo trộn thứ tự bộ thẻ Flashcard!");
  }

  function markFlashcard(learned) {
    if (!filteredVocab.length) return;
    const card = filteredVocab[fcIndex];
    if (learned) {
      state.learnedWords[card.id] = true;
      showToast(`✅ Đã đánh dấu thuộc từ "${card.word}"!`);
    } else {
      delete state.learnedWords[card.id];
      showToast(`🔄 Đã đưa "${card.word}" vào danh sách cần ôn lại.`);
    }
    saveState();
    renderVocabQuickList();
    nextFlashcard();
  }

  function speakCurrentFlashcard() {
    if (!filteredVocab.length) return;
    speakSingleText(filteredVocab[fcIndex].word, "W");
  }

  function speakFlashcardExample() {
    if (!filteredVocab.length) return;
    speakSingleText(filteredVocab[fcIndex].exEn, "M");
  }

  function jumpToFlashcard(wordId) {
    const idx = filteredVocab.findIndex((x) => x.id === wordId);
    if (idx >= 0) {
      fcIndex = idx;
      fcFlipped = false;
      renderCurrentFlashcard();
      document.getElementById("flashcardStage")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function renderVocabQuickList() {
    const grid = document.getElementById("vocabQuickGrid");
    if (!grid) return;
    const q = (document.getElementById("vocabSearchInput")?.value || "").trim().toLowerCase();
    const list = filteredVocab.filter((v) => !q || v.word.toLowerCase().includes(q) || v.meaning.toLowerCase().includes(q));

    grid.innerHTML = list.map((v) => {
      const isLearned = !!state.learnedWords[v.id];
      return `<div class="vq-item ${isLearned ? "learned" : ""}" onclick="app.jumpToFlashcard('${v.id}')">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(v.word)}</strong>
          <span class="pill-gray" style="font-size:11px;">${escapeHtml(v.part)}</span>
        </div>
        <div style="font-size:13px; color:var(--text-muted); margin-top:2px;">${escapeHtml(v.meaning)}</div>
      </div>`;
    }).join("");
  }

  // Phím tắt bàn phím cho Flashcard & Lightbox
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeLightbox(); closeAuthModal(); }
    if (state.currentView !== "vocab") return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.code === "Space") {
      e.preventDefault();
      flipFlashcard();
    } else if (e.code === "ArrowRight") {
      nextFlashcard();
    } else if (e.code === "ArrowLeft") {
      prevFlashcard();
    }
  });

  // Khởi chạy ứng dụng
  function init() {
    initSetDropdowns();
    onVocabFilterChange();
    updateGlobalStats();
    const params = new URLSearchParams(window.location.search);
    const qSet = params.get("set");
    const qPart = params.get("part");
    const qTab = params.get("tab");
    const qView = params.get("view");
    if (qSet && window.ETS_SETS[qSet]) state.currentSetId = qSet;
    if (qPart && /^P[1-4]$/.test(qPart)) state.listenPart = qPart;
    if (qPart && /^P[5-7]$/.test(qPart)) state.readPart = qPart;
    if (qTab !== null && !isNaN(parseInt(qTab, 10))) { state.speakTabIdx = parseInt(qTab, 10); state.writeTabIdx = parseInt(qTab, 10); }
    initSetDropdowns();
    navigate(qView || state.currentView || "dashboard");
    checkAuthSession();
  }


  // ===== TRANG CHỦ: COURSE CARDS + FAVORITES (MẪU 2) =====
  let homeFilter = "all";
  let syllabusFilter = "ALL";
  let syllabusSearch = "";

  const HOME_COURSES = [
    {
      id: "c_listen", category: "2skills", bannerClass: "",
      miniTag: "Bổ trợ kỹ năng Nghe • 14 bộ đề ETS",
      bigTitle: "LISTENING", bigSub: "Part 1 – Part 4 • Ảnh HD",
      title: "Luyện đề Nghe TOEIC (P1–P4) – Có nút nghe & Ảnh sắc nét",
      meta: "14 bộ đề ETS • Audio phân vai Nam/Nữ • Dịch & giải thích bẫy",
      badge: "AUDIO", action: () => { syllabusFilter = "LISTEN"; navigate("syllabus"); }
    },
    {
      id: "c_read", category: "2skills", bannerClass: "b-indigo",
      miniTag: "Luyện đề Reading cập nhật mới nhất",
      bigTitle: "READING", bigSub: "1.080 câu Part 5 • Đủ P6 & P7",
      title: "Luyện thi TOEIC Đọc hiểu (P5–P7) mục tiêu 700–850+",
      meta: "Đủ 5 năm: ETS 2024 • 2023 • 2022 • 2021 • 2020 (Giải chi tiết)",
      badge: "1.080+ CÂU", action: () => { syllabusFilter = "READ"; navigate("syllabus"); }
    },
    {
      id: "c_vocab", category: "2skills", bannerClass: "b-green",
      miniTag: "EZ Vocab TOEIC • Flashcard 3D",
      bigTitle: "FLASHCARD", bigSub: "150 từ trọng điểm ETS",
      title: "EZ Vocab TOEIC: Học & ghi nhớ từ vựng cốt lõi qua thẻ lật",
      meta: "Phiên âm IPA • Nút nghe phát âm • Ví dụ thực tế trích từ đề",
      badge: "150 THẺ", action: () => navigate("vocab")
    },
    {
      id: "c_speak", category: "4skills", bannerClass: "b-rose",
      miniTag: "Chuẩn thi máy IIG • 0 – 200 điểm",
      bigTitle: "SPEAKING", bigSub: "Đủ 11 câu (5 dạng đề)",
      title: "Luyện thi TOEIC Speaking (Câu 1–11) kèm thu âm Micro",
      meta: "Đánh dấu ngữ điệu • Tả tranh HD • Bảng thông tin & Quan điểm",
      badge: "11 CÂU", action: () => navigate("speaking")
    },
    {
      id: "c_write", category: "4skills", bannerClass: "b-amber",
      miniTag: "Chuẩn thi máy IIG • 0 – 200 điểm",
      bigTitle: "WRITING", bigSub: "Đủ 8 câu (3 dạng đề)",
      title: "Luyện thi TOEIC Writing (Câu 1–8) chấm từ khóa tự động",
      meta: "5 tranh HD bắt buộc 2 từ • 2 Email phản hồi • Essay 300+ từ",
      badge: "8 CÂU", action: () => navigate("writing")
    }
  ];

  function getFavCourses() {
    try { return JSON.parse(localStorage.getItem("toeic_fav_courses") || "{}"); } catch { return {}; }
  }

  function toggleFavCourse(courseId, ev) {
    if (ev) ev.stopPropagation();
    const favs = getFavCourses();
    if (favs[courseId]) delete favs[courseId];
    else favs[courseId] = true;
    try { localStorage.setItem("toeic_fav_courses", JSON.stringify(favs)); } catch {}
    renderHomeCourseCards();
  }

  function filterHomeCards(cat, btnEl) {
    homeFilter = cat;
    document.querySelectorAll(".ctab").forEach((b) => b.classList.toggle("active", b === btnEl));
    renderHomeCourseCards();
  }

  function openHomeCourse(courseId) {
    const c = HOME_COURSES.find((x) => x.id === courseId);
    if (c) c.action();
  }

  function renderHomeCourseCards() {
    const grid = document.getElementById("homeCourseGrid");
    if (!grid) return;
    const favs = getFavCourses();
    const favNum = document.getElementById("favCountNum");
    if (favNum) favNum.textContent = Object.keys(favs).length;

    const list = HOME_COURSES.filter((c) => {
      if (homeFilter === "all") return true;
      if (homeFilter === "fav") return Boolean(favs[c.id]);
      return c.category === homeFilter;
    });

    if (!list.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; color:var(--text-muted);">Chưa có chuyên đề nào trong mục Yêu thích. Bấm biểu tượng ♡ trên thẻ để lưu lại!</div>`;
      return;
    }

    grid.innerHTML = list.map((c) => {
      const isFav = Boolean(favs[c.id]);
      return `<div class="course-card" onclick="app.openHomeCourse('${c.id}')">
        <div class="cc-banner ${c.bannerClass}">
          <button class="cc-fav-btn" title="Thêm vào Yêu thích" onclick="app.toggleFavCourse('${c.id}', event)">${isFav ? "❤️" : "♡"}</button>
          <div class="cc-mini-tag">${escapeHtml(c.miniTag)}</div>
          <div class="cc-big-title">${escapeHtml(c.bigTitle)}</div>
          <div class="cc-big-sub">${escapeHtml(c.bigSub)}</div>
        </div>
        <div class="cc-body">
          <h3>${escapeHtml(c.title)}</h3>
          <div class="cc-meta">${escapeHtml(c.meta)}</div>
          <div class="cc-foot">
            <span class="cc-badge-pill">${escapeHtml(c.badge)}</span>
            <span style="color:var(--accent);">Vào học ngay →</span>
          </div>
        </div>
      </div>`;
    }).join("");
  }

  // ===== KHO ĐỀ DẠNG TIMELINE DỌC ĐỎ ĐẬM (MẪU 3) =====
  function calcPartScore(setKey, skill, partCode) {
    const s = window.ETS_SETS[setKey];
    if (!s || !s[skill] || !s[skill][partCode]) return { total: 0, done: 0, correct: 0 };
    const p = s[skill][partCode];
    let total = 0, done = 0, correct = 0;

    if (skill === "listening" && (partCode === "P1" || partCode === "P2")) {
      (p.items || []).forEach((it) => {
        total++;
        const k = `${setKey}_${it.id}`;
        if (typeof state.answers[k] === "number") {
          done++;
          if (state.answers[k] === it.answer) correct++;
        }
      });
    } else if (skill === "reading" && partCode === "P5") {
      (p.items || []).forEach((it) => {
        total++;
        const k = `${setKey}_R5_${it.no}`;
        if (typeof state.answers[k] === "number") {
          done++;
          if (state.answers[k] === it.answer) correct++;
        }
      });
    } else {
      (p.sets || []).forEach((st) => {
        st.questions.forEach((q) => {
          total++;
          const k = `${setKey}_${st.id}_${q.no}`;
          if (typeof state.answers[k] === "number") {
            done++;
            if (state.answers[k] === q.answer) correct++;
          }
        });
      });
    }
    return { total, done, correct };
  }

  function formatTenPointScore(sc) {
    if (!sc.done) return null;
    const pts = (sc.correct / sc.total) * 10;
    return Number.isInteger(pts) ? `${pts} Điểm` : `${pts.toFixed(2)} Điểm`;
  }

  function filterSyllabus(mode, btnEl) {
    syllabusFilter = mode;
    document.querySelectorAll("#syllabusFilterPills .sf-pill").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-sf") === mode);
    });
    renderSyllabus();
  }

  function openExamFromSyllabus(setId, skill, partOrTab) {
    stopAudio();
    if (skill === "listening") {
      state.currentSetId = setId;
      state.listenPart = partOrTab;
      initSetDropdowns();
      navigate("listening");
    } else if (skill === "reading") {
      state.currentSetId = setId;
      state.readPart = partOrTab;
      initSetDropdowns();
      navigate("reading");
    } else if (skill === "speaking") {
      state.speakTabIdx = partOrTab;
      navigate("speaking");
    } else if (skill === "writing") {
      state.writeTabIdx = partOrTab;
      navigate("writing");
    }
  }

  function renderSyllabus() {
    const cont = document.getElementById("syllabusContainer");
    if (!cont) return;
    document.querySelectorAll("#syllabusFilterPills .sf-pill").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-sf") === syllabusFilter);
    });

    const sets = Object.values(window.ETS_SETS || {});
    const groups = [
      { id: "LISTEN", code: "P1", title: "PART 1: Mô tả tranh (Photographs)", sub: "Audio tự biên soạn • Ảnh gốc độ phân giải cao", skill: "listening" },
      { id: "LISTEN", code: "P2", title: "PART 2: Hỏi – Đáp (Question–Response)", sub: "3 lựa chọn (A)(B)(C) • Ẩn chữ như phòng thi thật", skill: "listening" },
      { id: "LISTEN", code: "P3", title: "PART 3: Hội thoại ngắn & Biểu đồ (Conversations)", sub: "Phân vai giọng Nam – Nữ • Có biểu đồ HD", skill: "listening" },
      { id: "LISTEN", code: "P4", title: "PART 4: Độc thoại & Bản đồ (Talks)", sub: "Thông báo, bản tin • Kèm sơ đồ/lịch trình HD", skill: "listening" },
      { id: "READ", code: "P5", title: "PART 5: Điền câu ngắn (Incomplete Sentences)", sub: "Tổng cộng 1.080 câu gốc ETS 2024 / 2023 / 2022 / 2021 / 2020", skill: "reading" },
      { id: "READ", code: "P6", title: "PART 6: Điền đoạn văn (Text Completion)", sub: "Email, thông báo & điền cả câu theo ngữ cảnh", skill: "reading" },
      { id: "READ", code: "P7", title: "PART 7: Đọc hiểu (Single • Double • Triple Passage)", sub: "Dịch song ngữ & dẫn chứng giải thích chi tiết", skill: "reading" }
    ];

    const q = syllabusSearch.trim().toLowerCase();
    const htmlParts = [];

    groups.forEach((g) => {
      if (syllabusFilter !== "ALL" && syllabusFilter !== g.id) return;
      const rows = sets.map((s, idx) => {
        const sc = calcPartScore(s.id, g.skill, g.code);
        if (!sc.total) return "";
        const title = `Thi Online: ${s.name.split("(")[0].trim()} — ${g.code}`;
        if (q && !title.toLowerCase().includes(q) && !g.title.toLowerCase().includes(q)) return "";
        const scoreStr = formatTenPointScore(sc);
        const tag = s.badge.replace(/\s+/g, "").slice(0, 7).toUpperCase();
        const numStr = String(idx + 1).padStart(2, "0");
        return `<div class="syl-row" onclick="app.openExamFromSyllabus('${s.id}', '${g.skill}', '${g.code}')">
          <div class="syl-node">
            <div class="syl-circle">${numStr}</div>
            <span class="syl-tag">${escapeHtml(tag)}</span>
          </div>
          <div class="syl-main">
            <div class="syl-item-title">${escapeHtml(title)}</div>
            <div class="syl-item-meta">${sc.total} Câu hỏi • Đã làm ${sc.done}/${sc.total}${g.skill === "listening" ? " • Có nút nghe Audio" : " • Giải thích chi tiết"}</div>
          </div>
          <div class="syl-score ${scoreStr ? "" : "todo"}">${scoreStr || "Làm bài →"}</div>
        </div>`;
      }).filter(Boolean);

      if (rows.length) {
        htmlParts.push(`<div class="syl-section">
          <div class="syl-header">
            <div>
              <div class="syl-h-title">${escapeHtml(g.title)}</div>
              <div class="syl-h-sub">${rows.length} Bộ đề thi Online • ${escapeHtml(g.sub)}</div>
            </div>
            <span class="pill-gray">${rows.length} đề</span>
          </div>
          <div class="syl-list">${rows.join("")}</div>
        </div>`);
      }
    });

    if (syllabusFilter === "ALL" || syllabusFilter === "SW") {
      const spkRows = (window.SW_DATA?.speaking || []).map((g, i) => {
        if (q && !g.tabLabel.toLowerCase().includes(q) && !"speaking".includes(q)) return "";
        return `<div class="syl-row" onclick="app.openExamFromSyllabus('', 'speaking', ${i})">
          <div class="syl-node"><div class="syl-circle">${String(i + 1).padStart(2, "0")}</div><span class="syl-tag">SPEAK</span></div>
          <div class="syl-main">
            <div class="syl-item-title">Speaking — ${escapeHtml(g.tabLabel)}</div>
            <div class="syl-item-meta">${g.items.length} câu thực hành • Đồng hồ đếm ngược • Thu âm Micro & Bài mẫu</div>
          </div>
          <div class="syl-score todo">Luyện nói →</div>
        </div>`;
      }).filter(Boolean);

      const wrtRows = (window.SW_DATA?.writing || []).map((g, i) => {
        if (q && !g.tabLabel.toLowerCase().includes(q) && !"writing".includes(q)) return "";
        const cnt = g.items ? g.items.length : 1;
        return `<div class="syl-row" onclick="app.openExamFromSyllabus('', 'writing', ${i})">
          <div class="syl-node"><div class="syl-circle">${String(i + 1).padStart(2, "0")}</div><span class="syl-tag">WRITE</span></div>
          <div class="syl-main">
            <div class="syl-item-title">Writing — ${escapeHtml(g.tabLabel)}</div>
            <div class="syl-item-meta">${cnt} câu • ${g.totalMinutes} phút • Chấm từ khóa & Bài mẫu Band 190+</div>
          </div>
          <div class="syl-score todo">Luyện viết →</div>
        </div>`;
      }).filter(Boolean);

      if (spkRows.length) {
        htmlParts.push(`<div class="syl-section">
          <div class="syl-header"><div><div class="syl-h-title">🎙️ TOEIC SPEAKING (Đủ 11 câu chuẩn IIG)</div><div class="syl-h-sub">5 Phần thi • Thang điểm 0 – 200</div></div><span class="pill-gray">5 phần</span></div>
          <div class="syl-list">${spkRows.join("")}</div>
        </div>`);
      }
      if (wrtRows.length) {
        htmlParts.push(`<div class="syl-section">
          <div class="syl-header"><div><div class="syl-h-title">✍️ TOEIC WRITING (Đủ 8 câu chuẩn IIG)</div><div class="syl-h-sub">3 Phần thi • Thang điểm 0 – 200</div></div><span class="pill-gray">3 phần</span></div>
          <div class="syl-list">${wrtRows.join("")}</div>
        </div>`);
      }
    }

    cont.innerHTML = htmlParts.length ? htmlParts.join("") : `<div class="card" style="text-align:center; color:var(--text-muted);">Không tìm thấy đề phù hợp với từ khóa "${escapeHtml(syllabusSearch)}".</div>`;
  }

  function onGlobalSearch(val) {
    syllabusSearch = String(val || "");
    if (syllabusSearch.trim().length > 0 && state.currentView !== "syllabus") {
      navigate("syllabus");
    } else if (state.currentView === "syllabus") {
      renderSyllabus();
    }
  }

  // ===== TRỢ LÝ AI CHATBOT (GỌI /api/chat + FALLBACK THÔNG MINH) =====
  const aiHistory = [
    {
      role: "assistant",
      content: "Chào bạn! Mình là **Trợ lý AI TOEIC cùng mduc**.\nBạn có thể hỏi bất cứ điều gì về đề Listening (Part 1–4), Reading (Part 5–7), Speaking (11 câu), Writing (8 câu) hoặc từ vựng Flashcard ngay khi đang làm bài!"
    }
  ];

  function formatAiMarkdown(text) {
    return escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function renderAiMessages() {
    const html = aiHistory.map((m) =>
      `<div class="ai-msg ${m.role}">${formatAiMarkdown(m.content)}</div>`
    ).join("");
    ["aiPageMessages", "aiDrawerMessages"].forEach((id) => {
      const box = document.getElementById(id);
      if (box) {
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
      }
    });
  }

  function toggleAiDrawer() {
    const dr = document.getElementById("aiDrawer");
    if (!dr) return;
    dr.classList.toggle("hidden");
    renderAiMessages();
    if (!dr.classList.contains("hidden")) {
      document.getElementById("aiDrawerInput")?.focus();
    }
  }

  function getCurrentStudyContext() {
    const v = state.currentView;
    const s = getCurrentSet();
    if (v === "listening") return `Trang: Listening ${state.listenPart} — Bộ đề: ${s ? s.name : ""}`;
    if (v === "reading") return `Trang: Reading ${state.readPart} — Bộ đề: ${s ? s.name : ""}`;
    if (v === "speaking") return `Trang: TOEIC Speaking — Phần tab ${state.speakTabIdx + 1}`;
    if (v === "writing") return `Trang: TOEIC Writing — Phần tab ${state.writeTabIdx + 1}`;
    if (v === "vocab") return `Trang: EZ Vocab Flashcard`;
    return `Trang: ${v}`;
  }

  function askAiQuick(promptText, isDrawer) {
    const inputId = isDrawer ? "aiDrawerInput" : "aiPageInput";
    const inp = document.getElementById(inputId);
    if (inp) inp.value = promptText;
    sendAiChat(isDrawer ? "drawer" : "page");
  }

  async function sendAiChat(source) {
    const inputId = source === "drawer" ? "aiDrawerInput" : "aiPageInput";
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    inp.value = "";

    aiHistory.push({ role: "user", content: text });
    aiHistory.push({ role: "assistant", content: "⏳ Đang suy nghĩ..." });
    renderAiMessages();

    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          context: getCurrentStudyContext(),
          history: aiHistory.slice(0, -2)
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        aiHistory[aiHistory.length - 1] = { role: "assistant", content: data.reply || "Mình chưa có câu trả lời cho câu hỏi này." };
      } else {
        aiHistory[aiHistory.length - 1] = { role: "assistant", content: "⚠️ Không kết nối được máy chủ AI. Bạn thử hỏi lại sau nhé!" };
      }
    } catch {
      aiHistory[aiHistory.length - 1] = {
        role: "assistant",
        content: "🤖 Đang ở chế độ offline — khi bạn mở trên **https://duciuoi.vercel.app**, mình sẽ trả lời trực tiếp qua máy chủ AI!"
      };
    }
    renderAiMessages();
  }
  window.app = {
    state,
    navigate,
    switchEtsSet,
    loadListeningPart,
    playListeningItem,
    playListeningSet,
    stopAudio,
    speakDataAttr,
    selectMcq,
    retryMcq,
    loadReadingPart,
    toggleReadingTimer,
    resetReadingTimer,
    selectSpeakingTab,
    startSwCountdown,
    toggleVoiceRecord,
    selectWritingTab,
    saveWritingDraft,
    checkPictureSentence,
    checkEmailOrEssay,
    pickVocabTopic,
    onVocabFilterChange,
    flipFlashcard,
    nextFlashcard,
    prevFlashcard,
    shuffleFlashcards,
    markFlashcard,
    speakCurrentFlashcard,
    speakFlashcardExample,
    jumpToFlashcard,
    renderVocabQuickList,
    openLightbox,
    closeLightbox,
    resetAllProgress,
    openAuthModal,
    closeAuthModal,
    setAuthTab,
    submitAuthForm,
    logoutAccount,
    syncToCloud,
    filterHomeCards,
    openHomeCourse,
    toggleFavCourse,
    filterSyllabus,
    openExamFromSyllabus,
    onGlobalSearch,
    toggleAiDrawer,
    askAiQuick,
    sendAiChat
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();