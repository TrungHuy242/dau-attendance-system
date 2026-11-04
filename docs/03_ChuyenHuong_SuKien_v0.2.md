# Chuyển hướng đề tài: Điểm danh sự kiện bằng nhận diện khuôn mặt — Bản nháp 0.2
> Ngày 01/10/2026 · Theo yêu cầu của giảng viên hướng dẫn
> Thay thế phạm vi "điểm danh lớp học" trong các tài liệu 01, 02 và CLAUDE.md.
> Nhãn: `[CHỐT]` đã quyết định · `[ĐX]` đề xuất, chờ duyệt · `[HỎI]` cần hỏi lại cô
>
> **Thay đổi so với v0.1 (01/10/2026):** vai trò cộng dồn thay cho "mỗi tài khoản một vai trò"
> (mục 3 — v0.1 tự mâu thuẫn với mục 5.1); màn hình check-in hiện họ tên + đơn vị; mỗi sự kiện
> một phiên check-in, mở tay trong khung giờ; Admin không tạo sự kiện; sự kiện nội bộ chỉ cho
> email `@dau.edu.vn` đã xác nhận; hồ sơ trùng → `PENDING_REVIEW`; sửa số màn hình mới 7 → 5.
> Mã màn hình, use case, quy tắc nghiệp vụ đánh số lại ở **`04_DacTa_SuKien_v0.1.md`**.
>
> **Ghi chú 04/11/2026 — tài liệu lịch sử, giữ nguyên nội dung.** Tự tạo tài khoản và xác nhận email đã thay bằng
> `06_TaiKhoanTruongCap.md`. So sánh FaceNet / ArcFace ở mục 8 là dự định lúc đó; code dùng YuNet + SFace (ADR-03).

---

## 1. Tên đề tài `[ĐX]` — chọn một, xác nhận với cô và khoa

- **Phương án A:** Nghiên cứu và xây dựng hệ thống điểm danh người tham gia sự kiện ứng dụng công nghệ nhận diện khuôn mặt tại Trường Đại học Kiến trúc Đà Nẵng
- **Phương án B:** Nghiên cứu và xây dựng hệ thống check-in sự kiện bằng nhận diện khuôn mặt tại Trường Đại học Kiến trúc Đà Nẵng

Phương án A giữ cấu trúc tên cũ nên dễ được chấp nhận khi đổi tên đề tài đã duyệt. Phương án B ngắn và sát nghĩa hơn. Đổi tên đề tài đã duyệt có thể cần làm thủ tục với khoa — hỏi sớm.

---

## 2. Hệ thống làm gì `[CHỐT]`

1. **Đăng ký một lần:** ai cũng có thể tạo tài khoản (sinh viên, giảng viên, khách là giáo viên trường ngoài). Người dùng gửi khuôn mặt **một lần**, dùng lại cho mọi sự kiện sau.
2. **Đăng ký sự kiện:** người dùng chọn sự kiện và bấm đăng ký. Không phải gửi lại khuôn mặt.
3. **Check-in tại sự kiện:** người dùng đứng trước camera. Hệ thống nhận ra người, tự lấy thông tin đã đăng ký và ghi nhận đã tham gia.
4. **Sau sự kiện:** người quản lý sự kiện xem và xuất danh sách người đã tham gia.

**Thiết bị check-in:** bất kỳ máy nào có trình duyệt và camera — laptop có webcam (gắn thêm webcam rời nếu cần) hoặc **điện thoại POCO đặt tại sự kiện**. Dùng được **trong phòng và ngoài trời**.

**Bỏ hoàn toàn** `[CHỐT]`: lớp học phần, số tiết, ngưỡng vắng, phân công giảng viên, import danh sách sinh viên, module theo dõi ra/vào, vạch ảo, timeline ra/vào.

---

## 3. Vai trò

