# Phiên 03 — Hardening backend, frontend và tài liệu

> Ngày: 2026-12-29. Branch local: `feature/session-03-hardening` (tách từ `master` @ `1d4ddd0`).
> **Chưa commit, chưa push, chưa deploy.** Chủ dự án sẽ tự review và commit.
> Không ghi credential vào file này.

## 1. Phạm vi

Theo thứ tự ưu tiên ở báo cáo 01 và PROJECT_PROGRESS.md mục 7:

| ID | Việc | Kết quả |
|---|---|---|
| B1 | Lỗi auth/todo trả 500 | **DONE** |
| T1 | Test HTTP cho nhánh lỗi auth, IDOR, guard cross-origin, requireCurrentRole | **DONE** |
| B2 | Rate limit cho `/auth/login`, `/auth/register`, `/auth/google` | **DONE** (thêm dependency `express-rate-limit@^8.7.6`, chủ dự án đã cho phép) |
| B4 | `/api/admin/test` đọc role từ token cũ | **PARTIALLY DONE**: route đổi sang `requireCurrentRole`. Chưa có `tokenVersion` / thu hồi JWT khi logout |
| B5 | `prisma/seed.ts` lỗi TS2339 | **DONE** |
| F1 | Reload trang `/todos` nhận JSON 401 (nginx, Vite dev) | **DONE** |
| F2 | Không có xử lý 401 tập trung | **DONE** |
| F5 | Comment `vite.config.js` sai | **DONE** |
| D1 | memory-bank lỗi thời | **DONE** |
| D2 | AGENTS.md lệch | **DONE** cho AGENTS.md. `docs/DEPLOYMENT.md` giữ nguyên: các con số ở đó là biên bản của từng lần deploy cũ, sửa sẽ làm sai lịch sử |
| T2 | Thiếu hướng dẫn chạy test backend local | **DONE** (mục "Running backend tests locally" trong AGENTS.md). Chưa thêm script `test:local` |
| T3 | Root jest quét cả repo | **DONE** |
| B8 | Cookie options lặp 3 lần | **PARTIALLY DONE**: gom vào `sessionCookieOptions()`. Chưa tách `todoValidators.ts`/`levelValidators.ts` |
| B9 | JWT chưa pin thuật toán, bcrypt cost 10 | **PARTIALLY DONE**: pin `HS256` khi ký và verify, bcrypt cost 12 cho hash mới (hash cũ vẫn đăng nhập được). Chưa xử lý 19 chỗ `any` |
| P-02 | Cổng DB docker-compose mở mọi interface | **DONE trong bản sửa local của chủ dự án** (`127.0.0.1:5433:5432`), xem mục 4 |

## 2. Thay đổi chi tiết

### Backend (`fullstack-todo-app-jwt-authentication/`)
- `src/errors/httpError.ts` (mới): `HttpError(status, code, message)` và helper `unauthorized`, `notFound`, `conflict`.
- `src/middleware/errorHandler.ts`: `HttpError` → `{ code, message }` với đúng status; JSON hỏng → 400 `Malformed JSON body.` (trước đây 500).
- `src/services/authService.ts`: email trùng → 409 `EMAIL_TAKEN`; sai mật khẩu, email không tồn tại, tài khoản chỉ có Google → cùng một 401 `INVALID_CREDENTIALS` (không lộ email nào tồn tại); lỗi Google → 401 `GOOGLE_AUTH_FAILED`.
- `src/services/todoService.ts`: todo không có hoặc của người khác → 404 `TODO_NOT_FOUND`.
- `src/controllers/authController.ts`: nhánh 401 của Google dùng `HttpError`, vẫn trả thông báo chung, không lộ chi tiết provider.
- `src/middleware/rateLimit.ts` (mới) + `src/routes/authRoutes.ts`: 10 request / 15 phút / IP (đổi bằng `AUTH_RATE_LIMIT_MAX`), trả 429 `TOO_MANY_REQUESTS`, header `RateLimit` chuẩn draft-8. Tắt khi `NODE_ENV=test`. Store trong bộ nhớ: trên Vercel mỗi instance đếm riêng.
- `src/routes/adminRoutes.ts`: `/test` dùng `requireCurrentRole(ADMIN)`; bỏ import `requireRole` không còn dùng.
- `prisma/seed.ts`: thêm kiểu `SeedLevel` có `passScore?`, `coinReward?`, `isBoss?`. `tsc --strict` trên seed không còn lỗi.
- `src/config/authConfig.ts` (mới): `SESSION_TTL_MS`, `JWT_ALGORITHM = 'HS256'`, `BCRYPT_COST = 12`, `sessionCookieOptions()`. `authController` dùng nó cho cả 4 chỗ set/clear cookie; `authService` ký JWT với `algorithm: HS256`; `requireAuth` verify với `algorithms: ['HS256']`; seed hash admin với cost 12.
- `.env.example`: thêm dòng chú thích `AUTH_RATE_LIMIT_MAX`.
- Test mới/sửa: `routes.test.ts` (+10 test: sai mật khẩu, email không tồn tại, email trùng không phân biệt hoa thường, todo 404, IDOR đọc/sửa/xóa todo người khác, JSON hỏng, admin bị hạ quyền với token cũ, 3 test guard cross-origin production), `errorHandler.test.ts` (+4), `rateLimit.test.ts` (mới, 3), `authController.test.ts` (dùng `HttpError`), `requireAuth.test.ts` (+2: từ chối token HS384/HS512 dù đúng secret).

