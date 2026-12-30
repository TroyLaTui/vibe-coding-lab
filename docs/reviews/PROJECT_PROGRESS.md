# PROJECT PROGRESS — vibe-coding-lab (Sun Academy)

> File này để mỗi phiên Claude Code mới tiếp tục công việc mà không cần giải thích lại.
> Cập nhật file khi kết thúc mỗi phiên. **Không ghi credential, secret hay connection string có mật khẩu vào đây.**
> Cập nhật lần cuối: 2026-12-29, sau phiên 05 (chưa commit, branch local `feature/session-03-hardening`).

## 1. Dự án và kiến trúc

- **Sun Academy:** web học tiếng Anh dạng game, gồm Tense → Level → Question (5 loại), Coin ledger, Boss, Streak, Dashboard, Leaderboard, Shop đổi quà, soạn câu hỏi cho giáo viên và duyệt cho admin, cùng tính năng Todo gốc.
- `frontend/`: React 18, Vite 5, Tailwind 3 (JS/JSX), react-router-dom 7.
- `fullstack-todo-app-jwt-authentication/`: Express 4, TypeScript strict, Prisma 5, PostgreSQL. Code đi theo các lớp routes → controllers → services → repositories.
- Auth: email/password (bcrypt) và Google Sign-In, JWT 8 giờ trong cookie httpOnly, 3 role STUDENT, TEACHER, ADMIN.
- Deploy:
  - Vercel: `vercel.json`, `api/index.js`, `scripts/deploy/build.cjs`.
  - Docker VPS: `docker-compose.yml`. Workflow `.github/workflows/ci-cd.yml` chạy CI trên PR; job deploy chỉ chạy khi gọi `workflow_dispatch`.
- Lệnh build và test, quy ước code: xem [AGENTS.md](../../AGENTS.md).
- Môi trường local trên máy chủ dự án (Windows):
  - PostgreSQL **18** ở cổng **5432**: đây là nơi có database `todo_app` thật (chủ dự án xác nhận bằng `psql -l` ngày 2026-12-26), cùng nhiều DB test và restore cũ. MCP trỏ vào đây.
  - PostgreSQL **17** ở cổng **5433**: **không có** `todo_app`. Tuy vậy, `DATABASE_URL` trong backend `.env` lại trỏ vào `localhost:5433/todo_app` (xem P-03).
  - Cả hai đều là Windows service `postgresql-x64-17/18`, có pgAdmin 4 kèm theo.

## 2. Branch và commit

| Mục | Giá trị |
|---|---|
| Branch hiện tại | `feature/session-03-hardening` (tạo từ `master` @ `1d4ddd0`, **chưa có commit**; mọi thay đổi phiên 03 và 04 nằm trong working tree) |
| HEAD | `1d4ddd0` — Merge pull request #8 from TroyLaTui/chore/repo-security |
| Các commit của PR #8 | `e4bc949` (Shop refresh), `c9a6fb0` (cleanup phiên 01), `0bff413` (bảo mật phiên 02) |
| Branch local còn giữ | `chore/project-cleanup`, `chore/repo-security` (đã merge, chưa xóa), `feature/shop-catalog-refresh`, `refactor/frontend-structure`, các branch `agents/*` |
| PR đang mở khác | #7 `fix/reuse-existing-postgres` (không thuộc các phiên này) |
| Untracked | `sun-academy-pr5/` (bản clone riêng, 664 MB, chờ chủ dự án quyết định) |

## 3. Các phiên đã hoàn thành