| Vai trò | Ai | Làm được gì |
|---|---|---|
| **Quản trị viên** (`ADMIN`) | Cán bộ phụ trách hệ thống | Quản lý tài khoản, cấp quyền Người quản lý sự kiện, xem mọi sự kiện (**chỉ xem**, cộng thao tác "đổi người quản lý" có lý do), quản lý **trạng thái** hồ sơ khuôn mặt, xử lý cảnh báo khuôn mặt trùng, xem nhật ký. **Không** tham gia sự kiện, **không** có hồ sơ khuôn mặt |
| **Người quản lý sự kiện** (`ORGANIZER`) | Thay cho vai trò Giảng viên cũ | Tạo và sửa sự kiện của mình, xem danh sách đăng ký, mở phiên check-in, check-in thủ công khi cần (trừ cho chính mình), xác nhận và xuất danh sách tham gia |
| **Người tham gia** (`PARTICIPANT`) | Sinh viên, giảng viên, khách trường ngoài — bất kỳ ai đăng ký | Tạo tài khoản, gửi khuôn mặt, đăng ký sự kiện, check-in, xem lịch sử tham gia, xóa dữ liệu khuôn mặt của mình |

**Vai trò cộng dồn** `[CHỐT]` — thay cho đề xuất "mỗi tài khoản một vai trò" ở v0.1. Đề xuất cũ
mâu thuẫn với mục 5.1: Người quản lý dùng thêm tài khoản thường để đi tham gia thì lần gửi khuôn
mặt thứ hai bị chặn vì "giống hồ sơ của tài khoản khác".
- Mọi tài khoản tự đăng ký đều là `PARTICIPANT`.
- Admin **cấp thêm** quyền `ORGANIZER`. Tài khoản đó vẫn tham gia sự kiện khác, vẫn có hồ sơ khuôn mặt của chính mình.
- Giao diện `ORGANIZER` có hai nhóm menu: "Sự kiện tôi quản lý" và "Sự kiện tôi tham gia".
- `ORGANIZER` không được tự check-in thủ công cho **chính mình** ở sự kiện mình quản lý (xung đột lợi ích). Chặn ở máy chủ.

---

## 4. Thông tin một sự kiện

| Trường | Ghi chú |
|---|---|
| Tên, mô tả | |
| Thời gian bắt đầu, kết thúc | |
| Địa điểm | Tên địa điểm |
| Loại địa điểm | **Trong nhà / Ngoài trời** — dùng cho thực nghiệm (mục 9) |
| Số người tối đa | Bỏ trống = không giới hạn |
| Hạn đăng ký | |
| Đối tượng | Nội bộ trường / Công khai (cả khách ngoài). Sự kiện nội bộ **vẫn hiện** ở danh sách công khai, có nhãn "Nội bộ trường"; chỉ tài khoản email `@dau.edu.vn` **đã xác nhận** mới đăng ký được — tên miền là tham số cấu hình `[CHỐT]` |
| Trạng thái | Nháp → Mở đăng ký → Đang diễn ra → Đã kết thúc |
| Người quản lý | Người tạo sự kiện; Admin đổi được, bắt buộc lý do |

