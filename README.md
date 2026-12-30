# TOEIC rất có ích — Nền tảng Luyện thi TOEIC 4 Kỹ Năng

🌐 **Link công khai (24/7):** https://duciuoi.vercel.app

## Cấu trúc dự án gọn gàng

```
web_hoc_tanh/
├── index.html                  # Giao diện chính
├── package.json & vercel.json  # Cấu hình Node.js & Vercel
├── api/                        # Backend Serverless Functions
│   ├── _db.js                  # Lớp Database (Vercel Cloud Storage & Neon Postgres)
│   ├── _tts_engine.js          # Cloud Neural MP3 TTS (Edge Neural + Google fallback)
│   ├── auth/                   # Đăng ký, Đăng nhập, Đăng xuất, Phiên (/api/auth/*)
│   ├── chat.js                 # Trợ lý AI TOEIC (gpt-5.4-nano)
│   ├── chat-history.js         # Lưu lịch sử Chatbot AI theo từng tài khoản
│   ├── exams.js                # Kho đề & dữ liệu đầu vào (/api/exams)
│   ├── progress.js             # Lưu đáp án, lịch sử làm bài & Flashcard
│   └── tts.js                  # Endpoint tạo luồng MP3 đọc chuẩn A/B/C/D
├── assets/
│   ├── css/styles.css          # Giao diện nền trắng tối giản
│   └── js/app.js               # Logic ứng dụng, Audio Player, Flashcard 3D, Auth
├── data/
│   ├── vocab.js                # 544 thẻ Flashcard chia 9 Part & 10 Chủ đề
│   ├── data_sw.js              # Speaking (11 câu) & Writing (8 câu)
│   ├── ets2027/                # 10 bộ đề ETS 2027
│   ├── ets2024/                # 10 bộ đề ETS 2024 (Test 1–8 đủ Listening P1–P4 HD)
│   ├── ets2023/                # 10 bộ đề ETS 2023
│   ├── ets2022/                # 10 bộ đề ETS 2022
│   ├── ets2021/                # 5 bộ đề ETS 2021
│   └── ets2020/                # 10 bộ đề ETS 2020
├── db/
│   └── schema.sql              # Schema SQL 6 bảng (PostgreSQL / Neon)
├── images/                     # 96 ảnh & biểu đồ Ultra-HD
└── scripts/                    # Tiện ích chạy cục bộ (server.ps1, .bat)
```
