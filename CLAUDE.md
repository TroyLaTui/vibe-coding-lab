# CLAUDE.md

Đầu mỗi phiên, đọc theo thứ tự:

1. [AGENTS.md](AGENTS.md): cấu trúc repo, lệnh build và test, quy ước code, commit, secrets.
2. [docs/reviews/PROJECT_PROGRESS.md](docs/reviews/PROJECT_PROGRESS.md): branch hiện tại, các phiên đã làm, trạng thái từng mã vấn đề, việc tiếp theo, các quyết định đang chờ.
3. Khi cần chi tiết, đọc báo cáo gốc trong `docs/reviews/` và `memory-bank/`.

Quy tắc riêng cho Claude Code:

- Không ghi credential, secret hay connection string có mật khẩu vào bất kỳ file nào, kể cả tài liệu. `.vscode/mcp.json` chỉ để ở local; file mẫu là `.vscode/mcp.example.json`.
- Không checkout commit cũ còn track các file đã chuyển sang ignore (`.vscode/mcp.json`, Chrome profile trong `test-results/` và `docs/qa/`), vì Git sẽ ghi đè và xóa bản local. Để cập nhật `master` từ một branch khác, dùng `git fetch origin master:master`.
- Backend integration test chỉ chạy trên DB tên `todo_app_coin_test_<số>` (localhost:5432) và cần `JWT_SECRET` được export sẵn.
- Khi kết thúc phiên, cập nhật `docs/reviews/PROJECT_PROGRESS.md`.
