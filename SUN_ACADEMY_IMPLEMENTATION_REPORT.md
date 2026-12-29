# Báo cáo triển khai Sun Academy (29/12/2026)

Toàn bộ thay đổi nằm trong working tree của branch `feature/session-03-hardening`. **Chưa commit, push hay deploy.** Migration mới đã chạy trên `todo_app` ở máy này, sau khi bạn đồng ý.

## 0. Trạng thái hiện tại

- Migration `20261230000000_exam_room_assignments` đã áp dụng vào `todo_app` local; số dòng các bảng trước và sau khớp nhau. Bản sao lưu: `.local-backups/todo_app-before-exam-room-20261229.dump` (không vào Git).
- Chỉ cần tải lại <http://localhost:5173> để thấy giao diện mới.
- **Deploy đang tạm dừng theo yêu cầu.** `Dockerfile` của backend đã thêm OpenSSL, vì thiếu nó Prisma làm container khởi động lại liên tục. Trước khi deploy còn phải: đưa code lên `master`, kiểm tra secret trên GitHub và `.env` trên server, chuẩn bị dữ liệu bài học. Không dùng nguyên `docker-compose.yml` đang sửa dở: file này đổi tên volume nên server sẽ mở một DB trống.

## 1. Chức năng dùng được

- **Giáo viên:** tạo 5 dạng câu hỏi bằng form thường, lưu nháp dở dang, xem trước như học sinh, xuất bản, sửa bằng bản mới, ngừng dùng. Tạo lớp có mã vào lớp; giao bài luyện tập hoặc bài thi có thời lượng; xem kết quả.
- **Học sinh, luyện tập:** mở toàn màn hình, không còn menu bên; đổi đáp án thoải mái, chỉ chấm khi bấm "Chốt đáp án", tự lưu nháp, tải lại trang vào đúng câu đang làm.
- **Học sinh, thi:** toàn màn hình, đồng hồ theo máy chủ, đánh dấu và nhảy câu, tổng kết trước khi nộp. Hết giờ thì máy chủ tự nộp, kể cả khi đã đóng tab. Boss dùng chung phòng thi này.
- **Điều hướng khi làm bài:** một nút chính đổi theo tình huống (chốt, sang câu chưa làm kế tiếp, hoàn thành). Phím tắt: chữ hoặc số để chọn, ←/→ để chuyển câu, Enter cho nút chính.
- **Khác:** ví độc lập với cửa hàng, xếp hạng theo XP, hồ sơ và tên hiển thị, trang chủ và lịch học mới.

Địa chỉ local: <http://localhost:5173> (giao diện), <http://localhost:4000> (API).

### Thử trong 5 phút

1. Cấp quyền giáo viên cho một tài khoản (mục 3), rồi **đăng xuất và đăng nhập lại** tài khoản đó.
2. **Lớp học** → tạo lớp → chép mã.
3. **Ngân hàng câu hỏi** → Tạo câu hỏi → điền form → xem trước → Xuất bản. Làm vài câu.
4. **Giao bài** → Tạo bài giao → Bài thi, 5 phút, chọn lớp và câu → Giao bài.
5. Ở trình duyệt khác, đăng nhập học sinh → **Bài được giao** → nhập mã lớp → mở bài → Bắt đầu.
6. Đánh dấu một câu, quay lại sửa, Nộp bài, xem lời giải. Giáo viên mở **Xem kết quả**.

## 2. Bảng đối chiếu

Spec gom ID theo nhóm, không mô tả từng ID, nên các ID cùng nhóm dùng chung bằng chứng. "Đã kiểm thử đạt" nghĩa là đã chạy trên Chrome với API và PostgreSQL thật ở DB test, hoặc bằng test tự động ghi kèm.

