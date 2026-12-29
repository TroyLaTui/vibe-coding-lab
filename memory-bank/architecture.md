# Kiến trúc hệ thống — Sun Academy (Kid English Quiz App)

> Cập nhật theo code ngày 2026-12-29 (phiên 03). Khi code đổi, sửa file này cho khớp.

## 1. Tổng quan
- Ứng dụng luyện tiếng Anh gamification cho trẻ em trong gia đình, tên hiển thị
  "Sun Academy". Pivot từ "Todo App JWT Authentication" (2026-08-10): giữ hạ tầng
  Auth + Database, mở rộng domain Quiz, Level, Coin, Boss, Streak, Shop.
- Repo: TroyLaTui/vibe-coding-lab (public). Root chứa 2 app độc lập:
  `fullstack-todo-app-jwt-authentication/` (backend) và `frontend/`.
- Deploy: Vercel (`vercel.json`, `api/index.js`) và Docker VPS (`docker-compose.yml`).

## 2. Ngăn xếp công nghệ
- Backend: Node.js + Express 4 + TypeScript strict, Prisma 5, PostgreSQL.
- Auth: bcrypt + JWT (8 giờ) trong httpOnly cookie `token`; Google Sign-In song
  song. 3 role: STUDENT, TEACHER, ADMIN. Rate limit `express-rate-limit` cho
  `/auth/login`, `/auth/register`, `/auth/google` (10 lần / 15 phút / IP).
- Testing backend: Jest + Supertest, integration test dùng DB thật tên
  `todo_app_coin_test_<số>` trên localhost:5432 (có guard), cần `JWT_SECRET`.
- Frontend: React 18 + Vite 5 + Tailwind 3 (JS/JSX), react-router-dom 7. Test bằng
  `node --test` (+ esbuild bundle).

## 3. Cấu trúc thư mục Backend (fullstack-todo-app-jwt-authentication/src)
Luồng: routes → controllers → services → repositories (Prisma).
```
src/
├── app.ts, server.ts      (app.ts: helmet, guard cross-origin khi production, CORS, mount route)
├── config/                (env.ts, prisma.ts)
├── errors/                (httpError.ts: HttpError(status, code, message) + unauthorized/notFound/conflict)
├── controllers/           (auth, boss, dashboard, leaderboard, levelAttempt, level,
│                           shop, teacherQuestion, tense, todo)
├── middleware/            (requireAuth, requireRole + requireCurrentRole, rateLimit, errorHandler)
├── repositories/          (user, level, tense, todo, leaderboard)
├── routes/                (11 file, xem mục 6)
├── services/              (auth, boss, coinReward, dashboard, leaderboard, levelAttempt,
│                           level, progression, questionAuthoring, shop*, streak, tense, todo, …)
├── curriculum/            (script publish/draft giáo trình Present Simple, kiểm tra migration/restore)
├── validators/            (schema Zod; KHÁC với validators/ ở root repo)
├── types/                 (express.d.ts)
└── tests/                 (~48 suite)
prisma/  schema.prisma, seed.ts, 13 migration
```

## 4. Cấu trúc thư mục Frontend (frontend/src)
```
src/
├── app/App.jsx            (route table; ProtectedRoute/PublicRoute; AuthenticatedLayout)
├── components/
│   ├── boss/              (BossArena, BattleHUD, BattleQuestion, …)
│   ├── dashboard/         (OutcomesDashboard, OutcomesSections)
│   ├── home/              (LearningProgress, StudyModeCard, LeaderboardWidget, RankingPanel, …)
│   ├── layout/            (AuthenticatedLayout, PageShell, SidebarNav, TopBar)
│   ├── quiz/              (QuestionRenderer + type/: MultipleChoice, FillBlank, Matching,
│   │                       Cloze, TrueFalseNotGiven; AnswerReviewQuestion)
│   ├── shop/              (catalog, request dialog, admin form, useShopResource, …)
│   ├── teacher/           (QuestionForm, QuestionPreview, QuestionReviewActions, …)
│   ├── todos/             (TodoList — "Ghi Chú HLV")
│   └── ui/                (Button, Card, Input, GoogleLoginButton, BrandLogo, …)
├── hooks/useAuth.jsx      (AuthProvider; nghe sự kiện `auth:unauthorized` để kết thúc phiên)
├── pages/                 (Dashboard, TenseSelect, LevelSelect, PlayLevel, LevelAttemptReview,
│                           BossBattle, Leaderboard, Shop, Profile, WarMode, Todo, Login,
│                           Register, NotFound; admin/ Shop*; teacher/ Question*)
├── services/              (api.js: apiFetch + getErrorMessage + isSessionExpiry; auth, level,
│                           boss, dashboard, leaderboard, shop, teacherQuestion, todo; drafts)
└── types/index.js
```

