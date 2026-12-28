# Bài 06: Hủy được cả cuộc họp đã diễn ra

Ngày làm: 28/12/2026. Giờ máy chủ: SE Asia Standard Time (UTC+7).

Ba tiêu chí trong `docs/criteria.md`:

- **C1:** Hủy lịch trong tương lai thì được.
- **C2:** Hủy lịch đã bắt đầu hoặc đã qua thì bị từ chối (409), lịch vẫn "Đã đặt".
- **C3:** "Hủy các buổi còn lại" chỉ hủy những buổi chưa bắt đầu.

## A. Kết quả RED

Lệnh `npm test` tại commit `eaf6b8d`, chưa sửa code: 19 test, 11 pass, 8 fail. Trong đó 8 test có sẵn đều pass; 11 test mới có 3 pass, 8 fail. Ảnh: `evidence/01-test-red.png`.

| Tiêu chí | Test | PASS/FAIL | Dòng lỗi hoặc giải thích |
|---|---|---|---|
| C1 | hủy được lịch ngày mai | PASS | Code cũ cho hủy mọi lịch, nên lịch tương lai vốn đã hủy được. Test này giữ cho lần sửa không chặn nhầm. |
| C1 | hủy được lịch còn 90 phút nữa mới bắt đầu | PASS | Như trên. |
| C2 | từ chối hủy lịch ngày hôm qua, lịch vẫn Đã đặt | FAIL | `200 !== 409` |
| C2 | từ chối hủy lịch bắt đầu đúng phút hiện tại | FAIL | `200 !== 409` |
| C2 | từ chối hủy riêng một buổi đã qua của chuỗi lặp | FAIL | `200 !== 409` |
| C1 + C2 | mốc bắt đầu tính theo giờ máy chủ (Pacific/Kiritimati) | FAIL | `200 !== 409` |
| C1 + C2 | mốc bắt đầu tính theo giờ máy chủ (Pacific/Pago_Pago) | FAIL | `200 !== 409` |
| C3 | hủy các buổi còn lại từ buổi đã qua chỉ hủy buổi chưa bắt đầu | FAIL | nhận `[11, 12, 13, 14]`, mong `[13, 14]` (hủy cả hai buổi đã qua) |
| C3 | buổi hôm nay đã bắt đầu được giữ lại khi hủy các buổi còn lại | FAIL | nhận `cancelled, cancelled, cancelled`, mong `booked, cancelled, cancelled` |
| C2 + C3 | cả chuỗi đã qua thì hủy các buổi còn lại bị từ chối | FAIL | `200 !== 409` |
| C3 | hủy các buổi còn lại từ buổi tương lai không đụng buổi trước đó | PASS | Khi buổi được chọn ở tương lai, mọi buổi sau nó cũng ở tương lai, nên code cũ đã đúng. Test giữ hành vi sẵn có. |

Nguyên nhân: API hủy trong `server/index.js` không đọc `start_time` và không so với đồng hồ. Cả 8 lỗi đều do hành vi nghiệp vụ, không phải do test viết sai.

## B. Kết quả GREEN

| Tiêu chí | Hành vi sau sửa | Kết quả |
|---|---|---|
| C1 | Lịch có ngày giờ bắt đầu sau thời điểm hiện tại của máy chủ: hủy được, trả 200 | Đạt |
| C2 | Lịch đã bắt đầu (kể cả đúng thời điểm hiện tại) hoặc đã qua: trả 409 `Không thể hủy lịch đã bắt đầu hoặc đã qua`, vẫn "Đã đặt" | Đạt |
| C3 | "Hủy các buổi còn lại" bỏ qua buổi đã bắt đầu, chỉ hủy buổi chưa bắt đầu; không còn buổi nào chưa bắt đầu thì trả 409 | Đạt |

| Nội dung | Kết quả |
|---|---|
| Số test trước khi sửa | 19 (11 pass, 8 fail) |
| Số test sau khi sửa | 19 |
| Test PASS | 19 |
| Test FAIL | 0 |
| File nghiệp vụ thay đổi | `server/index.js` |
| Kết quả `git diff --stat` | `app/server/index.js \| 27 ++++++++++++++++++---------`, 1 file changed, 18 insertions(+), 9 deletions(-) |
| Thay đổi trong `tests/` | Không có |