| ID | Nội dung | Trạng thái | Bằng chứng |
|---|---|---|---|
| 01 | Cửa hàng 503 | **Code: đã kiểm thử đạt. DB thật: còn chờ cấu hình** | Nguyên nhân: các bảng cấu hình cửa hàng trong `todo_app` trống, API trả `SHOP_NOT_CONFIGURED`. Giao diện nay tách riêng: đang tải, có quà, hết quà, chưa mở, lỗi có "Thử lại". API vẫn trả 503 |
| 08 | Số dư độc lập với cửa hàng | Đã kiểm thử đạt | Cửa hàng lỗi vẫn hiện 500 Coin; ví lỗi thì hiện "Thử lại", không hiện 0 |
| 02–06, 11 | Không chốt nhầm, trạng thái lưu, làm tiếp, làm lại | Đã kiểm thử đạt | Blur, đổi câu, khoảng trắng, Enter khi gõ tiếng Việt không chốt; chốt lỗi giữ đáp án; "Đang làm · 1/10" |
| 07, 09, 10, 22, 23 | Tên Coin chung, xếp hạng, tên an toàn, tài khoản test | Đã kiểm thử đạt | Trang chủ và bảng riêng cùng dữ liệu; tiêu Coin không tụt hạng; không lộ email; cờ tài khoản test |
| 12–14 | Nối câu | Đã kiểm thử đạt | Từng câu trên điện thoại, xem lại đủ cặp, gỡ tại chỗ, không nhảy bố cục |
| 15–17, 25 | Trang chủ và lịch | Đã kiểm thử đạt | Chào theo tên, chuỗi và kỷ lục tách riêng, ô lịch cao 44px, xem tuần cũ |
| 18–21, 28 | Chọn thì, Level, lịch sử, thông báo lỗi | Đã kiểm thử đạt | Lịch sử Level 2 hiện đúng, mở ra không kéo giãn thẻ bên cạnh; "Không tìm thấy bài học này" |
| 24, 26, 27 | Streak Freeze, Hồ sơ, giao diện chung | Đã kiểm thử đạt | Giá, số dư trước và sau; thiếu Coin thì khóa mua; avatar mở Hồ sơ |
| Thêm | Đa thiết bị | Đã kiểm thử đạt (giả lập) | 5 kích thước, 112/112 kiểm tra: không tràn ngang, vùng chạm tối thiểu 43px |
| Thêm | Toàn màn hình, rời màn hình | Đã kiểm thử đạt | Áp dụng cho Level, Boss và bài được giao. Tải lại trang hoặc mở link trực tiếp thì phải bấm "Vào bài", vì trình duyệt chỉ cho mở sau một cú bấm. Từ chối vẫn làm được. Khi thi, rời thì che bài, ghi nhận, không trừ điểm |
| Thêm | Đồng hồ, tự nộp | Đã kiểm thử đạt | Đóng trang: máy chủ tự chấm (đo được 8 giây sau hạn); tải lại không thêm giờ; 4 lần nộp đồng thời cho 1 kết quả, 1 lần thưởng |
| Thêm | Bảng câu hỏi, đánh dấu | Đã kiểm thử đạt | Đánh dấu độc lập với trạng thái trả lời |
| Thêm | Giáo viên, phân quyền | Đã kiểm thử đạt | Học sinh và giáo viên khác bị API từ chối; bản nháp ẩn; không lộ đáp án trước khi nộp |
| Thêm | Dữ liệu cũ | Đã kiểm thử đạt | Test nâng cấp trên DB có sẵn dữ liệu; sửa câu hỏi không đổi lượt cũ hay lượt đang làm; lượt Boss cũ không bị áp giờ |
| Thêm | iPhone, iPad, máy tính bảng thật; Safari, Firefox | **Chưa làm** | Chỉ có Chrome trên máy này. iPhone thường không cho web mở toàn màn hình; khi đó app chạy ở chế độ tập trung |

Ảnh chụp: [docs/qa/exam-room-20261229/](docs/qa/exam-room-20261229/).

## 3. Vận hành

**File chính**

- Backend: `src/services/attemptEngine.ts` (nháp, chốt, nộp, hết giờ), `assignmentService.ts`, `attemptExpiry.ts`, `questionContent.ts`, `src/config/examConfig.ts`.
- Frontend: `src/components/exam/`, `src/services/attemptSession.js`, `src/components/teacher/questionFormModel.js`, `src/pages/teacher/`, `src/learning.css`.
- Migration: `20261230000000_exam_room_assignments`, chỉ thêm bảng, cột và giá trị enum, không sửa dòng dữ liệu nào.

