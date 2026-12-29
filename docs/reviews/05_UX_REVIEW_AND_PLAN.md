# 05 — Dùng thử vai học sinh và giáo viên, kế hoạch cải thiện (29/12/2026)

Cách thử: chạy app với bản sao của `todo_app`, dùng tài khoản thử cho học sinh, giáo viên và quản trị, ở cỡ máy tính (1366×850) và điện thoại (375×812, giả lập). Học sinh làm Level 1 đến 5, Boss, vào lớp, làm bài thi, xin quà. Giáo viên tạo lớp, câu hỏi, giao bài, xem kết quả. Vài bước lặp lại được chạy bằng API. Chưa thử trên điện thoại thật.

## 1. Kết luận

Giao diện gọn và các luồng chính chạy được. Vấn đề lớn nhất là **sau buổi đầu, học sinh gần như không còn gì để làm và không còn cách kiếm Coin ngoài nút điểm danh**. Mở cửa hàng mà không sửa điểm này thì các em sẽ vào bấm điểm danh rồi thoát.

## 2. Vấn đề tìm thấy

Mức: **Cao** = cản trở việc quay lại hoặc làm sai lệch bài học; **Vừa** = gây khó chịu, tốn công; **Thấp** = chỉnh sửa nhỏ.

### Học sinh

| ID | Mức | Vấn đề | Bằng chứng |
|---|---|---|---|
| H1 | Cao | Hết việc để làm sau một buổi: chỉ có 1/12 thì, 5 Level và 1 Boss. Xong thì trang chủ chỉ còn "Ôn lại hành trình" | Trang chủ, `/tenses` |
| H2 | Cao | Luyện lại không có Coin. Mỗi bài chỉ thưởng một lần; nguồn hằng ngày duy nhất là điểm danh 10 Coin, không cần học | `coinRewardService.ts`, `dashboardService.ts` |
| H3 | Cao | Đúng 9/10 được 3/3 sao và "Chiến thắng!" nhưng nhận **+0 Coin** | Đã gặp ở Level 1 và Boss |
| H4 | Cao | Bài Nối câu làm mất chỗ trống thứ hai: "When ___ your music lesson ___?" hiện thành "When ___ your music lesson ?" | `MatchingQuestion.jsx`: các đoạn sau chỗ trống đầu bị nối bằng dấu cách |
| H5 | Vừa | Trước khi làm, không chỗ nào nói bài thưởng bao nhiêu Coin và cần 10/10. Chỉ có một dòng nhỏ ở cuối lộ trình | Thẻ Level, màn "Sẵn sàng vào bài" |
| H6 | Vừa | Xong bài, nút chính là "Xem lại bài làm", không có nút vào thẳng bài kế tiếp | `ResultModal.jsx` |
| H7 | Vừa | Trang chủ không cho thấy món quà đang để dành và còn thiếu bao nhiêu Coin | Trang chủ |
| H8 | Vừa | Bài giáo viên giao không cộng XP, Coin hay chuỗi ngày | `assignmentService.ts`, đã gặp khi nộp bài thi |
| H9 | Vừa | Trên điện thoại mọi mục nằm sau nút ☰, chưa có thanh điều hướng dưới | 375 px |
| H10 | Vừa | Level 5 trên điện thoại: đoạn văn đẩy ba nút trả lời xuống dưới thanh "Chốt đáp án" | 375 px |
| H11 | Vừa | Đề Level 2 đến 4 dài và nhiều thuật ngữ ("dạng trợ động từ của do") | Level 2, 3, 4 |
| H12 | Vừa | 13/17 món quà chưa có ảnh, chỉ có emoji nhỏ giữa ô trống | Cửa hàng |
| H13 | Vừa | "Đã gửi yêu cầu đổi quà" hiện dưới toàn bộ danh sách quà, ngoài màn hình | `ShopPage.jsx` |
| H14 | Thấp | Ba ngôi sao ở màn kết quả lệch trái | `learning.css:249` ghi đè `index.css:128` |
| H15 | Thấp | Rê chuột lên đáp án trông gần giống đã chọn | Trắc nghiệm, máy tính |
| H16 | Thấp | Em chưa có XP không thấy mình trên bảng xếp hạng và không biết cần làm gì để vào | `/leaderboard` |
| H17 | Thấp | Đầu trang bài học trên điện thoại chật, các liên kết xuống hai dòng | 375 px |

### Giáo viên

| ID | Mức | Vấn đề | Bằng chứng |
|---|---|---|---|
| G1 | Cao | Không dùng được 200 câu có sẵn. Ngân hàng trống, phải tự soạn hết mới giao được bài | `questionAuthoringService.ts:20`, `assignmentService.ts:87` |
| G2 | Cao | Trang chủ là của học sinh: "Học tiếp", điểm danh, Streak Freeze. Không có việc cần xem của lớp | `/home` |
| G3 | Cao | Bài giao không có hạn nộp | Form giao bài |
| G4 | Vừa | Kết quả chỉ có điểm: không xem được bài làm của từng em, không biết câu nào cả lớp sai nhiều | Trang kết quả |
| G5 | Vừa | Danh sách lớp chỉ có tên, không thấy em nào đang học, em nào nghỉ nhiều ngày | `/teacher/classes` |
| G6 | Vừa | Muốn xem Level 2 trở đi phải tự vượt Level 1, vì giáo viên bị khóa bài như học sinh | `/tenses/…/levels` |
| G7 | Thấp | Menu còn "Coin 0" và nhóm "Học tập"; trạng thái trống ở Giao bài và Ngân hàng không có nút trong thẻ | Menu, trạng thái trống |

