# PHIÊN 02 — REPOSITORY SECURITY & SENSITIVE DATA CLEANUP

- Ngày: 2026-12-26
- Repository: `TroyLaTui/vibe-coding-lab`. Đây là repo **public**: API GitHub trả HTTP 200 khi gọi không xác thực.
- Branch làm việc: `chore/repo-security`, tạo từ `chore/project-cleanup` (`c9a6fb0`).
- Phạm vi: chỉ S1 và S2, cùng việc rà soát secret và phòng ngừa tái diễn. Chưa xử lý B1–B5, F1, F2.
- Nguyên tắc đã tuân thủ:
  - Không đọc, giải mã hay trích xuất nội dung Chrome profile.
  - Không in credential; mọi so sánh giá trị đều chỉ in kết quả true/false sau khi băm SHA-256.
  - Không đăng nhập thử, không gọi dịch vụ ngoài để xác minh credential.
  - Không rewrite history, không commit, push hay force push.

---

## 1. Trạng thái dự án trước khi thực hiện

| Mục | Trạng thái |
|---|---|
| Branch hiện tại | `chore/project-cleanup`, sạch, không có thay đổi staged hay unstaged |
| HEAD | `c9a6fb0` (cleanup phiên 01) ← `e4bc949` (Shop refresh) ← `ddb7708` |
| Đã commit | Toàn bộ cleanup phiên 01 (`c9a6fb0`) |
| Đã push | `origin/chore/project-cleanup` = `c9a6fb0` |
| Đã merge vào `master`? | **Chưa.** Fetch ngày 2026-12-26 cho thấy `origin/master` vẫn ở `ddb7708`, và `git merge-base --is-ancestor c9a6fb0 origin/master` trả về false. |
| Untracked | `sun-academy-pr5/` (bản clone riêng, giữ nguyên) |
| Remote branch | 11 branch trên origin, gồm `master`, `chore/project-cleanup`, `feature/*`, `feat/shop-backend`, `fix/reuse-existing-postgres`, `docs/qa-walkthrough-20261129`… |

Vì cleanup phiên 01 **chưa vào `master`**, các file đã xóa ở phiên đó (ví dụ hai file `logfile`) vẫn hiển thị công khai trên `master`.

---

## 2. Kết quả xử lý S1 — Chrome Profile

**Trạng thái: PENDING USER ACTION**

| Thư mục | File tracked trước | Dung lượng tracked | Commit thêm vào | Có trên remote |
|---|---|---|---|---|
| `test-results/level5-implementation/20261017/matching/profile/` | 158 | 5.651.320 B | `6a05cbe` (2026-10-17) | Có. Nằm trong `origin/master` và 9 branch khác. |
| `docs/qa/level4-technical-readiness-artifacts/chrome-profile/` | 225 | 11.377.230 B | `839413a` (2026-10-13) | Có, như trên |

**Kiểm tra phạm vi:**
- Quét toàn bộ lịch sử (132 commit, mọi ref) theo tên file đặc trưng (`Local State`, `Login Data`). Kết quả: **chỉ có đúng 2 profile này** từng được commit.
- Metadata (chỉ kích thước, không đọc nội dung):
  - `Login Data` = 40.960 B, `Network/Cookies` = 20.480 B ở cả hai profile.
  - Đây là kích thước thường gặp của SQLite rỗng có schema, nên **có khả năng** không chứa dữ liệu đăng nhập. Tuy vậy, tôi **chưa kiểm chứng** vì không được đọc nội dung, nên vẫn phải coi là đã lộ.

**Đã làm:**
- `git rm -r --cached` đúng 2 đường dẫn trên: 383 file chuyển sang trạng thái staged-deleted.
- Bản local **vẫn còn nguyên**: 403 file, gồm cả các file trước đây đã bị ignore như `*.log`.
- Thêm rule vào `.gitignore` để chặn profile sinh ra trong các lần chạy QA sau (xem mục 5).
- Evidence QA được giữ nguyên:
  - `test-results/`: còn 455 file tracked (trước là 613, chỉ bớt đúng 158 file profile).
  - `docs/qa/`: còn 651 file (trước là 876, chỉ bớt đúng 225 file).

