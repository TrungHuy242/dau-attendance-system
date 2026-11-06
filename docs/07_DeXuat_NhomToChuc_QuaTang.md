# Đề xuất: Nhóm tổ chức, khách mời, quà tặng và email

> **Đã chốt 05/11/2026: cô đồng ý hướng này, làm Mức B sau buổi đo.** Nộp báo cáo 09/12/2026, bảo vệ 31/12/2026. Các câu ở mục 8
> lấy theo cột đề xuất. Đặc tả chi tiết và lịch ở `08_DacTa_BanToChuc.md`; nếu khác bản này thì theo bản đó.
>
> Xuất phát từ hai dòng yêu cầu của cô: *"1 team quản lý sự kiện, 1 team mời khách"* và *"tặng quà khách, thu thập thêm email của
> khách"*.

## 1. Tóm tắt

Hiện mỗi sự kiện chỉ do **một người** quản lý, nên một người phải vừa đứng camera, vừa lo khách. Đề xuất chia ban tổ chức của
từng sự kiện thành hai nhóm:

- **Nhóm Quản lý sự kiện:** lo việc tại cửa, gồm check-in và xác nhận đúng người.
- **Nhóm Mời khách:** lo danh sách khách mời, theo dõi ai đã đăng ký, đã đến, và phát quà.

**Khuyến nghị:** làm Mức B ở mục 7, nhưng **sau khi đo số liệu xong**, trên nhánh riêng. Nếu hạn bảo vệ quá gần thì làm Mức A:
chỉ thêm cột email và đưa phần còn lại vào "Hướng phát triển".

## 2. Hiện trạng

| Nội dung | Đang có | Còn thiếu |
|---|---|---|
| Quản lý sự kiện | Một người quản lý, Admin đổi được người này | Không chia việc được cho người thứ hai |
| Mời khách | Link và mã QR đăng ký ở MH-22 | Không có danh sách mời, không biết ai đã mời mà chưa đăng ký |
| Đối chiếu khách | BR-36 nhắc đối chiếu theo "danh sách khách mời" | Danh sách đó nằm ngoài hệ thống |
| Quà | Chưa có gì | Không biết ai đã nhận, dễ phát trùng |
| Email khách | Biểu mẫu bắt buộc nhập, MH-22 xem được | File CSV xuất ra không có cột email, chưa hỏi ý khách về việc liên hệ sau sự kiện |

## 3. Ý tưởng nhóm tổ chức

Mỗi sự kiện có một **ban tổ chức**. Người quản lý hiện tại trở thành **Trưởng ban**, thêm thành viên vào từng nhóm.

Nhóm chỉ có hiệu lực **trong sự kiện đó**. Không thêm vai trò mới vào hệ thống: ba vai trò `ADMIN`, `ORGANIZER`, `PARTICIPANT`
giữ nguyên, nên một người có thể là Trưởng ban sự kiện này và thành viên Nhóm Mời khách ở sự kiện khác.

| Việc | Trưởng ban | Nhóm Quản lý | Nhóm Mời khách | Admin |
|---|:---:|:---:|:---:|:---:|
| Sửa, công bố, xóa bản nháp sự kiện | Có | | | |
| Thêm, bớt thành viên | Có | | | |
| Mở, đóng phiên, check-in bằng camera | Có | Có | | |
| Check-in thủ công, xác nhận đúng người | Có | Có | | |
| **Xác nhận phiên, sửa kết quả sau xác nhận** | Có | | | |
| Xem danh sách đăng ký | Có | Có | Có | Xem |
| Quản lý danh sách khách mời, phát link | Có | | Có | |
| Đánh dấu đã nhận quà | Có | | Có | |
| Xuất danh sách có email | Có | | Có | |
| Xuất danh sách không có email | Có | Có | Có | Xem |

Lý do chỉ Trưởng ban được xác nhận phiên: đó là bước chốt số liệu, cần một người chịu trách nhiệm.

**Một ngày sự kiện:**

