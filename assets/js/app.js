// ===== LOGIC ỨNG DỤNG ÔN THI TOEIC 4 KỸ NĂNG ETS & FLASHCARD =====
(function () {
  const USER_CACHE_PREFIX = "toeic_user_state_v2_";

  const defaultState = {
    currentView: "dashboard",
    currentSetId: "ets2024_t1",
    listenPart: "P1",
    readPart: "P5",
    speakTabIdx: 0,
    writeTabIdx: 0,
    answers: {},       // { [uid]: chosenIndex }
    learnedWords: {},  // { [wordId]: true }
    writingDrafts: {}, // { [taskId]: text }
    submittedParts: {}, // { [scopeKey]: true }
    historyLog: []     // [{ id, at, setId, setName, skill, partCode, correct, total, pct, score10 }]
  };

  function makeFreshState() {
    return JSON.parse(JSON.stringify(defaultState));
  }

  let state = makeFreshState();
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

  function getUserCacheKey(username) {
    return USER_CACHE_PREFIX + String(username || "").toLowerCase();
  }

  function loadUserLocalCache(username) {
    try {
      const raw = localStorage.getItem(getUserCacheKey(username));
      if (!raw) return null;
      return Object.assign(makeFreshState(), JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function saveUserLocalCache() {
    if (!currentUser || !currentUser.username) return;
    try {
      localStorage.setItem(getUserCacheKey(currentUser.username), JSON.stringify(state));
    } catch {}
  }

  // ===== TÀI KHOẢN, BẮT BUỘC ĐĂNG NHẬP & LƯU LỊCH SỬ RIÊNG TỪNG NGƯỜI =====
  let currentUser = null;
  let dbApiAvailable = false;
  let authChecked = false;
  let storageLabel = "Đám mây";
  let authMode = "login";
  let syncTimerId = null;
  let pendingProtectedView = null;
  let pendingProtectedAction = null;

  const PROTECTED_VIEWS = new Set(["listening", "reading", "speaking", "writing", "vocab", "ai", "arena", "admin"]);

  function requireLogin(reasonMsg, afterLoginFn) {
    if (currentUser) return true;
    if (typeof afterLoginFn === "function") {
      pendingProtectedAction = afterLoginFn;
    }
    openAuthModal("login", reasonMsg || "🔒 Vui lòng đăng nhập (hoặc tạo tài khoản mới) để bắt đầu làm bài và lưu lịch sử riêng của bạn!");
    return false;
  }

  function saveState(immediate) {
    if (currentUser) {
      saveUserLocalCache();
    }
    updateGlobalStats();
    if (currentUser && dbApiAvailable) {
      if (syncTimerId) clearTimeout(syncTimerId);
      if (immediate) {
        syncTimerId = null;
        syncToCloud(false);
      } else {
        syncTimerId = setTimeout(() => { syncTimerId = null; syncToCloud(false); }, 2500);
      }
    }
  }

  function formatHistoryTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
    } catch {
      return "";
    }
  }

  function recordExamHistory(curSet, skill, partCode) {
    if (!currentUser || !curSet) return;
    const qList = getPartQuestionsList(curSet, skill, partCode);
    if (!qList.length) return;
    const correct = qList.filter((q) => state.answers[q.uid] === q.answer).length;
    const total = qList.length;
    const pct = Math.round((correct / total) * 100);
    const score10 = ((correct / total) * 10).toFixed(1).replace(/\.0$/, "");
    state.historyLog = Array.isArray(state.historyLog) ? state.historyLog : [];
    state.historyLog.unshift({
      id: "h_" + Date.now(),
      at: new Date().toISOString(),
      setId: curSet.id,
      setName: stripDePrefix(curSet.name).split("(")[0].trim(),
      skill,
      partCode,
      correct,
      total,
      pct,
      score10,
      durationSec: examAttemptStartedAt ? Math.max(1, Math.round((Date.now() - examAttemptStartedAt) / 1000)) : 0
    });
    if (state.historyLog.length > 80) state.historyLog = state.historyLog.slice(0, 80);
    renderDashboardAuthAndHistory();
  }

  function openHistoryExam(setId, skill, partCode) {
    if (!requireLogin("🔒 Vui lòng đăng nhập để xem lại bài làm của bạn.")) return;
    closeAuthModal();
    if (window.ETS_SETS && window.ETS_SETS[setId]) {
      state.currentSetId = setId;
    }
    if (skill === "listening") {
      navigate("listening");
      openListeningExam(setId, partCode);
    } else {
      navigate("reading");
      openReadingExam(setId, partCode);
    }
  }

  function renderHistoryRowsHtml(maxItems) {
    const logs = Array.isArray(state.historyLog) ? state.historyLog.slice(0, maxItems) : [];
    if (!logs.length) {
      return `<div style="font-size:13px; color:var(--text-muted); padding:8px 0;">Chưa có bài nộp nào.</div>`;
    }
    return `<div class="history-list">${logs.map((h) => {
      const skillBadge = h.skill === "listening" ? "🎧 Listening" : "📖 Reading";
      const lowCls = h.pct < 50 ? " low" : "";
      return `<div class="history-row">
        <div>
          <div class="history-row-title">${skillBadge} • ${escapeHtml(h.setName)} (${escapeHtml(h.partCode)})</div>
          <div class="history-row-meta">🕒 ${escapeHtml(formatHistoryTime(h.at))}</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="history-score-pill${lowCls}">${h.correct}/${h.total} (${h.pct}% • ${h.score10}đ)</span>
          <button class="btn-outline btn-sm" onclick="app.openHistoryExam('${escapeHtml(h.setId)}', '${escapeHtml(h.skill)}', '${escapeHtml(h.partCode)}')">👁️ Xem lại</button>
        </div>
      </div>`;
    }).join("")}</div>`;
  }

  function renderDashboardAuthAndHistory() {
    const banner = document.getElementById("homeAuthBanner");
    const histSec = document.getElementById("homeHistorySection");
    if (banner) {
      if (currentUser) {
        banner.className = "auth-gate-banner hidden";
        banner.innerHTML = "";
      } else {
        banner.className = "auth-gate-banner";
        banner.innerHTML = `<div>
            <div class="auth-gate-title">🔒 Đăng nhập để bắt đầu làm bài</div>
            <div class="auth-gate-sub">Mỗi tài khoản lưu lịch sử làm bài riêng biệt.</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn-accent btn-sm" onclick="app.openAuthModal('login')">🔑 Đăng nhập ngay</button>
            <button class="btn-outline btn-sm" onclick="app.openAuthModal('register')">✨ Đăng ký tài khoản</button>
          </div>`;
      }
    }
    if (histSec) {
      histSec.classList.add("hidden");
      histSec.innerHTML = "";
    }
  }

  function updateAuthHeaderUI() {
    const btn = document.getElementById("authHeaderBtn");
    const lbl = document.getElementById("authHeaderLabel");
    if (btn && lbl) {
      if (currentUser) {
        btn.classList.add("logged-in");
        lbl.textContent = currentUser.displayName || currentUser.username;
        btn.title = "Đã đăng nhập & lưu tiến trình riêng trên " + storageLabel;
      } else {
        btn.classList.remove("logged-in");
        lbl.textContent = "Đăng nhập";
        btn.title = "Đăng nhập hoặc đăng ký để làm bài và lưu lịch sử riêng";
      }
    }
    const logoutBtn = document.getElementById("logoutHeaderBtn");
    if (logoutBtn) logoutBtn.classList.toggle("hidden", !currentUser);
    const adminBtn = document.getElementById("navAdminBtn");
    if (adminBtn) adminBtn.classList.toggle("hidden", !(currentUser && currentUser.isAdmin));
    const fbFab = document.getElementById("fbFabBtn");
    if (fbFab) fbFab.classList.toggle("hidden", Boolean(currentUser && currentUser.isAdmin));
    renderDashboardAuthAndHistory();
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
    const btn = document.getElementById("authSubmitBtn");
    if (btn) btn.textContent = mode === "register" ? "✨ Tạo tài khoản & Vào học ngay" : "🔑 Đăng nhập ngay";
  }

  function openAuthModal(preferTab, reasonMsg) {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    setAuthError("");
    if (preferTab === "login" || preferTab === "register") authMode = preferTab;
    const loggedOut = document.getElementById("authLoggedOutBox");
    const loggedIn = document.getElementById("authLoggedInBox");
    const notice = document.getElementById("authDbNotice");
    const reasonEl = document.getElementById("authGateReason");

    if (currentUser) {
      loggedOut?.classList.add("hidden");
      loggedIn?.classList.remove("hidden");
      const nEl = document.getElementById("authProfileName");
      const uEl = document.getElementById("authProfileUser");
      const hBox = document.getElementById("authModalHistoryBox");
      if (nEl) nEl.textContent = currentUser.displayName || currentUser.username;
      if (uEl) uEl.textContent = "@" + currentUser.username;
      if (hBox) hBox.innerHTML = `<div style="font-weight:700; font-size:13px; margin-bottom:6px;">📜 Lịch sử nộp bài gần đây:</div>` + renderHistoryRowsHtml(5);
    } else {
      loggedOut?.classList.remove("hidden");
      loggedIn?.classList.add("hidden");
      setAuthTab(authMode);
      if (reasonEl) {
        if (reasonMsg) {
          reasonEl.textContent = reasonMsg;
          reasonEl.classList.remove("hidden");
        } else {
          reasonEl.classList.add("hidden");
        }
      }
      if (notice) {
        notice.innerHTML = dbApiAvailable
          ? "Đăng nhập để làm bài và lưu lịch sử riêng của bạn."
          : "Vui lòng mở qua https://duciuoi.vercel.app để đăng nhập.";
      }
    }
    modal.classList.remove("hidden");
    if (!currentUser) {
      setTimeout(() => document.getElementById("authUsername")?.focus(), 60);
    }
  }

  function closeAuthModal() {
    document.getElementById("authModal")?.classList.add("hidden");
  }

  async function checkAuthSession() {
    try {
      const resp = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (!resp.ok) {
        dbApiAvailable = false;
        currentUser = null;
        authChecked = true;
        updateAuthHeaderUI();
        return;
      }
      const data = await resp.json();
      dbApiAvailable = Boolean(data.dbReady);
      if (data.storage && data.storage !== "none") storageLabel = data.storage;
      currentUser = data.user || null;
      authChecked = true;
      sendAnalyticsPing(state.currentView);
      if (currentUser) {
        await pullProgressFromCloud();
        updateAuthHeaderUI();
        if (pendingProtectedView) {
          const v = pendingProtectedView;
          pendingProtectedView = null;
          navigate(v);
        }
      } else {
        state = makeFreshState();
        updateAuthHeaderUI();
        updateGlobalStats();
        if (PROTECTED_VIEWS.has(state.currentView)) {
          navigate("dashboard");
        }
      }
    } catch {
      dbApiAvailable = false;
      currentUser = null;
      authChecked = true;
      updateAuthHeaderUI();
    }
  }

  async function pullProgressFromCloud() {
    if (!currentUser) return;
    const fresh = makeFreshState();
    fresh.currentView = state.currentView;
    fresh.currentSetId = state.currentSetId;
    fresh.listenPart = state.listenPart;
    fresh.readPart = state.readPart;
    try {
      const resp = await fetch("/api/progress", { credentials: "same-origin" });
      if (resp.ok) {
        const remote = await resp.json();
        fresh.answers = remote.answers || {};
        fresh.learnedWords = remote.learnedWords || {};
        fresh.writingDrafts = remote.writingDrafts || {};
        fresh.submittedParts = remote.submittedParts || {};
        fresh.historyLog = Array.isArray(remote.historyLog) ? remote.historyLog : [];
        if (remote.preferences && typeof remote.preferences === "object") {
          if (remote.preferences.currentSetId && window.ETS_SETS && window.ETS_SETS[remote.preferences.currentSetId]) fresh.currentSetId = remote.preferences.currentSetId;
          if (remote.preferences.listenPart) fresh.listenPart = remote.preferences.listenPart;
          if (remote.preferences.readPart) fresh.readPart = remote.preferences.readPart;
        }
      } else {
        const cached = loadUserLocalCache(currentUser.username);
        if (cached) Object.assign(fresh, cached);
      }
    } catch {
      const cached = loadUserLocalCache(currentUser.username);
      if (cached) Object.assign(fresh, cached);
    }
    state = fresh;
    saveUserLocalCache();
    updateGlobalStats();
    renderDashboardAuthAndHistory();
    loadChatHistoryFromCloud();
    if (state.currentView === "listening") loadListeningPart(state.listenPart, true);
    if (state.currentView === "reading") loadReadingPart(state.readPart, true);
    if (state.currentView === "writing") renderWritingView();
    if (state.currentView === "vocab") refreshVocabView();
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
          writingDrafts: state.writingDrafts,
          submittedParts: state.submittedParts || {},
          historyLog: state.historyLog || [],
          preferences: { currentSetId: state.currentSetId, listenPart: state.listenPart, readPart: state.readPart }
        })
      });
      if (resp.ok) {
        if (statusEl) {
          const t = new Date().toLocaleTimeString("vi-VN");
          statusEl.textContent = `☁️ Đã lưu lịch sử & tiến trình lên ${storageLabel} lúc ${t}.`;
        }
        if (showMessage) showToast(`☁️ Đã đồng bộ lịch sử của ${currentUser.displayName || currentUser.username}!`);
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
      setAuthError("Hệ thống lưu trữ đám mây chưa sẵn sàng trên môi trường này. Hãy truy cập https://duciuoi.vercel.app.");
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
      // Luôn reset state về sạch hoàn toàn trước khi tải lịch sử riêng của tài khoản vừa đăng nhập
      state = makeFreshState();
      if (authMode === "register") {
        saveUserLocalCache();
        await syncToCloud(false);
        showToast(`🎉 Tạo tài khoản @${currentUser.username} thành công! Lịch sử của bạn sẽ được lưu riêng.`);
      } else {
        await pullProgressFromCloud();
        showToast(`👋 Chào mừng ${currentUser.displayName || currentUser.username} quay lại!`);
      }
      const pwEl = document.getElementById("authPassword");
      if (pwEl) pwEl.value = "";
      updateAuthHeaderUI();
      sendAnalyticsPing(state.currentView, true);
      closeAuthModal();

      if (pendingProtectedView) {
        const nextView = pendingProtectedView;
        pendingProtectedView = null;
        navigate(nextView);
      } else if (typeof pendingProtectedAction === "function") {
        const fn = pendingProtectedAction;
        pendingProtectedAction = null;
        fn();
      }
    } catch {
      setAuthError("Không thể kết nối máy chủ xác thực.");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function logoutAccount() {
    if (syncTimerId) {
      clearTimeout(syncTimerId);
      syncTimerId = null;
    }
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {}
    stopAudio();
    currentUser = null;
    pendingProtectedView = null;
    pendingProtectedAction = null;
    state = makeFreshState();
    aiHistory.length = 0;
    aiHistory.push({ role: "assistant", content: AI_WELCOME_MSG });
    renderAiMessages();
    updateAuthHeaderUI();
    updateGlobalStats();
    closeAuthModal();
    navigate("dashboard");
    showToast("🚪 Đã đăng xuất. Tài khoản tiếp theo đăng nhập sẽ dùng lịch sử hoàn toàn riêng biệt!");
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

  // ===== HỆ THỐNG ÂM THANH CLOUD MP3 ĐỒNG BỘ TRỰC TIẾP (100% MỌI THIẾT BỊ & ĐIỆN THOẠI) =====
  // Gán trực tiếp el.src = GET /api/tts?... và gọi el.play() ĐỒNG BỘ ngay trong sự kiện click của người dùng (0ms, không await trước play).
  // Đảm bảo Safari iPhone/iPad, trình duyệt trong Zalo/Messenger, Android, Chrome, Edge, Firefox đều phát âm thanh 100%.
  let cloudAudioEl = null;
  let activeTimings = [];
  let activeTagLabels = {};
  let currentHighlightTag = "";
  let activeOnFinish = null;
  let activeSegmentsSnapshot = [];
  let activeStreamUrl = "";
  let autoBtnCounter = 0;

  function getTtsEndpoint() {
    const h = window.location.hostname || "";
    const p = window.location.protocol || "";
    if (p === "file:" || h === "localhost" || h === "127.0.0.1") {
      return "https://duciuoi.vercel.app/api/tts";
    }
    return "/api/tts";
  }

  function formatSec(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function setGlobalAudioPill(text, visible) {
    const pill = document.getElementById("globalAudioPill");
    const txtEl = document.getElementById("globalAudioPillText");
    if (!pill) return;
    if (!visible || state.currentView === "listening") {
      pill.classList.add("hidden");
      return;
    }
    if (txtEl && text) txtEl.textContent = text;
    pill.classList.remove("hidden");
  }

  function estimateSegmentTimings(segments) {
    const est = [];
    let cur = 0;
    segments.forEach((s, idx) => {
      const words = String(s.text || "").trim().split(/\s+/).filter(Boolean).length;
      const chars = String(s.text || "").length;
      const dur = Math.max(420, Math.round(chars * 62 + words * 55));
      const start = cur;
      const end = start + dur;
      est.push([start, end, s.tag || ""]);
      cur = end + (idx < segments.length - 1 ? (Number(s.pauseMs) || 350) : 0);
    });
    return { timings: est, estTotalMs: Math.max(1, cur) };
  }

  function ensureCloudAudio() {
    if (cloudAudioEl) return cloudAudioEl;
    cloudAudioEl = document.getElementById("toeicCloudAudio") || new Audio();
    cloudAudioEl.preload = "auto";
    cloudAudioEl.setAttribute("playsinline", "");
    cloudAudioEl.setAttribute("webkit-playsinline", "");

    cloudAudioEl.addEventListener("loadedmetadata", () => {
      if (!activeAudioBtnId) return;
      const durMs = (cloudAudioEl.duration || 0) * 1000;
      if (durMs > 200 && activeTimings.length && activeTimings._isEstimated && activeTimings._estTotalMs > 0) {
        const ratio = durMs / activeTimings._estTotalMs;
        activeTimings = activeTimings.map(([s, e, g]) => [Math.round(s * ratio), Math.round(e * ratio), g]);
      }
    });

    cloudAudioEl.addEventListener("waiting", () => {
      if (!activeAudioBtnId) return;
      updateAudioButtonUI(activeAudioBtnId, "loading");
      setGlobalAudioPill("⏳ Đang tải Audio...", true);
    });

    cloudAudioEl.addEventListener("playing", () => {
      if (!activeAudioBtnId) return;
      cloudAudioEl.playbackRate = getAudioSpeed();
      const pauseBtn = document.getElementById("btnAudioPauseResume");
      if (pauseBtn) {
        pauseBtn.disabled = false;
        pauseBtn.innerHTML = "⏸ Tạm dừng";
      }
      updateAudioButtonUI(activeAudioBtnId, "playing");
      const firstLbl = activeSegmentsSnapshot[0]?.label || "Đang phát Audio tiếng Anh";
      setAudioBanner("🔊 " + firstLbl);
      setGlobalAudioPill("🔊 " + firstLbl, true);

      // Đọc X-Segment-Timings chính xác từ bộ nhớ đệm CDN (không làm gián đoạn luồng đang phát)
      const urlToCheck = activeStreamUrl;
      const tokenSnap = audioQueueToken;
      if (urlToCheck && activeTimings._isEstimated) {
        fetch(urlToCheck, { method: "HEAD" }).then((r) => {
          if (tokenSnap !== audioQueueToken) return;
          const th = r.headers.get("X-Segment-Timings");
          if (th) {
            const parsed = JSON.parse(th);
            if (Array.isArray(parsed) && parsed.length) activeTimings = parsed;
          }
        }).catch(() => {});
      }
    });

    cloudAudioEl.addEventListener("timeupdate", () => {
      if (!activeAudioBtnId) return;
      const cur = cloudAudioEl.currentTime || 0;
      const dur = cloudAudioEl.duration || 0;
      const rangeEl = document.getElementById("audioSeekRange");
      const timeEl = document.getElementById("audioTimeText");
      if (rangeEl && dur > 0) {
        rangeEl.disabled = false;
        rangeEl.value = String(Math.min(1000, Math.round((cur / dur) * 1000)));
      }
      if (timeEl) {
        timeEl.textContent = formatSec(cur) + " / " + formatSec(dur);
      }
      syncHighlightToTime(cur * 1000);
    });

    cloudAudioEl.addEventListener("pause", () => {
      if (!activeAudioBtnId || cloudAudioEl.ended) return;
      const pauseBtn = document.getElementById("btnAudioPauseResume");
      if (pauseBtn) pauseBtn.innerHTML = "▶ Tiếp tục";
      updateAudioButtonUI(activeAudioBtnId, "paused");
      setGlobalAudioPill("⏸ Đã tạm dừng Audio", true);
    });

    cloudAudioEl.addEventListener("ended", () => {
      const finishCb = activeOnFinish;
      activeOnFinish = null;
      clearSpeakingHighlight();
      if (finishCb) {
        finishCb();
        return;
      }
      if (activeAudioBtnId) {
        updateAudioButtonUI(activeAudioBtnId, false);
        activeAudioBtnId = null;
      }
      const pauseBtn = document.getElementById("btnAudioPauseResume");
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.innerHTML = "▶ Phát / Tạm dừng";
      }
      setGlobalAudioPill("", false);
      setAudioBanner("✅ Đã phát xong đoạn nghe. Bạn hãy chọn đáp án A / B / C / D hoặc bấm <strong>🔁 Nghe lại từ đầu</strong>.");
    });

    cloudAudioEl.addEventListener("error", () => {
      if (!activeAudioBtnId) return;
      const myToken = audioQueueToken;
      const btnSnap = activeAudioBtnId;
      const segSnap = activeSegmentsSnapshot.slice();
      const cbSnap = activeOnFinish;
      playOfflineWebSpeechFallback(btnSnap, segSnap, myToken, cbSnap);
    });

    return cloudAudioEl;
  }

  function clearSpeakingHighlight() {
    currentHighlightTag = "";
    document.querySelectorAll(".speaking-now").forEach((el) => el.classList.remove("speaking-now"));
  }

  function syncHighlightToTime(curMs) {
    if (!activeTimings || !activeTimings.length) return;
    let foundTag = "";
    for (let i = 0; i < activeTimings.length; i++) {
      const [sMs, eMs, tag] = activeTimings[i];
      const nextStart = i + 1 < activeTimings.length ? activeTimings[i + 1][0] : eMs + 400;
      if (curMs >= sMs && curMs < nextStart) {
        foundTag = tag || "";
        break;
      }
    }
    if (foundTag && foundTag !== currentHighlightTag) {
      currentHighlightTag = foundTag;
      document.querySelectorAll(".speaking-now").forEach((el) => el.classList.remove("speaking-now"));
      document.querySelectorAll(`[data-audio-tag="${foundTag}"]`).forEach((el) => {
        el.classList.add("speaking-now");
      });
      if (activeTagLabels[foundTag]) {
        setAudioBanner("🔊 " + activeTagLabels[foundTag]);
        setGlobalAudioPill("🔊 " + activeTagLabels[foundTag], true);
      }
    }
  }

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
    if (role && role.startsWith("W")) return enVoices.find((v) => femaleRx.test(v.name)) || enVoices[0];
    if (role && role.startsWith("M")) return enVoices.find((v) => maleRx.test(v.name)) || enVoices[enVoices.length > 1 ? 1 : 0];
    return enVoices.find((v) => /natural|online|google|david|zira/i.test(v.name)) || enVoices[0];
  }

  function getAudioSpeed() {
    const sel = document.getElementById("listenSpeedSelect");
    return sel ? parseFloat(sel.value) || 1.0 : 1.0;
  }

  function changeAudioSpeed(val) {
    const rate = parseFloat(val) || 1.0;
    if (cloudAudioEl) cloudAudioEl.playbackRate = rate;
  }

  function togglePauseAudio() {
    if (!cloudAudioEl || !activeAudioBtnId) return;
    if (cloudAudioEl.paused) {
      cloudAudioEl.playbackRate = getAudioSpeed();
      cloudAudioEl.play().catch(() => {});
    } else {
      cloudAudioEl.pause();
    }
  }

  function seekAudio(val) {
    if (!cloudAudioEl || !cloudAudioEl.duration) return;
    const pct = Math.max(0, Math.min(1000, Number(val) || 0)) / 1000;
    cloudAudioEl.currentTime = pct * cloudAudioEl.duration;
  }

  function setAudioBanner(html) {
    const el = document.getElementById("audioLiveStatus");
    if (el) el.innerHTML = html;
  }

  function ensureButtonTrackable(btnEl) {
    if (!btnEl || typeof btnEl.getAttribute !== "function") return "__single__";
    let id = btnEl.getAttribute("data-abtn");
    if (!id) {
      id = "abtn_auto_" + (++autoBtnCounter);
      btnEl.setAttribute("data-abtn", id);
    }
    if (!btnEl.getAttribute("data-orig-label")) {
      btnEl.setAttribute("data-orig-label", btnEl.innerHTML);
    }
    return id;
  }

  function updateAudioButtonUI(btnId, mode) {
    document.querySelectorAll("[data-abtn]").forEach((btn) => {
      const orig = btn.getAttribute("data-orig-label") || btn.innerHTML;
      const isMini = btn.classList.contains("btn-audio-mini");
      if (btn.getAttribute("data-abtn") === btnId && mode) {
        btn.classList.add("playing");
        if (isMini) {
          btn.innerHTML = mode === "loading" ? "⏳" : mode === "paused" ? "▶" : "⏹";
        } else if (mode === "loading") {
          btn.innerHTML = "⏳ Đang tải âm thanh...";
        } else if (mode === "paused") {
          btn.innerHTML = "▶ Tiếp tục nghe";
        } else {
          btn.innerHTML = "⏸ Đang phát... (Bấm để tạm dừng)";
        }
      } else {
        btn.classList.remove("playing");
        if (btn.getAttribute("data-orig-label")) {
          btn.innerHTML = orig;
        }
      }
    });
  }

  function stopAudio() {
    audioQueueToken++;
    activeOnFinish = null;
    activeTimings = [];
    activeTagLabels = {};
    activeSegmentsSnapshot = [];
    activeStreamUrl = "";
    clearSpeakingHighlight();
    if (cloudAudioEl) {
      try {
        cloudAudioEl.pause();
        cloudAudioEl.removeAttribute("src");
      } catch (e) {}
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    if (activeAudioBtnId) {
      updateAudioButtonUI(activeAudioBtnId, false);
      activeAudioBtnId = null;
    }
    setGlobalAudioPill("", false);
    const pauseBtn = document.getElementById("btnAudioPauseResume");
    if (pauseBtn) {
      pauseBtn.disabled = true;
      pauseBtn.innerHTML = "▶ Phát / Tạm dừng";
    }
    const rangeEl = document.getElementById("audioSeekRange");
    if (rangeEl) {
      rangeEl.value = "0";
      rangeEl.disabled = true;
    }
    const timeEl = document.getElementById("audioTimeText");
    if (timeEl) timeEl.textContent = "00:00 / 00:00";
    setAudioBanner('🔈 Bấm <strong>"▶ Bấm để nghe"</strong> ở câu bất kỳ');
  }

  function encodeBase64UrlUtf8(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function buildDirectTtsUrl(segments) {
    const endpoint = getTtsEndpoint();
    if (segments.length === 1 && !segments[0].tag && String(segments[0].text || "").length < 300) {
      const s = segments[0];
      return `${endpoint}?role=${encodeURIComponent(s.role || "N")}&text=${encodeURIComponent(s.text)}`;
    }
    const slim = segments.map((s) => ({
      t: s.text,
      r: s.role || "N",
      p: typeof s.pauseMs === "number" ? s.pauseMs : 350,
      g: s.tag || ""
    }));
    return endpoint + "?batch=" + encodeBase64UrlUtf8(slim);
  }

  // Bộ nhớ đệm Blob MP3 ngay trong RAM (LRU 60 bản ghi) -> bấm Play là phát TỨC THÌ (< 5ms)!
  const audioBlobCache = new Map();
  const audioInflightMap = new Map();
  const AUDIO_BLOB_CACHE_MAX = 60;

  function getCachedAudioSrc(url) {
    const hit = audioBlobCache.get(url);
    if (!hit) return null;
    audioBlobCache.delete(url);
    audioBlobCache.set(url, hit);
    return hit;
  }

  function storeCachedAudioBlob(url, blob) {
    if (!blob || blob.size < 256) return null;
    if (audioBlobCache.has(url)) return audioBlobCache.get(url);
    if (audioBlobCache.size >= AUDIO_BLOB_CACHE_MAX) {
      const oldestKey = audioBlobCache.keys().next().value;
      const oldestUrl = audioBlobCache.get(oldestKey);
      audioBlobCache.delete(oldestKey);
      try { if (oldestUrl) URL.revokeObjectURL(oldestUrl); } catch (e) {}
    }
    const objUrl = URL.createObjectURL(blob);
    audioBlobCache.set(url, objUrl);
    return objUrl;
  }

  function prefetchAudioUrl(url) {
    if (!url || audioBlobCache.has(url) || audioInflightMap.has(url)) return;
    const p = fetch(url, { method: "GET", cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => { if (blob) storeCachedAudioBlob(url, blob); })
      .catch(() => {})
      .finally(() => { audioInflightMap.delete(url); });
    audioInflightMap.set(url, p);
  }

  function prefetchSegmentsAudio(segments) {
    try {
      if (!segments || !segments.length) return;
      const url = buildDirectTtsUrl(segments);
      prefetchAudioUrl(url);
    } catch (e) {}
  }

  let erPrefetchTimers = [];
  function prefetchExamRunnerSlides(slides, curIdx) {
    erPrefetchTimers.forEach((t) => clearTimeout(t));
    erPrefetchTimers = [];
    if (!Array.isArray(slides) || !slides.length) return;
    const cur = slides[curIdx];
    if (cur && cur.segments) prefetchSegmentsAudio(cur.segments);
    const next1 = slides[curIdx + 1];
    if (next1 && next1.segments) {
      erPrefetchTimers.push(setTimeout(() => prefetchSegmentsAudio(next1.segments), 250));
    }
    const next2 = slides[curIdx + 2];
    if (next2 && next2.segments) {
      erPrefetchTimers.push(setTimeout(() => prefetchSegmentsAudio(next2.segments), 900));
    }
  }

  // Hover hoặc chạm nhẹ vào nút loa [data-say] là tải ngầm trước ~200ms để bấm phát nghe ngay
  document.addEventListener("pointerenter", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-say]") : null;
    if (!btn) return;
    const text = btn.getAttribute("data-say");
    if (!text) return;
    const role = btn.getAttribute("data-role") || "N";
    prefetchSegmentsAudio([{ text, role, pauseMs: 0 }]);
  }, true);

  function playOfflineWebSpeechFallback(btnId, segments, myToken, onFinish) {
    if (!("speechSynthesis" in window)) {
      updateAudioButtonUI(btnId, false);
      activeAudioBtnId = null;
      setGlobalAudioPill("", false);
      setAudioBanner("⚠️ Không thể tải âm thanh. Vui lòng kiểm tra kết nối mạng Internet.");
      showToast("⚠️ Vui lòng kiểm tra kết nối mạng để phát Audio.");
      return;
    }
    const rate = getAudioSpeed();
    let idx = 0;
    updateAudioButtonUI(btnId, "playing");
    function nextSeg() {
      if (myToken !== audioQueueToken) return;
      if (idx >= segments.length) {
        clearSpeakingHighlight();
        setGlobalAudioPill("", false);
        if (onFinish) { onFinish(); return; }
        updateAudioButtonUI(btnId, false);
        activeAudioBtnId = null;
        setAudioBanner("✅ Đã phát xong đoạn nghe.");
        return;
      }
      const seg = segments[idx++];
      if (seg.tag) {
        document.querySelectorAll(".speaking-now").forEach((el) => el.classList.remove("speaking-now"));
        document.querySelectorAll(`[data-audio-tag="${seg.tag}"]`).forEach((el) => el.classList.add("speaking-now"));
      }
      const lbl = seg.label || "Đang phát Audio tiếng Anh";
      setAudioBanner("🔊 " + lbl);
      setGlobalAudioPill("🔊 " + lbl, true);
      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = "en-US";
      const v = pickEnglishVoice(seg.role || "N");
      if (v) u.voice = v;
      u.rate = rate;
      u.onend = () => {
        if (myToken !== audioQueueToken) return;
        setTimeout(nextSeg, seg.pauseMs || 350);
      };
      u.onerror = () => {
        if (myToken !== audioQueueToken) return;
        nextSeg();
      };
      window.speechSynthesis.speak(u);
    }
    nextSeg();
  }

  function playSegments(btnId, segments, forceRestart, onFinish) {
    if (!segments || !segments.length) return;
    const el = ensureCloudAudio();

    if (!forceRestart && activeAudioBtnId === btnId) {
      if (btnId.startsWith("abtn_auto_")) {
        stopAudio();
      } else {
        togglePauseAudio();
      }
      return;
    }

    // Dừng trạng thái cũ nhưng giữ nguyên phiên user-gesture đồng bộ cho Safari/iOS/Zalo
    audioQueueToken++;
    clearSpeakingHighlight();
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    if (activeAudioBtnId && activeAudioBtnId !== btnId) {
      updateAudioButtonUI(activeAudioBtnId, false);
    }

    const myToken = audioQueueToken;
    activeAudioBtnId = btnId;
    activeOnFinish = onFinish || null;
    activeSegmentsSnapshot = segments;

    const labelsMap = {};
    segments.forEach((s) => {
      if (s.tag && s.label) labelsMap[s.tag] = s.label;
    });
    activeTagLabels = labelsMap;

    const { timings, estTotalMs } = estimateSegmentTimings(segments);
    timings._isEstimated = true;
    timings._estTotalMs = estTotalMs;
    activeTimings = timings;

    const streamUrl = buildDirectTtsUrl(segments);
    activeStreamUrl = streamUrl;
    const cachedBlobUrl = getCachedAudioSrc(streamUrl);

    if (cachedBlobUrl) {
      updateAudioButtonUI(btnId, "playing");
      const firstLbl = segments[0]?.label || "Đang phát Audio tiếng Anh";
      setAudioBanner("🔊 " + firstLbl);
      setGlobalAudioPill("🔊 " + firstLbl, true);
    } else {
      updateAudioButtonUI(btnId, "loading");
      setAudioBanner("⏳ Đang tải Audio Cloud MP3 chuẩn ETS...");
      setGlobalAudioPill("⏳ Đang tải Audio...", true);
      // Tải ngầm vào RAM cache luôn để lần bấm nghe lại phát tức thì 0ms
      prefetchAudioUrl(streamUrl);
    }

    try {
      el.pause();
      el.src = cachedBlobUrl || streamUrl;
      el.playbackRate = getAudioSpeed();
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch((err) => {
          if (myToken !== audioQueueToken) return;
          if (err && err.name === "AbortError") return;
          playOfflineWebSpeechFallback(btnId, segments, myToken, onFinish);
        });
      }
    } catch (err) {
      if (myToken !== audioQueueToken) return;
      playOfflineWebSpeechFallback(btnId, segments, myToken, onFinish);
    }
  }

  function speakSingleText(text, role, btnEl) {
    const btnId = btnEl ? ensureButtonTrackable(btnEl) : "__single__";
    playSegments(btnId, [{ text: text, role: role || "N", pauseMs: 0, label: "Đang phát phát âm tiếng Anh" }], false);
  }

  // ===== ĐIỀU HƯỚNG & LỊCH SỬ TRÌNH DUYỆT (NÚT BACK ← QUAY VỀ TRANG TRƯỚC, KHÔNG THOÁT WEB) =====
  let isHandlingPopState = false;

  function pushAppHistory(viewName, vocabDepth) {
    if (isHandlingPopState) return;
    try {
      if (typeof window === "undefined" || !window.history || typeof window.history.pushState !== "function") return;
      const cur = window.history.state;
      const depth = typeof vocabDepth === "number" ? vocabDepth : 0;
      if (cur && cur.view === viewName && (cur.vocabDepth || 0) === depth) return;
      const hash = depth > 0 ? `#${viewName}/${depth}` : `#${viewName}`;
      window.history.pushState({ view: viewName, vocabDepth: depth }, "", hash);
    } catch {}
  }

  function navigate(viewName, fromPopState) {
    if (viewName === "syllabus") viewName = "dashboard";
    if (PROTECTED_VIEWS.has(viewName) && !currentUser) {
      pendingProtectedView = viewName;
      if (authChecked) {
        openAuthModal("login", "🔒 Bạn cần đăng nhập (hoặc tạo tài khoản miễn phí) để vào làm bài và lưu lịch sử riêng!");
      }
      viewName = "dashboard";
    }
    stopAudio();
    const prevView = state.currentView;
    state.currentView = viewName;
    if (!fromPopState && viewName !== prevView) {
      pushAppHistory(viewName, 0);
    }
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById("view-" + viewName);
    if (target) target.classList.add("active");

    document.getElementById("sidebar")?.classList.remove("open"); document.querySelectorAll("#mainNav .sb-item, #mainNav .nav-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-view") === viewName);
    });

    if (viewName === "dashboard") renderHomeCourseCards();
    if (viewName === "syllabus") renderSyllabus();
    if (viewName === "listening") showListeningCatalog();
    if (viewName === "reading") showReadingCatalog();
    if (viewName === "speaking") showSpeakingCatalog();
    if (viewName === "writing") showWritingCatalog();
    if (viewName === "vocab") { vocabNavStack = []; activeVocabDeck = null; refreshVocabView(); }
    if (prevView === "arena" && viewName !== "arena" && window.arena) window.arena.leave();
    if (viewName === "ai") renderAiMessages();
    if (viewName === "arena" && window.arena) window.arena.init();
    if (viewName === "admin") {
      if (!(currentUser && currentUser.isAdmin)) {
        showToast("Chỉ quản trị viên mới có quyền xem mục này.");
        navigate("dashboard", true);
        return;
      }
      loadAdminStats(false);
    }
    updateGlobalStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getAnswerTruthAndScopeMap() {
    const truth = {};
    const scopeMap = {};
    Object.keys(window.ETS_SETS || {}).forEach((setKey) => {
      const s = window.ETS_SETS[setKey];
      ["P1", "P2"].forEach((p) => {
        const sk = `${setKey}_listening_${p}`;
        ((s.listening && s.listening[p] && s.listening[p].items) || []).forEach((it) => {
          const uid = `${setKey}_${it.id}`;
          truth[uid] = it.answer;
          scopeMap[uid] = sk;
        });
      });
      ["P3", "P4"].forEach((p) => {
        const sk = `${setKey}_listening_${p}`;
        ((s.listening && s.listening[p] && s.listening[p].sets) || []).forEach((st) => {
          st.questions.forEach((q) => {
            const uid = `${setKey}_${st.id}_${q.no}`;
            truth[uid] = q.answer;
            scopeMap[uid] = sk;
          });
        });
      });
      const sk5 = `${setKey}_reading_P5`;
      ((s.reading && s.reading.P5 && s.reading.P5.items) || []).forEach((it) => {
        const uid = `${setKey}_R5_${it.no}`;
        truth[uid] = it.answer;
        scopeMap[uid] = sk5;
      });
      ["P6", "P7"].forEach((p) => {
        const sk = `${setKey}_reading_${p}`;
        ((s.reading && s.reading[p] && s.reading[p].sets) || []).forEach((st) => {
          st.questions.forEach((q) => {
            const uid = `${setKey}_${st.id}_${q.no}`;
            truth[uid] = q.answer;
            scopeMap[uid] = sk;
          });
        });
      });
    });
    return { truth, scopeMap };
  }

  function updateGlobalStats() {
    const { truth, scopeMap } = getAnswerTruthAndScopeMap();
    const answeredKeys = Object.keys(state.answers).filter((k) => k in truth);
    const totalDone = answeredKeys.length;
    const submittedKeys = answeredKeys.filter((k) => Boolean(state.submittedParts && state.submittedParts[scopeMap[k]]));
    const correctCnt = submittedKeys.filter((k) => state.answers[k] === truth[k]).length;
    const pct = submittedKeys.length ? Math.round((correctCnt / submittedKeys.length) * 100) : 0;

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
    if (elDashVocab) elDashVocab.textContent = `${learnedCnt}/${totalVocab}`;
    const sbDone = document.getElementById("sbDoneCount");
    const sbPct = document.getElementById("sbCorrectPct");
    const sbVoc = document.getElementById("sbVocabCount");
    if (sbDone) sbDone.textContent = totalDone;
    if (sbPct) sbPct.textContent = pct + "%";
    if (sbVoc) sbVoc.textContent = `${learnedCnt}/${totalVocab}`;
  }

  function resetAllProgress() {
    if (!requireLogin("🔒 Vui lòng đăng nhập tài khoản của bạn trước.")) return;
    if (!confirm("Bạn có chắc muốn xóa kết quả đã chọn để luyện lại bộ đề từ đầu? (Bản nháp Writing vẫn được giữ)")) return;
    state.answers = {};
    state.submittedParts = {};
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart);
    if (state.currentView === "reading") loadReadingPart(state.readPart);
    showToast("Đã đặt lại toàn bộ đáp án trắc nghiệm!");
  }

  // ===== CHỌN BỘ ĐỀ ETS (PHÂN TÁCH BỘ ĐỀ NGHE & ĐỦ 45 BỘ ĐỀ ĐỌC) =====
  function getListeningSets() {
    return Object.values(window.ETS_SETS || {}).filter((s) => s.listening && Object.keys(s.listening).length > 0);
  }

  function stripDePrefix(name) {
    return String(name || "").replace(/^Đề\s*\d+\s*:\s*/i, "").trim();
  }

  function initSetDropdowns() {
    const allSets = Object.values(window.ETS_SETS || {});
    const listenSets = getListeningSets();

    const listenSel = document.getElementById("listenSetSelect");
    if (listenSel) {
      listenSel.innerHTML = listenSets.map((s, idx) => {
        const parts = Object.keys(s.listening || {}).join(", ");
        const num = String(idx + 1).padStart(2, "0");
        return `<option value="${s.id}">Đề ${num}: ${escapeHtml(stripDePrefix(s.name))} [${parts}]</option>`;
      }).join("");
      const validListenId = listenSets.some((s) => s.id === state.currentSetId)
        ? state.currentSetId
        : (listenSets[0]?.id || state.currentSetId);
      listenSel.value = validListenId;
    }

    const readSel = document.getElementById("readSetSelect");
    if (readSel) {
      readSel.innerHTML = allSets.map((s, idx) => {
        const num = String(idx + 1).padStart(2, "0");
        return `<option value="${s.id}">Đề ${num}: ${escapeHtml(stripDePrefix(s.name))}</option>`;
      }).join("");
      readSel.value = state.currentSetId;
    }
  }

  function switchEtsSet(setId) {
    if (!window.ETS_SETS[setId]) return;
    stopAudio();
    state.currentSetId = setId;
    ["listenSetSelect", "readSetSelect"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && Array.from(el.options).some((o) => o.value === setId)) {
        el.value = setId;
      }
    });
    saveState();
    if (state.currentView === "listening") loadListeningPart(state.listenPart);
    if (state.currentView === "reading") loadReadingPart(state.readPart);
    showToast("Đã chuyển sang " + window.ETS_SETS[setId].name);
  }

  function getCurrentSet() {
    return window.ETS_SETS[state.currentSetId] || Object.values(window.ETS_SETS)[0];
  }

  function getCurrentListeningSet(partCode) {
    const cur = getCurrentSet();
    if (cur && cur.listening && Object.keys(cur.listening).length > 0) {
      return cur;
    }
    const listenSets = getListeningSets();
    const withPart = listenSets.find((s) => s.listening && s.listening[partCode]);
    return withPart || listenSets[0] || cur;
  }

  function openLightbox(srcUrl, caption) {
    const box = document.getElementById("imageLightbox");
    const img = document.getElementById("lightboxImg");
    const cap = document.getElementById("lightboxCaption");
    if (!box || !img) return;
    img.src = srcUrl;
    if (cap) cap.textContent = caption || "";
    box.classList.remove("hidden");
  }

  function closeLightbox() {
    const box = document.getElementById("imageLightbox");
    if (box) box.classList.add("hidden");
  }

  const LETTERS = ["A", "B", "C", "D"];

  function getScopeKey(setId, skill, partCode) {
    return `${setId}_${skill}_${partCode}`;
  }

  function getPartQuestionsList(curSet, skill, partCode) {
    const pData = curSet?.[skill]?.[partCode];
    if (!pData) return [];
    const list = [];
    if (skill === "listening" && (partCode === "P1" || partCode === "P2")) {
      (pData.items || []).forEach((it) => {
        const uid = `${curSet.id}_${it.id}`;
        list.push({ uid, no: it.no, answer: it.answer, cardId: `card_${uid}` });
      });
    } else if (skill === "reading" && partCode === "P5") {
      (pData.items || []).forEach((it) => {
        const uid = `${curSet.id}_R5_${it.no}`;
        list.push({ uid, no: it.no, answer: it.answer, cardId: `card_${uid}` });
      });
    } else {
      (pData.sets || []).forEach((st) => {
        (st.questions || []).forEach((qObj) => {
          const uid = `${curSet.id}_${st.id}_${qObj.no}`;
          list.push({ uid, no: qObj.no, answer: qObj.answer, cardId: `subq_${uid}` });
        });
      });
    }
    return list;
  }

  function renderExamStatusBanner(curSet, skill, partCode, isBottom) {
    const qList = getPartQuestionsList(curSet, skill, partCode);
    if (!qList.length) return "";
    const scopeKey = getScopeKey(curSet.id, skill, partCode);
    const isSubmitted = Boolean(state.submittedParts && state.submittedParts[scopeKey]);

    let done = 0;
    let correct = 0;
    const missingNos = [];
    qList.forEach((q) => {
      if (typeof state.answers[q.uid] === "number") {
        done++;
        if (state.answers[q.uid] === q.answer) correct++;
      } else {
        missingNos.push(q.no);
      }
    });

    if (!isSubmitted) {
      const remText = missingNos.length
        ? `Còn ${missingNos.length} câu chưa chọn (${missingNos.slice(0, 10).join(", ")}${missingNos.length > 10 ? "..." : ""})`
        : "Đã chọn đủ tất cả các câu!";
      return `<div class="exam-submit-card">
        <div>
          <div style="font-weight:800; font-size:14.5px; color:#0f172a;">Đã chọn <span style="color:#9f1239;">${done} / ${qList.length}</span> câu</div>
          <div style="font-size:12.5px; color:var(--text-muted); margin-top:2px;">Làm xong hết đề hoặc bấm Nộp bài để xem đáp án &amp; giải thích.</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-accent" onclick="app.submitPartTest('${skill}', '${partCode}')">✅ Nộp bài &amp; Xem đáp án</button>
          ${done > 0 ? `<button class="btn-outline btn-sm" onclick="app.resetPartTest('${skill}', '${partCode}')">🔄 Chọn lại từ đầu</button>` : ""}
        </div>
      </div>`;
    }

    const pct = Math.round((correct / qList.length) * 100);
    const score10 = ((correct / qList.length) * 10).toFixed(1).replace(/\.0$/, "");
    const chipsHtml = !isBottom ? `<div class="exam-q-nav">${qList.map((q) => {
      const ok = state.answers[q.uid] === q.answer;
      return `<button class="exam-q-chip ${ok ? "ok" : "bad"}" onclick="app.jumpToQuestionCard('${q.cardId}')">Câu ${q.no} ${ok ? "✅" : "❌"}</button>`;
    }).join("")}</div>` : "";

    return `<div class="exam-result-card">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-weight:800; font-size:16px; color:#14532d;">🎯 Kết quả đề này: Đúng ${correct} / ${qList.length} câu (${pct}% • ${score10}/10 điểm)</div>
          <div style="font-size:13.5px; color:var(--text-body); margin-top:3px;">Toàn bộ đáp án đúng, dịch nghĩa và giải thích chi tiết đã được mở bên dưới.</div>
        </div>
        <button class="btn-primary" onclick="app.resetPartTest('${skill}', '${partCode}')">🔄 Làm lại đề này</button>
      </div>
      ${chipsHtml}
    </div>`;
  }

  function jumpToQuestionCard(cardId) {
    const el = document.getElementById(cardId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function submitPartTest(skill, partCode) {
    const curSet = skill === "listening" ? getCurrentListeningSet(partCode) : getCurrentSet();
    if (!curSet) return;
    const qList = getPartQuestionsList(curSet, skill, partCode);
    const done = qList.filter((q) => typeof state.answers[q.uid] === "number").length;
    if (done < qList.length) {
      if (!confirm(`Bạn mới chọn ${done}/${qList.length} câu. Bạn có muốn nộp bài ngay để xem toàn bộ đáp án & giải thích không?`)) {
        return;
      }
    }
    const scopeKey = getScopeKey(curSet.id, skill, partCode);
    state.submittedParts = state.submittedParts || {};
    state.submittedParts[scopeKey] = true;
    recordExamHistory(curSet, skill, partCode);
    saveState(true);
    examAttemptStartedAt = 0;
    if (skill === "listening") openListeningExam(curSet.id, partCode, true, true);
    else openReadingExam(curSet.id, partCode, true, true);
    showToast("🎯 Đã nộp bài! Xem bảng điểm tổng quan hoặc bấm 'Xem giải chi tiết'.");
  }

  function resetPartTest(skill, partCode) {
    const curSet = skill === "listening" ? getCurrentListeningSet(partCode) : getCurrentSet();
    if (!curSet) return;
    const qList = getPartQuestionsList(curSet, skill, partCode);
    qList.forEach((q) => { delete state.answers[q.uid]; });
    const scopeKey = getScopeKey(curSet.id, skill, partCode);
    if (state.submittedParts) delete state.submittedParts[scopeKey];
    saveState();
    if (skill === "listening") loadListeningPart(partCode, false);
    else loadReadingPart(partCode, false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast("🔄 Đã đặt lại đề này để bạn làm mới từ đầu!");
  }

  function renderMcqOptions(uid, options, viOptions, correctIdx, explainHtml, hideUntilSubmitted, extraViBox, isSubmitted) {
    const chosen = state.answers[uid];
    const hasChosen = typeof chosen === "number";
    const peek = document.getElementById("peekTranscriptToggle")?.checked;
    const onlyAbcdLetters = hideUntilSubmitted && !isSubmitted && !peek;

    // Khi đang làm Part 1 & Part 2: CHỈ hiển thị gọn 4 nút A, B, C, D (hoặc A, B, C) không có dòng chữ thừa
    if (onlyAbcdLetters) {
      const abcdHtml = options.map((_optText, idx) => {
        const letter = LETTERS[idx];
        const optTag = `${uid}_opt_${idx}`;
        const isSpeakingNow = currentHighlightTag === optTag ? " speaking-now" : "";
        const selCls = hasChosen && chosen === idx ? " selected" : "";
        return `<div class="mcq-abcd-cell${isSpeakingNow}" data-audio-tag="${optTag}">
          <button class="mcq-opt mcq-abcd-btn${selCls}" onclick="app.selectMcq('${uid}', ${idx})">${letter}</button>
        </div>`;
      }).join("");
      return `<div class="mcq-abcd-grid">${abcdHtml}</div>`;
    }

    const rowsHtml = options.map((optText, idx) => {
      const letter = LETTERS[idx];
      const optTag = `${uid}_opt_${idx}`;
      const isSpeakingNow = currentHighlightTag === optTag ? " speaking-now" : "";
      let cls = "mcq-opt";
      if (isSubmitted) {
        if (idx === correctIdx) cls += " correct";
        else if (hasChosen && idx === chosen) cls += " wrong";
      } else if (hasChosen && idx === chosen) {
        cls += " selected";
      }
      const speakingBadge = `<span class="speaking-pill">🔊 (${letter})</span>`;
      const labelHtml = `<span><strong>(${letter})</strong> ${escapeHtml(optText)}${speakingBadge}</span>` +
        (isSubmitted && viOptions && viOptions[idx] ? `<span class="mcq-vi-sub">↳ ${escapeHtml(viOptions[idx])}</span>` : "");

      const miniAudioBtn = isSubmitted || peek
        ? `<button class="btn-audio-mini" title="Nghe phương án (${letter})" data-letter="${letter}" data-say="${escapeHtml(optText)}" onclick="app.speakDataAttr(this)">🔊 (${letter})</button>`
        : "";

      return `<div class="mcq-row${isSpeakingNow}" data-audio-tag="${optTag}">
        <button class="${cls}" ${isSubmitted ? "disabled" : ""} onclick="app.selectMcq('${uid}', ${idx})">${labelHtml}</button>
        ${miniAudioBtn}
      </div>`;
    }).join("");

    let statusTitle = "";
    if (isSubmitted) {
      if (!hasChosen) statusTitle = `⚪ Chưa chọn đáp án (Đáp án đúng là ${LETTERS[correctIdx]})`;
      else if (chosen === correctIdx) statusTitle = `✅ Chính xác! (Bạn chọn ${LETTERS[chosen]})`;
      else statusTitle = `❌ Chưa đúng (Bạn chọn ${LETTERS[chosen]} — Đáp án đúng là ${LETTERS[correctIdx]})`;
    }

    const afterHtml = isSubmitted ? `
      ${extraViBox ? `<div class="vi-trans-box"><strong>🇻🇳 Dịch nghĩa:</strong> ${extraViBox}</div>` : ""}
      <div class="explain-box">
        <strong>${statusTitle} — Giải thích chi tiết:</strong><br/>
        ${explainHtml}
      </div>
    ` : "";

    return `<div class="mcq-list">${rowsHtml}</div>${afterHtml}`;
  }

  function selectMcq(uid, chosenIdx) {
    if (!requireLogin("🔒 Vui lòng đăng nhập để chọn đáp án và lưu kết quả của riêng bạn!")) return;
    state.answers[uid] = chosenIdx;
    state.submittedParts = state.submittedParts || {};

    // Kiểm tra nếu người học vừa chọn xong câu cuối cùng của đề đang mở → tự động nộp & mở toàn bộ đáp án + giải thích!
    const skill = state.currentView === "listening" ? "listening" : state.currentView === "reading" ? "reading" : "";
    if (skill) {
      const partCode = skill === "listening" ? state.listenPart : state.readPart;
      const curSet = skill === "listening" ? getCurrentListeningSet(partCode) : getCurrentSet();
      if (curSet) {
        const scopeKey = getScopeKey(curSet.id, skill, partCode);
        if (!state.submittedParts[scopeKey]) {
          const qList = getPartQuestionsList(curSet, skill, partCode);
          if (qList.length > 0 && qList.every((q) => typeof state.answers[q.uid] === "number")) {
            state.submittedParts[scopeKey] = true;
            recordExamHistory(curSet, skill, partCode);
            showToast("🎉 Bạn đã hoàn thành đủ tất cả câu của đề! Đã lưu điểm vào lịch sử & mở giải thích chi tiết.");
          }
        }
      }
    }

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
    const letter = btnEl.getAttribute("data-letter") || "";
    if (!txt) return;
    const btnId = ensureButtonTrackable(btnEl);
    if (letter) {
      playSegments(btnId, [
        { text: letter + ".", role, pauseMs: 180, label: `Đang đọc phương án (${letter})` },
        { text: txt, role, pauseMs: 0, label: `Đang đọc phương án (${letter})` }
      ], false);
    } else {
      playSegments(btnId, [{ text: txt, role, pauseMs: 0, label: "Đang phát Audio tiếng Anh" }], false);
    }
  }

  // ===== HƯỚNG DẪN & VÍ DỤ MẪU CHUẨN ĐỀ THI ETS CHO ĐỦ 4 PART =====
  const ETS_PART_SAMPLES = {
    P1: {
      title: "Part 1: Photographs (Mô tả tranh) — Hướng dẫn & Ví dụ mẫu chuẩn ETS",
      summaryVi: "Ở mỗi câu, bạn nhìn 1 bức ảnh và nghe 4 câu mô tả <strong>(A), (B), (C), (D)</strong> (không in sẵn chữ trên đề). Audio đọc rõ chữ cái <strong>A → câu A, B → câu B, C → câu C, D → câu D</strong>. Chọn câu mô tả đúng nhất bức ảnh.",
      sampleHtml: `
        <div class="ets-sample-grid">
          <div>
            <img class="ets-sample-photo" src="images/p1_ex.jpg" alt="ETS Part 1 Sample Photo" onclick="app.openLightbox('images/p1_ex.jpg', 'Ví dụ mẫu chuẩn ETS – Listening Part 1')" />
            <div class="zoom-caption">🔍 Bấm vào ảnh mẫu để phóng to</div>
          </div>
          <div class="ets-sample-box">
            <div style="font-weight:700; color:#9f1239; margin-bottom:6px;">🎧 Lời băng Ví dụ mẫu (Sample Audio Script):</div>
            <div class="ets-sample-opt" data-audio-tag="sample_P1_A"><strong>(A)</strong> They're moving some furniture. <span class="mcq-vi-sub">— Họ đang di chuyển đồ nội thất.</span></div>
            <div class="ets-sample-opt" data-audio-tag="sample_P1_B"><strong>(B)</strong> They're entering a meeting room. <span class="mcq-vi-sub">— Họ đang bước vào phòng họp.</span></div>
            <div class="ets-sample-opt is-ans" data-audio-tag="sample_P1_C"><strong>(C)</strong> They're sitting at a table. ✅ <span class="mcq-vi-sub">— Họ đang ngồi tại bàn (Đáp án đúng).</span></div>
            <div class="ets-sample-opt" data-audio-tag="sample_P1_D"><strong>(D)</strong> They're cleaning the carpet. <span class="mcq-vi-sub">— Họ đang vệ sinh thảm.</span></div>
            <div style="margin-top:8px; font-size:13px; color:var(--text-muted);">💡 <em>Giải thích trong băng:</em> Câu <strong>(C) "They're sitting at a table."</strong> mô tả chính xác nhất hình ảnh nên chọn đáp án <strong>(C)</strong>.</div>
          </div>
        </div>`,
      segments: [
        { text: "Part 1. Directions. For each question in this part, you will hear four statements about a picture in your test book. When you hear the statements, you must select the one statement that best describes what you see in the picture. Look at the example item below.", role: "N", pauseMs: 700, tag: "sample_P1_intro", label: "Ví dụ mẫu Part 1 • Đang đọc Hướng dẫn (Directions)" },
        { text: "A.", role: "W", pauseMs: 180, tag: "sample_P1_A", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (A)" },
        { text: "They're moving some furniture.", role: "W", pauseMs: 900, tag: "sample_P1_A", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (A)" },
        { text: "B.", role: "W", pauseMs: 180, tag: "sample_P1_B", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (B)" },
        { text: "They're entering a meeting room.", role: "W", pauseMs: 900, tag: "sample_P1_B", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (B)" },
        { text: "C.", role: "W", pauseMs: 180, tag: "sample_P1_C", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (C)" },
        { text: "They're sitting at a table.", role: "W", pauseMs: 900, tag: "sample_P1_C", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (C)" },
        { text: "D.", role: "W", pauseMs: 180, tag: "sample_P1_D", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (D)" },
        { text: "They're cleaning the carpet.", role: "W", pauseMs: 850, tag: "sample_P1_D", label: "Ví dụ mẫu Part 1 • Đang đọc phương án (D)" },
        { text: "Statement C, They're sitting at a table, is the best description of the picture, so you should select answer C.", role: "N", pauseMs: 0, tag: "sample_P1_C", label: "Ví dụ mẫu Part 1 • Giải thích đáp án (C)" }
      ]
    },
    P2: {
      title: "Part 2: Question–Response (Hỏi – Đáp) — Hướng dẫn & Ví dụ mẫu chuẩn ETS",
      summaryVi: "Bạn sẽ nghe 1 câu hỏi hoặc câu nói và 3 câu hồi đáp <strong>(A), (B), (C)</strong> (chỉ đọc 1 lần, không in trên đề). Audio đọc rõ số câu → Câu hỏi → <strong>A → câu trả lời A, B → câu trả lời B, C → câu trả lời C</strong>.",
      sampleHtml: `
        <div class="ets-sample-box" style="margin-top:10px;">
          <div style="font-weight:700; color:#9f1239; margin-bottom:6px;">🎧 Ví dụ mẫu chuẩn ETS (Sample Question):</div>
          <div style="margin-bottom:8px;"><strong>You will hear:</strong> <em>"Where is the meeting room?"</em> <span class="mcq-vi-sub">(Phòng họp ở đâu?)</span></div>
          <div class="ets-sample-opt" data-audio-tag="sample_P2_A"><strong>(A)</strong> To meet the new director. <span class="mcq-vi-sub">— Để gặp giám đốc mới (Bẫy lặp âm meet/meeting).</span></div>
          <div class="ets-sample-opt is-ans" data-audio-tag="sample_P2_B"><strong>(B)</strong> It's the first room on the right. ✅ <span class="mcq-vi-sub">— Là căn phòng đầu tiên bên tay phải (Đáp án đúng).</span></div>
          <div class="ets-sample-opt" data-audio-tag="sample_P2_C"><strong>(C)</strong> Yes, at two o'clock. <span class="mcq-vi-sub">— Vâng, lúc 2 giờ (Bẫy Yes/No cho câu hỏi Where).</span></div>
        </div>`,
      segments: [
        { text: "Part 2. Directions. You will hear a question or statement and three responses spoken in English. They will not be printed in your test book and will be spoken only one time. Select the best response to the question or statement. For example, you will hear:", role: "N", pauseMs: 600, tag: "sample_P2_intro", label: "Ví dụ mẫu Part 2 • Đang đọc Hướng dẫn (Directions)" },
        { text: "Where is the meeting room?", role: "M", pauseMs: 850, tag: "sample_P2_Q", label: "Ví dụ mẫu Part 2 • Đang đọc câu hỏi mẫu" },
        { text: "You will also hear:", role: "N", pauseMs: 450, tag: "sample_P2_intro", label: "Ví dụ mẫu Part 2 • Chuẩn bị đọc 3 phương án" },
        { text: "A.", role: "W", pauseMs: 180, tag: "sample_P2_A", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (A)" },
        { text: "To meet the new director.", role: "W", pauseMs: 900, tag: "sample_P2_A", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (A)" },
        { text: "B.", role: "W", pauseMs: 180, tag: "sample_P2_B", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (B)" },
        { text: "It's the first room on the right.", role: "W", pauseMs: 900, tag: "sample_P2_B", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (B)" },
        { text: "C.", role: "W", pauseMs: 180, tag: "sample_P2_C", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (C)" },
        { text: "Yes, at two o'clock.", role: "W", pauseMs: 850, tag: "sample_P2_C", label: "Ví dụ mẫu Part 2 • Đang đọc phương án (C)" },
        { text: "The best response to the question, Where is the meeting room, is choice B, It's the first room on the right. Therefore, B is the correct answer.", role: "N", pauseMs: 0, tag: "sample_P2_B", label: "Ví dụ mẫu Part 2 • Giải thích đáp án (B)" }
      ]
    },
    P3: {
      title: "Part 3: Conversations (Hội thoại ngắn) — Hướng dẫn & Ví dụ mẫu chuẩn ETS",
      summaryVi: "Bạn sẽ nghe các đoạn hội thoại phân vai Nam & Nữ (2 hoặc 3 người), sau mỗi đoạn có <strong>3 câu hỏi</strong> in sẵn kèm 4 lựa chọn (A)(B)(C)(D). Nếu muốn băng đọc luôn cả nội dung A, B, C, D, hãy bật ô <strong>&quot;Đọc cả (A)(B)(C)(D) ở Part 3 &amp; 4&quot;</strong> trên thanh công cụ.",
      sampleHtml: `
        <div class="ets-sample-box" style="margin-top:10px;">
          <div style="font-weight:700; color:#9f1239; margin-bottom:6px;">🎧 Hội thoại Ví dụ mẫu Part 3 (Sample Conversation):</div>
          <div style="margin-bottom:4px;"><strong>Nữ (W):</strong> <em>"Excuse me, has the client contract been printed yet? Our meeting starts at two o'clock."</em></div>
          <div style="margin-bottom:4px;"><strong>Nam (M):</strong> <em>"Yes, I just put three copies on the table in Conference Room B."</em></div>
          <div style="margin-bottom:10px;"><strong>Nữ (W):</strong> <em>"Great, thanks! I'll head over there right now."</em></div>
          <div style="font-weight:700; margin-bottom:4px;">Câu hỏi mẫu: Where will the speakers meet at two o'clock?</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P3_A"><strong>(A)</strong> At the airport</div>
          <div class="ets-sample-opt is-ans" data-audio-tag="sample_P3_B"><strong>(B)</strong> In Conference Room B ✅</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P3_C"><strong>(C)</strong> At a print shop</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P3_D"><strong>(D)</strong> In the cafeteria</div>
        </div>`,
      segments: [
        { text: "Part 3. Directions. You will hear some conversations between two or more people. You will be asked to answer three questions about what the speakers say in each conversation. Select the best response to each question and mark the letter A, B, C, or D. Listen to a sample conversation.", role: "N", pauseMs: 700, tag: "sample_P3_intro", label: "Ví dụ mẫu Part 3 • Đang đọc Hướng dẫn (Directions)" },
        { text: "Excuse me, has the client contract been printed yet? Our meeting starts at two o'clock.", role: "W", pauseMs: 350, tag: "sample_P3_L1", label: "Ví dụ mẫu Part 3 • Lượt thoại Nữ (W)" },
        { text: "Yes, I just put three copies on the table in Conference Room B.", role: "M2", pauseMs: 350, tag: "sample_P3_L2", label: "Ví dụ mẫu Part 3 • Lượt thoại Nam (M)" },
        { text: "Great, thanks! I'll head over there right now.", role: "W", pauseMs: 850, tag: "sample_P3_L3", label: "Ví dụ mẫu Part 3 • Lượt thoại Nữ (W)" },
        { text: "Sample question. Where will the speakers meet at two o'clock?", role: "N", pauseMs: 500, tag: "sample_P3_Q", label: "Ví dụ mẫu Part 3 • Câu hỏi mẫu" },
        { text: "A.", role: "N", pauseMs: 180, tag: "sample_P3_A", label: "Ví dụ mẫu Part 3 • Phương án (A)" },
        { text: "At the airport.", role: "N", pauseMs: 650, tag: "sample_P3_A", label: "Ví dụ mẫu Part 3 • Phương án (A)" },
        { text: "B.", role: "N", pauseMs: 180, tag: "sample_P3_B", label: "Ví dụ mẫu Part 3 • Phương án (B)" },
        { text: "In Conference Room B.", role: "N", pauseMs: 650, tag: "sample_P3_B", label: "Ví dụ mẫu Part 3 • Phương án (B)" },
        { text: "C.", role: "N", pauseMs: 180, tag: "sample_P3_C", label: "Ví dụ mẫu Part 3 • Phương án (C)" },
        { text: "At a print shop.", role: "N", pauseMs: 650, tag: "sample_P3_C", label: "Ví dụ mẫu Part 3 • Phương án (C)" },
        { text: "D.", role: "N", pauseMs: 180, tag: "sample_P3_D", label: "Ví dụ mẫu Part 3 • Phương án (D)" },
        { text: "In the cafeteria.", role: "N", pauseMs: 650, tag: "sample_P3_D", label: "Ví dụ mẫu Part 3 • Phương án (D)" },
        { text: "The correct answer is B, In Conference Room B.", role: "N", pauseMs: 0, tag: "sample_P3_B", label: "Ví dụ mẫu Part 3 • Đáp án đúng là (B)" }
      ]
    },
    P4: {
      title: "Part 4: Talks (Bài nói ngắn / Thông báo) — Hướng dẫn & Ví dụ mẫu chuẩn ETS",
      summaryVi: "Bạn sẽ nghe các bài nói ngắn từ 1 người (thông báo sân bay/cửa hàng, tin nhắn thoại, quảng cáo, bản tin, hướng dẫn tour...), mỗi bài đi kèm <strong>3 câu hỏi</strong> và một số bài có kèm bản đồ/lịch trình.",
      sampleHtml: `
        <div class="ets-sample-box" style="margin-top:10px;">
          <div style="font-weight:700; color:#9f1239; margin-bottom:6px;">🎧 Bài độc thoại Ví dụ mẫu Part 4 (Sample Telephone Message):</div>
          <div style="margin-bottom:10px;"><em>"Hello, Mr. Rivera. This is Lisa calling from Bright Smile Dental Clinic to confirm your checkup appointment this Thursday at nine thirty A.M. If you need to reschedule, please call our office at least twenty-four hours in advance."</em></div>
          <div style="font-weight:700; margin-bottom:4px;">Câu hỏi mẫu: Why is the speaker calling?</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P4_A"><strong>(A)</strong> To order medical supplies</div>
          <div class="ets-sample-opt is-ans" data-audio-tag="sample_P4_B"><strong>(B)</strong> To confirm an appointment ✅</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P4_C"><strong>(C)</strong> To apply for a position</div>
          <div class="ets-sample-opt" data-audio-tag="sample_P4_D"><strong>(D)</strong> To request a refund</div>
        </div>`,
      segments: [
        { text: "Part 4. Directions. You will hear some talks given by a single speaker. You will be asked to answer three questions about what the speaker says in each talk. Select the best response to each question and mark the letter A, B, C, or D. Listen to a sample telephone message.", role: "N", pauseMs: 700, tag: "sample_P4_intro", label: "Ví dụ mẫu Part 4 • Đang đọc Hướng dẫn (Directions)" },
        { text: "Hello, Mr. Rivera. This is Lisa calling from Bright Smile Dental Clinic to confirm your checkup appointment this Thursday at nine thirty A.M. If you need to reschedule, please call our office at least twenty-four hours in advance.", role: "W3", pauseMs: 850, tag: "sample_P4_talk", label: "Ví dụ mẫu Part 4 • Đang phát tin nhắn thoại mẫu" },
        { text: "Sample question. Why is the speaker calling?", role: "N", pauseMs: 500, tag: "sample_P4_Q", label: "Ví dụ mẫu Part 4 • Câu hỏi mẫu" },
        { text: "A.", role: "N", pauseMs: 180, tag: "sample_P4_A", label: "Ví dụ mẫu Part 4 • Phương án (A)" },
        { text: "To order medical supplies.", role: "N", pauseMs: 650, tag: "sample_P4_A", label: "Ví dụ mẫu Part 4 • Phương án (A)" },
        { text: "B.", role: "N", pauseMs: 180, tag: "sample_P4_B", label: "Ví dụ mẫu Part 4 • Phương án (B)" },
        { text: "To confirm an appointment.", role: "N", pauseMs: 650, tag: "sample_P4_B", label: "Ví dụ mẫu Part 4 • Phương án (B)" },
        { text: "C.", role: "N", pauseMs: 180, tag: "sample_P4_C", label: "Ví dụ mẫu Part 4 • Phương án (C)" },
        { text: "To apply for a position.", role: "N", pauseMs: 650, tag: "sample_P4_C", label: "Ví dụ mẫu Part 4 • Phương án (C)" },
        { text: "D.", role: "N", pauseMs: 180, tag: "sample_P4_D", label: "Ví dụ mẫu Part 4 • Phương án (D)" },
        { text: "To request a refund.", role: "N", pauseMs: 650, tag: "sample_P4_D", label: "Ví dụ mẫu Part 4 • Phương án (D)" },
        { text: "The correct answer is B, To confirm an appointment.", role: "N", pauseMs: 0, tag: "sample_P4_B", label: "Ví dụ mẫu Part 4 • Đáp án đúng là (B)" }
      ]
    }
  };

  function playPartSample(partCode, forceRestart) {
    const smp = ETS_PART_SAMPLES[partCode];
    if (!smp) return;
    const det = document.getElementById("etsSampleDetails_" + partCode);
    if (det) det.open = true;
    playSegments("abtn_sample_" + partCode, smp.segments, forceRestart);
  }

  function renderPartSampleBanner(partCode, pData, hasItems) {
    const smp = ETS_PART_SAMPLES[partCode];
    if (!smp) return "";
    const abtn = "abtn_sample_" + partCode;
    const sampleBtnLabel = `🔊 Nghe Hướng dẫn & Ví dụ mẫu ${partCode}`;
    return `<div class="ets-sample-card">
      <div class="ets-sample-head" style="align-items:center;">
        <div style="font-weight:800; font-size:14.5px; color:#9f1239;">${escapeHtml(pData ? pData.title.split("(")[0].trim() : partCode)}</div>
        <div class="ets-sample-actions">
          ${hasItems ? `<button class="btn-exam-all" onclick="app.playAllListeningPart('${partCode}')">▶ Phát cả ${partCode}</button>` : ""}
          <button class="btn-outline btn-sm" data-abtn="${abtn}" data-orig-label="🔊 Ví dụ mẫu ${partCode}" onclick="app.playPartSample('${partCode}', false)">🔊 Ví dụ mẫu ${partCode}</button>
        </div>
      </div>
      <details id="etsSampleDetails_${partCode}" class="ets-sample-details" style="margin-top:8px;">
        <summary>Xem ví dụ mẫu ${partCode}</summary>
        ${smp.sampleHtml}
      </details>
    </div>`;
  }

  function loadListeningPart(partCode, preserveScroll) {
    if (!preserveScroll) stopAudio();
    state.listenPart = partCode;
    document.querySelectorAll("#listeningPartTabs .part-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-part") === partCode);
    });

    const curSet = getCurrentListeningSet(partCode);
    if (curSet && curSet.id !== state.currentSetId) {
      state.currentSetId = curSet.id;
      const listenSel = document.getElementById("listenSetSelect");
      if (listenSel) listenSel.value = curSet.id;
    }

    const pData = curSet?.listening?.[partCode];
    const guideEl = document.getElementById("listeningGuideBox");
    const container = document.getElementById("listeningContainer");
    if (!container) return;

    if (!pData) {
      if (guideEl) guideEl.innerHTML = renderPartSampleBanner(partCode, null, false);
      container.innerHTML = `<div class="q-card" style="text-align:center; padding:28px;">
        <h3 style="margin-bottom:8px;">Bộ đề đang chọn chưa có phần ${partCode}</h3>
        <p style="color:var(--text-muted); margin-bottom:14px;">Bạn hãy chọn bộ đề Full Listening bên dưới để luyện ngay ${partCode} kèm ảnh HD và Audio chuẩn ETS:</p>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button class="btn-primary" onclick="app.switchEtsSet('ets2024_t1')">🎧 Mở Đề 1: ETS 2024 – Test 1 (Đủ P1–P4)</button>
          <button class="btn-outline" onclick="app.switchEtsSet('ets2024_t2')">🎧 Mở Đề 2: ETS 2024 – Test 2 (Đủ P1–P4)</button>
          <button class="btn-outline" onclick="app.switchEtsSet('ets2020_t1')">🎧 Mở ETS 2020 – Test 1 (Đủ P1–P4)</button>
        </div>
      </div>`;
      return;
    }

    const scopeKey = getScopeKey(curSet.id, "listening", partCode);
    const isSubmitted = Boolean(state.submittedParts && state.submittedParts[scopeKey]);
    const peek = document.getElementById("peekTranscriptToggle")?.checked;

    if (guideEl) {
      guideEl.className = "";
      guideEl.innerHTML = renderPartSampleBanner(partCode, pData, true) + renderExamStatusBanner(curSet, "listening", partCode, false);
    }

    let cardsHtml = "";
    if (partCode === "P1") {
      cardsHtml = pData.items.map((it) => {
        const uid = `${curSet.id}_${it.id}`;
        const abtn = `abtn_${uid}`;
        const playLabel = `▶ Bấm để nghe Câu ${it.no}`;
        return `<div class="q-card" id="card_${uid}">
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
            <button class="btn-audio-replay" onclick="app.playListeningItem('P1', '${it.id}', true)">🔁 Nghe lại</button>
          </div>
          ${renderMcqOptions(uid, it.options, it.viOptions, it.answer, it.explain, true, "", isSubmitted)}
        </div>`;
      }).join("");
    } else if (partCode === "P2") {
      cardsHtml = pData.items.map((it) => {
        const uid = `${curSet.id}_${it.id}`;
        const abtn = `abtn_${uid}`;
        const playLabel = `▶ Bấm để nghe Câu ${it.no}`;
        const qDisplay = (isSubmitted || peek)
          ? `<div class="q-stem">Câu hỏi: "${escapeHtml(it.q)}" ${it.viQ ? `<div class="mcq-vi-sub">↳ ${escapeHtml(it.viQ)}</div>` : ""}</div>`
          : "";
        return `<div class="q-card" id="card_${uid}">
          <div class="q-header">
            <span class="q-num-badge">Câu ${it.no} • Part 2</span>
            <span class="pill-gray">3 lựa chọn A – B – C</span>
          </div>
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="${abtn}" data-orig-label="${playLabel}" onclick="app.playListeningItem('P2', '${it.id}', false)">${playLabel}</button>
            <button class="btn-audio-replay" onclick="app.playListeningItem('P2', '${it.id}', true)">🔁 Nghe lại</button>
            ${(isSubmitted || peek) ? `<button class="btn-audio-mini" data-say="${escapeHtml(it.q)}" onclick="app.speakDataAttr(this)">🔊 Nghe câu hỏi</button>` : ""}
          </div>
          ${qDisplay}
          ${renderMcqOptions(uid, it.options, it.viOptions, it.answer, it.explain, true, "", isSubmitted)}
        </div>`;
      }).join("");
    } else {
      cardsHtml = pData.sets.map((st) => {
        const setUid = `${curSet.id}_${st.id}`;
        const abtn = `abtn_${setUid}`;
        const kindLabel = partCode === "P3" ? "Hội thoại" : "Bài nói";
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

        const scriptHtml = st.script.map((ln, lnIdx) => {
          const spName = ln.sp.startsWith("M") ? "Nam (M)" : ln.sp.startsWith("W") ? "Nữ (W)" : "Người nói";
          const lnTag = `${setUid}_ln_${lnIdx}`;
          return `<div class="script-line" data-audio-tag="${lnTag}">
            <div>
              <span class="sp-badge sp-${ln.sp.charAt(0)}">${spName}</span>
              <span>${escapeHtml(ln.t)}</span>
              ${ln.vi ? `<div class="mcq-vi-sub" style="margin-top:3px;">↳ ${escapeHtml(ln.vi)}</div>` : ""}
            </div>
            <button class="btn-audio-mini" data-say="${escapeHtml(ln.t)}" data-role="${ln.sp}" onclick="app.speakDataAttr(this)">🔊 Nghe</button>
          </div>`;
        }).join("");

        const qsHtml = st.questions.map((qObj) => {
          const uid = `${curSet.id}_${st.id}_${qObj.no}`;
          return `<div class="sub-q-block" id="subq_${uid}" data-audio-tag="${uid}">
            <div class="q-stem">${qObj.no}. ${escapeHtml(qObj.q)} <button class="btn-audio-mini" style="margin-left:6px;" title="Nghe câu hỏi ${qObj.no}" data-say="Number ${qObj.no}. ${escapeHtml(qObj.q)}" onclick="app.speakDataAttr(this)">🔊</button></div>
            ${renderMcqOptions(uid, qObj.options, null, qObj.answer, qObj.explain, false, "", isSubmitted)}
          </div>`;
        }).join('<hr class="sub-q-divider" />');

        const transcriptSection = (isSubmitted || peek) ? `
          <details class="transcript-box" open>
            <summary>📜 Lời thoại Audio (Transcript) &amp; Dịch song ngữ Câu ${st.range}</summary>
            <div style="margin-top:10px;">${scriptHtml}</div>
          </details>` : "";

        return `<div class="q-card" id="card_${setUid}">
          <div class="q-header">
            <span class="q-num-badge">Câu ${st.range} • ${partCode}</span>
            <span class="pill-blue">${escapeHtml(curSet.badge)} • ${st.graphicImg || st.graphic ? "Có Biểu đồ / Bản đồ" : kindLabel}</span>
          </div>
          ${graphicBlock}
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="${abtn}" data-orig-label="${playLabel}" onclick="app.playListeningSet('${partCode}', '${st.id}', false)">${playLabel}</button>
            <button class="btn-audio-replay" onclick="app.playListeningSet('${partCode}', '${st.id}', true)">🔁 Nghe lại</button>
          </div>
          ${qsHtml}
          ${transcriptSection}
        </div>`;
      }).join("");
    }

    container.innerHTML = cardsHtml + renderExamStatusBanner(curSet, "listening", partCode, true);

    if (activeAudioBtnId) {
      const mode = cloudAudioEl && cloudAudioEl.paused ? "paused" : "playing";
      updateAudioButtonUI(activeAudioBtnId, mode);
    }
  }

  const P1_VOICES = ["W", "M", "W3", "M2", "W", "M"];
  const P2_PAIRS = [
    ["M", "W"],
    ["W", "M2"],
    ["M2", "W3"],
    ["W3", "M"],
    ["M", "W3"],
    ["W", "M"]
  ];

  function buildListeningItemSegments(curSet, partCode, item) {
    const uid = `${curSet.id}_${item.id}`;
    const segs = [];

    if (partCode === "P1") {
      const spRole = P1_VOICES[(Math.max(1, item.no) - 1) % P1_VOICES.length];
      segs.push({
        text: `Number ${item.no}. Look at the picture marked number ${item.no} in your test book.`,
        role: "N",
        pauseMs: 650,
        tag: `${uid}_intro`,
        label: `Câu ${item.no} (Part 1) • Giới thiệu câu hỏi`
      });
      item.options.forEach((opt, i) => {
        const lt = LETTERS[i];
        segs.push({
          text: `${lt}.`,
          role: spRole,
          pauseMs: 180,
          tag: `${uid}_opt_${i}`,
          label: `Câu ${item.no} • Đang đọc phương án (${lt})`
        });
        segs.push({
          text: opt,
          role: spRole,
          pauseMs: i < item.options.length - 1 ? 1050 : 400,
          tag: `${uid}_opt_${i}`,
          label: `Câu ${item.no} • Đang đọc phương án (${lt})`
        });
      });
    } else if (partCode === "P2") {
      const [qRole, aRole] = P2_PAIRS[(Math.max(1, item.no) - 1) % P2_PAIRS.length];
      segs.push({
        text: `Number ${item.no}.`,
        role: "N",
        pauseMs: 260,
        tag: `${uid}_q`,
        label: `Câu ${item.no} (Part 2) • Đang đọc câu hỏi`
      });
      segs.push({
        text: item.q,
        role: qRole,
        pauseMs: 850,
        tag: `${uid}_q`,
        label: `Câu ${item.no} (Part 2) • Đang đọc câu hỏi`
      });
      item.options.forEach((opt, i) => {
        const lt = LETTERS[i];
        segs.push({
          text: `${lt}.`,
          role: aRole,
          pauseMs: 180,
          tag: `${uid}_opt_${i}`,
          label: `Câu ${item.no} • Đang đọc phương án (${lt})`
        });
        segs.push({
          text: opt,
          role: aRole,
          pauseMs: i < item.options.length - 1 ? 1000 : 400,
          tag: `${uid}_opt_${i}`,
          label: `Câu ${item.no} • Đang đọc phương án (${lt})`
        });
      });
    }
    return segs;
  }

  function inferGraphicNoun(st) {
    const t = String(st.graphicTitle || "").toLowerCase();
    if (/map|floor|plan|layout|street/.test(t)) return "map";
    if (/schedule|itinerary|agenda|hours|workshop/.test(t)) return "schedule";
    if (/menu/.test(t)) return "menu";
    if (/chart|graph|sales/.test(t)) return "chart";
    if (/list|directory|steps/.test(t)) return "list";
    return "graphic";
  }

  function buildListeningSetSegments(curSet, partCode, st, setIdx = 0) {
    const setUid = `${curSet.id}_${st.id}`;
    const rangeSpoken = String(st.range || "").replace(/[–-]/g, " through ");
    const hasGraphic = Boolean(st.graphicImg || st.graphic);
    const gSuffix = hasGraphic ? ` and ${inferGraphicNoun(st)}` : "";
    const intro = partCode === "P3"
      ? `Questions ${rangeSpoken} refer to the following conversation${gSuffix}.`
      : `Questions ${rangeSpoken} refer to the following talk${gSuffix}.`;

    const segs = [{
      text: intro,
      role: "N",
      pauseMs: 750,
      tag: `${setUid}_intro`,
      label: `Câu ${st.range} (${partCode}) • Giới thiệu tình huống`
    }];

    const p3MalePool = ["M", "M2", "M3"];
    const p3FemalePool = ["W", "W3", "W2"];
    const p4Pool = ["M", "W", "M2", "W3"];
    const mVoice = p3MalePool[setIdx % p3MalePool.length];
    const wVoice = p3FemalePool[setIdx % p3FemalePool.length];
    const talkVoice = p4Pool[setIdx % p4Pool.length];

    st.script.forEach((ln, idx) => {
      let role = talkVoice;
      let roleLabel = "Bài nói";
      if (partCode === "P3") {
        if (ln.sp === "M2") { role = "M2"; roleLabel = "Giọng Nam 2"; }
        else if (ln.sp === "W2") { role = "W2"; roleLabel = "Giọng Nữ 2"; }
        else if (String(ln.sp).startsWith("M")) { role = mVoice; roleLabel = "Giọng Nam"; }
        else { role = wVoice; roleLabel = "Giọng Nữ"; }
      }
      segs.push({
        text: ln.t,
        role,
        pauseMs: idx < st.script.length - 1 ? 320 : 850,
        tag: `${setUid}_ln_${idx}`,
        label: `Câu ${st.range} • Lượt ${idx + 1} (${roleLabel})`
      });
    });

    const readOpts = Boolean(document.getElementById("readP34OptionsToggle")?.checked);
    st.questions.forEach((q, qi) => {
      const qUid = `${curSet.id}_${st.id}_${q.no}`;
      segs.push({
        text: `Number ${q.no}.`,
        role: "N",
        pauseMs: 220,
        tag: qUid,
        label: `Đang đọc Câu hỏi ${q.no}`
      });
      segs.push({
        text: q.q,
        role: "N",
        pauseMs: readOpts ? 500 : (qi < st.questions.length - 1 ? 2300 : 400),
        tag: qUid,
        label: `Đang đọc Câu hỏi ${q.no} (Hãy chọn A, B, C hoặc D)`
      });
      if (readOpts && Array.isArray(q.options)) {
        q.options.forEach((optText, oi) => {
          const lt = LETTERS[oi];
          segs.push({
            text: `${lt}.`,
            role: "N",
            pauseMs: 180,
            tag: `${qUid}_opt_${oi}`,
            label: `Câu ${q.no} • Đang đọc phương án (${lt})`
          });
          segs.push({
            text: optText,
            role: "N",
            pauseMs: oi < q.options.length - 1 ? 750 : 1400,
            tag: `${qUid}_opt_${oi}`,
            label: `Câu ${q.no} • Đang đọc phương án (${lt})`
          });
        });
      }
    });

    return segs;
  }

  function playListeningItem(partCode, itemId, forceRestart) {
    const curSet = getCurrentListeningSet(partCode);
    const item = (curSet.listening[partCode]?.items || []).find((x) => x.id === itemId);
    if (!item) return;
    const btnId = `abtn_${curSet.id}_${item.id}`;
    const segs = buildListeningItemSegments(curSet, partCode, item);
    playSegments(btnId, segs, forceRestart);
  }

  function playListeningSet(partCode, setId, forceRestart) {
    const curSet = getCurrentListeningSet(partCode);
    const sets = curSet.listening[partCode]?.sets || [];
    const setIdx = sets.findIndex((x) => x.id === setId);
    const st = sets[setIdx];
    if (!st) return;
    const btnId = `abtn_${curSet.id}_${st.id}`;
    const segs = buildListeningSetSegments(curSet, partCode, st, Math.max(0, setIdx));
    playSegments(btnId, segs, forceRestart);
  }

  function playAllListeningPart(partCode) {
    const curSet = getCurrentListeningSet(partCode);
    const pData = curSet?.listening?.[partCode];
    if (!pData) return;

    const queue = [];
    if (partCode === "P1" || partCode === "P2") {
      (pData.items || []).forEach((it) => {
        const uid = `${curSet.id}_${it.id}`;
        queue.push({
          btnId: `abtn_${uid}`,
          cardId: `card_${uid}`,
          segs: buildListeningItemSegments(curSet, partCode, it)
        });
      });
    } else {
      (pData.sets || []).forEach((st, idx) => {
        const setUid = `${curSet.id}_${st.id}`;
        queue.push({
          btnId: `abtn_${setUid}`,
          cardId: `card_${setUid}`,
          segs: buildListeningSetSegments(curSet, partCode, st, idx)
        });
      });
    }
    if (!queue.length) return;

    let qIdx = 0;
    function runNext() {
      if (qIdx >= queue.length) {
        stopAudio();
        setAudioBanner(`🎉 Đã phát hoàn tất toàn bộ ${partCode}! Bạn hãy kiểm tra lại đáp án và giải thích chi tiết.`);
        return;
      }
      const cur = queue[qIdx++];
      if (qIdx < queue.length) {
        prefetchSegmentsAudio(queue[qIdx].segs);
      }
      const cardEl = document.getElementById(cur.cardId);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      playSegments(cur.btnId, cur.segs, true, () => {
        setTimeout(runNext, 900);
      });
    }
    runNext();
  }

  // ===== READING (PART 5 – PART 7 • LÀM XONG ĐỀ MỚI HIỆN ĐÁP ÁN & GIẢI THÍCH) =====
  function loadReadingPart(partCode, preserveScroll) {
    state.readPart = partCode;
    document.querySelectorAll("#readingPartTabs .part-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-part") === partCode);
    });

    const curSet = getCurrentSet();
    const pData = curSet?.reading?.[partCode];
    const guideEl = document.getElementById("readingGuideBox");
    const container = document.getElementById("readingContainer");
    if (!container) return;

    if (!pData) {
      if (guideEl) guideEl.innerHTML = "";
      container.innerHTML = `<div class="q-card" style="text-align:center; padding:28px;">
        <h3 style="margin-bottom:8px;">Bộ đề đang chọn chưa có phần ${partCode}</h3>
        <p style="color:var(--text-muted); margin-bottom:14px;">Bộ đề này chuyên sâu 30 câu gốc Part 5. Để luyện thêm ${partCode}, bạn có thể bấm sang Part 5 hoặc mở các bộ đề Full Reading bên dưới:</p>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button class="btn-primary" onclick="app.loadReadingPart('P5')">📖 Làm 30 câu Part 5 của đề này</button>
          <button class="btn-outline" onclick="app.switchEtsSet('ets2024_t1')">📖 Mở ETS 2024 – Test 1 (Đủ P5–P7)</button>
          <button class="btn-outline" onclick="app.switchEtsSet('ets2020_t1')">📖 Mở ETS 2020 – Test 1 (Đủ P5–P7)</button>
        </div>
      </div>`;
      return;
    }

    const scopeKey = getScopeKey(curSet.id, "reading", partCode);
    const isSubmitted = Boolean(state.submittedParts && state.submittedParts[scopeKey]);

    if (guideEl) {
      guideEl.className = "";
      guideEl.innerHTML = `<div class="guide-banner"><strong>📌 ${escapeHtml(pData.title)}</strong><br/>${escapeHtml(pData.guide)}</div>` +
        renderExamStatusBanner(curSet, "reading", partCode, false);
    }

    let partTotal = 0;
    let partDone = 0;
    let partCorrect = 0;
    let cardsHtml = "";

    if (partCode === "P5") {
      cardsHtml = pData.items.map((it) => {
        const uid = `${curSet.id}_R5_${it.no}`;
        partTotal++;
        if (typeof state.answers[uid] === "number") partDone++;
        if (state.answers[uid] === it.answer) partCorrect++;
        return `<div class="q-card" id="card_${uid}">
          <div class="q-header">
            <span class="q-num-badge">Câu ${it.no} • Part 5</span>
            <span class="pill-blue">${isSubmitted ? escapeHtml(it.tag || "Ngữ pháp & Từ vựng ETS") : escapeHtml(curSet.badge)}</span>
          </div>
          <div class="q-stem">${it.no}. ${escapeHtml(it.q)}</div>
          ${renderMcqOptions(uid, it.options, null, it.answer, it.explain, false, it.vi ? escapeHtml(it.vi) : "", isSubmitted)}
        </div>`;
      }).join("");
    } else {
      cardsHtml = pData.sets.map((st) => {
        const qsHtml = st.questions.map((qObj) => {
          const uid = `${curSet.id}_${st.id}_${qObj.no}`;
          partTotal++;
          if (typeof state.answers[uid] === "number") partDone++;
          if (state.answers[uid] === qObj.answer) partCorrect++;
          return `<div class="sub-q-block" id="subq_${uid}">
            <div class="q-stem">${qObj.no}. ${escapeHtml(qObj.q)}</div>
            ${renderMcqOptions(uid, qObj.options, null, qObj.answer, qObj.explain, false, "", isSubmitted)}
          </div>`;
        }).join('<hr class="sub-q-divider" />');

        return `<div class="q-card">
          <div class="q-header">
            <span class="q-num-badge">Câu ${st.range} • ${partCode}</span>
            <span class="pill-blue">${escapeHtml(st.type || "Reading Passage")}</span>
          </div>
          <div class="doc-box">${st.passage}</div>
          ${(isSubmitted && st.viPassage) ? `<details class="transcript-box" open style="margin-bottom:14px;"><summary>🇻🇳 Bản dịch Tiếng Việt toàn bài đọc (Câu ${st.range})</summary><div style="margin-top:8px; color:var(--text-body);">${escapeHtml(st.viPassage)}</div></details>` : ""}
          ${qsHtml}
        </div>`;
      }).join("");
    }

    container.innerHTML = cardsHtml + renderExamStatusBanner(curSet, "reading", partCode, true);

    const scoreEl = document.getElementById("readingPartScore");
    if (scoreEl) {
      scoreEl.textContent = isSubmitted
        ? `Kết quả: Đúng ${partCorrect} / ${partTotal} câu`
        : `Đã chọn: ${partDone} / ${partTotal} câu`;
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

  // ===== SPEAKING (ĐỦ 11 CÂU CHIA 5 PHẦN CHUẨN IIG • TRÌNH BÀY SẠCH THOÁNG DỄ ĐỌC) =====
  function formatCleanSpeakingPassage(rawText) {
    const sents = String(rawText || "").match(/[^.!?]+[.!?]+/g) || [String(rawText || "")];
    return `<div class="spk-clean-passage">${sents.map((s) => `<p class="spk-clean-sent">${escapeHtml(s.trim())}</p>`).join("")}</div>`;
  }

  function formatSpeakingIntonationGuide(markedText) {
    if (!markedText) return "";
    // Tách theo từng câu (dấu chấm kết câu) rồi tách các cụm ngắt nghỉ "/" thành các thẻ chip gọn gàng, cực kỳ dễ nhìn
    const rawChunks = String(markedText).split(/\s*\/\s*/).map((c) => c.trim()).filter(Boolean);
    const sentences = [];
    let cur = [];
    rawChunks.forEach((chunk) => {
      cur.push(chunk);
      if (/[.!?](\s*<\/b>)?(\s*[↘↗])?[.!?]?$/.test(chunk) || chunk.endsWith(".")) {
        sentences.push(cur);
        cur = [];
      }
    });
    if (cur.length) sentences.push(cur);

    return sentences.map((phrases, idx) => `
      <div class="spk-sent-row">
        <span class="spk-sent-idx">Câu ${idx + 1}</span>
        ${phrases.map((p) => `<span class="spk-phrase-chip">${p}</span>`).join("")}
      </div>
    `).join("");
  }

  let speakingActiveItemIdx = null;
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
      if (speakingActiveItemIdx !== null && iIdx !== speakingActiveItemIdx) return "";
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

        ${it.rawText ? `
          ${formatCleanSpeakingPassage(it.rawText)}
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="abtn_spk_raw_${uid}" data-orig-label="🔊 Bấm nghe giọng đọc mẫu chuẩn" data-say="${escapeHtml(it.rawText)}" data-role="W" onclick="app.speakDataAttr(this)">🔊 Bấm nghe giọng đọc mẫu chuẩn</button>
          </div>
          ${it.markedText ? `
            <details class="spk-intonation-card" open>
              <summary>🗣️ Gợi ý tách cụm ngắt nghỉ &amp; ngữ điệu (↗ lên giọng • ↘ xuống giọng)</summary>
              <div style="margin-top:8px;">${formatSpeakingIntonationGuide(it.markedText)}</div>
            </details>
          ` : ""}
          ${it.ipaNotes ? `
            <div style="margin:10px 0;">
              <strong style="font-size:13.5px; color:#92400e;">🎯 Từ cần chú ý trọng âm &amp; âm cuối:</strong>
              <div class="spk-ipa-grid">${it.ipaNotes.map((n) => `<span class="spk-ipa-chip">${escapeHtml(n)}</span>`).join("")}</div>
            </div>
          ` : ""}
          <div class="vi-trans-box"><strong>🇻🇳 Bản dịch đoạn văn:</strong> ${escapeHtml(it.viText)}</div>
        ` : ""}

        ${it.promptEn ? `
          <div class="audio-bar">
            <button class="btn-audio-main" data-abtn="abtn_spk_prm_${uid}" data-orig-label="▶ Bấm nghe câu hỏi (${escapeHtml(it.no)})" data-say="${escapeHtml(it.promptEn)}" data-role="M" onclick="app.speakDataAttr(this)">▶ Bấm nghe câu hỏi (${escapeHtml(it.no)})</button>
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
            <summary>🌟 Xem Bài nói mẫu đạt Band 180–200 &amp; Bấm nghe mẫu (${escapeHtml(it.no)})</summary>
            <div style="margin-top:10px;">
              <button class="btn-audio-main btn-sm" style="margin-bottom:10px;" data-abtn="abtn_spk_smp_${uid}" data-orig-label="🔊 Nghe bài nói mẫu" data-say="${escapeHtml(it.sampleEn)}" data-role="W" onclick="app.speakDataAttr(this)">🔊 Nghe bài nói mẫu</button>
              <p style="margin:0 0 8px; font-weight:600; line-height:1.75;">${escapeHtml(it.sampleEn)}</p>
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
  let writingActiveItemIdx = null;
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
      bodyHtml = grp.items.map((it, iIdx) => {
        if (writingActiveItemIdx !== null && iIdx !== writingActiveItemIdx) return "";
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
      bodyHtml = grp.items.map((it, iIdx) => {
        if (writingActiveItemIdx !== null && iIdx !== writingActiveItemIdx) return "";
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
    if (!requireLogin("🔒 Vui lòng đăng nhập để làm bài và lưu bản nháp Writing của riêng bạn!")) return;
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

  // ===== FLASHCARD TỪ VỰNG 3D (CHIA BỘ CON THEO PART & CHỦ ĐỀ - KHÔNG GỘP CHUNG) =====
  let vocabGroupMode = "SKILL"; // "SKILL" | "PART" | "TOPIC"
  let vocabNavStack = [];       // Stack of sub-deck screens: [{ title, decks: [...] }]
  let activeVocabDeck = null;   // { title, itemsFilter: fn } | null

  const VOCAB_SKILL_DEFS = [
    { key: "SKILL_LISTENING", title: "🎧 Listening", subParts: ["P1", "P2", "P3", "P4"] },
    { key: "SKILL_READING",   title: "📖 Reading",   subParts: ["P5", "P6", "P7"] },
    { key: "SPK",             title: "🎙️ Speaking",  subParts: ["SPK"] },
    { key: "WRT",             title: "✍️ Writing",   subParts: ["WRT"] }
  ];

  const VOCAB_PART_DEFS = [
    { code: "P1",  title: "Part 1 – Tả tranh",    skillLabel: "Listening • P1" },
    { code: "P2",  title: "Part 2 – Hỏi đáp",     skillLabel: "Listening • P2" },
    { code: "P3",  title: "Part 3 – Hội thoại",   skillLabel: "Listening • P3" },
    { code: "P4",  title: "Part 4 – Độc thoại",   skillLabel: "Listening • P4" },
    { code: "P5",  title: "Part 5 – Điền câu",    skillLabel: "Reading • P5" },
    { code: "P6",  title: "Part 6 – Điền đoạn",   skillLabel: "Reading • P6" },
    { code: "P7",  title: "Part 7 – Đọc hiểu",    skillLabel: "Reading • P7" },
    { code: "SPK", title: "🎙️ Speaking",          skillLabel: "Speaking" },
    { code: "WRT", title: "✍️ Writing",           skillLabel: "Writing" }
  ];

  const VOCAB_TOPIC_DEFS = [
    { key: "Office & HR",          vi: "🏢 Văn phòng & Nhân sự",   shortVi: "Văn phòng" },
    { key: "Business & Contracts", vi: "🤝 Hợp đồng & Kinh doanh", shortVi: "Kinh doanh" },
    { key: "Manufacturing & Tech", vi: "⚙️ Sản xuất & Công nghệ",  shortVi: "Công nghệ" },
    { key: "Marketing & Sales",    vi: "📣 Tiếp thị & Bán hàng",   shortVi: "Tiếp thị" },
    { key: "Finance & Banking",    vi: "💰 Tài chính & Ngân hàng", shortVi: "Tài chính" },
    { key: "Travel & Logistics",   vi: "✈️ Du lịch & Vận tải",     shortVi: "Du lịch" },
    { key: "Dining & Healthcare",       vi: "🍽️ Ẩm thực & Y tế",           shortVi: "Ẩm thực" },
    { key: "Daily Actions & Postures",  vi: "🏃 Hành động & Tư thế",        shortVi: "Hành động" },
    { key: "Buildings & Outdoor Scenes",vi: "🏙️ Công trình & Cảnh quan",    shortVi: "Công trình" },
    { key: "Events & Media",            vi: "🎤 Sự kiện & Truyền thông",    shortVi: "Sự kiện" }
  ];

  function getPartDef(code) {
    return VOCAB_PART_DEFS.find((p) => p.code === code) || { code, title: code, skillLabel: code };
  }

  function getTopicDef(topicKey) {
    return VOCAB_TOPIC_DEFS.find((t) => t.key === topicKey) || { key: topicKey, vi: topicKey, shortVi: topicKey };
  }

  function filterVocabBySpec(spec) {
    const all = window.VOCAB || [];
    return all.filter((v) => {
      if (spec.parts && !spec.parts.includes(v.part)) return false;
      if (spec.part && v.part !== spec.part) return false;
      if (spec.topic && v.topic !== spec.topic) return false;
      return true;
    });
  }

  function renderDeckCardsHtml(decks, clickHandlerPrefix) {
    return decks.map((d, idx) => {
      const items = filterVocabBySpec(d.spec);
      const learned = items.filter((v) => state.learnedWords[v.id]).length;
      const pct = items.length ? Math.round((learned / items.length) * 100) : 0;
      const arrowText = d.hasChildren ? "Chọn mục con →" : "Vào học →";
      return `<div class="vocab-deck-card" onclick="${clickHandlerPrefix}(${idx})">
        <div class="vdeck-top">
          <div class="vdeck-title">${escapeHtml(d.title)}</div>
          <span class="vdeck-count">${items.length} từ</span>
        </div>
        <div class="vdeck-bar"><div class="vdeck-bar-fill" style="width:${pct}%"></div></div>
        <div class="vdeck-foot">
          <span>Đã thuộc ${learned}/${items.length}</span>
          <strong style="color:var(--accent);">${arrowText}</strong>
        </div>
      </div>`;
    }).join("");
  }

  let currentRootDecks = [];

  function buildTopicSubDecksForPart(partCode, parentTitle) {
    const pDef = getPartDef(partCode);
    const list = [];
    VOCAB_TOPIC_DEFS.forEach((tp) => {
      const spec = { part: partCode, topic: tp.key };
      if (filterVocabBySpec(spec).length > 0) {
        list.push({
          title: tp.vi,
          fullTitle: `${pDef.title} • ${tp.vi}`,
          spec,
          hasChildren: false
        });
      }
    });
    return { title: `${parentTitle || pDef.title} — Chọn chủ đề`, decks: list };
  }

  function buildPartSubDecksForSkill(skillDef) {
    const list = skillDef.subParts.map((pCode) => {
      const pDef = getPartDef(pCode);
      const spec = { part: pCode };
      const topicCount = VOCAB_TOPIC_DEFS.filter((tp) => filterVocabBySpec({ part: pCode, topic: tp.key }).length > 0).length;
      const hasTopics = topicCount > 1 && filterVocabBySpec(spec).length > 10;
      return {
        title: pDef.title,
        fullTitle: pDef.title,
        partCode: pCode,
        spec,
        hasChildren: hasTopics
      };
    });
    return { title: `${skillDef.title} — Chọn từng Part`, decks: list };
  }

  function buildSubDecksForTopic(tp) {
    const list = [];
    VOCAB_SKILL_DEFS.forEach((sk) => {
      const spec = { parts: sk.subParts, topic: tp.key };
      if (filterVocabBySpec(spec).length > 0) {
        list.push({
          title: `${sk.title}`,
          fullTitle: `${tp.vi} • ${sk.title}`,
          spec,
          hasChildren: false
        });
      }
    });
    return { title: `${tp.vi} — Chọn mục kỹ năng`, decks: list };
  }

  function setVocabGroupMode(mode) {
    if (!["SKILL", "PART", "TOPIC"].includes(mode)) return;
    vocabGroupMode = mode;
    vocabNavStack = [];
    activeVocabDeck = null;
    refreshVocabView();
  }

  function renderVocabDeckPicker() {
    const grid = document.getElementById("vocabDeckGrid");
    if (!grid) return;

    document.querySelectorAll("#vocabTopModeTabs [data-vmode]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-vmode") === vocabGroupMode);
    });

    if (vocabGroupMode === "SKILL") {
      currentRootDecks = VOCAB_SKILL_DEFS.map((sk) => ({
        kind: "SKILL",
        skillDef: sk,
        title: sk.title,
        spec: { parts: sk.subParts },
        hasChildren: true
      }));
    } else if (vocabGroupMode === "PART") {
      currentRootDecks = VOCAB_PART_DEFS.map((pt) => {
        const spec = { part: pt.code };
        const topicCount = VOCAB_TOPIC_DEFS.filter((tp) => filterVocabBySpec({ part: pt.code, topic: tp.key }).length > 0).length;
        return {
          kind: "PART",
          partCode: pt.code,
          title: pt.title,
          fullTitle: pt.title,
          spec,
          hasChildren: topicCount > 1
        };
      });
    } else {
      currentRootDecks = VOCAB_TOPIC_DEFS.map((tp) => ({
        kind: "TOPIC",
        topicDef: tp,
        title: tp.vi,
        spec: { topic: tp.key },
        hasChildren: true
      }));
    }

    grid.innerHTML = renderDeckCardsHtml(currentRootDecks, "app.selectRootVocabDeck");
  }

  function selectRootVocabDeck(idx) {
    const d = currentRootDecks[idx];
    if (!d) return;

    if (d.kind === "SKILL") {
      if (d.skillDef.subParts.length > 1) {
        // Listening -> P1..P4, Reading -> P5..P7
        vocabNavStack = [buildPartSubDecksForSkill(d.skillDef)];
        renderVocabSubDeckScreen();
      } else {
        // Speaking / Writing -> chia theo các chủ đề con bên trong
        const sub = buildTopicSubDecksForPart(d.skillDef.subParts[0], d.skillDef.title);
        if (sub.decks.length > 1) {
          vocabNavStack = [sub];
          renderVocabSubDeckScreen();
        } else {
          openStudyForDeck(d.title, d.spec);
        }
      }
    } else if (d.kind === "PART") {
      const sub = buildTopicSubDecksForPart(d.partCode, d.title);
      if (sub.decks.length > 1) {
        vocabNavStack = [sub];
        renderVocabSubDeckScreen();
      } else {
        openStudyForDeck(d.title, d.spec);
      }
    } else if (d.kind === "TOPIC") {
      const sub = buildSubDecksForTopic(d.topicDef);
      if (sub.decks.length > 1) {
        vocabNavStack = [sub];
        renderVocabSubDeckScreen();
      } else {
        openStudyForDeck(d.title, d.spec);
      }
    }
  }

  function renderVocabSubDeckScreen() {
    const top = vocabNavStack[vocabNavStack.length - 1];
    if (!top) {
      refreshVocabView();
      return;
    }
    activeVocabDeck = null;
    document.getElementById("vocabDeckPicker")?.classList.add("hidden");
    document.getElementById("vocabStudyWorkspace")?.classList.add("hidden");
    document.getElementById("vocabSubDeckPicker")?.classList.remove("hidden");

    const titleEl = document.getElementById("vocabSubDeckTitle");
    if (titleEl) titleEl.textContent = top.title;
    const grid = document.getElementById("vocabSubDeckGrid");
    if (grid) grid.innerHTML = renderDeckCardsHtml(top.decks, "app.selectSubVocabDeck");
    pushAppHistory("vocab", vocabNavStack.length);
  }

  function selectSubVocabDeck(idx) {
    const top = vocabNavStack[vocabNavStack.length - 1];
    if (!top || !top.decks[idx]) return;
    const d = top.decks[idx];

    if (d.hasChildren && d.partCode) {
      // Từ Listening -> Part 1..4 hoặc Reading -> Part 5..7, đi sâu tiếp vào từng Chủ đề con!
      const nextSub = buildTopicSubDecksForPart(d.partCode, d.title);
      if (nextSub.decks.length > 1) {
        vocabNavStack.push(nextSub);
        renderVocabSubDeckScreen();
        return;
      }
    }
    openStudyForDeck(d.fullTitle || d.title, d.spec);
  }

  function openStudyForDeck(title, spec) {
    activeVocabDeck = { title, spec };
    const statusSel = document.getElementById("vocabStatusFilter");
    if (statusSel) statusSel.value = "ALL";
    const searchEl = document.getElementById("vocabSearchInput");
    if (searchEl) searchEl.value = "";
    const drawer = document.getElementById("vocabListDrawer");
    if (drawer) drawer.open = false;

    const titleEl = document.getElementById("vocabActiveDeckTitle");
    if (titleEl) titleEl.textContent = title;

    document.getElementById("vocabDeckPicker")?.classList.add("hidden");
    document.getElementById("vocabSubDeckPicker")?.classList.add("hidden");
    document.getElementById("vocabStudyWorkspace")?.classList.remove("hidden");
    pushAppHistory("vocab", vocabNavStack.length + 1);
    onVocabFilterChange();
  }

  function backVocabLevel(fromPopState) {
    if (!fromPopState && typeof window !== "undefined" && window.history && window.history.state && window.history.state.view === "vocab" && (window.history.state.vocabDepth || 0) > 0) {
      window.history.back();
      return;
    }
    stopAudio();
    if (activeVocabDeck) {
      activeVocabDeck = null;
      if (vocabNavStack.length > 0) {
        renderVocabSubDeckScreen();
      } else {
        refreshVocabView();
      }
      return;
    }
    if (vocabNavStack.length > 1) {
      vocabNavStack.pop();
      renderVocabSubDeckScreen();
    } else {
      vocabNavStack = [];
      refreshVocabView();
    }
  }

  function closeVocabDeck() {
    backVocabLevel();
  }

  function onVocabFilterChange() {
    if (!activeVocabDeck) {
      filteredVocab = [];
      if (vocabNavStack.length > 0) renderVocabSubDeckScreen();
      else renderVocabDeckPicker();
      return;
    }
    const statusVal = document.getElementById("vocabStatusFilter")?.value || "ALL";
    const deckItems = filterVocabBySpec(activeVocabDeck.spec);
    filteredVocab = deckItems.filter((v) => {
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
    if (activeVocabDeck) {
      document.getElementById("vocabDeckPicker")?.classList.add("hidden");
      document.getElementById("vocabSubDeckPicker")?.classList.add("hidden");
      document.getElementById("vocabStudyWorkspace")?.classList.remove("hidden");
      onVocabFilterChange();
    } else if (vocabNavStack.length > 0) {
      renderVocabSubDeckScreen();
    } else {
      document.getElementById("vocabStudyWorkspace")?.classList.add("hidden");
      document.getElementById("vocabSubDeckPicker")?.classList.add("hidden");
      document.getElementById("vocabDeckPicker")?.classList.remove("hidden");
      renderVocabDeckPicker();
    }
  }

  function renderCurrentFlashcard() {
    const badgeCnt = document.getElementById("vocabCountBadge");
    if (badgeCnt) badgeCnt.textContent = filteredVocab.length;
    const sumEl = document.getElementById("vocabListSummary");
    if (sumEl) sumEl.textContent = `📑 Xem danh sách ${filteredVocab.length} từ trong bộ này`;

    const inner = document.getElementById("flashcardInner");
    if (inner) inner.classList.toggle("flipped", fcFlipped);

    if (!filteredVocab.length) {
      document.getElementById("fcIndexLabel").textContent = "0 / 0";
      document.getElementById("fcWord").textContent = "Hết thẻ trong mục lọc";
      document.getElementById("fcIpa").textContent = "Đổi sang 'Tất cả thẻ' hoặc chọn bộ khác";
      document.getElementById("fcMeaning").textContent = "—";
      return;
    }

    if (fcIndex >= filteredVocab.length) fcIndex = 0;
    if (fcIndex < 0) fcIndex = filteredVocab.length - 1;
    const card = filteredVocab[fcIndex];
    const isLearned = !!state.learnedWords[card.id];
    const pDef = getPartDef(card.part);
    const tDef = getTopicDef(card.topic);

    document.getElementById("fcIndexLabel").textContent = `Thẻ ${fcIndex + 1} / ${filteredVocab.length}`;
    const mBadge = document.getElementById("fcMasteryBadge");
    mBadge.textContent = isLearned ? "✅ Đã thuộc" : "Chưa thuộc";
    mBadge.className = "status-pill" + (isLearned ? " learned" : "");

    document.getElementById("fcPartTag").textContent = pDef.skillLabel;
    document.getElementById("fcTopicTag").textContent = tDef.shortVi;
    document.getElementById("fcWord").textContent = card.word;
    document.getElementById("fcIpa").textContent = `${card.ipa} • (${card.pos})`;
    document.getElementById("fcBackWord").textContent = `${card.word} (${card.pos})`;
    document.getElementById("fcMeaning").textContent = card.meaning;
    document.getElementById("fcExEn").textContent = `"${card.exEn}"`;
    document.getElementById("fcExVi").textContent = card.exVi;
    document.getElementById("fcTip").textContent = `💡 ${card.tip}`;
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
    showToast("🔀 Đã xáo trộn bộ thẻ!");
  }

  function markFlashcard(learned) {
    if (!requireLogin("🔒 Vui lòng đăng nhập để lưu tiến độ học từ vựng!")) return;
    if (!filteredVocab.length) return;
    const card = filteredVocab[fcIndex];
    if (learned) {
      state.learnedWords[card.id] = true;
      showToast(`✅ Đã thuộc "${card.word}"`);
    } else {
      delete state.learnedWords[card.id];
      showToast(`🔄 Đưa "${card.word}" vào ôn lại`);
    }
    saveState();
    renderVocabQuickList();
    nextFlashcard();
  }

  function speakCurrentFlashcard(btnEl) {
    if (!filteredVocab.length) return;
    speakSingleText(filteredVocab[fcIndex].word, "W", btnEl);
  }

  function speakFlashcardExample(btnEl) {
    if (!filteredVocab.length) return;
    speakSingleText(filteredVocab[fcIndex].exEn, "M", btnEl);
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
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <strong>${escapeHtml(v.word)}</strong>
          <button class="btn-audio-mini" title="Nghe" data-say="${escapeHtml(v.word)}" data-role="W" onclick="event.stopPropagation(); app.speakDataAttr(this)">🔊</button>
        </div>
        <div style="font-size:13px; color:var(--text-body); margin-top:3px;">${escapeHtml(v.meaning)}</div>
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
    try {
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState({ view: "dashboard", vocabDepth: 0 }, "", "#dashboard");
      }
      window.addEventListener("popstate", (ev) => {
        isHandlingPopState = true;
        try {
          const st = ev.state || { view: "dashboard", vocabDepth: 0 };
          const targetView = st.view || "dashboard";
          const targetDepth = st.vocabDepth || 0;
          if (targetView === "vocab" && state.currentView === "vocab") {
            const curDepth = activeVocabDeck ? vocabNavStack.length + 1 : vocabNavStack.length;
            if (targetDepth < curDepth) {
              backVocabLevel(true);
              return;
            }
          }
          if (targetView === "listening" && state.currentView === "listening") {
            if (listeningStage === 2) { erExitRunner(true); return; }
            if (listeningStage > 0 && targetDepth === 0) { backToListeningCatalog(true); return; }
          }
          if (targetView === "reading" && state.currentView === "reading") {
            if (readingStage === 2) { erExitRunner(true); return; }
            if (readingStage > 0 && targetDepth === 0) { backToReadingCatalog(true); return; }
          }
          if (targetView === "speaking" && state.currentView === "speaking" && speakingInPractice && targetDepth === 0) {
            backToSpeakingCatalog(true);
            return;
          }
          if (targetView === "writing" && state.currentView === "writing" && writingInPractice && targetDepth === 0) {
            backToWritingCatalog(true);
            return;
          }
          navigate(targetView, true);
        } finally {
          isHandlingPopState = false;
        }
      });
    } catch {}
    const initView = qView || (window.location.hash ? window.location.hash.replace(/^#/, "").split("/")[0] : "") || "dashboard";
    if (PROTECTED_VIEWS.has(initView)) pendingProtectedView = initView;
    navigate("dashboard", true);
    checkAuthSession();
    setInterval(() => sendAnalyticsPing(state.currentView, false), 15 * 60 * 1000);
    window.addEventListener("pagehide", () => { if (syncTimerId && currentUser && dbApiAvailable) { clearTimeout(syncTimerId); syncTimerId = null; syncToCloud(false); } });
  }


  // ===== TRANG CHỦ: COURSE CARDS + FAVORITES (MẪU 2) =====
  let homeFilter = "all";
  let syllabusFilter = "ALL";
  let syllabusSearch = "";

  function getHomeCourses() {
    const allSets = Object.values(window.ETS_SETS || {});
    const listenCnt = getListeningSets().length;
    const readSetCnt = allSets.length;
    const p5Cnt = allSets.reduce((acc, s) => acc + ((s.reading && s.reading.P5 && s.reading.P5.items ? s.reading.P5.items.length : 0)), 0);
    const p5Str = p5Cnt.toLocaleString("vi-VN");
    const vocabCnt = (window.VOCAB || []).length;
    return [
      {
        id: "c_listen", category: "2skills", bannerClass: "",
        miniTag: `${listenCnt} bộ đề ETS`,
        bigTitle: "LISTENING", bigSub: "Part 1 – Part 4",
        title: "Luyện Nghe TOEIC",
        meta: "Ảnh HD • Audio chuẩn A, B, C, D",
        badge: `${listenCnt} ĐỀ`, action: () => navigate("listening")
      },
      {
        id: "c_read", category: "2skills", bannerClass: "b-indigo",
        miniTag: `${readSetCnt} bộ đề ETS`,
        bigTitle: "READING", bigSub: "Part 5 – Part 7",
        title: "Luyện Đọc TOEIC",
        meta: `${p5Str} câu Part 5 • Đủ P6 & P7`,
        badge: `${readSetCnt} ĐỀ`, action: () => navigate("reading")
      },
      {
        id: "c_vocab", category: "2skills", bannerClass: "b-green",
        miniTag: "Flashcard 3D",
        bigTitle: "FLASHCARD", bigSub: `${vocabCnt} từ vựng`,
        title: "Học Từ Vựng Theo Nhóm",
        meta: "Chia theo Mục • Part • Chủ đề",
        badge: `${vocabCnt} THẺ`, action: () => navigate("vocab")
      },
      {
        id: "c_speak", category: "4skills", bannerClass: "b-rose",
        miniTag: "11 câu • 5 dạng",
        bigTitle: "SPEAKING", bigSub: "Câu 1 – Câu 11",
        title: "Luyện Nói TOEIC",
        meta: "Nghe mẫu • Thu âm trực tiếp",
        badge: "11 CÂU", action: () => navigate("speaking")
      },
      {
        id: "c_write", category: "4skills", bannerClass: "b-amber",
        miniTag: "8 câu • 3 dạng",
        bigTitle: "WRITING", bigSub: "Câu 1 – Câu 8",
        title: "Luyện Viết TOEIC",
        meta: "Tả tranh • Email • Essay",
        badge: "8 CÂU", action: () => navigate("writing")
      }
    ];
  }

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
    const c = getHomeCourses().find((x) => x.id === courseId);
    if (c) c.action();
  }

  function renderHomeCourseCards() {
    const grid = document.getElementById("homeCourseGrid");
    if (!grid) return;
    const favs = getFavCourses();
    const favNum = document.getElementById("favCountNum");
    if (favNum) favNum.textContent = Object.keys(favs).length;

    const list = getHomeCourses().filter((c) => {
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
          <div class="cc-foot" style="margin-top:10px;">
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
      { id: "READ", code: "P5", title: "PART 5: Điền câu ngắn (Incomplete Sentences)", sub: "Tổng cộng 1.350 câu gốc ETS 2024 / 2023 / 2022 / 2021 / 2020", skill: "reading" },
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
    const q = String(val || "").trim().toLowerCase();
    if (!q) return;
    if (q.includes("part 1") || q === "p1") { state.listenPart = "P1"; navigate("listening"); return; }
    if (q.includes("part 2") || q === "p2") { state.listenPart = "P2"; navigate("listening"); return; }
    if (q.includes("part 3") || q === "p3") { state.listenPart = "P3"; navigate("listening"); return; }
    if (q.includes("part 4") || q === "p4") { state.listenPart = "P4"; navigate("listening"); return; }
    if (q.includes("part 5") || q === "p5") { state.readPart = "P5"; navigate("reading"); return; }
    if (q.includes("part 6") || q === "p6") { state.readPart = "P6"; navigate("reading"); return; }
    if (q.includes("part 7") || q === "p7") { state.readPart = "P7"; navigate("reading"); return; }
    if (q.includes("speak")) { navigate("speaking"); return; }
    if (q.includes("writ")) { navigate("writing"); return; }
    const vocabInp = document.getElementById("vocabSearchInput");
    if (vocabInp) {
      vocabInp.value = val;
      if (state.currentView !== "vocab") navigate("vocab");
      renderVocabQuickList();
    }
  }

  // ===== TRỢ LÝ AI CHATBOT (TRẢ LỜI NGẮN GỌN + RENDER MARKDOWN SẠCH ĐẸP 100%) =====
  const AI_WELCOME_MSG = "Chào bạn! Mình là **Trợ lý AI TOEIC rất có ích** — giải đáp **ngắn gọn, đúng trọng tâm**.\n- Dán câu hỏi bạn đang vướng để xem đáp án & công thức 3 giây.\n- Hoặc bấm nhanh các nút gợi ý phía trên!";
  const aiHistory = [{ role: "assistant", content: AI_WELCOME_MSG }];

  function formatInlineMd(escapedLine) {
    const codeTokens = [];
    let s = escapedLine.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.push(`<code class="ai-inline-code">${code}</code>`) - 1;
      return `@@AICODE_${idx}@@`;
    });
    s = s
      .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(>])\*([^\s*][^*]*?)\*(?=[\s.,;:!?)<]|$)/g, "$1<em>$2</em>");
    return s.replace(/@@AICODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || "");
  }

  function formatAiMarkdown(rawText) {
    let cleaned = String(rawText || "")
      .replace(/\$\\rightarrow\$|\\rightarrow|\$->\$/g, "→")
      .replace(/\$\\Rightarrow\$|\\Rightarrow|\$=>\$/g, "⇒")
      .replace(/\$([^$\n]{1,40})\$/g, "$1")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/\\_/g, "_")
      .replace(/\r\n/g, "\n");

    const blocks = [];
    cleaned = cleaned.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, _lang, code) => {
      const idx = blocks.push(`<pre class="ai-code-block"><code>${escapeHtml(code.trim())}</code></pre>`) - 1;
      return `\n@@AIBLOCK_${idx}@@\n`;
    });

    const lines = cleaned.split("\n");
    const out = [];
    let listType = null;
    let listItems = [];
    let tableRows = [];

    function flushList() {
      if (!listType) return;
      out.push(`<${listType} class="ai-list">${listItems.join("")}</${listType}>`);
      listType = null;
      listItems = [];
    }

    function flushTable() {
      if (!tableRows.length) return;
      const parsed = tableRows
        .map((r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()))
        .filter((cols) => !cols.every((c) => /^:?-{2,}:?$/.test(c)));
      if (parsed.length) {
        const head = parsed[0].map((c) => `<th>${formatInlineMd(escapeHtml(c))}</th>`).join("");
        const body = parsed.slice(1).map((cols) =>
          `<tr>${cols.map((c) => `<td>${formatInlineMd(escapeHtml(c))}</td>`).join("")}</tr>`
        ).join("");
        out.push(`<div class="ai-table-wrap"><table class="ai-table"><thead><tr>${head}</tr></thead>${body ? `<tbody>${body}</tbody>` : ""}</table></div>`);
      }
      tableRows = [];
    }

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        flushList();
        flushTable();
        continue;
      }

      const blockMatch = /^@@AIBLOCK_(\d+)@@$/.exec(trimmed);
      if (blockMatch) {
        flushList();
        flushTable();
        out.push(blocks[Number(blockMatch[1])] || "");
        continue;
      }

      if (/^\|.+\|$/.test(trimmed)) {
        flushList();
        tableRows.push(trimmed);
        continue;
      } else {
        flushTable();
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushList();
        out.push('<hr class="ai-hr" />');
        continue;
      }

      const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (hMatch) {
        flushList();
        out.push(`<div class="ai-h">${formatInlineMd(escapeHtml(hMatch[2]))}</div>`);
        continue;
      }

      const ulMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
      if (ulMatch) {
        if (listType && listType !== "ul") flushList();
        listType = "ul";
        listItems.push(`<li>${formatInlineMd(escapeHtml(ulMatch[1]))}</li>`);
        continue;
      }

      const olMatch = /^(\d+)[.)]\s+(.+)$/.exec(trimmed);
      if (olMatch) {
        if (listType && listType !== "ol") flushList();
        listType = "ol";
        listItems.push(`<li>${formatInlineMd(escapeHtml(olMatch[2]))}</li>`);
        continue;
      }

      const quoteMatch = /^>\s*(.+)$/.exec(trimmed);
      if (quoteMatch) {
        flushList();
        out.push(`<blockquote class="ai-quote">${formatInlineMd(escapeHtml(quoteMatch[1]))}</blockquote>`);
        continue;
      }

      flushList();
      out.push(`<p class="ai-p">${formatInlineMd(escapeHtml(trimmed))}</p>`);
    }

    flushList();
    flushTable();
    return out.join("") || `<p class="ai-p">${escapeHtml(String(rawText || ""))}</p>`;
  }

  function renderAiMessages() {
    const html = aiHistory.map((m) =>
      m.role === "user"
        ? `<div class="ai-msg user"><p class="ai-p">${escapeHtml(m.content)}</p></div>`
        : `<div class="ai-msg assistant">${formatAiMarkdown(m.content)}</div>`
    ).join("");
    ["aiPageMessages", "aiDrawerMessages"].forEach((id) => {
      const box = document.getElementById(id);
      if (box) {
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
      }
    });
  }

  async function loadChatHistoryFromCloud() {
    if (!currentUser || !dbApiAvailable) return;
    try {
      const resp = await fetch("/api/chat-history", { credentials: "same-origin" });
      if (!resp.ok) return;
      const data = await resp.json();
      const msgs = Array.isArray(data.messages) ? data.messages : [];
      aiHistory.length = 0;
      aiHistory.push({ role: "assistant", content: AI_WELCOME_MSG });
      msgs.forEach((m) => {
        if (m && (m.role === "user" || m.role === "assistant") && m.content) {
          aiHistory.push({ role: m.role, content: m.content });
        }
      });
      renderAiMessages();
    } catch {}
  }

  async function clearAiChat() {
    aiHistory.length = 0;
    aiHistory.push({ role: "assistant", content: AI_WELCOME_MSG });
    renderAiMessages();
    if (currentUser && dbApiAvailable) {
      try { await fetch("/api/chat-history", { method: "DELETE", credentials: "same-origin" }); } catch {}
    }
  }

  function toggleAiDrawer() {
    if (!requireLogin("🔒 Vui lòng đăng nhập để sử dụng Trợ lý AI giải đáp bài làm!")) return;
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

  function getChatEndpoint() {
    const h = window.location.hostname || "";
    const p = window.location.protocol || "";
    if (p === "file:" || h === "localhost" || h === "127.0.0.1") {
      return "https://duciuoi.vercel.app/api/chat";
    }
    return "/api/chat";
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
    aiHistory.push({ role: "assistant", content: "Đang nghĩ..." });
    renderAiMessages();

    try {
      const resp = await fetch(getChatEndpoint(), {
        method: "POST",
        credentials: "same-origin",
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
        content: "⚠️ Không có kết nối mạng — vui lòng kiểm tra Internet rồi thử lại nhé!"
      };
    }
    renderAiMessages();
  }


  // ===== THEO DÕI LƯỢT TRUY CẬP (KHÁCH VÃNG LAI & USER ỔN ĐỊNH) + DASHBOARD ADMIN =====
  let adminStatsCache = null;
  let adminUserFilter = "ALL"; // "ALL" | "stable" | "casual"

  function getOrCreateVisitorId() {
    try {
      let vid = localStorage.getItem("toeic_vid_v1");
      if (!vid) {
        vid = "v_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
        localStorage.setItem("toeic_vid_v1", vid);
      }
      return vid;
    } catch {
      return "v_anon_" + Date.now().toString(36);
    }
  }

  function sendAnalyticsPing(viewName, force) {
    try {
      const h = window.location.hostname || "";
      if (window.location.protocol === "file:" || h === "localhost" || h === "127.0.0.1") return;
      if (!force && document.hidden) return;
      const now = Date.now();
      const last = Number(sessionStorage.getItem("toeic_last_ping_ms") || 0);
      if (!force && now - last < 15 * 60 * 1000) return;
      sessionStorage.setItem("toeic_last_ping_ms", String(now));
      fetch("/api/track", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: getOrCreateVisitorId(),
          view: viewName || state.currentView || "dashboard"
        })
      }).catch(() => {});
    } catch {}
  }

  let adminSearchQuery = "";

  function filterAdminUsers(seg, btnEl) {
    adminUserFilter = seg;
    document.querySelectorAll("#adminFilterTabs .vmode-btn").forEach((b) => {
      b.classList.toggle("active", b === btnEl);
    });
    renderAdminStatsUI();
  }

  function searchAdminUsers(val) {
    adminSearchQuery = String(val || "").trim().toLowerCase();
    renderAdminStatsUI();
    const inp = document.getElementById("adminUserSearchInput");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }

  function renderAdminStatsUI() {
    const cont = document.getElementById("adminStatsContainer");
    if (!cont) return;
    if (!adminStatsCache) {
      cont.innerHTML = '<div class="q-card" style="text-align:center; padding:26px; color:var(--text-muted);">Đang tải thống kê...</div>';
      return;
    }
    const s = adminStatsCache.summary || {};
    const users = Array.isArray(adminStatsCache.users) ? adminStatsCache.users : [];
    const stableN = Number(s.stableUsers) || 0;
    const casualN = Number(s.casualUsers) || 0;
    const guestN = Number(s.totalGuests) || 0;
    const totalAll = Math.max(1, stableN + casualN + guestN);
    const stablePct = s.totalUsers ? Math.round((stableN / s.totalUsers) * 100) : 0;

    // Donut SVG geometry (r = 42, C = 263.89)
    const C = 263.89;
    const lenStable = (stableN / totalAll) * C;
    const lenCasual = (casualN / totalAll) * C;
    const lenGuest = Math.max(0, C - lenStable - lenCasual);

    const maxGuest = Math.max(1, Number(s.totalGuests) || 0, Number(s.last7dGuests) || 0, Number(s.todayGuests) || 0);
    const barToday = Math.round(((Number(s.todayGuests) || 0) / maxGuest) * 100);
    const bar7d = Math.round(((Number(s.last7dGuests) || 0) / maxGuest) * 100);
    const convPct = Math.min(100, Math.max(0, Number(s.conversionRate) || 0));

    const filtered = users.filter((u) => {
      if (adminUserFilter !== "ALL" && u.segment !== adminUserFilter) return false;
      if (adminSearchQuery) {
        const hay = ((u.displayName || "") + " " + (u.username || "")).toLowerCase();
        if (!hay.includes(adminSearchQuery)) return false;
      }
      return true;
    });

    const numCell = (n, highlight) => {
      const v = Number(n) || 0;
      if (v <= 0) return '<span class="adm-zero">0</span>';
      return `<strong class="${highlight ? "adm-val-hi" : "adm-val"}">${v}</strong>`;
    };

    const rowsHtml = filtered.length
      ? filtered.map((u) => {
          const segBadge = u.segment === "stable"
            ? '<span class="admin-badge stable">🌟 Ổn định</span>'
            : '<span class="admin-badge casual">🚶 Ít dùng</span>';
          const onlineDot = u.isOnline ? '<span class="admin-online-dot" title="Đang online"></span>' : "";
          const roleTag = u.isAdmin ? ' <span class="pill-blue" style="font-size:10.5px;">Admin</span>' : "";
          return `<tr>
            <td>${onlineDot}<strong>${escapeHtml(u.displayName)}</strong> <span style="color:var(--text-muted); font-size:12px;">@${escapeHtml(u.username)}</span>${roleTag}</td>
            <td>${segBadge}</td>
            <td style="text-align:center;">${numCell(u.answersCount, true)}</td>
            <td style="text-align:center;">${numCell(u.submittedCount, true)}</td>
            <td style="text-align:center;">${numCell(u.vocabLearned, false)}</td>
            <td style="text-align:center;">${numCell(u.chatTurns, false)}</td>
            <td style="text-align:center;">${u.activeDaysCount > 0 ? `<strong>${u.activeDaysCount}</strong> ngày` : '<span class="adm-zero">0</span>'}</td>
            <td style="color:var(--text-muted); font-size:12.5px; white-space:nowrap;">${u.lastActiveAt ? escapeHtml(formatHistoryTime(u.lastActiveAt)) : "—"}</td>
          </tr>`;
        }).join("")
      : '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:20px;">Không tìm thấy tài khoản nào phù hợp.</td></tr>';

    cont.innerHTML = `
      <div class="adm-wrap">
        <!-- 1. HÀNG 4 THẺ KPI GỌN SẠCH -->
        <div class="admin-kpi-grid">
          <div class="admin-kpi-card k-online">
            <div class="admin-kpi-lbl">🟢 Đang online</div>
            <div class="admin-kpi-num" style="color:#0369a1;">${s.onlineNow || 0}</div>
            <div class="admin-kpi-sub">${s.onlineUsers || 0} tài khoản • ${s.onlineGuests || 0} khách</div>
          </div>
          <div class="admin-kpi-card k-stable">
            <div class="admin-kpi-lbl">🌟 Học ổn định</div>
            <div class="admin-kpi-num" style="color:#15803d;">${stableN}</div>
            <div class="admin-kpi-sub">${stablePct}% tài khoản học đều</div>
          </div>
          <div class="admin-kpi-card k-guest">
            <div class="admin-kpi-lbl">🚶 Vãng lai</div>
            <div class="admin-kpi-num" style="color:#b45309;">${s.totalTransient || 0}</div>
            <div class="admin-kpi-sub">${guestN} khách • ${casualN} TK ít dùng</div>
          </div>
          <div class="admin-kpi-card k-total">
            <div class="admin-kpi-lbl">👥 Tổng tài khoản</div>
            <div class="admin-kpi-num" style="color:#9f1239;">${s.totalUsers || 0}</div>
            <div class="admin-kpi-sub">Trên ${s.totalVisitors || 0} thiết bị ghé web</div>
          </div>
        </div>

        <!-- 2. BIỂU ĐỒ TRỰC QUAN 2 CỘT -->
        <div class="adm-visual-grid">
          <div class="card adm-vis-card">
            <div class="adm-sec-title">📊 Cơ cấu người dùng</div>
            <div class="adm-donut-row">
              <div class="adm-donut-box">
                <svg viewBox="0 0 110 110" width="110" height="110">
                  <circle cx="55" cy="55" r="42" fill="none" stroke="#e2e8f0" stroke-width="14" />
                  <circle cx="55" cy="55" r="42" fill="none" stroke="#64748b" stroke-width="14"
                    stroke-dasharray="${lenGuest.toFixed(2)} ${C}" stroke-dashoffset="0" transform="rotate(-90 55 55)" />
                  <circle cx="55" cy="55" r="42" fill="none" stroke="#f59e0b" stroke-width="14"
                    stroke-dasharray="${lenCasual.toFixed(2)} ${C}" stroke-dashoffset="-${lenGuest.toFixed(2)}" transform="rotate(-90 55 55)" />
                  <circle cx="55" cy="55" r="42" fill="none" stroke="#16a34a" stroke-width="14"
                    stroke-dasharray="${lenStable.toFixed(2)} ${C}" stroke-dashoffset="-${(lenGuest + lenCasual).toFixed(2)}" transform="rotate(-90 55 55)" />
                </svg>
                <div class="adm-donut-center">
                  <strong>${stableN + casualN + guestN}</strong>
                  <span>Tổng</span>
                </div>
              </div>
              <div class="adm-legend">
                <div class="adm-leg-item">
                  <span class="adm-dot" style="background:#16a34a;"></span>
                  <span class="adm-leg-name">Tài khoản ổn định</span>
                  <strong>${stableN}</strong>
                </div>
                <div class="adm-leg-item">
                  <span class="adm-dot" style="background:#f59e0b;"></span>
                  <span class="adm-leg-name">Tài khoản ít dùng</span>
                  <strong>${casualN}</strong>
                </div>
                <div class="adm-leg-item">
                  <span class="adm-dot" style="background:#64748b;"></span>
                  <span class="adm-leg-name">Khách chưa đăng ký</span>
                  <strong>${guestN}</strong>
                </div>
              </div>
            </div>
          </div>

          <div class="card adm-vis-card">
            <div class="adm-sec-title">📈 Khách ghé thăm &amp; Chuyển đổi</div>
            <div class="adm-bars">
              <div class="adm-bar-row">
                <div class="adm-bar-head"><span>Khách hôm nay</span><strong>${s.todayGuests || 0}</strong></div>
                <div class="adm-bar-track"><div class="adm-bar-fill" style="width:${barToday}%; background:#0284c7;"></div></div>
              </div>
              <div class="adm-bar-row">
                <div class="adm-bar-head"><span>Khách 7 ngày qua</span><strong>${s.last7dGuests || 0}</strong></div>
                <div class="adm-bar-track"><div class="adm-bar-fill" style="width:${bar7d}%; background:#f59e0b;"></div></div>
              </div>
              <div class="adm-bar-row">
                <div class="adm-bar-head"><span>Tỷ lệ chuyển thành tài khoản</span><strong style="color:#9f1239;">${convPct}%</strong></div>
                <div class="adm-bar-track"><div class="adm-bar-fill" style="width:${convPct}%; background:#9f1239;"></div></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. BẢNG TÀI KHOẢN GỌN DỄ QUÉT -->
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
            <div style="font-weight:800; font-size:15px;">👥 Danh sách tài khoản (${filtered.length}/${users.length})</div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <input id="adminUserSearchInput" type="text" class="adm-search-inp" placeholder="🔍 Tìm tên / @user..." value="${escapeHtml(adminSearchQuery)}" oninput="app.searchAdminUsers(this.value)" />
              <div class="vocab-mode-tabs" id="adminFilterTabs">
                <button class="vmode-btn ${adminUserFilter === "ALL" ? "active" : ""}" onclick="app.filterAdminUsers('ALL', this)">Tất cả (${users.length})</button>
                <button class="vmode-btn ${adminUserFilter === "stable" ? "active" : ""}" onclick="app.filterAdminUsers('stable', this)">🌟 Ổn định (${stableN})</button>
                <button class="vmode-btn ${adminUserFilter === "casual" ? "active" : ""}" onclick="app.filterAdminUsers('casual', this)">🚶 Ít dùng (${casualN})</button>
              </div>
            </div>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Trạng thái</th>
                  <th style="text-align:center;">Câu làm</th>
                  <th style="text-align:center;">Đề nộp</th>
                  <th style="text-align:center;">Từ thuộc</th>
                  <th style="text-align:center;">Hỏi AI</th>
                  <th style="text-align:center;">Ngày học</th>
                  <th>Hoạt động cuối</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>

        ${renderAdminFeedbackCard(adminStatsCache.feedback)}
      </div>
    `;
  }

  async function loadAdminStats(showMsg) {
    const cont = document.getElementById("adminStatsContainer");
    if (cont && !adminStatsCache) {
      cont.innerHTML = '<div class="q-card" style="text-align:center; padding:26px; color:var(--text-muted);">Đang tải thống kê...</div>';
    }
    try {
      const resp = await fetch("/api/admin/stats", { credentials: "same-origin" });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (cont) cont.innerHTML = `<div class="q-card" style="text-align:center; color:#9f1239; padding:24px;">🔒 ${escapeHtml(err.error || "Không có quyền truy cập.")}</div>`;
        return;
      }
      adminStatsCache = await resp.json();
      renderAdminStatsUI();
      if (showMsg) showToast("✅ Đã cập nhật số liệu mới nhất!");
    } catch {
      if (cont) cont.innerHTML = '<div class="q-card" style="text-align:center; color:#9f1239; padding:24px;">Không thể tải thống kê từ máy chủ.</div>';
    }
  }


  // ===== GÓP Ý / FEEDBACK (NGƯỜI DÙNG GỬI • CHỈ ADMIN ĐỌC) =====
  let fbCategory = "feature";
  let fbRating = 5;

  function openFeedbackModal() {
    const modal = document.getElementById("feedbackModal");
    if (!modal) return;
    const errEl = document.getElementById("fbErrorMsg");
    if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }
    modal.classList.remove("hidden");
    setTimeout(() => document.getElementById("fbMessageInput")?.focus(), 60);
  }

  function closeFeedbackModal() {
    document.getElementById("feedbackModal")?.classList.add("hidden");
  }

  function selectFeedbackCategory(cat, btnEl) {
    fbCategory = cat;
    document.querySelectorAll("#fbCatRow .fb-cat-btn").forEach((b) => {
      b.classList.toggle("active", b === btnEl);
    });
  }

  function selectFeedbackRating(star) {
    fbRating = star;
    document.querySelectorAll("#fbStarsRow .fb-star-btn").forEach((b) => {
      const s = Number(b.dataset.star || 0);
      b.classList.toggle("active", s <= star);
    });
  }

  async function submitFeedback(ev) {
    if (ev) ev.preventDefault();
    const input = document.getElementById("fbMessageInput");
    const errEl = document.getElementById("fbErrorMsg");
    const btn = document.getElementById("fbSubmitBtn");
    const msg = (input?.value || "").trim();
    if (msg.length < 3) {
      if (errEl) { errEl.textContent = "Vui lòng nhập ít nhất 3 ký tự."; errEl.classList.remove("hidden"); }
      return;
    }
    if (errEl) errEl.classList.add("hidden");
    if (btn) { btn.disabled = true; btn.textContent = "Đang gửi..."; }
    try {
      const resp = await fetch("/api/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: fbCategory,
          rating: fbRating,
          message: msg,
          page: state.currentView || "dashboard"
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (errEl) { errEl.textContent = data.error || "Không thể gửi góp ý lúc này."; errEl.classList.remove("hidden"); }
        return;
      }
      if (input) input.value = "";
      closeFeedbackModal();
      showToast("✅ Cảm ơn bạn! Góp ý đã được gửi kín tới quản trị viên.");
      if (currentUser && currentUser.isAdmin && state.currentView === "admin") {
        loadAdminStats(false);
      }
    } catch {
      if (errEl) { errEl.textContent = "Lỗi kết nối máy chủ. Vui lòng thử lại."; errEl.classList.remove("hidden"); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "📨 Gửi góp ý"; }
    }
  }

  function renderAdminFeedbackCard(fbData) {
    const fb = fbData || { total: 0, unreadCount: 0, items: [] };
    const items = Array.isArray(fb.items) ? fb.items : [];
    const catLabels = {
      bug: "🐛 Báo lỗi",
      feature: "💡 Đề xuất",
      content: "📚 Đề & Từ vựng",
      other: "⭐ Khác"
    };
    const listHtml = items.length
      ? items.map((it) => {
          const stars = "⭐".repeat(Math.max(1, Math.min(5, Number(it.rating) || 5)));
          const sender = it.username
            ? `<strong>${escapeHtml(it.displayName || it.username)}</strong> <span style="color:var(--text-muted);">@${escapeHtml(it.username)}</span>`
            : `<strong>${escapeHtml(it.displayName || "Khách vãng lai")}</strong> <span style="color:var(--text-muted);">(Chưa ĐK)</span>`;
          const newBadge = !it.isRead ? ' <span class="admin-badge" style="background:#ffe4e6; color:#9f1239;">Mới</span>' : "";
          return `<div class="fb-item-card ${!it.isRead ? "unread" : ""}">
            <div class="fb-item-head">
              <div>${sender}${newBadge} • <span class="pill-blue" style="font-size:11.5px;">${catLabels[it.category] || "⭐ Khác"}</span> • ${stars}</div>
              <div style="color:var(--text-muted); font-size:12px;">${it.createdAt ? escapeHtml(formatHistoryTime(it.createdAt)) : ""}</div>
            </div>
            <div class="fb-item-msg">${escapeHtml(it.message)}</div>
            <div class="fb-item-actions">
              ${!it.isRead ? `<button class="btn-outline btn-sm" onclick="app.markFeedbackRead('${escapeHtml(it.id)}')">✓ Đánh dấu đã đọc</button>` : '<span style="font-size:12px; color:#15803d;">✓ Đã đọc</span>'}
              <button class="btn-warn-soft btn-sm" onclick="app.deleteFeedbackItem('${escapeHtml(it.id)}')">🗑️ Xóa</button>
            </div>
          </div>`;
        }).join("")
      : '<div style="text-align:center; color:var(--text-muted); padding:20px;">Chưa có góp ý nào từ người dùng.</div>';

    return `
      <div class="card" style="margin-top:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="font-weight:800; font-size:15px;">
            💬 Góp ý từ người dùng (${fb.total || 0})
            ${fb.unreadCount ? `<span class="admin-badge" style="background:#ffe4e6; color:#9f1239; margin-left:6px;">${fb.unreadCount} mới</span>` : ""}
          </div>
          ${fb.unreadCount ? '<button class="btn-outline btn-sm" onclick="app.markFeedbackRead(\'ALL\')">✓ Đánh dấu đã đọc tất cả</button>' : ""}
        </div>
        <div class="fb-list">${listHtml}</div>
      </div>
    `;
  }

  async function markFeedbackRead(id) {
    try {
      const resp = await fetch("/api/feedback", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      if (resp.ok) loadAdminStats(false);
    } catch {}
  }

  async function deleteFeedbackItem(id) {
    if (!confirm("Xóa góp ý này?")) return;
    try {
      const resp = await fetch("/api/feedback", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      if (resp.ok) {
        showToast("Đã xóa góp ý.");
        loadAdminStats(false);
      }
    } catch {}
  }


  // ===== LISTENING: CHIA 4 PART ĐỘC LẬP (ACCORDION) → BẤM PART XEM DANH SÁCH ĐỀ =====
  let listeningInPractice = false;
  const listeningOpenParts = new Set();

  const LISTENING_PARTS_META = [
    { code: "P1", title: "PART 1: Mô tả tranh", desc: "Nghe 4 câu mô tả chọn đáp án khớp với hình ảnh HD" },
    { code: "P2", title: "PART 2: Hỏi – Đáp", desc: "Nghe 1 câu hỏi và 3 câu phản hồi ngắn A, B, C" },
    { code: "P3", title: "PART 3: Hội thoại & Biểu đồ", desc: "Nghe hội thoại 2–3 người và trả lời bộ câu hỏi" },
    { code: "P4", title: "PART 4: Độc thoại & Bản đồ", desc: "Nghe bài nói ngắn (thông báo, tin nhắn, giới thiệu)" }
  ];

  function countQuestionsInListeningPart(setObj, partCode) {
    const pData = setObj && setObj.listening && setObj.listening[partCode];
    if (!pData) return 0;
    if (Array.isArray(pData.items)) return pData.items.length;
    if (Array.isArray(pData.sets)) {
      return pData.sets.reduce((acc, st) => acc + ((st.questions && st.questions.length) || 0), 0);
    }
    return 0;
  }

  function getListeningPartProgress(setObj, partCode) {
    const pData = setObj && setObj.listening && setObj.listening[partCode];
    if (!pData) return { total: 0, answered: 0, correct: 0, submitted: false };
    const scopeKey = `${setObj.id}_listening_${partCode}`;
    const submitted = Boolean(state.submittedParts && state.submittedParts[scopeKey]);
    let total = 0, answered = 0, correct = 0;
    if (Array.isArray(pData.items)) {
      pData.items.forEach((it) => {
        total++;
        const uid = `${setObj.id}_${it.id}`;
        const ans = state.answers[uid];
        if (typeof ans === "number") {
          answered++;
          if (ans === it.answer) correct++;
        }
      });
    } else if (Array.isArray(pData.sets)) {
      pData.sets.forEach((st) => {
        (st.questions || []).forEach((q) => {
          total++;
          const uid = `${setObj.id}_${st.id}_${q.no}`;
          const ans = state.answers[uid];
          if (typeof ans === "number") {
            answered++;
            if (ans === q.answer) correct++;
          }
        });
      });
    }
    return { total, answered, correct, submitted };
  }

  function showListeningCatalog() {
    stopAudio();
    listeningStage = 0;
    listeningInPractice = false;
    document.getElementById("listeningCatalogStage")?.classList.remove("hidden");
    document.getElementById("listeningOverviewStage")?.classList.add("hidden");
    document.getElementById("listeningPracticeStage")?.classList.add("hidden");
    renderListeningCatalog();
  }

  function backToListeningCatalog(fromPopState) {
    stopAudio();
    listeningStage = 0;
    listeningInPractice = false;
    document.getElementById("listeningCatalogStage")?.classList.remove("hidden");
    document.getElementById("listeningOverviewStage")?.classList.add("hidden");
    document.getElementById("listeningPracticeStage")?.classList.add("hidden");
    renderListeningCatalog();
    if (!fromPopState) pushAppHistory("listening", 0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleListeningPartAccordion(partCode) {
    if (listeningOpenParts.has(partCode)) {
      listeningOpenParts.delete(partCode);
    } else {
      listeningOpenParts.add(partCode);
    }
    renderListeningCatalog();
  }

  function renderListeningCatalog() {
    const cont = document.getElementById("listeningPartAccordion");
    if (!cont) return;
    const listenSets = getListeningSets();

    cont.innerHTML = LISTENING_PARTS_META.map((pm) => {
      const setsForPart = listenSets.filter((s) => countQuestionsInListeningPart(s, pm.code) > 0);
      const totalQs = setsForPart.reduce((sum, s) => sum + countQuestionsInListeningPart(s, pm.code), 0);
      const doneSets = setsForPart.filter((s) => getListeningPartProgress(s, pm.code).submitted).length;
      const isOpen = listeningOpenParts.has(pm.code);

      const rowsHtml = isOpen
        ? `<div class="lc-part-body"><div class="lc-timeline">${
            setsForPart.map((s, idx) => {
              const num = String(idx + 1).padStart(2, "0");
              const prog = getListeningPartProgress(s, pm.code);
              const cleanName = stripDePrefix(s.name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
              let rightHtml = '<span class="lc-score-start">Làm bài →</span>';
              if (prog.submitted && prog.total > 0) {
                const score10 = ((prog.correct / prog.total) * 10).toFixed(1).replace(/\.0$/, "");
                rightHtml = `<span class="lc-score-done">✓ ${score10} Điểm (${prog.correct}/${prog.total})</span>`;
              } else if (prog.answered > 0) {
                rightHtml = `<span class="lc-score-prog">Đang làm ${prog.answered}/${prog.total}</span>`;
              }
              return `<button class="lc-exam-row ${prog.submitted ? "is-done" : ""}" onclick="app.openListeningExam('${s.id}', '${pm.code}')">
                <div class="lc-exam-left">
                  <span class="lc-num-badge">${num}</span>
                  <div>
                    <div class="lc-exam-title">Đề ${num}: ${escapeHtml(cleanName)}</div>
                    <div class="lc-exam-sub">${prog.total} câu hỏi • Audio chuẩn ETS</div>
                  </div>
                </div>
                <div class="lc-exam-right">${rightHtml}</div>
              </button>`;
            }).join("")
          }</div></div>`
        : "";

      return `<div class="lc-part-card ${isOpen ? "is-open" : ""}">
        <button class="lc-part-head" onclick="app.toggleListeningPartAccordion('${pm.code}')">
          <div class="lc-part-head-left">
            <span class="lc-part-chevron">›</span>
            <div>
              <div class="lc-part-title">${pm.title}</div>
              <div class="lc-part-meta">${setsForPart.length} đề thi • ${totalQs} câu hỏi ${doneSets ? `• Đã xong ${doneSets}/${setsForPart.length} đề` : ""}</div>
            </div>
          </div>
          <span class="lc-part-pill">${setsForPart.length} đề</span>
        </button>
        ${rowsHtml}
      </div>`;
    }).join("");
  }

  function openListeningExam(setId, partCode, fromPopState, forceOverview) {
    if (!window.ETS_SETS || !window.ETS_SETS[setId]) return;
    stopAudio();
    erCloseOverlaySilent();
    state.currentSetId = setId;
    state.listenPart = partCode;
    listeningOpenParts.add(partCode);
    const prog = getListeningPartProgress(window.ETS_SETS[setId], partCode);
    if (!forceOverview && !prog.submitted) {
      enterExamQuestions("listening", setId, partCode, prog.answered > 0 ? "resume" : "start");
      return;
    }
    listeningStage = 1;
    listeningInPractice = true;
    const listenSel = document.getElementById("listenSetSelect");
    if (listenSel) listenSel.value = setId;
    document.getElementById("listeningCatalogStage")?.classList.add("hidden");
    document.getElementById("listeningPracticeStage")?.classList.add("hidden");
    document.getElementById("listeningOverviewStage")?.classList.remove("hidden");
    renderExamOverview("listening", setId, partCode);
    if (!fromPopState) pushAppHistory("listening", 1);
    saveState();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function backToListeningOverview(fromPopState) {
    openListeningExam(state.currentSetId, state.listenPart, fromPopState);
  }


  // ===== READING: CHIA 3 PART ĐỘC LẬP (ACCORDION) → BẤM PART XEM DANH SÁCH ĐỀ =====
  let readingInPractice = false;
  const readingOpenParts = new Set();

  const READING_PARTS_META = [
    { code: "P5", title: "PART 5: Điền câu ngắn (Incomplete Sentences)", desc: "Ngữ pháp & Từ vựng TOEIC (30 câu/đề)" },
    { code: "P6", title: "PART 6: Điền đoạn văn (Text Completion)", desc: "Hoàn thành đoạn văn bản & chọn câu phù hợp" },
    { code: "P7", title: "PART 7: Đọc hiểu (Đơn • Đôi • Ba đoạn)", desc: "Đọc hiểu email, thông báo, bài báo & biểu mẫu" }
  ];

  function countQuestionsInReadingPart(setObj, partCode) {
    const pData = setObj && setObj.reading && setObj.reading[partCode];
    if (!pData) return 0;
    if (Array.isArray(pData.items)) return pData.items.length;
    if (Array.isArray(pData.passages)) {
      return pData.passages.reduce((acc, ps) => acc + ((ps.questions && ps.questions.length) || 0), 0);
    }
    return 0;
  }

  function getReadingPartProgress(setObj, partCode) {
    const pData = setObj && setObj.reading && setObj.reading[partCode];
    if (!pData) return { total: 0, answered: 0, correct: 0, submitted: false };
    const scopeKey = `${setObj.id}_reading_${partCode}`;
    const submitted = Boolean(state.submittedParts && state.submittedParts[scopeKey]);
    let total = 0, answered = 0, correct = 0;
    if (Array.isArray(pData.items)) {
      pData.items.forEach((it) => {
        total++;
        const uid = `${setObj.id}_${it.id}`;
        const ans = state.answers[uid];
        if (typeof ans === "number") {
          answered++;
          if (ans === it.answer) correct++;
        }
      });
    } else if (Array.isArray(pData.passages)) {
      pData.passages.forEach((ps) => {
        (ps.questions || []).forEach((q) => {
          total++;
          const uid = `${setObj.id}_${ps.id}_${q.no}`;
          const ans = state.answers[uid];
          if (typeof ans === "number") {
            answered++;
            if (ans === q.answer) correct++;
          }
        });
      });
    }
    return { total, answered, correct, submitted };
  }

  function showReadingCatalog() {
    readingStage = 0;
    readingInPractice = false;
    document.getElementById("readingCatalogStage")?.classList.remove("hidden");
    document.getElementById("readingOverviewStage")?.classList.add("hidden");
    document.getElementById("readingPracticeStage")?.classList.add("hidden");
    renderReadingCatalog();
  }

  function backToReadingCatalog(fromPopState) {
    readingStage = 0;
    readingInPractice = false;
    document.getElementById("readingCatalogStage")?.classList.remove("hidden");
    document.getElementById("readingOverviewStage")?.classList.add("hidden");
    document.getElementById("readingPracticeStage")?.classList.add("hidden");
    renderReadingCatalog();
    if (!fromPopState) pushAppHistory("reading", 0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleReadingPartAccordion(partCode) {
    if (readingOpenParts.has(partCode)) readingOpenParts.delete(partCode);
    else readingOpenParts.add(partCode);
    renderReadingCatalog();
  }

  function renderReadingCatalog() {
    const cont = document.getElementById("readingPartAccordion");
    if (!cont) return;
    const allSets = Object.values(window.ETS_SETS || {});

    cont.innerHTML = READING_PARTS_META.map((pm) => {
      const setsForPart = allSets.filter((s) => countQuestionsInReadingPart(s, pm.code) > 0);
      const totalQs = setsForPart.reduce((sum, s) => sum + countQuestionsInReadingPart(s, pm.code), 0);
      const doneSets = setsForPart.filter((s) => getReadingPartProgress(s, pm.code).submitted).length;
      const isOpen = readingOpenParts.has(pm.code);

      const rowsHtml = isOpen
        ? `<div class="lc-part-body"><div class="lc-timeline">${
            setsForPart.map((s, idx) => {
              const num = String(idx + 1).padStart(2, "0");
              const prog = getReadingPartProgress(s, pm.code);
              const cleanName = stripDePrefix(s.name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
              let rightHtml = '<span class="lc-score-start">Làm bài →</span>';
              if (prog.submitted && prog.total > 0) {
                const score10 = ((prog.correct / prog.total) * 10).toFixed(1).replace(/\.0$/, "");
                rightHtml = `<span class="lc-score-done">✓ ${score10} Điểm (${prog.correct}/${prog.total})</span>`;
              } else if (prog.answered > 0) {
                rightHtml = `<span class="lc-score-prog">Đang làm ${prog.answered}/${prog.total}</span>`;
              }
              return `<button class="lc-exam-row ${prog.submitted ? "is-done" : ""}" onclick="app.openReadingExam('${s.id}', '${pm.code}')">
                <div class="lc-exam-left">
                  <span class="lc-num-badge">${num}</span>
                  <div>
                    <div class="lc-exam-title">Đề ${num}: ${escapeHtml(cleanName)}</div>
                    <div class="lc-exam-sub">${prog.total} câu hỏi • Chấm điểm &amp; giải thích chi tiết</div>
                  </div>
                </div>
                <div class="lc-exam-right">${rightHtml}</div>
              </button>`;
            }).join("")
          }</div></div>`
        : "";

      return `<div class="lc-part-card ${isOpen ? "is-open" : ""}">
        <button class="lc-part-head" onclick="app.toggleReadingPartAccordion('${pm.code}')">
          <div class="lc-part-head-left">
            <span class="lc-part-chevron">›</span>
            <div>
              <div class="lc-part-title">${pm.title}</div>
              <div class="lc-part-meta">${setsForPart.length} đề thi • ${totalQs} câu hỏi ${doneSets ? `• Đã xong ${doneSets}/${setsForPart.length} đề` : ""}</div>
            </div>
          </div>
          <span class="lc-part-pill">${setsForPart.length} đề</span>
        </button>
        ${rowsHtml}
      </div>`;
    }).join("");
  }

  function openReadingExam(setId, partCode, fromPopState, forceOverview) {
    if (!window.ETS_SETS || !window.ETS_SETS[setId]) return;
    erCloseOverlaySilent();
    state.currentSetId = setId;
    state.readPart = partCode;
    readingOpenParts.add(partCode);
    const prog = getReadingPartProgress(window.ETS_SETS[setId], partCode);
    if (!forceOverview && !prog.submitted) {
      enterExamQuestions("reading", setId, partCode, prog.answered > 0 ? "resume" : "start");
      return;
    }
    readingStage = 1;
    readingInPractice = true;
    const readSel = document.getElementById("readSetSelect");
    if (readSel) readSel.value = setId;
    document.getElementById("readingCatalogStage")?.classList.add("hidden");
    document.getElementById("readingPracticeStage")?.classList.add("hidden");
    document.getElementById("readingOverviewStage")?.classList.remove("hidden");
    renderExamOverview("reading", setId, partCode);
    if (!fromPopState) pushAppHistory("reading", 1);
    saveState();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function backToReadingOverview(fromPopState) {
    openReadingExam(state.currentSetId, state.readPart, fromPopState);
  }

  // ===== SPEAKING: CHIA 5 PART ĐỘC LẬP (ACCORDION) → BẤM PART XEM DANH SÁCH BÀI =====
  let speakingInPractice = false;
  const speakingOpenParts = new Set();

  function showSpeakingCatalog() {
    stopAudio();
    speakingInPractice = false;
    speakingActiveItemIdx = null;
    document.getElementById("speakingCatalogStage")?.classList.remove("hidden");
    document.getElementById("speakingPracticeStage")?.classList.add("hidden");
    renderSpeakingCatalog();
  }

  function backToSpeakingCatalog(fromPopState) {
    stopAudio();
    speakingInPractice = false;
    speakingActiveItemIdx = null;
    document.getElementById("speakingCatalogStage")?.classList.remove("hidden");
    document.getElementById("speakingPracticeStage")?.classList.add("hidden");
    renderSpeakingCatalog();
    if (!fromPopState) pushAppHistory("speaking", 0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleSpeakingPartAccordion(partIdx) {
    if (speakingOpenParts.has(partIdx)) speakingOpenParts.delete(partIdx);
    else speakingOpenParts.add(partIdx);
    renderSpeakingCatalog();
  }

  function renderSpeakingCatalog() {
    const cont = document.getElementById("speakingPartAccordion");
    const groups = (window.SW_DATA && window.SW_DATA.speaking) || [];
    if (!cont || !groups.length) return;

    cont.innerHTML = groups.map((g, gIdx) => {
      const isOpen = speakingOpenParts.has(gIdx);
      const items = g.items || [];
      const rowsHtml = isOpen
        ? `<div class="lc-part-body"><div class="lc-timeline">${
            items.map((it, iIdx) => {
              const num = String(iIdx + 1).padStart(2, "0");
              const preview = it.question || (it.rawText ? it.rawText.slice(0, 68) + "..." : (it.prompt ? it.prompt.slice(0, 68) + "..." : "Bài luyện nói có giọng mẫu & thu âm"));
              return `<button class="lc-exam-row" onclick="app.openSpeakingTask(${gIdx}, ${iIdx})">
                <div class="lc-exam-left">
                  <span class="lc-num-badge">${num}</span>
                  <div>
                    <div class="lc-exam-title">${escapeHtml(it.no || ("Bài " + num))}</div>
                    <div class="lc-exam-sub">Chuẩn bị ${it.prepSec || 0}s • Trả lời ${it.speakSec || 0}s • ${escapeHtml(preview)}</div>
                  </div>
                </div>
                <div class="lc-exam-right"><span class="lc-score-start">Luyện nói →</span></div>
              </button>`;
            }).join("")
          }</div></div>`
        : "";

      return `<div class="lc-part-card ${isOpen ? "is-open" : ""}">
        <button class="lc-part-head" onclick="app.toggleSpeakingPartAccordion(${gIdx})">
          <div class="lc-part-head-left">
            <span class="lc-part-chevron">›</span>
            <div>
              <div class="lc-part-title">PART ${gIdx + 1}: ${escapeHtml(g.tabLabel)}</div>
              <div class="lc-part-meta">${items.length} bài tập • Có âm thanh mẫu &amp; thu âm kiểm tra</div>
            </div>
          </div>
          <span class="lc-part-pill">${items.length} câu</span>
        </button>
        ${rowsHtml}
      </div>`;
    }).join("");
  }

  function openSpeakingTask(groupIdx, itemIdx) {
    const groups = (window.SW_DATA && window.SW_DATA.speaking) || [];
    const grp = groups[groupIdx];
    if (!grp) return;
    stopAudio();
    state.speakTabIdx = groupIdx;
    speakingActiveItemIdx = itemIdx;
    speakingOpenParts.add(groupIdx);
    speakingInPractice = true;

    const it = (grp.items || [])[itemIdx];
    const titleEl = document.getElementById("speakingPracticeTitle");
    if (titleEl) titleEl.textContent = `🎙️ PART ${groupIdx + 1}: ${grp.tabLabel} — ${it ? it.no : ""}`;

    document.getElementById("speakingCatalogStage")?.classList.add("hidden");
    document.getElementById("speakingPracticeStage")?.classList.remove("hidden");
    pushAppHistory("speaking", 1);
    renderSpeakingView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ===== WRITING: CHIA 3 PART ĐỘC LẬP (ACCORDION) → BẤM PART XEM DANH SÁCH BÀI =====
  let writingInPractice = false;
  const writingOpenParts = new Set();

  function showWritingCatalog() {
    writingInPractice = false;
    writingActiveItemIdx = null;
    document.getElementById("writingCatalogStage")?.classList.remove("hidden");
    document.getElementById("writingPracticeStage")?.classList.add("hidden");
    renderWritingCatalog();
  }

  function backToWritingCatalog(fromPopState) {
    writingInPractice = false;
    writingActiveItemIdx = null;
    document.getElementById("writingCatalogStage")?.classList.remove("hidden");
    document.getElementById("writingPracticeStage")?.classList.add("hidden");
    renderWritingCatalog();
    if (!fromPopState) pushAppHistory("writing", 0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleWritingPartAccordion(partIdx) {
    if (writingOpenParts.has(partIdx)) writingOpenParts.delete(partIdx);
    else writingOpenParts.add(partIdx);
    renderWritingCatalog();
  }

  function renderWritingCatalog() {
    const cont = document.getElementById("writingPartAccordion");
    const groups = (window.SW_DATA && window.SW_DATA.writing) || [];
    if (!cont || !groups.length) return;

    cont.innerHTML = groups.map((g, gIdx) => {
      const isOpen = writingOpenParts.has(gIdx);
      const items = g.items || [];
      const doneCount = items.filter((it) => (state.writingDrafts[it.id] || "").trim().length > 0).length;

      const rowsHtml = isOpen
        ? `<div class="lc-part-body"><div class="lc-timeline">${
            items.map((it, iIdx) => {
              const num = String(iIdx + 1).padStart(2, "0");
              const draft = (state.writingDrafts[it.id] || "").trim();
              const wc = countWords(draft);
              const subText = it.kwDisplay
                ? `Từ bắt buộc: ${it.kwDisplay}`
                : (it.subject ? `Chủ đề: ${it.subject}` : (it.prompt ? it.prompt.slice(0, 72) + "..." : "Bài luyện viết kèm bài mẫu"));
              const rightHtml = wc > 0
                ? `<span class="lc-score-done">✓ Đã viết ${wc} từ</span>`
                : '<span class="lc-score-start">Viết bài →</span>';

              return `<button class="lc-exam-row ${wc > 0 ? "is-done" : ""}" onclick="app.openWritingTask(${gIdx}, ${iIdx})">
                <div class="lc-exam-left">
                  <span class="lc-num-badge">${num}</span>
                  <div>
                    <div class="lc-exam-title">${escapeHtml(it.no || ("Bài " + num))}</div>
                    <div class="lc-exam-sub">${escapeHtml(subText)}</div>
                  </div>
                </div>
                <div class="lc-exam-right">${rightHtml}</div>
              </button>`;
            }).join("")
          }</div></div>`
        : "";

      return `<div class="lc-part-card ${isOpen ? "is-open" : ""}">
        <button class="lc-part-head" onclick="app.toggleWritingPartAccordion(${gIdx})">
          <div class="lc-part-head-left">
            <span class="lc-part-chevron">›</span>
            <div>
              <div class="lc-part-title">PART ${gIdx + 1}: ${escapeHtml(g.tabLabel)}</div>
              <div class="lc-part-meta">${items.length} bài tập ${doneCount ? `• Đã viết ${doneCount}/${items.length} bài` : "• Lưu nháp tự động & có bài mẫu"}</div>
            </div>
          </div>
          <span class="lc-part-pill">${items.length} câu</span>
        </button>
        ${rowsHtml}
      </div>`;
    }).join("");
  }

  function openWritingTask(groupIdx, itemIdx) {
    const groups = (window.SW_DATA && window.SW_DATA.writing) || [];
    const grp = groups[groupIdx];
    if (!grp) return;
    state.writeTabIdx = groupIdx;
    writingActiveItemIdx = itemIdx;
    writingOpenParts.add(groupIdx);
    writingInPractice = true;

    const it = (grp.items || [])[itemIdx];
    const titleEl = document.getElementById("writingPracticeTitle");
    if (titleEl) titleEl.textContent = `✍️ PART ${groupIdx + 1}: ${grp.tabLabel} — ${it ? it.no : ""}`;

    document.getElementById("writingCatalogStage")?.classList.add("hidden");
    document.getElementById("writingPracticeStage")?.classList.remove("hidden");
    pushAppHistory("writing", 1);
    renderWritingView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }


  // ===== MÀN HÌNH TỔNG QUAN ĐỀ THI (GAUGE + 4 THẺ + BIỂU ĐỒ LỊCH SỬ + DANH SÁCH BÀI) =====
  let listeningStage = 0;
  let readingStage = 0;
  let examAttemptStartedAt = 0;

  function formatDurationHMS(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const hh = String(Math.floor(s / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }

  function renderScoreHistoryChartSvg(entries) {
    if (!entries || !entries.length) {
      return '<div style="text-align:center; color:var(--text-muted); padding:22px 0; font-size:13.5px;">Chưa có lịch sử nộp bài cho đề này. Hoàn thành bài thi để xem biểu đồ tiến bộ!</div>';
    }
    const pts = entries.slice(0, 10).reverse();
    const W = 520, H = 165, padL = 34, padR = 24, padT = 18, padB = 28;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const coords = pts.map((e, i) => {
      const score = Math.max(0, Math.min(10, Number(e.score10) || 0));
      const x = pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
      const y = padT + plotH - (score / 10) * plotH;
      return { x, y, score, idx: i + 1 };
    });
    const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const gridLines = [0, 5, 10].map((v) => {
      const y = padT + plotH - (v / 10) * plotH;
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${v}</text>`;
    }).join("");
    const dots = coords.map((c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="#16a34a" stroke="#ffffff" stroke-width="2" />
      <text x="${c.x.toFixed(1)}" y="${(c.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#15803d">${c.score}</text>
      <text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="#64748b">Lần ${c.idx}</text>
    `).join("");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; max-height:175px; display:block;">
      ${gridLines}
      ${coords.length > 1 ? `<polyline fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />` : ""}
      ${dots}
    </svg>`;
  }

  function renderExamOverview(skill, setId, partCode) {
    const cont = document.getElementById(skill === "listening" ? "listeningOverviewStage" : "readingOverviewStage");
    const setObj = window.ETS_SETS && window.ETS_SETS[setId];
    if (!cont || !setObj) return;

    const isListen = skill === "listening";
    const partsMeta = isListen ? LISTENING_PARTS_META : READING_PARTS_META;
    const pm = partsMeta.find((p) => p.code === partCode) || { code: partCode, title: partCode };
    const setsInPart = (isListen ? getListeningSets() : Object.values(window.ETS_SETS || {})).filter((s) =>
      isListen ? countQuestionsInListeningPart(s, partCode) > 0 : countQuestionsInReadingPart(s, partCode) > 0
    );
    const setIndex = Math.max(0, setsInPart.findIndex((s) => s.id === setId));
    const examNum = String(setIndex + 1).padStart(2, "0");
    const cleanName = stripDePrefix(setObj.name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const examFullTitle = `Đề ${examNum}: ${cleanName}`;

    const prog = isListen ? getListeningPartProgress(setObj, partCode) : getReadingPartProgress(setObj, partCode);
    const histForExam = (state.historyLog || []).filter((h) => h.setId === setId && h.skill === skill && h.partCode === partCode);
    const latestAttempt = histForExam[0] || null;
    const attemptsCount = histForExam.length;
    const hasResult = prog.submitted || attemptsCount > 0;

    const pct = prog.submitted && prog.total > 0
      ? Math.round((prog.correct / prog.total) * 100)
      : (latestAttempt ? (Number(latestAttempt.pct) || 0) : 0);
    const score10 = prog.submitted && prog.total > 0
      ? ((prog.correct / prog.total) * 10).toFixed(1).replace(/\.0$/, "")
      : (latestAttempt ? latestAttempt.score10 : "—");
    const correctDisplay = prog.submitted
      ? `${prog.correct}/${prog.total}`
      : (latestAttempt ? `${latestAttempt.correct}/${latestAttempt.total}` : `0/${prog.total}`);
    const wrongCount = prog.submitted ? Math.max(0, prog.total - prog.correct) : 0;
    const passed = hasResult && pct >= 60;

    const arcLen = 284.8;
    const filledLen = hasResult ? Math.max(4, (pct / 100) * arcLen) : 0;
    const strokeColor = !hasResult ? "#cbd5e1" : (passed ? "#16a34a" : "#f59e0b");
    const statusText = !hasResult
      ? "Sẵn sàng bắt đầu bài thi!"
      : (passed ? "Chúc mừng bạn đã vượt qua bài thi!" : "Cố lên! Đạt ≥60% đúng để vượt qua.");
    const statusColor = !hasResult ? "#64748b" : (passed ? "#16a34a" : "#d97706");

    let cheerHtml = "";
    if (hasResult) {
      const cheerEmoji = pct >= 80 ? "😎" : (pct >= 60 ? "😊" : "💪");
      const cheerText = pct >= 80
        ? "Xuất sắc! Bạn đang nằm trong nhóm làm bài nổi bật nhất!"
        : (pct >= 60
          ? "Khá tốt! Ôn lại các câu sai để chạm mốc điểm tối đa nhé!"
          : "Cố gắng lên! Hãy bấm Xem giải chi tiết và Làm lại câu sai nhé!");
      cheerHtml = `<div class="eo-cheer-row"><span class="eo-cheer-emoji">${cheerEmoji}</span><div class="eo-cheer-bubble ${pct < 60 ? "warn" : ""}">${cheerText}</div></div>`;
    }

    let actionsHtml = "";
    if (prog.submitted) {
      actionsHtml = `
        ${wrongCount > 0 ? `<button class="eo-btn-outline" onclick="app.retryWrongExam('${skill}', '${setId}', '${partCode}')">Làm lại câu sai (${wrongCount})</button>` : ""}
        <button class="eo-btn-outline" onclick="app.enterExamQuestions('${skill}', '${setId}', '${partCode}', 'review')">Xem giải chi tiết</button>
        <button class="eo-btn-solid" onclick="app.retakeFullExam('${skill}', '${setId}', '${partCode}')">Làm lại bài thi</button>
      `;
    } else if (prog.answered > 0) {
      actionsHtml = `
        <button class="eo-btn-solid" onclick="app.enterExamQuestions('${skill}', '${setId}', '${partCode}', 'resume')">▶ Tiếp tục làm bài (${prog.answered}/${prog.total} câu)</button>
        <button class="eo-btn-outline" onclick="app.retakeFullExam('${skill}', '${setId}', '${partCode}')">Làm mới từ đầu</button>
      `;
    } else {
      actionsHtml = `<button class="eo-btn-solid" onclick="app.enterExamQuestions('${skill}', '${setId}', '${partCode}', 'start')">▶ Bắt đầu làm bài (${prog.total} câu)</button>`;
    }

    const sidebarItemsHtml = setsInPart.map((s, idx) => {
      const n = String(idx + 1).padStart(2, "0");
      const sName = stripDePrefix(s.name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
      const sProg = isListen ? getListeningPartProgress(s, partCode) : getReadingPartProgress(s, partCode);
      const openFn = isListen ? `app.openListeningExam('${s.id}', '${partCode}')` : `app.openReadingExam('${s.id}', '${partCode}')`;
      return `<button class="eo-side-item ${s.id === setId ? "active" : ""} ${sProg.submitted ? "done" : ""}" onclick="${openFn}">
        <span class="eo-side-ico">${sProg.submitted ? "✓" : n}</span>
        <span style="flex:1; min-width:0;">Đề ${n}: ${escapeHtml(sName)}</span>
      </button>`;
    }).join("");

    const backCatalogFn = isListen ? "app.backToListeningCatalog()" : "app.backToReadingCatalog()";
    cont.innerHTML = `
      <div class="eo-breadcrumb">
        <button class="eo-crumb-btn" onclick="app.navigate('dashboard')">Trang chủ</button><span>›</span>
        <button class="eo-crumb-btn" onclick="${backCatalogFn}">${isListen ? "Listening" : "Reading"}</button><span>›</span>
        <button class="eo-crumb-btn" onclick="${backCatalogFn}">${escapeHtml(pm.title.split("(")[0].trim())}</button><span>›</span>
        <span class="eo-crumb-cur">${escapeHtml(examFullTitle)}</span>
      </div>
      <div class="eo-layout">
        <div>
          <h2 class="eo-title">${escapeHtml(examFullTitle)}</h2>
          <div class="eo-subtitle">${latestAttempt ? `(Ghi nhận lần cuối lúc: ${escapeHtml(formatHistoryTime(latestAttempt.at))})` : `(${prog.total} câu hỏi • Chưa có lượt nộp bài)`}</div>
          <div class="eo-top-grid">
            <div class="eo-gauge-card">
              <div class="eo-pass-pill">Điều kiện qua: 60% đúng</div>
              <div class="eo-gauge-svg-wrap">
                <svg viewBox="0 0 180 140" style="width:100%; height:100%;">
                  <circle cx="90" cy="86" r="68" fill="none" stroke="#f1f5f9" stroke-width="11" stroke-dasharray="${arcLen} 428" stroke-linecap="round" transform="rotate(150 90 86)" />
                  ${filledLen > 0 ? `<circle cx="90" cy="86" r="68" fill="none" stroke="${strokeColor}" stroke-width="11" stroke-dasharray="${filledLen.toFixed(1)} 428" stroke-linecap="round" transform="rotate(150 90 86)" />` : ""}
                </svg>
                <div class="eo-gauge-center"><div class="eo-gauge-lbl">Điểm của bạn</div><div class="eo-gauge-val" style="color:${statusColor};">${score10}</div></div>
              </div>
              <div class="eo-gauge-msg" style="color:${statusColor};">${statusText}</div>
            </div>
            <div class="eo-stats-2x2">
              <div class="eo-stat-card"><div class="eo-stat-lbl">Số câu đúng</div><div class="eo-stat-row"><span class="eo-stat-ico green">?</span><span class="eo-stat-val">${correctDisplay}</span></div></div>
              <div class="eo-stat-card"><div class="eo-stat-lbl">Thời gian làm bài</div><div class="eo-stat-row"><span class="eo-stat-ico orange">⏱</span><span class="eo-stat-val">${latestAttempt && latestAttempt.durationSec ? formatDurationHMS(latestAttempt.durationSec) : "00:00:00"}</span></div></div>
              <div class="eo-stat-card"><div class="eo-stat-lbl">Độ chính xác</div><div class="eo-stat-row"><span class="eo-stat-ico blue">%</span><span class="eo-stat-val">${hasResult ? pct + "%" : "Chưa có"}</span></div></div>
              <div class="eo-stat-card"><div class="eo-stat-lbl">Số lần làm bài</div><div class="eo-stat-row"><span class="eo-stat-ico red">▶</span><span class="eo-stat-val">${attemptsCount} lần</span></div></div>
            </div>
          </div>
          ${cheerHtml}
          <div class="eo-actions-row">${actionsHtml}</div>
          <div class="eo-history-card"><div class="eo-history-title">🕒 Lịch sử làm bài kiểm tra</div>${renderScoreHistoryChartSvg(histForExam)}</div>
        </div>
        <aside class="eo-sidebar-card"><div class="eo-sidebar-title">Danh sách đề (${setsInPart.length})</div>${sidebarItemsHtml}</aside>
      </div>
    `;
  }

  // ===== FOCUS EXAM RUNNER (GIAO DIỆN PHÒNG THI TỪNG CÂU + ĐỒNG HỒ + DÃY SỐ TRÒN DƯỚI CÙNG) =====
  let erState = null; // { skill, setId, partCode, mode, slides, curIdx, timerId, syncId, elapsedSec }

  function erCloseOverlaySilent() {
    if (erState) {
      if (erState.timerId) clearInterval(erState.timerId);
      if (erState.syncId) clearInterval(erState.syncId);
      erState = null;
    }
    stopAudio();
    document.getElementById("examRunnerOverlay")?.classList.add("hidden");
  }

  function buildExamSlides(skill, setObj, partCode) {
    const slides = [];
    if (skill === "listening") {
      const pData = setObj.listening && setObj.listening[partCode];
      if (!pData) return slides;
      if (Array.isArray(pData.items)) {
        pData.items.forEach((it, idx) => {
          const uid = `${setObj.id}_${it.id}`;
          const segs = buildListeningItemSegments(setObj, partCode, it);
          slides.push({
            kind: "single",
            label: `Câu ${idx + 1}`,
            numLabel: String(idx + 1),
            img: it.img || "",
            segments: segs,
            transcript: partCode === "P1"
              ? (it.options || []).map((o, i) => `(${"ABCD"[i]}) ${o}`).join("\n")
              : `Q: ${it.question || ""}\n` + (it.options || []).map((o, i) => `(${"ABC"[i]}) ${o}`).join("\n"),
            hideOptText: true,
            questions: [{
              uid,
              no: idx + 1,
              prompt: partCode === "P2" ? (it.question || "") : "",
              options: it.options || ["", "", "", ""],
              answer: it.answer,
              explain: it.explain || it.viExplain || ""
            }]
          });
        });
      } else if (Array.isArray(pData.sets)) {
        let qCounter = 0;
        pData.sets.forEach((st, sIdx) => {
          const qs = (st.questions || []).map((q) => {
            qCounter++;
            return {
              uid: `${setObj.id}_${st.id}_${q.no}`,
              no: qCounter,
              prompt: q.q || q.question || "",
              options: q.options || [],
              answer: q.answer,
              explain: q.explain || ""
            };
          });
          const firstNo = qs[0]?.no || sIdx + 1;
          const lastNo = qs[qs.length - 1]?.no || firstNo;
          slides.push({
            kind: "group",
            label: qs.length > 1 ? `Câu ${firstNo}–${lastNo}` : `Câu ${firstNo}`,
            numLabel: String(sIdx + 1),
            img: st.img || "",
            segments: buildListeningSetSegments(setObj, partCode, st, sIdx),
            transcript: Array.isArray(st.lines)
              ? st.lines.map((ln) => `${ln.role || "Speaker"}: ${ln.text}`).join("\n")
              : (st.script || ""),
            hideOptText: false,
            questions: qs
          });
        });
      }
    } else {
      const pData = setObj.reading && setObj.reading[partCode];
      if (!pData) return slides;
      if (Array.isArray(pData.items)) {
        pData.items.forEach((it, idx) => {
          slides.push({
            kind: "single",
            label: `Câu ${idx + 1}`,
            numLabel: String(idx + 1),
            img: "",
            segments: null,
            passageHtml: "",
            hideOptText: false,
            questions: [{
              uid: `${setObj.id}_${it.id}`,
              no: idx + 1,
              prompt: it.question || it.q || "",
              options: it.options || [],
              answer: it.answer,
              explain: it.explain || ""
            }]
          });
        });
      } else if (Array.isArray(pData.passages)) {
        let qCounter = 0;
        pData.passages.forEach((ps, pIdx) => {
          const qs = (ps.questions || []).map((q) => {
            qCounter++;
            return {
              uid: `${setObj.id}_${ps.id}_${q.no}`,
              no: qCounter,
              prompt: q.q || q.question || `Câu ${q.no}`,
              options: q.options || [],
              answer: q.answer,
              explain: q.explain || ""
            };
          });
          const firstNo = qs[0]?.no || pIdx + 1;
          const lastNo = qs[qs.length - 1]?.no || firstNo;
          slides.push({
            kind: "group",
            label: qs.length > 1 ? `Đoạn ${pIdx + 1} (Câu ${firstNo}–${lastNo})` : `Câu ${firstNo}`,
            numLabel: String(pIdx + 1),
            img: ps.img || "",
            segments: null,
            passageHtml: ps.text || ps.content || (Array.isArray(ps.docs) ? ps.docs.map((d) => `<div style="margin-bottom:10px;"><strong>${escapeHtml(d.title || "")}</strong><div>${escapeHtml(d.body || d.text || "")}</div></div>`).join("") : ""),
            hideOptText: false,
            questions: qs
          });
        });
      }
    }
    return slides;
  }

  function enterExamQuestions(skill, setId, partCode, mode) {
    const setObj = window.ETS_SETS && window.ETS_SETS[setId];
    if (!setObj) return;
    erCloseOverlaySilent();

    state.currentSetId = setId;
    if (skill === "listening") { state.listenPart = partCode; listeningStage = 2; }
    else { state.readPart = partCode; readingStage = 2; }

    const slides = buildExamSlides(skill, setObj, partCode);
    if (!slides.length) {
      showToast("Đề này chưa có câu hỏi.");
      return;
    }

    const isReview = mode === "review";
    if (!isReview) examAttemptStartedAt = Date.now();

    // Jump to first unanswered slide when resuming or retrying wrong
    let startIdx = 0;
    if (mode === "resume" || mode === "retry-wrong") {
      const found = slides.findIndex((sl) => sl.questions.some((q) => typeof state.answers[q.uid] !== "number"));
      if (found >= 0) startIdx = found;
    }

    erState = {
      skill, setId, partCode, mode, isReview, slides,
      curIdx: startIdx,
      elapsedSec: 0,
      timerId: null,
      syncId: null
    };

    const overlay = document.getElementById("examRunnerOverlay");
    if (overlay) overlay.classList.remove("hidden");
    pushAppHistory(skill, 2);
    renderExamRunnerUI();

    if (!isReview) {
      erState.timerId = setInterval(() => {
        if (!erState) return;
        erState.elapsedSec++;
        const clk = document.getElementById("erClockText");
        if (clk) clk.textContent = formatDurationHMS(erState.elapsedSec);
      }, 1000);
    }

    erState.syncId = setInterval(syncErAudioBar, 250);
  }

  function syncErAudioBar() {
    if (!erState) return;
    const el = document.getElementById("toeicCloudAudio");
    const timeEl = document.getElementById("erAudioTime");
    const slider = document.getElementById("erAudioSlider");
    const playBtn = document.getElementById("erPlayBtn");
    if (!el || !timeEl || !slider || !playBtn) return;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
    const fmt = (sec) => {
      const s = Math.max(0, Math.floor(sec));
      return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    };
    timeEl.textContent = `${fmt(cur)} / ${fmt(dur)}`;
    if (dur > 0) slider.value = String(Math.round((cur / dur) * 1000));
    playBtn.textContent = !el.paused && el.src ? "⏸" : "▶";
  }

  function renderExamRunnerUI() {
    const overlay = document.getElementById("examRunnerOverlay");
    if (!overlay || !erState) return;
    const { skill, setId, partCode, isReview, slides, curIdx, elapsedSec } = erState;
    const setObj = window.ETS_SETS[setId];
    const cleanName = stripDePrefix(setObj.name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const sl = slides[curIdx] || slides[0];

    const allQs = slides.flatMap((s) => s.questions);
    const totalQ = allQs.length;
    const answeredQ = allQs.filter((q) => typeof state.answers[q.uid] === "number").length;
    const curSpeed = getAudioSpeed();

    const audioBarHtml = sl.segments ? `
      <div class="er-audio-bar">
        <button class="er-play-btn" id="erPlayBtn" onclick="app.erTogglePlayAudio()" title="Phát / Tạm dừng">▶</button>
        <span class="er-audio-time" id="erAudioTime">00:00 / 00:00</span>
        <button class="er-seek-btn" onclick="app.erSeekDelta(-5)" title="Tua lùi 5 giây">↺5s</button>
        <button class="er-seek-btn" onclick="app.erSeekDelta(5)" title="Tua tới 5 giây">5s↻</button>
        <input class="er-slider" id="erAudioSlider" type="range" min="0" max="1000" value="0" oninput="app.erSeekRange(this.value)" />
        <button class="er-speed-btn" id="erSpeedBtn" onclick="app.erCycleSpeed()" title="Đổi tốc độ đọc">${curSpeed}x</button>
      </div>
    ` : "";

    const imgHtml = sl.img ? `
      <div class="er-img-wrap">
        <img class="er-img" src="${sl.img}" alt="${escapeHtml(sl.label)}" onclick="app.openLightbox('${sl.img}', '${escapeHtml(sl.label)}')" />
        <div class="er-img-tools">
          <button class="er-img-tool-btn" onclick="app.openLightbox('${sl.img}', '${escapeHtml(sl.label)}')" title="Phóng to ảnh HD">🔍 Phóng to ảnh</button>
        </div>
      </div>
    ` : "";

    const passageHtml = sl.passageHtml
      ? `<div class="er-explain-box" style="background:#ffffff; margin-bottom:16px; white-space:pre-wrap; font-size:14.5px; color:#0f172a;">${sl.passageHtml}</div>`
      : "";

    const questionsHtml = sl.questions.map((q) => {
      const chosen = state.answers[q.uid];
      const letters = ["A", "B", "C", "D"];
      const optsHtml = q.options.map((optText, oIdx) => {
        let cls = "";
        if (isReview) {
          if (oIdx === q.answer) cls = "correct";
          else if (chosen === oIdx && oIdx !== q.answer) cls = "wrong";
        } else if (chosen === oIdx) {
          cls = "selected";
        }
        const showText = !sl.hideOptText || isReview;
        const cleanOpt = String(optText || "").replace(/^\(?[A-D]\)?[.)]?\s*/i, "");
        return `<button class="er-radio-opt ${cls}" onclick="app.erSelectOption('${q.uid}', ${oIdx})">
          <span class="er-radio-dot"></span>
          <span><strong>(${letters[oIdx]})</strong>${showText && cleanOpt ? " " + escapeHtml(cleanOpt) : ""}</span>
        </button>`;
      }).join("");

      const promptHtml = (!sl.hideOptText || isReview) && q.prompt
        ? `<div style="font-size:15px; font-weight:700; color:#0f172a; margin:10px 0 8px 0;">${sl.questions.length > 1 ? `Câu ${q.no}. ` : ""}${escapeHtml(q.prompt)}</div>`
        : (sl.questions.length > 1 ? `<div style="font-size:14px; font-weight:800; color:#9f1239; margin:12px 0 4px 0;">Câu ${q.no}:</div>` : "");

      const expHtml = isReview && q.explain
        ? `<div class="er-explain-box"><strong>💡 Giải thích:</strong> ${escapeHtml(q.explain)}</div>`
        : "";

      return `<div style="margin-bottom:14px;">${promptHtml}<div class="er-radio-list">${optsHtml}</div>${expHtml}</div>`;
    }).join("");

    const transcriptHtml = isReview && sl.transcript
      ? `<details class="er-explain-box" open><summary style="font-weight:800; cursor:pointer;">📝 Transcript (Nội dung bài nghe)</summary><div style="white-space:pre-wrap; margin-top:8px;">${escapeHtml(sl.transcript)}</div></details>`
      : "";

    const navBtnsHtml = slides.map((s, idx) => {
      const allAns = s.questions.every((q) => typeof state.answers[q.uid] === "number");
      let cls = "";
      if (isReview) {
        const allOk = s.questions.every((q) => state.answers[q.uid] === q.answer);
        cls = allOk ? "rev-ok" : "rev-bad";
      } else if (allAns) {
        cls = "answered";
      }
      if (idx === curIdx) cls += " active";
      return `<button class="er-num-btn ${cls}" onclick="app.erGoToSlide(${idx})">${s.numLabel}</button>`;
    }).join("");

    overlay.innerHTML = `
      <header class="er-topbar">
        <div class="er-top-left">
          <button class="er-exit-btn" onclick="app.erExitRunner(false)">← Thoát</button>
          <span class="er-exam-name">${escapeHtml(cleanName)} • ${partCode}</span>
        </div>
        <div class="er-top-right">
          ${!isReview ? `<span class="er-clock">⏱ <span id="erClockText">${formatDurationHMS(elapsedSec)}</span></span>` : '<span class="pill-blue">Chế độ xem giải chi tiết</span>'}
          ${!isReview
            ? '<button class="er-submit-btn" onclick="app.erSubmitExam()">Nộp bài</button>'
            : '<button class="er-submit-btn" onclick="app.erExitRunner(false)">📊 Bảng điểm</button>'}
        </div>
      </header>
      <div class="er-subbar">
        <span>${escapeHtml(sl.label)} / ${slides.length}</span>
        <span class="er-answered-pill">Số câu đã trả lời: <strong>${answeredQ}/${totalQ}</strong></span>
      </div>
      <div class="er-scroll">
        <div class="er-card">
          <div class="er-q-label">${escapeHtml(sl.label)}:</div>
          ${audioBarHtml}
          ${imgHtml}
          ${passageHtml}
          ${questionsHtml}
          ${transcriptHtml}
        </div>
      </div>
      <footer class="er-bottombar">
        <button class="er-nav-arrow" onclick="app.erGoToSlide(${curIdx - 1})" ${curIdx <= 0 ? "disabled" : ""}>‹ Trước</button>
        ${navBtnsHtml}
        <button class="er-nav-arrow" onclick="app.erGoToSlide(${curIdx + 1})" ${curIdx >= slides.length - 1 ? "disabled" : ""}>Sau ›</button>
      </footer>
    `;
    prefetchExamRunnerSlides(slides, curIdx);
  }

  function erGoToSlide(idx) {
    if (!erState || idx < 0 || idx >= erState.slides.length) return;
    stopAudio();
    erState.curIdx = idx;
    renderExamRunnerUI();
    document.querySelector(".er-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function erSelectOption(uid, optIdx) {
    if (!erState || erState.isReview) return;
    state.answers[uid] = optIdx;
    saveState();
    renderExamRunnerUI();
  }

  function erTogglePlayAudio() {
    if (!erState) return;
    const sl = erState.slides[erState.curIdx];
    if (!sl || !sl.segments) return;
    const el = document.getElementById("toeicCloudAudio");
    if (el && el.src && !el.ended && el.dataset.erSlideKey === `${erState.setId}_${erState.partCode}_${erState.curIdx}`) {
      if (el.paused) el.play().catch(() => {});
      else el.pause();
      syncErAudioBar();
      return;
    }
    if (el) el.dataset.erSlideKey = `${erState.setId}_${erState.partCode}_${erState.curIdx}`;
    playSegments("erPlayBtn", sl.segments, false);
  }

  function erSeekDelta(deltaSec) {
    const el = document.getElementById("toeicCloudAudio");
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + deltaSec));
    syncErAudioBar();
  }

  function erSeekRange(val) {
    const el = document.getElementById("toeicCloudAudio");
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = (Number(val) / 1000) * el.duration;
    syncErAudioBar();
  }

  function erCycleSpeed() {
    const speeds = [0.85, 1, 1.15];
    const cur = getAudioSpeed();
    const next = speeds[(speeds.indexOf(cur) + 1) % speeds.length] || 1;
    changeAudioSpeed(String(next));
    const btn = document.getElementById("erSpeedBtn");
    if (btn) btn.textContent = next + "x";
  }

  function erSubmitExam() {
    if (!erState) return;
    const { skill, setId, partCode } = erState;
    submitPartTest(skill, partCode);
  }

  function erExitRunner(fromPopState) {
    if (!erState) return;
    const { skill, setId, partCode, isReview } = erState;
    erCloseOverlaySilent();
    if (isReview) {
      if (skill === "listening") openListeningExam(setId, partCode, fromPopState, true);
      else openReadingExam(setId, partCode, fromPopState, true);
    } else {
      if (skill === "listening") backToListeningCatalog(fromPopState);
      else backToReadingCatalog(fromPopState);
    }
  }

  function retryWrongExam(skill, setId, partCode) {
    const setObj = window.ETS_SETS && window.ETS_SETS[setId];
    if (!setObj) return;
    const qList = getPartQuestionsList(setObj, skill, partCode);
    let cleared = 0;
    qList.forEach((q) => { if (state.answers[q.uid] !== q.answer) { delete state.answers[q.uid]; cleared++; } });
    const scopeKey = getScopeKey(setId, skill, partCode);
    if (state.submittedParts) delete state.submittedParts[scopeKey];
    saveState();
    enterExamQuestions(skill, setId, partCode, "retry-wrong");
    showToast(`🔁 Đã mở lại ${cleared} câu sai để bạn luyện lại!`);
  }

  function retakeFullExam(skill, setId, partCode) {
    const setObj = window.ETS_SETS && window.ETS_SETS[setId];
    if (!setObj) return;
    getPartQuestionsList(setObj, skill, partCode).forEach((q) => { delete state.answers[q.uid]; });
    const scopeKey = getScopeKey(setId, skill, partCode);
    if (state.submittedParts) delete state.submittedParts[scopeKey];
    saveState();
    enterExamQuestions(skill, setId, partCode, "start");
    showToast("🔄 Bắt đầu lượt làm bài mới!");
  }


  // ===== TIẾNG MÈO KÊU "MEO MEO" KHI BẤM VÀO CHÚ MÈO (WEB AUDIO API • 100% THIẾT BỊ) =====
  let catAudioCtx = null;
  function synthesizeSingleMeow(ctx, startAt, basePitch, dur) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc2.type = "triangle";

    // Đường cong cao độ "m-e-o-o~" tự nhiên của mèo
    osc.frequency.setValueAtTime(basePitch * 0.85, startAt);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 1.42, startAt + dur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 1.18, startAt + dur * 0.62);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 0.72, startAt + dur);

    osc2.frequency.setValueAtTime(basePitch * 1.7, startAt);
    osc2.frequency.exponentialRampToValueAtTime(basePitch * 2.8, startAt + dur * 0.28);
    osc2.frequency.exponentialRampToValueAtTime(basePitch * 1.45, startAt + dur);

    // Bộ lọc formant mô phỏng nguyên âm "e -> o"
    filter.type = "bandpass";
    filter.Q.setValueAtTime(3.2, startAt);
    filter.frequency.setValueAtTime(900, startAt);
    filter.frequency.exponentialRampToValueAtTime(2150, startAt + dur * 0.26);
    filter.frequency.exponentialRampToValueAtTime(680, startAt + dur);

    // Âm lượng mượt không bị lách tách
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(0.24, startAt + 0.05);
    gain.gain.setValueAtTime(0.22, startAt + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc2.start(startAt);
    osc.stop(startAt + dur + 0.03);
    osc2.stop(startAt + dur + 0.03);
  }

  let catMeowPlayer = null;
  function playCatMeow(el, toastMsg) {
    try {
      if (!catMeowPlayer) {
        catMeowPlayer = new Audio("/audio/cat_meow_mduc.m4a?v=1");
        catMeowPlayer.preload = "auto";
      }
      catMeowPlayer.currentTime = 0;
      const p = catMeowPlayer.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            if (!catAudioCtx) catAudioCtx = new AC();
            if (catAudioCtx.state === "suspended") catAudioCtx.resume();
            const now = catAudioCtx.currentTime + 0.01;
            synthesizeSingleMeow(catAudioCtx, now, 520, 0.34);
            synthesizeSingleMeow(catAudioCtx, now + 0.40, 585, 0.38);
          }
        });
      }
    } catch {}

    if (el) {
      el.classList.remove("cat-meow-bounce");
      void el.offsetWidth;
      el.classList.add("cat-meow-bounce");
      try {
        const rect = el.getBoundingClientRect();
        const pop = document.createElement("div");
        pop.className = "cat-meow-float";
        pop.textContent = "Meo meo~ 🐾";
        pop.style.left = (rect.left + rect.width / 2) + "px";
        pop.style.top = Math.max(16, rect.top - 6) + "px";
        document.body.appendChild(pop);
        setTimeout(() => pop.remove(), 1150);
      } catch {}
    }
    if (toastMsg) showToast(toastMsg);
  }

  window.app = {
    state,
    navigate,
    switchEtsSet,
    loadListeningPart,
    playListeningItem,
    playListeningSet,
    playPartSample,
    playAllListeningPart,
    togglePauseAudio,
    seekAudio,
    changeAudioSpeed,
    stopAudio,
    speakDataAttr,
    selectMcq,
    retryMcq,
    submitPartTest,
    resetPartTest,
    jumpToQuestionCard,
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
    setVocabGroupMode,
    selectRootVocabDeck,
    selectSubVocabDeck,
    backVocabLevel,
    closeVocabDeck,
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
    openHistoryExam,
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
    sendAiChat,
    clearAiChat,
    loadAdminStats,
    filterAdminUsers,
    searchAdminUsers,
    openFeedbackModal,
    closeFeedbackModal,
    selectFeedbackCategory,
    selectFeedbackRating,
    submitFeedback,
    markFeedbackRead,
    deleteFeedbackItem,
    toggleListeningPartAccordion,
    openListeningExam,
    backToListeningCatalog,
    toggleReadingPartAccordion,
    openReadingExam,
    backToReadingCatalog,
    toggleSpeakingPartAccordion,
    openSpeakingTask,
    backToSpeakingCatalog,
    toggleWritingPartAccordion,
    openWritingTask,
    backToWritingCatalog,
    backToListeningOverview,
    backToReadingOverview,
    enterExamQuestions,
    retryWrongExam,
    retakeFullExam,
    erGoToSlide,
    erSelectOption,
    erTogglePlayAudio,
    erSeekDelta,
    erSeekRange,
    erCycleSpeed,
    erSubmitExam,
    erExitRunner,
    showToast,
    playCatMeow
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();