**Script QA tạo browser profile và đề xuất:**

| Script | Nơi tạo profile | Vấn đề | Đề xuất (chưa sửa) |
|---|---|---|---|
| `frontend/scripts/test-cloze-interaction.cjs`, `test-true-false-interaction.cjs`, `test-matching-interaction.cjs:57`, `check-level3-matching.cjs:100` | `--user-data-dir=<output>/profile`. `<output>` có lúc là `test-results/...` (xem `scripts/qa/academy-ui/component-tests.cjs:7-8`). | **Đây là nguồn gốc S1.** Profile được ghi thẳng vào thư mục evidence. | Tạo profile bằng `fs.mkdtempSync(path.join(os.tmpdir(), 'sun-qa-profile-'))` và xóa sau khi chạy (`fs.rmSync(dir, { recursive: true, force: true })` trong `finally`). Chỉ ghi `result.html` và ảnh vào evidence. |
| `docs/qa/level4-technical-readiness-artifacts/audit-browser.cjs:32` | `launchPersistentContext(path.join(out, 'chrome-profile'))` với `out = __dirname` | Profile nằm trong `docs/qa` | Dùng `chromium.launch()` cộng `browser.newContext()` (không persistent), hoặc profile tạm trong `os.tmpdir()` |
| `scripts/qa/level3-browser-uat.cjs:121`, `level3-ux-browser.cjs:132` | `.local-backups/level3-*-chrome-profile` | Ổn vì `.local-backups/` đã bị ignore, nhưng profile vẫn tồn tại mãi trên đĩa | Chuyển sang thư mục tạm và tự xóa |

---

## 3. Kết quả xử lý S2 — MCP Configuration

**Trạng thái: PENDING USER ACTION**

| Mục | Kết quả |
|---|---|
| File | `.vscode/mcp.json`. Được track từ `eaf860d` (2026-08-04). Connection string có mật khẩu được thêm ở `059bd1c` (2026-08-05). |
| Loại credential | Mật khẩu PostgreSQL của role **`mcp_readonly`** trên `localhost:5432/todo_app` (dài 14 ký tự) |
| Trên remote | Có. Nằm trong `origin/master` và mọi branch tạo sau ngày 2026-08-05. Có trong 98 commit. Giá trị **không đổi** qua các commit (so bằng hash). |
| Xuất hiện ở nơi khác? | Không có trong file tracked nào khác, kể cả trong lịch sử. Bản local khác chứa nó: `sun-academy-pr5/.vscode/mcp.json`. |
| Dùng chung với secret khác? | Không. Không trùng mật khẩu `postgres` trong `DATABASE_URL` của backend, cũng không trùng `ADMIN_PASSWORD` (so bằng hash). |

**Đã làm:**
- `git rm --cached .vscode/mcp.json`. Bản local giữ nguyên, VS Code vẫn dùng được như cũ.
- `.gitignore` đổi `.vscode/` thành `.vscode/*` cộng `!.vscode/mcp.example.json`.
- Tạo **`.vscode/mcp.example.json`**:
  - Có cùng 2 server (`filesystem`, `postgres`).
  - Mật khẩu được nhập qua `inputs` → `promptString` với `password: true`, rồi chèn vào connection string bằng `${input:mcp-readonly-password}`.
  - Đã kiểm tra: JSON hợp lệ, không có connection string nào chứa mật khẩu thật (regex = 0 kết quả).
- Cập nhật hướng dẫn thiết lập MCP trong `PROMPTS.md` (mục "MẸO: CẤU HÌNH MCP"): file thật không được commit, cách tạo từ file mẫu, cách nhập mật khẩu.