1. Trước sự kiện, Trưởng ban thêm hai cán bộ vào Nhóm Quản lý, một cán bộ vào Nhóm Mời khách.
2. Nhóm Mời khách nhập danh sách đại biểu, gửi link đăng ký qua Zalo hoặc email của mình, theo dõi ai chưa đăng ký để nhắc.
3. Ngày diễn ra, Nhóm Quản lý mở phiên và đứng camera. Đại biểu chờ xác minh thì Nhóm Mời khách ra đón, vì họ biết mặt khách.
4. Khách check-in xong đến bàn quà, Nhóm Mời khách tìm tên và đánh dấu đã nhận.
5. Cuối buổi, Trưởng ban rà kết quả và xác nhận phiên, Nhóm Mời khách xuất danh sách email để gửi lời cảm ơn.

## 4. Danh sách khách mời

Nhóm Mời khách nhập họ tên, email, đơn vị, ghi chú (ví dụ "Đại biểu"), nhập tay hoặc bằng file CSV. Trạng thái **tự tính**, không
ai phải đánh tay:

**Đã mời → Đã đăng ký → Đã đến → Đã nhận quà**

- "Đã đăng ký" khớp theo email với danh sách đăng ký.
- Có tên trong danh sách mời **chưa chiếm chỗ** và **không** được đưa vào nhận diện, vì hệ thống chỉ so người đã đăng ký (BR-15).
- Hệ thống không tự gửi thư. Phần gửi thư đã gỡ từ khi bỏ mã email, người mời tự gửi link.
- Danh sách này chứa thông tin của người chưa đồng ý gì với hệ thống, nên chỉ lưu đủ dùng và có thời hạn xóa (mục 8, câu 5).

## 5. Quà tặng

- Sự kiện có thêm tùy chọn **"Có quà tặng"** và **số lượng quà** (không bắt buộc), để thấy còn bao nhiêu.
- Chỉ người **đã check-in có mặt** mới đánh dấu được. Mỗi người mỗi sự kiện một lần, do máy chủ chặn, nên không phát trùng.
- Bỏ đánh dấu phải có lý do. Mọi thao tác ghi nhật ký.
- Bàn quà có ô tìm theo họ tên, đơn vị, kèm bộ lọc "Chỉ khách ngoài trường".

**Không dùng khuôn mặt để phát quà**, dù nghe rất tiện. Văn bản đồng ý đang ghi mục đích *"chỉ để nhận diện bạn khi check-in"*.
Dùng khuôn mặt cho việc khác là sai với điều người dùng đã đồng ý.

## 6. Email của khách

Biểu mẫu đã thu email rồi, nên "thu thập thêm" được hiểu là **dùng được email đó một cách hợp lệ**:

1. Thêm cột **Email** vào file xuất, chỉ cho Trưởng ban và Nhóm Mời khách. Cột này cũng chống chèn công thức như các cột khác.
2. Biểu mẫu `/dk` thêm ô riêng, **không tick sẵn**: *"Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ chức."*
3. Có thêm bản xuất "Danh sách liên hệ", chỉ gồm người đã tick ô trên.

Mức này không dựng lại phần gửi thư. Ban tổ chức tải danh sách về rồi tự gửi.

## 7. Ba mức làm

| | Mức A: Tối thiểu | **Mức B: Đề xuất** | Mức C: Đầy đủ |
|---|---|---|---|
| Nhóm tổ chức | Chỉ mô tả trong "Hướng phát triển" | Hai nhóm, phân quyền như mục 3 | Thêm sinh viên tình nguyện, nhóm tự đặt |
| Khách mời | Dùng link như hiện tại | Danh sách và 4 trạng thái | Link riêng từng khách |
| Quà | Không | Đánh dấu đã nhận, số lượng | Nhiều loại quà |
| Email | Thêm cột email | Cột email, ô đồng ý, danh sách liên hệ | Gửi thư từ hệ thống |
| Thay đổi dữ liệu | Không | 3 bảng mới, thêm vài cột | Nhiều hơn |
| Công sức (ước lượng) | Khoảng nửa ngày | Khoảng 5–7 ngày | Trên 2 tuần |
| Rủi ro với phần đang chạy | Rất thấp | Trung bình | Cao |