### Frontend (`frontend/`)
- `src/services/api.js`: `UNAUTHORIZED_EVENT`, `isSessionExpiry(status, path)`; `apiFetch` phát sự kiện `auth:unauthorized` khi 401 ở endpoint cần phiên (không phát cho login/register/google). `getErrorMessage` map `INVALID_CREDENTIALS`, `EMAIL_TAKEN`, `GOOGLE_AUTH_FAILED`, 429 sang tiếng Việt.
- `src/hooks/useAuth.jsx`: AuthProvider nghe sự kiện, xóa draft và `setUser(null)` → ProtectedRoute đưa về `/login`.
- `nginx.conf`: `location = /todos` chỉ proxy khi `Accept` chứa `application/json`, ngược lại trả `index.html` (giống `vercel.json`). `/todos/:id` vẫn là API.
- `vite.config.js`: proxy `/todos` có `bypass` cùng quy tắc; sửa comment dev-only.
- `src/services/sessionExpiry.test.js` (mới, 3 test) và thêm vào script `npm test`.

### Tài liệu và cấu hình
- `memory-bank/architecture.md` viết lại mục 1–6, 8 theo code; thêm quyết định 7.9. `memory-bank/progress.md`: trạng thái Phase 4/5/6, log [5].
- `AGENTS.md`: lệnh test frontend và root, hướng dẫn chạy backend test local, quy ước `HttpError`, ví dụ `DashboardPage.jsx`.
- Root `package.json`: `"test": "jest"`, `jest.roots = ["<rootDir>/validators"]`, bỏ preset ts-jest (validators là JS). Dev dependency `ts-jest` ở root giờ không dùng, chưa gỡ.

## 3. Kiểm tra

| Hạng mục | Kết quả |
|---|---|
| Backend `npm run build` | PASS |
| Backend `tsc --noEmit --noUnusedLocals` | PASS (0 lỗi) |
| Backend `npm test` trên DB tạm `todo_app_coin_test_1001` (PG 18, 5432) | **PASS 48 suite, 514/514** (trước phiên: 47 suite, 493) |
| `tsc --strict` trên `prisma/seed.ts` | PASS |
| Frontend `node scripts/check-syntax.mjs` | PASS (106 file) |
| Frontend `npm test` | **PASS 76/76** (trước: 73) |
| Frontend `npm run build` | PASS |
| Root `npm test` (validators) | PASS 35/35 |
| nginx `nginx -t` + định tuyến `/todos` trong container `nginx:1.27-alpine` | PASS: reload → `index.html`; `Accept: application/json` → backend; `/todos/abc` → backend |
| Trình duyệt (Vite dev + backend trên DB test) | Đăng nhập sai hiện "Email hoặc mật khẩu không đúng."; reload `/todos` sau khi đăng nhập hiện trang Ghi Chú HLV |
| Quét secret trên diff | Chỉ thấy mật khẩu fixture trong test |

Ghi chú: lần chạy trình duyệt tạo user `session03-qa@example.test` trong DB test `todo_app_coin_test_1001` (không đụng `todo_app`).

## 4. Sửa lỗi khi chủ dự án test local (2026-12-29, sau báo cáo đầu)

Chủ dự án chạy `npm run dev` cho backend và frontend, đăng ký thì nhận "Máy chủ đang bận", còn nút Google báo "chưa khả dụng".