**Rủi ro bổ sung:** PostgreSQL local đang lắng nghe ở `0.0.0.0:5432` và `[::]:5432` (theo `netstat`), tức là trên mọi interface. Nếu `pg_hba.conf` cho phép kết nối từ mạng LAN, mật khẩu `mcp_readonly` bị lộ có thể dùng được từ máy khác trong cùng mạng. Tôi không đọc `pg_hba.conf`, vì đó là cấu hình hệ thống nằm ngoài repo.

---

## 4. Các vấn đề quản lý secret khác phát hiện được

Quét bằng regex phòng thủ. Máy không có gitleaks hay trufflehog, và tôi không cài thêm. Phạm vi:
- (a) File sẽ được commit (index).
- (b) Toàn bộ 132 commit trên mọi ref.

Giá trị luôn được che; các phép so sánh với secret thật chỉ thực hiện qua SHA-256.

| # | Đường dẫn | Loại | Git tracking | Ưu tiên | Hành động |
|---|---|---|---|---|---|
| X1 | `fullstack-todo-app-jwt-authentication/logfile` | Log PostgreSQL có STATEMENT chứa **2 bcrypt password hash** và **1 địa chỉ Gmail** (không phải email chủ repo) | Đã xóa trong `c9a6fb0`, nhưng **vẫn có trên `origin/master` public** và nằm trong lịch sử (10 commit) | **P1** | Merge cleanup; đổi mật khẩu các tài khoản app có hash đó nếu là tài khoản thật; đưa vào kế hoạch rewrite history |
| X2 | `logfile` (gốc) | Log PostgreSQL. Không có hash, email hay mật khẩu (kiểm tra bằng đếm, không in nội dung). | Như X1 | P3 | Như X1 |
| X3 | `src/config/env.ts`, `.env.example` (đường dẫn cũ ở gốc, commit `0052a27`) | `JWT_SECRET` fallback hard-code (14 ký tự, dạng chữ) | Chỉ có trong ref local `refs/agents/.../checkpoints` (checkpoint của công cụ). **Không có trên remote** (19 ref trên origin, không ref nào chứa commit này). | P3 | Không trùng `JWT_SECRET` local hiện tại. Nên kiểm tra rằng `JWT_SECRET` production trên Vercel **không phải** giá trị cũ này. Theo `scripts/deploy/neon-vercel.cjs:45` thì nó được sinh bằng `randomBytes`. |
| X4 | `.env.example` gốc, `README.md` (branch `fix/reuse-existing-postgres`, `e4b5c25`) | Connection string mẫu | Trên remote | Không phải secret | Mật khẩu là `***` hoặc `OLD_PASSWORD`, tức placeholder |
| X5 | `docker.env.example`, `backend/.env.example` | `POSTGRES_PASSWORD`, `JWT_SECRET`, `DATABASE_URL` | Tracked | Không phải secret | Đều là placeholder (`replace-with-…`, `change-me-…`, `postgres:postgres`) |
| X6 | `scripts/deploy/verify-local.cjs:14`, `productionBoundary.test.ts:2`, `test-results/level4-technical-readiness/20261013/audit.cjs:38-39` | `JWT_SECRET` và connection string dùng cho test | Tracked | Không phải secret | Là fixture: chứa từ test/local, sinh bằng `randomBytes`, hoặc trỏ tới DB không tồn tại ở `127.0.0.1:1` |
| X7 | `.env` gốc, `.env.local`, `frontend/.env`, `backend/.env`, `.devin/config.local.json`, `.vercel/project.json` | `GEMINI_API_KEY`, `VERCEL_OIDC_TOKEN`, `DATABASE_URL`, `JWT_SECRET`, `ADMIN_*`… | **Chỉ local, bị ignore, chưa từng được commit** (kiểm tra toàn bộ lịch sử) | OK | Giữ nguyên. `GEMINI_API_KEY` không được code dùng, nên xóa khỏi `.env` nếu không cần. |
| X8 | `.local-backups/level3-uat-credentials.json` và nhiều Chrome profile trong `.local-backups/` | Tài khoản UAT, profile | Chỉ local (`.local-backups/.gitignore` = `*`) | OK | Giữ local. Nên xóa định kỳ. |
| X9 | `sun-academy-pr5/.vscode/mcp.json` | Cùng mật khẩu `mcp_readonly` | Untracked với repo này; trong clone đó thì được track | P2 | Sau khi đổi mật khẩu, xóa clone hoặc cập nhật file này |