Ảnh: `evidence/02-test-green.png`.

**Cách hiểu C3.** Nếu buổi được chọn ở tương lai thì các buổi sau nó cũng ở tương lai, C3 không lọc gì. C3 chỉ có tác dụng khi bấm từ một buổi đã bắt đầu. Vì vậy trường hợp đó không bị từ chối cả yêu cầu, mà giữ các buổi đã bắt đầu và hủy các buổi chưa bắt đầu.

**Phản hồi API.** Trường `status` trước đây luôn là `cancelled`. Nay nó là trạng thái thật của buổi được chọn, vì ở C3 buổi đó có thể vẫn là `booked`. Giao diện chỉ dùng `cancelledIds` nên không bị ảnh hưởng.

## C. Kết quả REFACTOR

`npm test` sau khi dọn: 19 pass, 0 fail. Ảnh: `evidence/03-test-refactor.png`.

| Nội dung dọn code | Lý do | Xác nhận không đổi hành vi |
|---|---|---|
| Gộp hai nhánh hủy một buổi và hủy các buổi còn lại: chọn danh sách trước, rồi dùng chung một chỗ lọc giờ, một chỗ trả 409, một lệnh `UPDATE` | Điều kiện giờ và câu báo lỗi bị lặp hai lần, dễ sửa sót một nhánh | 19/19 pass, không sửa test |
| Đổi `hasStarted` (viết dạng phủ định `!(a > b)`) thành `isUpcoming` | Đọc thẳng đúng quy tắc "chưa bắt đầu", bỏ phủ định kép | 19/19 pass, không sửa test |

## D. Kiểm thử giao diện

Chạy `npm run server` và `npm run dev`, thao tác bằng Chrome trên `http://localhost:5190`. Các lịch được đặt qua form `Đặt phòng`, không sửa CSDL.

| Trường hợp | Thao tác | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|
| Lịch hôm qua (`Họp hôm qua`, 27/12/2026 09:00–10:00) | Hủy lịch → Xác nhận hủy | Bị từ chối | Báo `Không thể hủy lịch đã bắt đầu hoặc đã qua`; tải lại trang vẫn `Đã đặt`. Ảnh `evidence/04-cancel-yesterday.png` |
| Lịch ngày mai (`Họp ngày mai`, 29/12/2026 09:00–10:00) | Hủy lịch → Xác nhận hủy | Thành công | Chuyển `Đã hủy`, mất nút `Hủy lịch`; tải lại trang vẫn `Đã hủy`. Ảnh `evidence/05-cancel-tomorrow.png` |
| Thêm, cho C3: chuỗi 21/12, 28/12, 04/01, lúc 14:57 ngày 28/12 | Ở buổi 21/12: Hủy lịch → Hủy các buổi còn lại | Chỉ hủy buổi 04/01 | 21/12 và 28/12 vẫn `Đã đặt`, 04/01 `Đã hủy`. Không chụp ảnh |

Ảnh `04` chụp sau khi bấm `Quay lại`. Ngay lúc bị từ chối, hộp thoại xác nhận vẫn mở và nền mờ che bớt thông báo lỗi ở đầu trang. Cách hiện lỗi này có sẵn trong giao diện, ba tiêu chí không nhắc tới nên chưa sửa.

## E. Lịch sử Git

Thư mục nhận được chưa có Git, nên đã tạo repo tại `ex06/` và commit bản gốc trước theo hướng dẫn README.

| Mốc | Commit | Tệp |
|---|---|---|
| Bản nhận được | `22489c5` chore: add received ex06 app baseline | toàn bộ `app/` |
| RED | `eaf6b8d` test: add cancellation rule tests | `tests/cancel-rules.test.js` |
| GREEN | `d20d578` fix: prevent cancellation of started meetings | `server/index.js` |
| REFACTOR | `3ed5904` refactor: clean up booking cancellation logic | `server/index.js` |

Báo cáo và ảnh nằm trong một commit `docs:` riêng sau các commit trên.

Ảnh `01` đến `03` được chụp trước khi viết lại thông điệp commit, nên hiện mã cũ: `a29ef8f` nay là `eaf6b8d`, `deebfae` nay là `d20d578`, `692634e` nay là `3ed5904`. Nội dung mã nguồn và test không đổi.