### Quản trị

| ID | Mức | Vấn đề |
|---|---|---|
| Q1 | Vừa | Yêu cầu đổi quà hiện phần đầu email (`qa.student`) thay vì tên hiển thị |
| Q2 | Vừa | Chưa có trần ngân sách theo tháng; chỉ hiện số tiền đã duyệt |

## 3. Cửa hàng

Đã mở trên `todo_app` ở máy này với 17 món. Chưa có gì trên bản deploy.

| Mức | Quà (Coin) |
|---|---|
| Tuần | Sticker bóng đá (20), bút gel (50), yo-yo, khối xoay 3×3, truyện tranh tự chọn, trà sữa (70) |
| Tháng | UNO (120), bút marker (180), vé xem phim (200), bóng đá size 4 (380) |
| Quý | Vợt cầu lông (600), tai nghe (700), LEGO Creator (740) |
| Năm | LEGO Speed Champions (1.120), vòng tay Xiaomi (1.360), Casio fx-580VN X (1.780), guitar (2.400) |

**Tiền bỏ ra.** 2 Coin đổi 1.000đ, nên 1 Coin là 500đ. Mỗi mức cho đổi 1 món mỗi kỳ.

| Một học sinh, điểm danh đủ mỗi ngày | Coin | Tối đa |
|---|---|---|
| Tháng bình thường (30 ngày × 10) | 300 | 150.000đ |
| Năm đầu: điểm danh 3.650, mốc thưởng 350, bài học và Boss 175 | 4.175 | khoảng 2.090.000đ |

- Chín học sinh hiện có: tối đa khoảng 1.350.000đ một tháng bình thường. Tháng đầu cao hơn vì có thưởng bài học và mốc chuỗi.
- 710 Coin đang có trong các tài khoản tương đương 355.000đ.
- Đổi tỷ giá lên 4 thì chi phí giảm một nửa, giá quà tính theo Coin tăng gấp đôi.
- Mọi yêu cầu đều chờ quản trị duyệt, app không tự mua gì.

**Giá VND là mức chi tối đa cho mỗi món, không phải giá đã chốt.** Có nguồn tham khảo: bóng đá, vợt, LEGO, vòng tay, Casio, vé phim. Ước lượng, cần xem lại trước khi mua: sticker, bút, yo-yo, khối xoay, truyện, trà sữa, UNO, marker, tai nghe, guitar.

Sửa quà: đăng nhập quản trị, vào Quản lý Cửa hàng. Nạp lại danh mục ở DB khác: đặt `DATABASE_URL` rồi chạy `node scripts/admin/seed-shop-catalog.cjs`. Chạy lại không ghi đè quà đã sửa.

## 4. Kế hoạch

### Đợt 1 — Có lý do quay lại mỗi ngày

1. **Nhiệm vụ hằng ngày (H1, H2):** làm một lượt luyện tập từ 7/10 trở lên, và làm lại các câu từng sai. Giữ tổng 10 Coin mỗi ngày: điểm danh 2, luyện tập 5, ôn câu sai 3. Chi phí không đổi, nhưng Coin đến từ việc học.
   Xong khi: học sinh đã vượt hết bài vẫn có việc mới mỗi ngày; gọi API nhiều lần không nhận thưởng hai lần.
2. **Thưởng công bằng (H3, H5):** từ 7/10 được một phần Coin, 10/10 được đủ phần còn lại; tổng mỗi bài không đổi. Ghi số Coin và điều kiện trên thẻ Level và màn bắt đầu.
3. **Món quà đang để dành (H7):** học sinh ghim một món, trang chủ hiện "Còn 45 Coin nữa".
4. **Sửa lỗi nhanh:** H4, H6, H13, H14, H15, Q1.

### Đợt 2 — Giáo viên dùng được ngay

1. Mở 200 câu có sẵn cho giáo viên chọn, chỉ đọc (G1).
2. Trang chủ riêng: bài chờ nộp, em chưa làm, em vắng nhiều ngày (G2, G5, G7).
3. Hạn nộp và nhãn "sắp hết hạn" cho học sinh (G3).
4. Xem bài làm từng em và câu sai nhiều nhất (G4). Mở khóa mọi Level cho giáo viên (G6).
5. Bài được giao tính vào nhiệm vụ hằng ngày và chuỗi (H8), vẫn trong trần 10 Coin.

### Đợt 3 — Điện thoại và nội dung

1. Thanh điều hướng dưới, bố cục Level 5, đầu trang bài học (H9, H10, H17).
2. Viết lại đề bài ngắn, dễ hiểu (H11). Ảnh cho 13 món quà (H12). Gợi ý vào bảng xếp hạng (H16).
3. Thêm thì mới, bắt đầu từ Present Continuous. Đây là việc quyết định học sinh ở lại bao lâu.
4. Trần ngân sách theo tháng (Q2).

### Giữ thói quen lành mạnh

Người dùng là trẻ 10 đến 15 tuổi, nên kế hoạch đặt trần Coin mỗi ngày (khoảng 15 phút học), không dùng túi mù hay vòng quay may rủi, không trừ Coin khi nghỉ, và người lớn duyệt mọi món quà.

### Đo kết quả

Ghi lại trước và sau đợt 1: tỷ lệ quay lại sau 1 ngày và 7 ngày, số ngày có làm bài mỗi tuần (không tính chỉ điểm danh), số Coin phát ra và số tiền đã duyệt mỗi tháng.