**Không phát hiện** private key, AWS/GitHub/Slack/Stripe token, Google API key hay Google OAuth client secret (`GOCSPX-…`) trong cả working tree lẫn lịch sử. `GOOGLE_CLIENT_ID` trong `DEPLOYMENT.md` là thông tin công khai, không phải secret.

---

## 5. Danh sách file đã thay đổi (chưa commit)

| File | Trạng thái | Nội dung thay đổi |
|---|---|---|
| `.gitignore` | Modified (unstaged) | Cho phép commit `.env.example`. Đổi `.vscode/` thành `.vscode/*` cộng `!.vscode/mcp.example.json`. Thêm rule cho `.mcp.json`, `.claude/settings.local.json`, `.devin/config.local.json`, private key (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `*-credentials.json`), browser profile (`**/chrome-profile/`, `**/cdp-profile/`, `**/*-chrome-profile/`, `**/*-browser-profile/`, `**/profile-[0-9]*/`, `test-results/**/profile/`, `docs/qa/**/profile/`), lưới an toàn theo tên file Chrome (`Local State`, `Cookies`, `Login Data*`, `Web Data*`), cache test (`playwright-report/`, `blob-report/`, `.jest-cache/`) và artifact DB local (`*.dump`, `*.sqlite*`). Bỏ 2 dòng trùng ở cuối (`.vercel`, `.env*`); dòng `.env*` từng ghi đè lên rule ngoại lệ cho `.env.example`. |
| `.vscode/mcp.example.json` | New (untracked) | File mẫu MCP không chứa credential |
| `PROMPTS.md` | Modified | Hướng dẫn thiết lập MCP an toàn |
| `docs/reviews/PROJECT_CLEANUP_REVIEW.md` | Modified | Cập nhật trạng thái S1 và S2, giữ nguyên nội dung review cũ |
| `docs/reviews/02_REPOSITORY_SECURITY.md` | New | Báo cáo này |

Không thay đổi source code, script, package hay lockfile.

## 6. Danh sách file đã loại khỏi Git tracking (staged, bản local còn nguyên)

| Đường dẫn | Số file |
|---|---|
| `test-results/level5-implementation/20261017/matching/profile/**` | 158 |
| `docs/qa/level4-technical-readiness-artifacts/chrome-profile/**` | 225 |
| `.vscode/mcp.json` | 1 |
| **Tổng** | **384** |

---

## 7. Các credential cần bạn thay đổi hoặc thu hồi

| # | Credential | Lý do | Bắt buộc? |
|---|---|---|---|
| C1 | Mật khẩu role PostgreSQL **`mcp_readonly`** (local, `todo_app`) | Đã công khai trên GitHub từ 2026-08-05 | **Bắt buộc** |
| C2 | Mật khẩu các tài khoản app có bcrypt hash trong `backend/logfile` (X1) | Hash công khai thì có thể bị brute-force offline | Bắt buộc nếu đó là tài khoản hoặc mật khẩu thật, hay mật khẩu bạn dùng lại ở nơi khác |
| C3 | Session và cookie trong 2 Chrome profile | Profile công khai. Metadata cho thấy có thể rỗng nhưng chưa kiểm chứng. | Khuyến nghị: đổi mật khẩu các tài khoản test đã dùng khi chạy QA ngày 13/10 và 17/10 |
| C4 | `JWT_SECRET` production (Vercel) | Chỉ cần nếu nó từng trùng giá trị fallback cũ (X3) | Kiểm tra. Theo script deploy thì không cần. |

## 8. Hướng dẫn thực hiện

### C1. Đổi mật khẩu `mcp_readonly` (PostgreSQL 18 trên Windows, local)