| Phiên | Nội dung | Báo cáo |
|---|---|---|
| 01 — Cleanup & Review | Xóa dead code và file trùng lặp, review toàn dự án. Đã merge qua PR #8. | [PROJECT_CLEANUP_REVIEW.md](PROJECT_CLEANUP_REVIEW.md) |
| 02 — Repository Security | Gỡ Chrome profile và `.vscode/mcp.json` khỏi Git, thêm file mẫu MCP, siết `.gitignore`, quét secret. Đã merge qua PR #8. | [02_REPOSITORY_SECURITY.md](02_REPOSITORY_SECURITY.md) |
| 02 — Hoàn tất | Đồng bộ `master`, khảo sát PostgreSQL local, hướng dẫn đổi mật khẩu `mcp_readonly`, lập file này | (file này) |
| 02 — MCP (2026-12-29) | Cài Docker Desktop + WSL 2, chuyển MCP sang `crystaldba/postgres-mcp` (restricted), tạo agent `db-readonly`, kiểm tra end-to-end bằng truy vấn chỉ đọc | (file này, P-04) |
| 03 — Hardening (2026-12-29) | B1, T1, B2, B5, F1, F2, F5, D1, D2, T3; một phần B4, B8, B9, T2. Backend 514/514, frontend 76/76. **Chưa commit.** | [03_HARDENING.md](03_HARDENING.md) |
| 04 — Phòng thi, giáo viên, audit (2026-12-29) | Phòng thi, luyện tập, ngân hàng câu hỏi, lớp và bài giao, ví, xếp hạng, các mục audit 01–28. Mọi bài làm mở toàn màn hình, điều hướng và phím tắt khi làm bài. **Chưa commit, chưa deploy; migration `20261230000000_exam_room_assignments` đã chạy trên `todo_app` local (có bản sao lưu trong `.local-backups/`).** | [SUN_ACADEMY_IMPLEMENTATION_REPORT.md](../../SUN_ACADEMY_IMPLEMENTATION_REPORT.md) |
| 05 — Dùng thử và cửa hàng (2026-12-29) | Dùng thử vai học sinh, giáo viên, quản trị; lập kế hoạch 3 đợt. Mở cửa hàng trên `todo_app` local: 17 món, 2 Coin/1.000đ, bằng `scripts/admin/seed-shop-catalog.cjs` (sao lưu: `.local-backups/todo_app-before-shop-catalog-20261229.dump`). Chưa sửa các lỗi UI/UX tìm được. **Chưa commit.** | [05_UX_REVIEW_AND_PLAN.md](05_UX_REVIEW_AND_PLAN.md) |

**Sự cố ở phiên 02 (đã khắc phục):**
- Diễn biến: khi chạy `git switch master` từ `ddb7708` rồi fast-forward, Git ghi đè và sau đó xóa các file đang bị ignore là `.vscode/mcp.json` và 2 Chrome profile local, vì `ddb7708` vẫn còn track chúng.
- Khắc phục: đã khôi phục bằng `git restore --source=ddb7708 --worktree -- <paths>`. Các file đã có lại trên đĩa, vẫn bị ignore và không vào index.
- **Bài học:** đừng checkout commit cũ còn track các file đã chuyển sang ignore. Hãy fast-forward trực tiếp bằng `git fetch origin master:master` khi đang đứng ở branch khác, hoặc backup file local trước.

### Phiên 06 (2026-12-30) — Khóa màn làm bài cho học sinh

Branch `feat/student-play-lockdown` (tạo từ `origin/master`), **đã commit và push, chưa mở PR, chưa deploy**. Chỉ áp dụng cho Level 1–5 và Boss; bài giáo viên giao giữ nguyên.