**Vì sao đo số liệu trước.** Mức B sửa hàm kiểm quyền trung tâm, hàm mà mọi thao tác check-in đều đi qua. Đo trên bản ổn định thì
số liệu trong báo cáo gắn đúng một phiên bản code, và nếu Mức B không kịp thì bản đo vẫn là bản nộp được.

**Giới hạn của Mức B:** thành viên nhóm phải có sẵn quyền Người quản lý sự kiện do Admin cấp, tức cán bộ, giảng viên. Cấp quyền đó
cho sinh viên tình nguyện thì họ cũng tạo được sự kiện, nên việc cho sinh viên vào nhóm để ở Mức C.

## 8. Cần anh và cô quyết định

| # | Câu hỏi | Tôi đề xuất |
|---|---|---|
| 1 | Cô có đồng ý cách hiểu hai nhóm ở mục 3 không? | Đưa mục 1 và bảng mục 3 cho cô xem trước khi làm |
| 2 | Chọn mức nào? Hạn bảo vệ là ngày nào? | Mức B nếu còn trên 2 tuần sau buổi đo, không thì Mức A |
| 3 | Quà chỉ cho khách ngoài trường hay mọi người có mặt? | Mọi người có mặt, kèm bộ lọc khách |
| 4 | Có cần số lượng quà không? | Có, không bắt buộc nhập |
| 5 | Xóa danh sách khách mời sau bao lâu? | 12 tháng sau sự kiện, cùng thời hạn dữ liệu khuôn mặt |
| 6 | Thành viên nhóm có được đăng ký tham gia chính sự kiện đó không? | Có, nhưng không tự check-in thủ công và không tự đánh dấu quà cho mình |

## 9. Tác động kỹ thuật của Mức B

Phần này để đánh giá công sức, anh không cần duyệt từng dòng.

**Thuận lợi:** toàn bộ kiểm quyền theo sự kiện đi qua một hàm `lay_su_kien_trong_pham_vi` (`event_service.py`), khoảng 20 chỗ gọi.
Thêm tham số "cần quyền gì" ở đây là phủ được gần hết.

| Phần | Thay đổi |
|---|---|
| Bảng mới | `event_members`, `event_invitations`, `event_gift_receipts` |
| Cột mới | `events`: có quà, số lượng quà. `registrations`: đồng ý nhận liên hệ, thời điểm đồng ý |
| Phân quyền | Sửa hàm trên, danh sách "Sự kiện tôi quản lý" thêm sự kiện mình là thành viên, thu quyền Người quản lý phải kiểm cả tư cách thành viên |
| BR-18 | Mở rộng sang thành viên nhóm: không tự check-in thủ công, không tự đánh dấu quà |
| Màn hình | Không thêm trang. MH-22 thêm thẻ **Ban tổ chức** và **Khách mời & quà**, MH-08 thêm ô đồng ý. Nút trên MH-22 đến MH-25 ẩn theo nhóm, máy chủ vẫn chặn |
| Xuất file | Thêm cột email theo quyền, thêm bản xuất danh sách liên hệ |
| Nhật ký | Thêm các hành động: thêm, bớt thành viên; phát, bỏ quà |
| Mock và test | Mock phải khớp backend, thêm test phân quyền cho từng nhóm, e2e cho hai thẻ mới |

**Tài liệu phải sửa trước khi code:**

- `docs/04`: thêm BR, sửa ma trận phân quyền, và bỏ mục `[WON'T]` "phân công" đang chặn tính năng này.
- `CLAUDE.md`: ghi rõ đây là phần mở rộng được duyệt sau Code Freeze.

## 10. Bước tiếp theo

1. Anh đọc và cho ý kiến các câu ở mục 8.
2. Anh hỏi cô câu 1, kèm hạn bảo vệ.
3. Tôi sửa bản này theo ý cô, viết mô tả chi tiết theo mức đã chọn. Chưa code cho tới khi anh duyệt bản đó.