1. Mở PowerShell và kết nối bằng superuser. psql sẽ hỏi mật khẩu `postgres`; bạn tự nhập.
   ```powershell
   psql -U postgres -h localhost -d postgres
   ```
2. Trong psql, dùng `\password`. Lệnh này hỏi mật khẩu 2 lần, gửi lên server dạng đã băm, nên **không ghi mật khẩu vào lịch sử psql hay log server**. Không nên dùng `ALTER ROLE … PASSWORD '…'`, vì câu lệnh này có thể bị ghi vào log.
   ```
   \password mcp_readonly
   ```
   Hãy dùng mật khẩu ngẫu nhiên, mới hoàn toàn, khoảng 24 ký tự trở lên, sinh từ trình quản lý mật khẩu. Thoát bằng `\q`.
3. Cập nhật VS Code:
   - Cách khuyến nghị: thay `.vscode/mcp.json` bằng nội dung của `.vscode/mcp.example.json`.
     ```powershell
     Copy-Item .vscode\mcp.example.json .vscode\mcp.json -Force
     ```
     Khi khởi động server `postgres`, VS Code sẽ hỏi mật khẩu. Nếu mật khẩu có ký tự đặc biệt (`@ : / ? # %`), hãy nhập dạng URL-encode.
   - Nếu VS Code còn nhớ giá trị input cũ: mở Command Palette (`Ctrl+Shift+P`), gõ `MCP`, chọn lệnh liên quan tới input/credential của server để xóa hoặc nhập lại. Tên lệnh có thể khác nhau tùy phiên bản VS Code.
4. Khởi động lại server: `Ctrl+Shift+P → MCP: List Servers → postgres → Restart`. Xem Output panel → "MCP: postgres" để chắc chắn kết nối được.
5. Kiểm tra local (tùy chọn). psql sẽ hỏi mật khẩu mới:
   ```powershell
   psql -U mcp_readonly -h localhost -d todo_app -c "select current_user"
   ```
6. Cập nhật hoặc xóa bản sao trong `sun-academy-pr5/.vscode/mcp.json`.
7. Giới hạn truy cập mạng (khuyến nghị):
   - Trong `postgresql.conf`, đặt `listen_addresses = 'localhost'` nếu bạn không cần truy cập từ máy khác.
   - Trong `pg_hba.conf`, chỉ cho phép `127.0.0.1/32` và `::1/128` với `scram-sha-256`.
   - Sau đó khởi động lại service PostgreSQL (`services.msc` → `postgresql-x64-18` → Restart).

### C2. Tài khoản có hash trong logfile

- Xác định tài khoản: email trong log là một địa chỉ Gmail; bạn tự mở file trên máy để xem.
- Nếu là tài khoản thật, đăng nhập app và đổi mật khẩu, hoặc cập nhật `password_hash` qua seed hay admin script trong DB local.
- Nếu đó là mật khẩu bạn dùng lại ở dịch vụ khác, đổi ở cả dịch vụ đó.

### C3. Chrome profile

- Đổi mật khẩu các tài khoản UAT hoặc test đã dùng trong các phiên QA.
- Nếu từng đăng nhập tài khoản Google thật trong cửa sổ Chrome QA, vào `myaccount.google.com → Security → Your devices` và đăng xuất các thiết bị lạ.

### C4. JWT production

- Trên Vercel: Project → Settings → Environment Variables → `JWT_SECRET`.
- Nếu không chắc nó được sinh ngẫu nhiên, tạo giá trị mới:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
  rồi redeploy. Việc này làm mọi phiên đăng nhập hiện tại hết hạn.

---

## 9. Tình trạng dữ liệu trong lịch sử Git

