-- =====================================================================
-- TOEIC CÙNG MDUC — CƠ SỞ DỮ LIỆU ĐẦY ĐỦ 6 BẢNG (PostgreSQL / Neon)
-- Lưu: Tài khoản, Phiên đăng nhập, Tiến trình, Lịch sử làm bài,
--      Lịch sử Chatbot AI, và Kho đề / Dữ liệu đầu vào.
-- =====================================================================

-- 1. Tài khoản người dùng
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(60) UNIQUE NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Phiên đăng nhập bảo mật (HttpOnly Cookie)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

-- 3. Tiến trình cá nhân & Dữ liệu đầu vào của người dùng (Đáp án, Flashcard, Bản nháp Writing, Tùy chọn)
CREATE TABLE IF NOT EXISTS user_progress (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  learned_words JSONB NOT NULL DEFAULT '{}'::jsonb,
  writing_drafts JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_parts JSONB NOT NULL DEFAULT '{}'::jsonb,
  history_log JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Lịch sử từng lần nộp bài (Listening / Reading)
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
);
CREATE INDEX IF NOT EXISTS idx_exam_history_user_time ON exam_history(user_id, submitted_at DESC);

-- 5. Lịch sử hội thoại Trợ lý AI Chatbot (riêng từng người dùng)
CREATE TABLE IF NOT EXISTS chat_history (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  study_context VARCHAR(300) DEFAULT '',
  model VARCHAR(80) DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_history_user_time ON chat_history(user_id, created_at ASC);

-- 6. Kho đề thi & Dữ liệu đầu vào (ETS Sets / Custom Inputs)
CREATE TABLE IF NOT EXISTS exam_catalog (
  set_id VARCHAR(80) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  year_label VARCHAR(20) DEFAULT '',
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);