## 5. Data Model (Prisma schema)
- `User` (role, coinBalance, streakFreezeCount, googleId…), `Todo`.
- Giáo trình: `Tense` → `Level` (passScore, coinReward, isBoss) → `Question`
  (type, status, difficulty, payload/correctAnswer Json).
- Lượt chơi: `LevelAttempt`, `LevelAttemptQuestion`, `LevelProgress`.
- Coin: `CoinTransaction` (ledger append-only), `CoinConquestClaim`.
- Boss: `BossCheckpoint`, `BossQuestion`, `BossProgress`, `BossAttempt`, `BossAttemptQuestion`.
- Streak/outcomes: `DailyActivity`, `StreakState`, `Milestone`, `UserMilestone`.
- Shop: `ShopSettings`, `ShopTierPolicy`, `ShopItem`, `ShopRedemption`.

## 6. API Routes (mount trong app.ts)
- `/auth`: POST register, login, google (có rate limit), logout; GET me.
- `/todos`: CRUD (requireAuth). `/todos` vừa là API vừa là trang SPA: chỉ request có
  `Accept: application/json` đi tới backend (vercel.json, nginx.conf, vite.config.js).
- `/api/levels`: first, danh sách, questions, submit (legacy), attempts (tạo, lấy, lưu đáp án, nộp, completed).
- `/api/tenses`: danh sách, `/:tenseId/levels`, `/:tenseId/journey`.
- `/api/dashboard`, `/api/streak/check-in`, `/api/streak/freeze/buy`, `/api/milestones/:id/claim`.
- `/api/bosses/:bossId` (+ attempts), `/api/boss-attempts/:attemptId` (+ answers).
- `/api/leaderboard`.
- `/api/shop`: items, redemptions (tạo, xem, hủy).
- `/api/teacher/questions`: CRUD + submit (TEACHER/ADMIN).
- `/api/admin`: `/test` (requireCurrentRole ADMIN), `/questions/:id/publish|reject|archive`.
- `/api/admin/shop`: items, redemptions (approve/reject/fulfill), summary.
- Lỗi: `HttpError` → `{ code, message }` (401 INVALID_CREDENTIALS, 409 EMAIL_TAKEN,
  404 TODO_NOT_FOUND, 429 TOO_MANY_REQUESTS); Zod → 400 `{ message, errors }`;
  JSON hỏng → 400; còn lại → 500 `{ message }`. ShopError/BossError có format riêng
  `{ code, message }` (B6: chưa thống nhất hết).

## 7. Quyết định kiến trúc đã chốt (bất biến, bắt buộc tuân thủ khi code tiếp)
- 7.1. Giữ PostgreSQL + Prisma (đã test kỹ) — KHÔNG chuyển MongoDB/Mongoose dù
  roadmap gốc viết theo MongoDB.
- 7.2. Giữ nguyên hạ tầng Auth cũ (bcrypt + JWT httpOnly cookie), chỉ mở rộng
  bằng field `role` trên User (STUDENT/TEACHER/ADMIN) — không viết lại từ đầu.
- 7.3. Client tuyệt đối không tự gửi score/coinAwarded — Backend luôn tự tính
  lại trong `levelService.submitLevel()`.
- 7.4. CoinTransaction là ledger append-only — không xoá/sửa, chỉ tạo giao
  dịch mới.
- 7.5. Mọi thao tác ảnh hưởng Coin phải chạy trong 1 `prisma.$transaction`
  (đã áp dụng đúng ở submitLevel).
- 7.6. `correctAnswer` không bao giờ trả về cho Student trước khi chấm điểm
  (GET /questions strip field này, chỉ trả trong response của POST /submit).
- 7.7. Idempotency: 1 lượt chơi chỉ được cộng Coin đúng 1 lần — kiểm tra qua
  `existingProgress.passedAt` trước khi cộng.
- 7.8. Route `/todos` (TodoPage) giữ lại, đã đổi vai trò thành "Ghi Chú HLV"
  trong sidebar — không xoá khi dọn dẹp code thừa.
- 7.9. Lỗi có status biết trước thì throw `HttpError` (src/errors/httpError.ts), không
  throw `Error` thường; errorHandler trả `{ code, message }`. Frontend map theo `code`.

## 8. Giới hạn / việc còn mở (xem docs/reviews/PROJECT_PROGRESS.md)
- 8.1. JWT giữ role 8 giờ, logout không thu hồi phía server (B4). Route nhạy cảm
  phải dùng `requireCurrentRole`.
- 8.2. Google login tự liên kết tài khoản password trùng email (B3).
- 8.3. Rate limit dùng bộ nhớ trong process: trên Vercel mỗi instance đếm riêng.
- 8.4. `WarModePage`, `/profile` còn là UI khung; Todo là tính năng phụ "Ghi Chú HLV".
- 8.5. Format lỗi API chưa thống nhất hoàn toàn (B6); `@types/express` 5 đi với express 4 (B7).