| Dữ liệu | Chỉ local | Đang tracking (index) | Đã commit | Trên remote (đã xác minh) | Còn trong lịch sử |
|---|---|---|---|---|---|
| 2 Chrome profile | Bản local còn (403 file, đã ignore) | **Không** (đã `rm --cached`, staged) | Có (`839413a`, `6a05cbe`) | **Có**: `origin/master` và các branch khác | **Có** |
| `.vscode/mcp.json` (mật khẩu `mcp_readonly`) | Còn, đã ignore | **Không** (staged) | Có (98 commit) | **Có** | **Có** |
| `backend/logfile` (hash, email) | Không còn | Không (từ `c9a6fb0`) | Có | **Có**: `origin/master` vẫn chứa vì cleanup chưa merge | **Có** |
| `JWT_SECRET` fallback cũ (X3) | Ref checkpoint local | Không | Có (`0052a27`) | **Không** | Chỉ trong ref local |
| Các file `.env`, `.env.local`, `.devin`, `.vercel` | Có | Không | **Chưa bao giờ** | Không | Không |

**Lưu ý:**
- Repo public, nên phải coi mọi dữ liệu đã lên `origin` là **đã bị lộ**, dù sau này rewrite history: có thể đã có người clone, fork, hoặc dữ liệu đã bị cache hay index.
- Vì vậy, **thu hồi hoặc đổi credential (mục 7) là bước bắt buộc và quan trọng hơn rewrite history.**

## 10. Phương án xử lý Git history (chưa thực hiện, cần bạn quyết định)

Theo hướng dẫn chính thức của GitHub, "Removing sensitive data from a repository" (docs.github.com):

1. **Trước tiên, đổi credential (C1–C3).** Bước này giải quyết rủi ro thực tế.
2. Commit và push việc untrack (phiên này) và cleanup (phiên 01), rồi merge vào `master`. Từ đó dữ liệu không còn ở bản mới nhất, nhưng vẫn còn trong lịch sử.
3. Quyết định có rewrite history hay không:
   - **Phương án A, khuyến nghị nếu chấp nhận được:** không rewrite. Khi credential đã được đổi thì dữ liệu cũ không còn dùng được. Rủi ro còn lại là email và hash trong logfile (riêng tư) và kích thước repo.
   - **Phương án B, rewrite bằng `git filter-repo`:**
     1. Thông báo tạm dừng làm việc, và đóng hoặc merge các PR đang mở.
     2. Tạo bản sao dự phòng: `git clone --mirror https://github.com/TroyLaTui/vibe-coding-lab.git vibe-backup.git`.
     3. Trên một clone mới, chạy:
        ```
        git filter-repo --invert-paths \
          --path .vscode/mcp.json \
          --path logfile \
          --path fullstack-todo-app-jwt-authentication/logfile \
          --path test-results/level5-implementation/20261017/matching/profile \
          --path docs/qa/level4-technical-readiness-artifacts/chrome-profile
        ```
     4. Kiểm tra lại bằng `git log --all -- <path>` (phải không còn kết quả).
     5. Force push mọi branch và tag (`git push --force --mirror` hoặc từng branch).
     6. Liên hệ GitHub Support để xóa các commit cũ còn được cache, và nhờ dọn các ref `refs/pull/*`. Các PR #1–#6 cũ vẫn trỏ tới những commit này.
     7. Mọi bản clone cũ, kể cả `sun-academy-pr5/` và các máy khác, phải clone lại; không được merge hay push từ clone cũ.
     8. Fork của người khác (nếu có) không bị ảnh hưởng.
   - Ngoài ra, nên xóa các ref checkpoint local `refs/agents/*` có chứa `0052a27`. Việc này chỉ ảnh hưởng máy local và cũng cần bạn đồng ý.

Phiên này **không** thực hiện bất kỳ bước nào ở mục 10.

---

## 11. Kết quả kiểm tra sau thay đổi