- `/tenses/:id/levels`: breadcrumb, popup lịch sử, card đều nhau, Boss đưa lên trên, thanh dính khi Boss đang làm dở.
- Màn làm bài: bắt buộc fullscreen, chặn Back, 3 lần rời màn hình (tính cả tải lại trang) thì tự nộp (`endReason = VIOLATION`, env `VIOLATION_LIMIT`), đồng hồ đếm ngược theo giờ server (Level 20 phút, Boss giữ 15 phút), thanh thời gian.
- **Migration mới** `20261231000000_level_timer_violations` (thêm `level_attempts.deadline_at`, `end_reason`, `attempt_focus_events.level_attempt_id`). Đã chạy trên `todo_app` local ngày 2026-12-30 (sao lưu: `.local-backups/todo_app-before-level-timer-20261230.dump`); VPS chưa chạy (script deploy tự migrate).
- Kết quả: backend 527/527, frontend 96/96, validators 35/35, e2e Chrome 5/5 (`cd frontend; npm run test:e2e`, cần `DATABASE_URL` test, `PLAYWRIGHT_MODULE`, backend :4000, Vite :5173 với `VITE_API_URL=""`).
- Chưa làm: ảnh thật cho 13 món trong cửa hàng (đang chờ chủ dự án đồng ý tải từ Wikimedia Commons).
- DB test tạo thêm trên PG 18: `todo_app_coin_test_1231`–`1234` (xóa được, xem P-05).

## 4. Trạng thái toàn bộ mã vấn đề

Mức ưu tiên lấy theo báo cáo 01. Trạng thái dùng các giá trị: DONE, PARTIALLY DONE, PENDING USER ACTION, BLOCKED, NOT STARTED.

### Báo cáo 01 (PROJECT_CLEANUP_REVIEW.md, mục 6)

| ID | Tóm tắt | Ưu tiên | Trạng thái |
|---|---|---|---|
| S1 | Chrome profile bị commit | P0 | **PENDING USER ACTION**. Đã gỡ khỏi `master`, nhưng vẫn còn trong lịch sử public và session QA chưa được thu hồi. |
| S2 | `.vscode/mcp.json` có mật khẩu `mcp_readonly` | P1 | **PARTIALLY DONE**. File đã gỡ khỏi `master` và có file mẫu. Mật khẩu cũ đã vô hiệu: role cũ không còn tồn tại, và chủ dự án đã tạo lại `mcp_readonly` trên PG 18 (5432) với **mật khẩu mới** ngày 2026-12-26. Còn lại: mật khẩu cũ vẫn nằm trong lịch sử public (02-HIST), cần kiểm tra các máy khác từng cài dự án, và chưa xác nhận MCP chạy được trong VS Code. |
| B1 | Đăng nhập sai, email trùng, todo không tồn tại đều trả 500 | P0 | **DONE** (phiên 03) |
| B2 | Không có rate limit cho auth | P0 | **DONE** (phiên 03, `express-rate-limit`) |
| B3 | Google tự liên kết với tài khoản password trùng email | P1 | NOT STARTED |
| B4 | Role trong JWT bị cũ; `/api/admin/test` dùng `requireRole` | P1 | PARTIALLY DONE (phiên 03: `/api/admin/test` dùng requireCurrentRole; chưa có tokenVersion) |
| B5 | `prisma/seed.ts:235-237` lỗi TS2339 | P1 | **DONE** (phiên 03) |
| B6 | Format lỗi API không thống nhất | P2 | NOT STARTED |
| B7 | `@types/express` 5 đi với express 4 | P2 | NOT STARTED |
| B8 | Cookie options bị lặp; validators đặt sai file | P2 | PARTIALLY DONE (phiên 03: `sessionCookieOptions()`; chưa tách validators) |
| B9 | Chưa pin thuật toán JWT; bcrypt cost 10; dùng `any` | P3 | PARTIALLY DONE (phiên 03: pin HS256, bcrypt 12; còn `any`) |
| F1 | Nginx/Vite proxy nuốt route SPA `/todos` | P1 | **DONE** (phiên 03) |
| F2 | Không có xử lý 401 tập trung | P1 | **DONE** (phiên 03) |
| F3 | TopBar gọi leaderboard chỉ để lấy coin | P2 | NOT STARTED |
| F4 | Logic fetch, loading, error bị lặp | P2 | NOT STARTED |
| F5 | Comment Vite sai; `VITE_API_URL` chỉ dùng cho dev | P2 | **DONE** (phiên 03) |
| F6 | Không code-split; ảnh nặng; nginx chưa có gzip và cache | P3 | NOT STARTED |
| F7 | `tsconfig` và `@types` không dùng; `esbuild` chưa khai báo | P3 | NOT STARTED |
| D1 | memory-bank lỗi thời | P1 | **DONE** (phiên 03) |
| D2 | AGENTS.md và DEPLOYMENT.md lệch số liệu | P3 | **DONE** cho AGENTS.md; DEPLOYMENT.md giữ nguyên vì là biên bản lịch sử |
| DB1 | Thiếu index `Todo.userId`, `CoinTransaction.userId` | P2 | NOT STARTED |
| DB2 | Leaderboard tải toàn bộ dữ liệu; lộ phần local của email | P2 | NOT STARTED |
| DB3 | `onDelete` không nhất quán | P2 | NOT STARTED |
| T1 | Thiếu test HTTP cho các nhánh lỗi auth và IDOR | P2 | **DONE** (phiên 03) |
| T2 | Thiếu tài liệu và script chạy test local | P2 | PARTIALLY DONE (đã có hướng dẫn trong AGENTS.md; chưa có script `test:local`) |
| T3 | Root jest không có `roots` | P2 | **DONE** (phiên 03) |
| C1 | Deploy dùng SSH bằng mật khẩu; tài liệu CI/CD sai | P2 | NOT STARTED |
| C2 | `.env.example` thiếu `ADMIN_EMAIL` và `ADMIN_PASSWORD` | P2 | NOT STARTED |
| R1 | Repo nặng (`test-results`, `docs/qa`) | P2 | NOT STARTED |