**Một sự kiện, một phiên check-in** `[CHỐT]`:
- Bản đầu: mỗi sự kiện đúng **một** phiên check-in. Sự kiện nhiều ngày: không làm (Won't).
- Người quản lý mở phiên **bằng tay**, chỉ trong khung giờ [bắt đầu − 30 phút, kết thúc]. Ngoài khung giờ thì nút mở bị khóa, kèm lý do.
- Trạng thái phiên giữ `OPEN / CLOSED / CONFIRMED`. "Sửa sau khi kết thúc" gắn với `CONFIRMED` (đã xác nhận danh sách), bắt buộc lý do.
- Trạng thái sự kiện là vòng đời theo thời gian và thao tác của người quản lý; trạng thái phiên là chuyện check-in. **Hai máy trạng thái tách biệt** — quan hệ giữa chúng ở file 04 mục 5.

---

## 5. Quy tắc nghiệp vụ

| Nhãn | Quy tắc |
|---|---|
| `[CHỐT]` | Mỗi người gửi khuôn mặt một lần, dùng cho mọi sự kiện |
| `[ĐX]` | Check-in chỉ so khớp với **người đã đăng ký đúng sự kiện đó**, không so với toàn hệ thống (giữ nguyên ý tưởng "chỉ so trong danh sách lớp") |
| `[ĐX]` | Mỗi người check-in tối đa một lần mỗi sự kiện |
| `[CHỐT]` | Chỉ check-in được trong khung giờ: từ 30 phút trước giờ bắt đầu đến giờ kết thúc (tham số cấu hình). Người quản lý mở phiên bằng tay trong khung này |
| `[ĐX]` | Người chưa đăng ký sự kiện đứng trước camera → báo "Bạn chưa đăng ký sự kiện này, gặp ban tổ chức" |
| `[ĐX]` | **Không** đăng ký tại chỗ. Người đến mà chưa đăng ký tự mở trang sự kiện công khai bằng điện thoại, đăng ký, rồi check-in. Chờ cô xác nhận |
| `[CHỐT]` | Người quản lý sự kiện check-in thủ công được, bắt buộc chọn nguyên nhân và ghi lý do; lượt thủ công **không tính** là AI nhận đúng (giữ nguyên nguyên tắc trung thực). **Không** check-in thủ công cho chính mình ở sự kiện mình quản lý |
| `[CHỐT]` | Sửa kết quả sau khi người quản lý đã **xác nhận** danh sách (`CONFIRMED`): bắt buộc lý do, lưu lịch sử thay đổi |
| `[ĐX]` | Mọi thao tác quan trọng ghi nhật ký, nhật ký chỉ đọc |

### 5.1 Tự gửi khuôn mặt — rủi ro lớn nhất của hướng mới

Hệ thống cũ có giảng viên đứng giám sát và đối chiếu thẻ sinh viên khi đăng ký khuôn mặt. Hệ thống mới thì **người dùng tự gửi, không ai giám sát**, nên người A có thể đăng ký bằng mặt người B. Biện pháp:

| Nhãn | Biện pháp |
|---|---|
| `[ĐX]` | Chỉ chụp trực tiếp qua camera, **không có nút tải ảnh lên** |
| `[ĐX]` | Bắt thử thách chống giả mạo (chớp mắt, quay đầu) **ngay lúc đăng ký**, không chỉ lúc check-in |
| `[CHỐT]` | Khuôn mặt mới quá giống một hồ sơ đã có của tài khoản khác → **không kích hoạt**, hồ sơ sang trạng thái mới `PENDING_REVIEW`, chuyển Quản trị viên xem xét. Bỏ trạng thái `PENDING` cũ ("chờ giảng viên xác nhận"); giữ `DISABLED`, `REPLACED` |
| `[ĐX]` | Xác nhận email trước khi được gửi khuôn mặt (chống tạo tài khoản rác) |
| `[ĐX]` | Lớp chắn cuối: người quản lý sự kiện đứng tại điểm check-in, thấy tên người vừa được nhận ra |

Ghi rõ trong báo cáo: biện pháp trên **giảm** rủi ro, không loại bỏ hoàn toàn.

### 5.2 Dữ liệu cá nhân — nặng hơn hệ thống cũ

Người tham gia giờ gồm cả **khách ngoài trường**, nên phạm vi dữ liệu rộng hơn hẳn.

| Nhãn | Quy định |
|---|---|
| `[CHỐT]` | Khuôn mặt là dữ liệu sinh trắc học, phải có **đồng ý rõ ràng** trước khi gửi (ô đồng ý riêng, không tick sẵn, nêu mục đích, ai xem được, thời hạn lưu, cách xóa) |
| `[ĐX]` | Người dùng tự xóa dữ liệu khuôn mặt của mình bất cứ lúc nào |
| `[ĐX]` | Tự xóa dữ liệu khuôn mặt sau **12 tháng** không tham gia sự kiện nào |
| `[ĐX]` | Chỉ thu thông tin cần thiết: họ tên, email, đơn vị (trường/khoa); số điện thoại không bắt buộc |
| `[CHỐT]` | Không vai trò nào xem hoặc tải được ảnh khuôn mặt, đặc trưng khuôn mặt qua ứng dụng (giữ nguyên) |
| `[CHỐT]` | Màn hình check-in là **không gian công khai**: hiện **họ tên + đơn vị** (khoa, trường, cơ quan) và dấu tích, **không hiện email, số điện thoại**. Bỏ quy tắc che MSSV của hệ cũ — khách không có MSSV; đơn vị giúp người quản lý phân biệt hai người trùng tên |

Căn cứ: Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP. Báo cáo ghi là kế hoạch tuân thủ.

---

## 6. Danh sách màn hình mới

Cột "Từ màn hình cũ" cho biết có dùng lại được không. Mã màn hình mới (MH-xx) và route: file 04 mục 2.

### Chung và công khai
| Màn hình | Từ màn hình cũ | Mức sửa |
|---|---|---|
| Đăng nhập | Đăng nhập | Nhỏ: thêm liên kết "Tạo tài khoản" |
| **Tạo tài khoản** | — | **Mới** |
| **Xác nhận email** | — | **Mới** (mock: mã giả) |
| Đổi mật khẩu | Đổi mật khẩu | Giữ |
| **Danh sách sự kiện công khai** | — | **Mới**, xem được không cần đăng nhập |
| **Chi tiết sự kiện + nút Đăng ký** | — | **Mới** |
| Trang lỗi 403, 404 | Giữ | Giữ |

### Người tham gia
| Màn hình | Từ màn hình cũ | Mức sửa |
|---|---|---|
| Trang chính: sự kiện sắp tới đã đăng ký | Trang chính sinh viên | Sửa vừa |
| **Hồ sơ khuôn mặt của tôi**: gửi, gửi lại, xóa | Đăng ký khuôn mặt (của giảng viên) | **Sửa lớn**: tự phục vụ, có ô đồng ý, có thử thách chống giả mạo |
| Lịch sử tham gia | Lịch sử điểm danh + Chi tiết buổi | Sửa vừa: chi tiết từng sự kiện hiện bằng **mở rộng dòng**, bỏ màn chi tiết riêng |

### Người quản lý sự kiện
| Màn hình | Từ màn hình cũ | Mức sửa |
|---|---|---|
| Sự kiện của tôi | Lớp phụ trách | Sửa vừa |
| **Tạo / sửa sự kiện** | Mở buổi (một phần) | **Mới** phần lớn |
| Chi tiết sự kiện: danh sách đăng ký, trạng thái hồ sơ khuôn mặt | Chi tiết lớp | Sửa vừa |
| **Màn hình check-in** | Phiên nhận diện | **Giữ phần lớn**: camera, chống giả mạo, chống nhận nhầm, âm thanh. Thêm bố cục dọc cho điện thoại |
| Kết quả check-in và xác nhận | Xác nhận buổi | Sửa vừa: bỏ số tiết vắng, có phép |
| Thống kê và xuất danh sách | Thống kê | Sửa vừa |

### Quản trị viên
| Màn hình | Từ màn hình cũ | Mức sửa |
|---|---|---|
| Tổng quan | Tổng quan | Sửa số liệu |
| Tài khoản: cấp quyền Người quản lý sự kiện | Tài khoản | Sửa nhỏ |
| **Tất cả sự kiện** | Lớp học phần | Sửa vừa: **chỉ xem**, cộng thao tác "Đổi người quản lý" có lý do. Admin không tạo, không sửa sự kiện |
| Hồ sơ khuôn mặt + **xử lý cảnh báo trùng** | Hồ sơ khuôn mặt | Sửa vừa |
| Nhật ký | Nhật ký | Giữ |

### Bỏ
Import sinh viên · Phân công giảng viên · Cấu hình camera và vạch ảo · Timeline ra/vào · Chi tiết buổi của sinh viên (gộp vào Lịch sử tham gia)

**Tổng: 21 mã màn hình — 5 mới, 13 sửa, 3 giữ nguyên** (403 và 404 chung một mã). v0.1 ghi "7 mới, 12 sửa" là đếm sai: chỉ 5 dòng ghi "Mới" (Tạo tài khoản, Xác nhận email, DS sự kiện công khai, Chi tiết sự kiện, Tạo / sửa sự kiện).

---

## 7. Màn hình check-in trên điện thoại POCO

Hướng đơn giản và chắc chắn nhất: **mở màn hình check-in bằng trình duyệt trên chính điện thoại**, dùng camera trước. Không cần truyền hình ảnh từ điện thoại về laptop.

- Cần **bố cục dọc** cho màn hình điện thoại: camera ở trên, banner kết quả ở dưới, danh sách bên phải bị ẩn.
- Camera trên điện thoại **bắt buộc HTTPS**. Khi chạy thật phải triển khai có HTTPS.
- Ngoài trời không có Wi-Fi thì dùng 4G — đo độ trễ thực tế.
- Phương án dự phòng: laptop + webcam rời.

---

## 8. Phần giữ nguyên hoàn toàn

- Toàn bộ phần AI: so sánh FaceNet và ArcFace, chống giả mạo bằng chớp mắt và quay đầu, đo tốc độ — **chuyển hướng không ảnh hưởng gì**, nên bắt đầu ngay.
- Cơ chế vòng gửi khung hình, khóa 3 giây sau khi thành công, giãn nhịp khi mất mạng.
- Phân quyền theo phạm vi, nhật ký chỉ đọc, chống rò dữ liệu giữa hai phiên đăng nhập.
- Hệ màu và logo theo nhận diện DAU.
- Toàn bộ kiểm thử không thuộc phần bị bỏ.

---

## 9. Trục thực nghiệm mới `[ĐX]`

Thay cho so sánh "hợp tác / không hợp tác" của module ra/vào cũ, chương thực nghiệm so sánh theo **điều kiện thực tế của sự kiện**:

| Điều kiện | So sánh |
|---|---|
| Ánh sáng | Trong phòng / Ngoài trời (nắng, ngược sáng) |
| Thiết bị | Webcam laptop / Camera điện thoại POCO |
| Mạng | Wi-Fi / 4G |

Cùng model, cùng ngưỡng, đo độ chính xác, tỷ lệ nhận nhầm, tỷ lệ bỏ sót, thời gian mỗi lượt check-in. Đây chính là cách thể hiện "sự thuận tiện và tiện lợi" mà cô muốn — bằng số liệu thay vì lời nói.

---

## 10. Câu hỏi còn lại cho cô `[HỎI]`

1. Chọn tên đề tài A hay B? Có cần thủ tục đổi tên với khoa không?
2. ~~Một tài khoản có được vừa quản lý sự kiện vừa tham gia sự kiện khác không?~~ — Đã chốt: được, vai trò cộng dồn (mục 3). Báo lại cô để biết.
3. Người không đăng ký trước mà đến sự kiện thì có cho đăng ký tại chỗ không? — Đề xuất: **không**, người đó tự đăng ký qua trang công khai rồi check-in (mục 5).
4. Có cần xác nhận email không, hay ai nhập email cũng được? — Bản mock vẫn làm màn Xác nhận email (mã giả); sự kiện nội bộ bắt buộc email `@dau.edu.vn` đã xác nhận.

---

## 11. Kế hoạch `[ĐX]` — giữ chốt mã nguồn 01/11

| Tuần | Thời gian | Việc |
|---|---|---|
| 3 | 01/10 – 04/10 | Chốt tên và phạm vi với cô. Cập nhật tài liệu. **Bắt đầu PoC AI song song** |
| 4 | 05/10 – 11/10 | Sửa frontend theo danh sách màn hình mục 6. Tiếp tục PoC AI |
| 5 | 12/10 – 18/10 | Dựng máy chủ, cơ sở dữ liệu, nối nhận diện thật |
| 6 | 19/10 – 25/10 | Triển khai HTTPS, thử check-in trên điện thoại POCO, trong nhà và ngoài trời |
| 7 | 26/10 – 01/11 | Thực nghiệm chính theo mục 9. **Chốt mã nguồn 01/11** |

Thời gian rất sát. Nếu cô cho phép, nên bắt đầu PoC AI ngay tuần này — phần này không phụ thuộc vào việc đổi hướng.