| Kiểm tra | Kết quả |
|---|---|
| `git status` | 384 file staged-deleted (2 profile và `mcp.json`). Modified: `.gitignore`, `PROMPTS.md`, `docs/reviews/PROJECT_CLEANUP_REVIEW.md`. Untracked: `.vscode/` (chỉ gồm `mcp.example.json`; `mcp.json` đã bị ignore), `docs/reviews/02_REPOSITORY_SECURITY.md`, `sun-academy-pr5/`. |
| `git diff --stat` | 3 file, +61/−9: `.gitignore` (54 dòng thay đổi), `PROMPTS.md` (7), `PROJECT_CLEANUP_REVIEW.md` (9) |
| `git diff --cached --stat` | 384 files changed, 670 deletions. Chỉ có các file mục tiêu. |
| `git ls-files` trên 3 đường dẫn mục tiêu | Rỗng, không còn file nào trong index |
| `git check-ignore` | IGNORED: `.env`, `.env.local`, `frontend/.env`, `backend/.env`, `.vscode/mcp.json`, file trong 2 profile, `.local-backups/*-chrome-profile`, `profile-390`, `logfile`, `.devin/config.local.json`. **Không ignore** (đúng ý): `.vscode/mcp.example.json`, `frontend/.env.example`, `backend/.env.example`, `docker.env.example`. |
| Rule mới có ignore nhầm file tracked nào không | `git ls-files -ci --exclude-standard` cho kết quả rỗng (không tính các file mục tiêu) |
| Rule mới ignore thêm những gì | Chỉ thêm 2 profile và `.devin/config.local.json`. Ngoại lệ duy nhất được mở là `.vscode/mcp.example.json`. |
| Bản local còn nguyên | 403 file profile, `.vscode/mcp.json` còn |
| Evidence giữ nguyên | `test-results` còn 455 file tracked, `docs/qa` còn 651 |
| Quét secret trên phần sắp commit | Không có dòng thêm mới nào khớp pattern secret. File mẫu không có connection string chứa mật khẩu. |
| Build và test | **Không chạy lại**, vì không thay đổi source code hay script (chỉ đổi `.gitignore`, tài liệu và một file JSON mẫu của VS Code). Kết quả phiên 01 vẫn còn giá trị: frontend 73/73, backend 493/493. |

---

## 12. Các công việc còn tồn đọng

| # | Việc | Trạng thái |
|---|---|---|
| 1 | Đổi mật khẩu `mcp_readonly` (C1) | **PENDING USER ACTION** |
| 2 | Đổi mật khẩu tài khoản trong logfile và tài khoản QA (C2, C3) | **PENDING USER ACTION** |
| 3 | Commit và push phiên 02, merge cleanup phiên 01 vào `master` | **PENDING USER ACTION** (theo yêu cầu, tôi không tự commit) |
| 4 | Quyết định có rewrite history không (mục 10) | **PENDING USER ACTION** |
| 5 | Sửa các script QA để tạo profile trong `os.tmpdir()` và tự xóa (mục 2) | NOT STARTED (chỉ đề xuất) |
| 6 | Bật GitHub Secret Scanning và Push Protection. Repo public thì Secret Scanning được bật sẵn; vào Settings → Code security để xác nhận và bật Push Protection. | **PENDING USER ACTION** (không thay đổi cấu hình remote) |
| 7 | Thêm pre-commit secret check. Ví dụ `gitleaks protect --staged` qua hook, hoặc job CI `gitleaks/gitleaks-action` chạy trên PR. | NOT STARTED (chưa cài dependency, theo yêu cầu) |
| 8 | Kiểm tra `listen_addresses` và `pg_hba.conf` của PostgreSQL local | **PENDING USER ACTION** |
| 9 | Xóa `GEMINI_API_KEY` không dùng trong `.env` gốc | **PENDING USER ACTION** (không chỉnh `.env`, theo yêu cầu) |

**Tổng kết trạng thái:**
- **S1 — PENDING USER ACTION.** Đã gỡ khỏi tracking và có rule ngăn tái diễn, nhưng chưa commit hay push, dữ liệu vẫn còn trong lịch sử public, và session chưa được thu hồi.
- **S2 — PENDING USER ACTION.** Đã gỡ khỏi tracking và có file mẫu an toàn, nhưng mật khẩu chưa được đổi và vẫn còn trong lịch sử public.