Nhóm B của báo cáo 01 (mục 5, các mục 1–18) đều đang chờ chủ dự án quyết định. Riêng mục 3 (Chrome profile) đã được xử lý theo S1.

### Báo cáo 02 (02_REPOSITORY_SECURITY.md)

| ID | Tóm tắt | Trạng thái |
|---|---|---|
| X1 | `backend/logfile` (trong lịch sử) có 2 bcrypt hash và 1 địa chỉ Gmail | **PENDING USER ACTION**: đổi mật khẩu tài khoản liên quan, quyết định rewrite history |
| X2 | `logfile` gốc (trong lịch sử), không có dữ liệu nhạy cảm | DONE (đã gỡ khỏi `master`) |
| X3 | `JWT_SECRET` fallback cũ, chỉ nằm trong ref checkpoint local | PENDING USER ACTION: xác nhận `JWT_SECRET` production không trùng giá trị này |
| X4–X6 | Placeholder và fixture | DONE (không phải secret) |
| X7–X8 | File `.env` và `.local-backups` chỉ ở local | DONE (đã ignore, chưa từng commit) |
| X9 | `sun-academy-pr5/.vscode/mcp.json` có cùng mật khẩu | PENDING USER ACTION |
| 02-C1 | Đổi mật khẩu `mcp_readonly` | **DONE trên máy này**. Role cũ không tồn tại; đã tạo lại với mật khẩu mới, chỉ đọc (`default_transaction_read_only=on`, `SELECT` trên `public`, có default privileges). Chủ dự án đã kiểm tra bằng `select current_user, count(*) from users` và thành công. Còn lại (PENDING USER ACTION): kiểm tra các máy khác. |
| 02-C2 | Đổi mật khẩu các tài khoản có hash trong logfile | PENDING USER ACTION |
| 02-C3 | Thu hồi session QA, đổi mật khẩu tài khoản UAT | PENDING USER ACTION |
| 02-C4 | Kiểm tra `JWT_SECRET` production | PENDING USER ACTION |
| 02-QA | Script QA nên tạo profile trong `os.tmpdir()` và tự xóa | NOT STARTED |
| 02-GH | Bật Secret Scanning và Push Protection | PENDING USER ACTION |
| 02-PC | Thêm pre-commit hoặc CI chạy gitleaks | NOT STARTED |
| 02-HIST | Quyết định rewrite history (`git filter-repo`) | PENDING USER ACTION |