**Quay lui:** nếu chưa ai dùng bản mới, chạy lại code cũ là đủ, các bảng và cột thừa không ảnh hưởng. Nếu đã có học sinh bấm "Làm lại từ đầu", DB có lượt mang trạng thái `ABANDONED` mà code cũ không đọc được. Khi đó hãy khôi phục bản sao lưu, hoặc sửa tiếp trên bản mới.

**Cấp quyền giáo viên** (chạy ở thư mục gốc, cần đặt sẵn biến `DATABASE_URL` trong terminal, không ghi vào file):

```powershell
node scripts/admin/set-role.cjs <email> TEACHER
```

Người được cấp quyền phải đăng nhập lại.

**Đánh dấu tài khoản test** để loại khỏi xếp hạng: `node scripts/admin/set-test-account.cjs <email> on` (hoặc `off`).

**Mở cửa hàng:** quyết định tỉ lệ Coin và khoảng giá 4 mức, chạy `node scripts/admin/set-shop-policy.cjs <policy-json>`, rồi thêm quà ở trang quản trị. Tôi không tự đặt các con số này.

**Thời lượng Boss:** `BOSS_DURATION_MINUTES` (mặc định 15, từ 1 đến 180) trong môi trường backend. Đặt riêng cho một Boss bằng cột `boss_checkpoints.duration_minutes`. Thay đổi chỉ áp dụng cho lượt mới. Bài giáo viên giao có thời lượng riêng.

**Tự nộp khi hết giờ:** backend chạy thường trực thì tự quét 15 giây một lần. Vercel không có tiến trình thường trực: ở đó bài được chốt khi có người mở lại, hoặc khi một lịch bên ngoài gọi `npm run attempts:finalize`. **Lịch này chưa được cài.**

**Tên phần thưởng:** đặt `CURRENCY_NAME` (backend) và `VITE_CURRENCY_NAME` (frontend) giống nhau. Mặc định "Coin".

## 4. Kết quả kiểm thử

| Loại | Kết quả |
|---|---|
| Backend `npm run build`; Jest trên PostgreSQL thật (3 DB test) | 50 suite, 522 test đạt trong một lượt chạy toàn bộ |
| Frontend `npm test`, `npm run build`, check-syntax | 92/92, đạt, 130 file |
| Validators ở thư mục gốc | 35/35 |
| Trình duyệt (Chrome không giao diện, API và DB test thật) | Đạt cả 9 kịch bản: giáo viên 38, thi 29, luyện tập 19, Boss và hết giờ 17, cửa hàng, ví và xếp hạng 18, nội dung cũ và đổi quà 16, lịch sử 7, thiết bị 112, toàn màn hình và điều hướng 19 |

Dự án không có lint nên không chạy.

**Phần giả lập:** lỗi 500 của cửa hàng và ví, việc từ chối toàn màn hình và việc ẩn tab được giả lập trong trình duyệt; hạn nộp được rút ngắn bằng cách sửa DB test. Frontend `npm test` dùng API giả. Các phần còn lại là tích hợp thật.

**Hạn chế còn lại**

- Chưa làm thử bài nào với dữ liệu trong `todo_app`. Ba lượt audit dở dang không bị đụng tới; sau migration chúng vẫn mở được dạng không giới hạn giờ.
- Trình duyệt không cho biết chắc học sinh có gian lận hay không. Số lần rời màn hình chỉ để tham khảo.
- Script E2E nằm ở thư mục tạm, chưa đưa vào repo vì dự án chưa có Playwright trong dependency.
- Đã xóa 4 script tương tác cũ trong `frontend/scripts/` vì chúng kiểm tra component không còn tồn tại. Vài tài liệu QA cũ vẫn nhắc tên chúng.
- `npx prisma generate` có thể báo EPERM nếu backend đang chạy. File `*.inuse` trong `node_modules/.prisma/client` là bản cũ, xóa được sau khi dừng backend.

**Nên làm tiếp:** (1) commit, mở PR, rồi các bước deploy ở mục 0; (2) thử trên một iPhone hoặc iPad và một máy tính bảng Android; (3) cấu hình cửa hàng; (4) nếu dùng Vercel, đặt lịch gọi `attempts:finalize`; (5) đưa E2E vào CI.

Không ghi mật khẩu hoặc token.