| Lỗi | Nguyên nhân | Sửa |
|---|---|---|
| Đăng ký/đăng nhập trả 500 | `DATABASE_URL` trong `fullstack-todo-app-jwt-authentication/.env` trỏ host `db` (tên service Docker). Chạy ngoài Docker thì không resolve được, Prisma lỗi kết nối → 500. | Đổi host trong `.env` thành `localhost` (giữ cổng 5432, DB `todo_app` trên PG 18). Không đổi giá trị khác, không in ra. |
| Nút Google bị tắt | `frontend/.env` để trống `VITE_GOOGLE_CLIENT_ID` (`.env` gốc thì có). | Điền Client ID (giá trị public, giống `GOOGLE_CLIENT_ID` của backend) vào `frontend/.env`. Nút Google hiện lại; console không báo lỗi origin cho `http://localhost:5173`. |
| Thông báo "Máy chủ đang bận" không nói gì | Mọi lỗi 500 đều dùng chung câu này. | Backend: lỗi không kết nối được DB (Prisma P1000–P1003, P1017, `PrismaClientInitializationError`) → 503 `DATABASE_UNAVAILABLE`. Frontend: "Máy chủ chưa kết nối được cơ sở dữ liệu…"; 500 khác: "Máy chủ gặp lỗi khi xử lý yêu cầu…". |
| Rate limit có thể khóa khi test tay | 10 lần / 15 phút cho mọi môi trường. | Mặc định 10 ở production, 100 ở môi trường khác (`AUTH_RATE_LIMIT_MAX` vẫn ghi đè được). |

Đã kiểm tra lại: đăng ký bằng `qa-local-register@example.test` thành công và vào Dashboard (tài khoản này nằm trong DB `todo_app` local, có thể xóa). Google: OAuth client "EnglishLearn Web" (project `englishlearn-505010`) đã có sẵn origin `http://localhost:5173` (cùng `http://localhost:5174` và `https://sun-academy.vercel.app`), Claude không phải sửa. Lỗi `origin_mismatch` chủ dự án gặp nhiều khả năng do Google chưa kịp cập nhật; sau đó Chrome của chủ dự án đã vào Dashboard bằng tài khoản Google. Hai dev server cũ trong terminal VS Code đã được tắt và chạy lại (backend :4000, Vite :5173) để nhận `.env` mới.

### Lỗi `EADDRINUSE` cổng 4000 và rà lỗi backend

- Nguyên nhân: backend Claude chạy nền để test vẫn giữ cổng 4000 khi chủ dự án chạy `npm run dev`. Đã tắt cả backend và Vite chạy nền của Claude; cổng 4000 và 5173 trống.
- `src/server.ts`: khi cổng bận, in hướng dẫn rõ ràng (cách tìm process, cách đổi `PORT`) rồi thoát, thay vì stack trace. Khi khởi động, chạy `SELECT 1` và in `Database connection OK` hoặc lý do không kết nối được (gợi ý `localhost` vs `db`). Bắt SIGINT/SIGTERM để đóng server và Prisma gọn gàng.
- `npx prisma validate`: hợp lệ. `npx prisma migrate status` trên `todo_app` local: đủ 13 migration, không thiếu.
- `npm audit fix` (không breaking): vá `proxy-addr` (critical), `body-parser` (high), `semver`. Còn lại 5: `zod` (high, chỉ vá được bằng zod 4, breaking), `qs`/`express`, `gaxios`/`uuid` (moderate, chờ bản express/google-auth-library mới).
- Sau tất cả: build PASS, `tsc --noUnusedLocals` PASS, test 48 suite 514/514 PASS, `npm run dev` khởi động và kết nối DB OK.

## 5. Phát hiện mới

- **docker-compose.yml có thay đổi local chưa commit của chủ dự án** (không phải của phiên này, Claude không sửa). Ngoài việc bind `127.0.0.1:5433` (tốt), bản sửa còn:
  - đổi `POSTGRES_PASSWORD` và `JWT_SECRET` từ bắt buộc (`:?`) sang giá trị mặc định yếu;
  - đổi backend sang `NODE_ENV: development` (tắt `secure` cookie, guard cross-origin, `trust proxy`);
  - đổi tên volume `todo_postgres_data` → `postgres_data`: trên VPS đang chạy, Docker sẽ tạo volume rỗng mới, app thấy DB trống;
  - bỏ service `adminer`.
  Nếu bản này chỉ dùng cho máy local thì nên tách ra `docker-compose.override.yml` (hoặc file `.local`) thay vì sửa file dùng cho VPS.
- P-06 (mật khẩu `mcp_readonly` dễ đoán): chủ dự án quyết định giữ, chấp nhận rủi ro vì chỉ dùng local, role chỉ có `SELECT`.

## 6. Việc còn lại

- Commit và mở PR cho branch `feature/session-03-hardening` (chủ dự án tự làm).
- B3 (Google tự liên kết tài khoản trùng email — cần quyết định UX), B4 phần còn lại (`tokenVersion`), B6 (chuẩn hóa format lỗi cho level/boss/shop), B7 (`@types/express@^4`, cần đồng ý), nâng `zod` lên 4 để vá lỗ hổng high (breaking, cần test kỹ), B8 phần tách validators, B9 phần `any`, F3, F4, F6, F7, script `test:local` (T2).
- Rate limit ở tầng proxy (Vercel/nginx) nếu có traffic thật.