### Phát hiện mới (phiên 02, phần hoàn tất)

| ID | Tóm tắt | Ưu tiên | Trạng thái |
|---|---|---|---|
| P-01 | Cả PG 17 và PG 18 local đều đặt `listen_addresses='*'`. `pg_hba.conf` chỉ cho phép `127.0.0.1/32` và `::1/128` (scram-sha-256). Windows Firewall bật và không có rule inbound cho PostgreSQL. | P3 | PENDING USER ACTION (đề xuất đổi sang `localhost`) |
| P-02 | `docker-compose.yml:12` publish `"5433:5432"` ra mọi interface. Trên VPS, PostgreSQL container sẽ mở ra Internet, và Docker vượt qua UFW. Adminer thì đã bind `127.0.0.1` đúng cách. | P1 | **DONE trong bản sửa local của chủ dự án** (chưa commit). Bản sửa đó có rủi ro khác, xem 03_HARDENING.md mục 4 |
| P-04 | MCP Postgres không hoạt động vì role không tồn tại | P2 | **DONE** (2026-12-29). Role `mcp_readonly` tạo lại trên PG 18 (5432, `todo_app`). Đã thay `@modelcontextprotocol/server-postgres` (archived, từng có lỗi vượt read-only) bằng image Docker `crystaldba/postgres-mcp` chạy `--access-mode=restricted`. Đã kiểm tra end-to-end qua MCP: `execute_sql` trả `mcp_readonly`, 10 users; lệnh `create temp table` bị chặn; VS Code báo server Running, 9 tool. Bỏ server `filesystem`. Nguyên nhân Copilot không thấy tool: chat chế độ Copilot CLI không nạp server dùng `inputs`; chế độ Local thì có. |
| P-03 | Backend `.env` trỏ tới `localhost:5433/todo_app` (PG 17), nhưng `todo_app` chỉ có trên PG 18 (5432). Backend dev nhiều khả năng không kết nối được, hoặc đang dùng nhầm server. `.env.example` cũng ghi 5433, khớp với cổng Docker. Docker local publish 5433 nên sẽ xung đột với PG 17. | P2 | **DONE** (2026-12-29): `.env` backend giờ trỏ `localhost:5432/todo_app` (PG 18). Trước đó host là `db` (Docker) nên dev local trả 500. `.env.example` vẫn ghi 5433 cho Docker |
| P-06 | `.vscode/mcp.json` local giờ chứa mật khẩu `mcp_readonly` dạng rõ (bỏ `inputs` vì Copilot CLI không hỗ trợ). File đã ignore, không track. Kiểm tra 2026-12-29: mật khẩu hiện tại là một từ thông dụng, dễ đoán, và đã bị dán vào chat. | P2 | ACCEPTED RISK: chủ dự án quyết định giữ mật khẩu hiện tại (2026-12-29), chỉ dùng local |
| P-07 | Đã cài Docker Desktop 4.103 + WSL 2 (2026-12-26). Docker CLI chưa có trong PATH của các shell mở trước khi cài; `mcp.json` local dùng đường dẫn đầy đủ tới `docker.exe`. | — | Ghi nhận |
| P-05 | PG 18 còn khoảng 15 database test và restore cũ (`todo_app_coin_test_*`, `todo_app_coin_restore_*`, `deploy_verify_*`), trong đó có `todo_app_coin_test_1001` do phiên 01 tạo | P3 | Chờ quyết định xóa (`DROP DATABASE`, chủ dự án tự làm) |

## 5. Kết quả build và test gần nhất

