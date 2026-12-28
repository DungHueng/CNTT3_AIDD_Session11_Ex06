# Nhật ký giao việc

## 1. Lời giao đã dùng

Cả bài dùng một lời giao dài gồm 10 mục. Bảng trích nguyên văn câu chính của từng giai đoạn trong lời giao đó, không chép toàn bộ. Cột cuối ghi việc kiểm do agent (Claude Code) thực hiện.

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 (đọc) | "Hãy bắt đầu bằng việc đọc tài liệu và kiểm tra trạng thái Git." | Đọc tiêu chí, đặc tả, mã nguồn, test. Báo `ex06` chưa phải Git repo. | Tạo repo tại `ex06/` giống cách `ex01` đang đặt, commit bản gốc `22489c5`. |
| 1 (RED) | "Viết test cho đầy đủ cả ba tiêu chí." / "CHỈ viết test." | `tests/cancel-rules.test.js`, 11 test, chạy trên máy chủ thật và CSDL tạm. | `npm test`: 8 đỏ. Đọc từng dòng lỗi, đều do code thiếu kiểm tra giờ. Commit riêng file test. |
| 1 (GREEN) | "Chỉ cho phép hủy lịch nếu thời điểm bắt đầu của lịch vẫn nằm trong tương lai so với thời gian hiện tại của máy chủ." | Sửa API hủy trong `server/index.js`. | `npm test`: 19 xanh. `git diff -- tests` trống. |
| 1 (REFACTOR) | "Loại bỏ code thừa hoặc trùng lặp nếu có." | Gộp hai nhánh hủy, đổi `hasStarted` thành `isUpcoming`. | `npm test`: vẫn 19 xanh. |
| 1 (web) | "Thực hiện kiểm thử trên giao diện web với hai lịch" | Đặt và hủy lịch hôm qua, ngày mai qua giao diện, lưu ảnh. | Tải lại trang để xem trạng thái đã lưu; mở từng ảnh xem lại. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | tests 8, pass 8, fail 0 | Không có | `22489c5` |
| Đỏ (nếu bài có) | `npm test` | tests 19, pass 11, fail 8 | `200 !== 409`; C3 nhận `[11, 12, 13, 14]`, mong `[13, 14]` | `eaf6b8d` |
| Xanh | `npm test` | tests 19, pass 19, fail 0 | Không có | `d20d578` |
| Sau refactor | `npm test` | tests 19, pass 19, fail 0 | Không có | `3ed5904` |

## 3. Thử làm hỏng

Làm trên một bản `git clone` tạm của `3ed5904`, không đụng repo chính. Mỗi lần làm hỏng một chỗ trong `server/index.js` rồi trả lại.

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| `isUpcoming` chỉ so ngày, bỏ giờ | Đỏ (4 fail) | Không cần thêm test |
| Coi giờ đặt là UTC (thêm `Z`) thay vì giờ máy chủ | Đỏ (4 fail) | Không cần thêm test |
| Bỏ `.filter(isUpcoming)` | Đỏ (8 fail) | Không cần thêm test |
| Bỏ nhánh trả 409 | Đỏ (6 fail) | Không cần thêm test |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Bản test đầu tiên có dữ liệu tự đụng nhau. Chuỗi lặp "C2" bắt đầu 8 ngày trước ở phòng 1 có một buổi rơi đúng khung giờ của lịch "hôm qua". Test vẫn chạy được ở giai đoạn đỏ chỉ vì code sai đã hủy mất lịch hôm qua; khi code đúng, bước đặt chuỗi sẽ bị báo trùng.
- Phát hiện bằng cách nào: Đọc lại ngày và phòng của từng test sau lần chạy đỏ đầu tiên, trước khi commit.
- Đã xử lý và kiểm lại ra sao: Dời chuỗi sang 10 ngày trước, rút chuỗi "đã qua hết" từ 3 xuống 2 buổi để không đụng dữ liệu mẫu. Chạy lại vẫn 8 đỏ với cùng các dòng lỗi, rồi mới commit. Từ đó không sửa file test nữa.

Việc phụ khác: `npm install` tự đổi `package-lock.json`, đã trả lại như cũ. Ảnh đỏ đầu tiên dính một lỗi của script chụp, đã chụp lại khi code vẫn chưa sửa.

## 5. Giải thích bằng lời của mình

Phần này do agent soạn nháp, người nộp cần đọc và viết lại bằng lời của mình.

- Test nào canh quy tắc, nó gửi gì và mong gì? Test "C2: từ chối hủy lịch ngày hôm qua" đặt một lịch hôm qua, gửi `PATCH /api/bookings/:id/cancel`, mong mã 409 và lịch vẫn `booked`. Test "C3: hủy các buổi còn lại từ buổi đã qua" gửi `scope: following` từ buổi đầu của chuỗi 4 tuần, mong chỉ hai buổi tương lai bị hủy. Hai test múi giờ chạy máy chủ ở UTC+14 và UTC-11 để chắc rằng mốc bắt đầu tính theo giờ máy chủ.
- Bộ test còn chưa canh điều gì? Chưa có test tự động cho giao diện (thông báo lỗi, hộp thoại). Chưa kiểm đúng tích tắc mà lịch bắt đầu, chỉ kiểm tới phút hiện tại. Chưa kiểm giờ sai định dạng như `9:00` gửi thẳng vào API; lịch như vậy hiện sẽ bị từ chối hủy.