| Hạng mục | Kết quả | Thời điểm |
|---|---|---|
| Frontend check-syntax, `npm test`, `npm run build` | PASS (76/76) | Phiên 03, 2026-12-29 |
| Backend `npm run build`, `npm test` | PASS (48 suite, 514/514) trên DB tạm `todo_app_coin_test_1001` (PG 18, 5432) | Phiên 03, 2026-12-29 |
| Frontend 92/92; backend 522 test; 9 kịch bản E2E Chrome trên DB test | PASS (chi tiết và giới hạn trong báo cáo phiên 04) | Phiên 04, 2026-12-29 |
| Root `npm test` (validators) | PASS (35/35) | Phiên 03 |
| GitHub CI PR #8 (frontend-checks, backend-checks) | PASS (theo xác nhận của chủ dự án) | 2026-12-26 |

**Cách chạy backend test local:**
- Database phải tên `todo_app_coin_test_<số>` trên `localhost:5432`, đã chạy `prisma migrate deploy`.
- Phải export sẵn `JWT_SECRET`, ví dụ một giá trị ngẫu nhiên; nếu thiếu, 5 suite sẽ fail.

## 6. Việc chủ dự án cần tự làm (theo thứ tự)

1. ~~Đổi mật khẩu `mcp_readonly`~~ và ~~P-04~~ (xong 2026-12-29). Còn lại: kiểm tra các máy khác từng cài dự án; **đặt lại mật khẩu dài ngẫu nhiên (P-06, mật khẩu hiện tại dễ đoán)**; muốn MCP chạy thì Docker Desktop phải đang bật.
2. Cập nhật hoặc xóa `sun-academy-pr5/.vscode/mcp.json`.
3. Đổi mật khẩu các tài khoản app có hash trong logfile cũ, cùng các tài khoản UAT đã dùng khi chạy QA.
4. Bật Secret Scanning và Push Protection trên GitHub.
5. Quyết định có rewrite history hay không. Kế hoạch ở báo cáo 02, mục 10.
6. Quyết định về `sun-academy-pr5/`, `test-results/`, dung lượng `docs/qa`, và các mục nhóm B trong báo cáo 01.

## 7. Công việc dự kiến cho phiên tiếp theo

0. Từ phiên 04: commit và mở PR; deploy tạm dừng theo yêu cầu người dùng (điều kiện trước khi deploy ở mục 0 của báo cáo; không commit nguyên `docker-compose.yml` vì đổi tên volume); cửa hàng local đã cấu hình ở phiên 05, bản deploy thì chưa; thử trên iPhone/iPad thật; nếu dùng Vercel thì đặt lịch `attempts:finalize`.
1. Chủ dự án review và commit branch `feature/session-03-hardening`, mở PR, chờ CI.
2. Tách thay đổi local của `docker-compose.yml` ra file override (xem 03_HARDENING.md mục 4) trước khi commit.
3. B3 (Google tự liên kết tài khoản), B4 còn lại (`tokenVersion`), B6 chuẩn hóa lỗi.
4. B7 (cần đồng ý đổi phiên bản), nâng `zod` 4 (vá lỗ hổng high), B8, B9, F3, F4, script `test:local`.

## 8. Quyết định đang chờ chủ dự án

- Ngân sách quà mỗi học sinh mỗi tháng (đang tính tối đa 150.000đ) và đồng ý làm đợt 1 của báo cáo 05?
- Có rewrite lịch sử Git để xóa profile, `mcp.json` và logfile không? (02-HIST)
- Xóa `sun-academy-pr5/`?
- Chuyển `test-results/` và `docs/qa` sang Git LFS hoặc lưu trữ ngoài?
- Giữ hay bỏ Todo, `/profile`, `/war-mode`, các endpoint legacy?
- Drop `User.streakFreezeCount`?
- Pin `@types/express@^4`?
- Giữ PG 17 hay PG 18 làm DB phát triển (P-03)?
- Có đồng ý thêm dependency `express-rate-limit` (B2) và gitleaks (02-PC) không?
- Có xóa các branch đã merge không (`chore/project-cleanup`, `chore/repo-security`)? Có xóa DB test `todo_app_coin_test_1001` không?
