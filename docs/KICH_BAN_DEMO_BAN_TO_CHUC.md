# Kịch bản demo 5 phút — Chức năng Ban tổ chức sự kiện

> Dùng khi thuyết trình trước cô / hội đồng. Câu in nghiêng sau **Nói:** là lời gợi ý, nói theo ý mình, không cần
> thuộc lòng. Mọi nhãn nút, câu báo trong tài liệu này đã chạy đúng trên CSDL test ở buổi test tay 17–19/11/2026
> (`docs/KICH_BAN_TEST_TAY.md` phần K). Dữ liệu demo toàn bộ là **giả** (seed + `docs/du-lieu-test/khach_moi_demo.csv`) —
> **không demo trên CSDL dev**, ở đó có dữ liệu thật của các bạn cùng lớp.

---

## Phần 0 — Chuẩn bị (làm trước, không tính vào 5 phút)

### 0.1 Dựng môi trường (trong vòng 2 giờ trước giờ demo)

Nhắn Claude: **"dựng môi trường demo ban tổ chức"**. Claude sẽ làm, chỉ trên CSDL test:

1. Dọn dữ liệu sót của buổi test tay ở sự kiện mẫu (khách mời, lượt đăng ký thêm của đại biểu, phiên check-in, biên nhận quà).
2. Chạy seed: SK-<năm>-001 bắt đầu sau 15 phút, kéo dài 2 giờ, đã có sẵn ban tổ chức 2 người và bật quà 30 phần.
3. Bật backend cổng 8001 và giao diện https://localhost:5175.

> Vì sao "trong vòng 2 giờ": nút "Mở phiên check-in" chỉ bật trong khung [bắt đầu − 30 phút, kết thúc] (BR-11). Quá
> giờ thì nhắn Claude seed lại — mất khoảng 1 phút.

### 0.2 Khuôn mặt của người demo

Đăng nhập **SV** (MSSV `2100000001`, mật khẩu `123456`) → **Hồ sơ khuôn mặt của tôi** → nếu chưa "Hợp lệ" thì gửi bằng
**"Chụp trực tiếp (khuyến khích)"**. Người đứng trước camera lúc demo chính là người đã chụp.

### 0.3 Bốn cửa sổ trình duyệt — mỗi cửa sổ một kho cookie riêng

**Không** mở nhiều tài khoản trong các cửa sổ ẩn danh của cùng một trình duyệt: chúng dùng chung cookie, sau 15 phút
phiên đăng nhập tự làm mới và cửa sổ này có thể biến thành tài khoản của cửa sổ kia ngay giữa buổi demo.

| Cửa sổ | Tài khoản (mật khẩu `123456`) | Mở sẵn ở trang |
|---|---|---|
| Chrome thường | **QL** `quanly.nguyen@dau.edu.vn` — Trưởng ban | SK-<năm>-001 → thẻ **Ban tổ chức** |
| Edge thường | **VH** `quanly.vanhanh@dau.edu.vn` — Nhóm Quản lý sự kiện | SK-<năm>-001 → thẻ Tổng quan |
| Chrome ẩn danh | **MK** `quanly.moikhach@dau.edu.vn` — Nhóm Mời khách | SK-<năm>-001 → thẻ **Khách mời** |
| Edge InPrivate | *(chưa đăng nhập)* | `https://localhost:5175/dk/<id sự kiện>` — biểu mẫu đăng ký |

Thêm: phóng to trình duyệt 125% cho người ngồi xa dễ đọc; cho phép camera trước ở cửa sổ VH (mở thử màn check-in
của một sự kiện khác rồi thoát, hoặc vào cài đặt trang); mở sẵn Excel để mở tệp CSV tải về; để tệp
`docs/du-lieu-test/khach_moi_demo.csv` ở Desktop.

---

## Phần 1 — Kịch bản 5 phút

| Thời gian | Cảnh | Cửa sổ |
|---|---|---|
| 0:00 – 0:30 | Mở đầu: bài toán | (slide hoặc nói) |
| 0:30 – 1:05 | 1. Trưởng ban và ban tổ chức | Chrome — QL |
| 1:05 – 1:45 | 2. Mỗi nhóm thấy đúng phần việc của mình | Edge — VH, Chrome ẩn danh — MK |
| 1:45 – 2:40 | 3. Khách mời và đăng ký qua link | Chrome ẩn danh — MK, Edge InPrivate |
| 2:40 – 3:30 | 4. Ngày sự kiện: check-in | Edge — VH |
| 3:30 – 4:05 | 5. Bàn quà | Chrome ẩn danh — MK |
| 4:05 – 4:40 | 6. Chốt danh sách và danh sách liên hệ | Chrome — QL, Chrome ẩn danh — MK |
| 4:40 – 5:00 | Kết luận | |

### 0:00 – 0:30 · Mở đầu

**Nói:** *"Ở bản trước, mỗi sự kiện chỉ có một người quản lý làm tất cả: mở phiên check-in, đón khách, xuất danh sách.
Sự kiện lớn của trường thì không một người nào làm xuể. Theo góp ý của cô, em bổ sung chức năng **Ban tổ chức**: chia
việc theo nhóm, quản lý khách mời, phát quà và thu thập email liên hệ — và mỗi người chỉ có đúng quyền với phần việc
của mình."*

### 0:30 – 1:05 · Cảnh 1 — Trưởng ban và ban tổ chức (QL)

**Làm:** đang ở thẻ **Ban tổ chức** của SK-<năm>-001.
- Chỉ vào dòng **"Trưởng ban: Nguyễn Quản Lý"** và bảng 2 thành viên: Trần Văn Vận Hành — **Nhóm Quản lý sự kiện**,
  Lê Thị Mời Khách — **Nhóm Mời khách**.
- Bấm **"Thêm thành viên"** cho thấy ô tìm kiếm chỉ ra người có quyền quản lý → bấm Hủy.

**Nói:** *"Người tạo sự kiện là Trưởng ban. Trưởng ban tự lập ban tổ chức với hai nhóm: Nhóm Quản lý sự kiện lo
check-in, Nhóm Mời khách lo khách mời và quà. Quyền này **chỉ có trong sự kiện này**, không phải một vai trò mới trên
toàn hệ thống — sang sự kiện khác thì không còn."*

### 1:05 – 1:45 · Cảnh 2 — Mỗi nhóm thấy đúng phần việc (VH rồi MK)

**Làm — Edge (VH):** trang SK-<năm>-001. Chỉ ra:
- **không** có nút Sửa; **có** nút "Mở phiên check-in";
- bảng Danh sách đăng ký **không** có cột Email; thanh thẻ **không** có thẻ Quà tặng.

**Làm — Chrome ẩn danh (MK):** chỉ ra:
- **không** có "Mở phiên check-in"; bảng đăng ký **có** cột Email; **có** thẻ Khách mời và Quà tặng.

**Nói:** *"Cùng một sự kiện, hai người thấy hai màn hình khác nhau. Nhóm vận hành không cần email nên không thấy email;
Nhóm Mời khách không mở được phiên check-in. Quan trọng là việc ẩn nút chỉ là giao diện — **máy chủ mới là nơi chặn**:
gõ thẳng đường dẫn vẫn bị từ chối."*

> Còn dư thời gian: ở cửa sổ MK, sửa địa chỉ thành `…/organizer/events/<id>/checkin` → hiện **"Không có quyền truy cập
> check-in"**, đèn camera không sáng.

### 1:45 – 2:40 · Cảnh 3 — Khách mời và đăng ký qua link (MK, Edge InPrivate)

**Làm — MK, thẻ Khách mời:** bấm **"Nhập danh sách"** → chọn `khach_moi_demo.csv` → **"Tải lên danh sách"**.
→ *"Đã thêm thành công 3 khách mời. Bỏ qua 1 dòng."* + dòng bị bỏ qua kèm lý do *"Email trùng lặp trong danh sách
nhập"*. Đóng hộp thoại: Lê Khách Mời **"Đã đăng ký"** (đã đăng ký từ trước), hai đại biểu **"Đã mời"**.

**Làm — Edge InPrivate, biểu mẫu `/dk`:** chỉ vào ô **"Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban
tổ chức."** — **chưa tick sẵn**. Điền:
`Đại biểu Cơ quan` · `dai.bieu@co-quan-gia.test` · `Cơ quan Giả định`, **tick** ô đồng ý → **Gửi đăng ký**
→ "Đã đăng ký thành công" → bấm **Để sau** (không gửi ảnh).

**Làm — MK:** tải lại trang → dòng `dai.bieu@…` chuyển **"Đã mời" → "Đã đăng ký"**.

**Nói:** *"Nhóm Mời khách nhập danh sách đại biểu từ tệp CSV; dòng trùng bị bỏ qua và nói rõ lý do. Đại biểu tự đăng
ký qua link hoặc mã QR, không cần tài khoản trường; gửi ảnh khuôn mặt là **tùy chọn**. Ô đồng ý nhận email **không tick
sẵn** — chỉ ai tự tick mới vào danh sách liên hệ. Trạng thái khách mời tự cập nhật, không ai phải đánh dấu tay."*

### 2:40 – 3:30 · Cảnh 4 — Ngày sự kiện: check-in (VH)

**Làm — Edge (VH):** bấm **"Mở phiên check-in"** → đồng ý → màn hình check-in, camera chạy.
- **Người demo đứng trước camera**, làm theo thử thách (chớp mắt / quay đầu) → banner **Trần Sinh Viên · Khoa Kiến trúc**,
  danh sách "5 lượt gần nhất" thêm dòng, nguồn **Khuôn mặt**.
- Bấm **"Check-in thủ công"** → chọn **Lê Khách Mời** → nguyên nhân **"Chưa có hồ sơ khuôn mặt"**, lý do `Khách ngoài
  trường không gửi ảnh` → **Ghi nhận** → nguồn **Thủ công**.
- Bấm **"Kết thúc phiên"** → **Kết thúc phiên**.

**Nói:** *"Nhóm Quản lý sự kiện vận hành check-in. Banner chỉ hiện họ tên và đơn vị — **không** email, **không** MSSV,
vì màn hình quay về phía đám đông. Khách không gửi ảnh thì check-in thủ công, bắt buộc nguyên nhân và lý do, và luôn
ghi rõ nguồn 'Thủ công' để phân biệt với nhận diện khuôn mặt."*

### 3:30 – 4:05 · Cảnh 5 — Bàn quà (MK)

**Làm — MK, thẻ Quà tặng:** chỉ ra danh sách chỉ có **2 người có mặt** (Trần Sinh Viên, Lê Khách Mời) — hai đại biểu
chưa đến **không** có tên. Dòng Lê Khách Mời → **"Đánh dấu đã nhận"** → *"Đã nhận lúc HH:mm bởi Lê Thị Mời Khách"*,
**Đã phát 1 · Còn lại 29**.

**Nói:** *"Chỉ người đã điểm danh có mặt mới nhận quà, mỗi người một phần, hệ thống đếm số còn lại. Phát quà **không**
dùng khuôn mặt — sự đồng ý của người tham gia chỉ cho phép dùng khuôn mặt để check-in. Người trong ban tổ chức cũng
không tự phát quà, tự check-in hay tự sửa kết quả cho chính mình — máy chủ chặn."*

### 4:05 – 4:40 · Cảnh 6 — Chốt danh sách và danh sách liên hệ (QL, MK)

**Làm — Chrome (QL):** SK-<năm>-001 → **"Kết quả check-in"** → **"Xác nhận danh sách"** → đồng ý
→ *"Danh sách đã được xác nhận lúc HH:mm"*.

**Làm — MK:** menu **"Thống kê & xuất danh sách"** → chọn SK-<năm>-001 → **"Danh sách liên hệ"** → mở tệp trong Excel:
**đúng 1 dòng** — Đại biểu Cơ quan, loại **Khách**, kèm giờ đồng ý.

**Nói:** *"Chỉ Trưởng ban được xác nhận danh sách; sau khi xác nhận, mọi thay đổi đều phải có lý do và lưu lịch sử. Danh
sách liên hệ để gửi thư cảm ơn chỉ gồm người đã tự tick đồng ý — TS. Phạm Văn Giả và Lê Khách Mời không tick nên không
có. Người đó đổi ý thì ban tổ chức gỡ đồng ý, bắt buộc nêu lý do."*

### 4:40 – 5:00 · Kết luận

**Nói:** *"Tóm lại, chức năng Ban tổ chức chia một sự kiện cho nhiều người làm song song: Trưởng ban điều phối, Nhóm
Quản lý sự kiện lo check-in, Nhóm Mời khách lo khách mời và quà. Mỗi thao tác đều được ghi vào nhật ký để quản trị viên
xem lại. Phần này có test tự động ở cả backend và giao diện, và em đã chạy thử toàn bộ trên cơ sở dữ liệu thật trước
buổi hôm nay. Em xin hết phần demo."*

---

## Phần 2 — Dự phòng

| Sự cố | Xử lý ngay, không dừng demo |
|---|---|
| Camera không nhận ra / thử thách không qua | Nói *"điều kiện ánh sáng ở đây chưa tốt, em check-in thủ công"* → check-in thủ công cho Trần Sinh Viên, chọn nguyên nhân **"Nhận diện thất bại"** |
| Trình duyệt hỏi quyền camera | Bấm Cho phép. Lần sau cấp quyền trước (mục 0.3) |
| Nút "Mở phiên check-in" bị khóa, kèm dòng chữ giờ mở | Sự kiện quá khung giờ — nhắn Claude seed lại (khoảng 1 phút), đăng nhập lại 4 cửa sổ |
| Một cửa sổ tự đăng xuất / hiện tên người khác | Do dùng chung cookie — đăng nhập lại đúng tài khoản; lần sau theo bảng ở mục 0.3 |
| Bấm nhầm, dữ liệu rối | Bỏ cảnh đó, nói ý chính, sang cảnh sau. Sau buổi demo nhắn Claude dựng lại môi trường |
| Thừa thời gian | Cảnh 2: thử đường dẫn check-in bằng MK. Hoặc đăng nhập Admin `admin@dau.edu.vn` ở Edge InPrivate (đóng và mở lại cửa sổ) → **Audit Log** → lọc **"Phát quà tặng"**, **"Xuất danh sách liên hệ"** |

## Phần 3 — Nếu bị hỏi

- **Sao không thêm vai trò mới cho Nhóm Quản lý / Nhóm Mời khách?** — Vì quyền chỉ có trong từng sự kiện; một người có
  thể là Nhóm Mời khách ở sự kiện này và không là gì ở sự kiện khác. Thêm vai trò toàn hệ thống sẽ cho họ quyền ở mọi sự
  kiện (docs/08 mục 4).
- **Ẩn nút có đủ an toàn không?** — Không, và không dựa vào nó: mọi API kiểm tư cách của người gọi trong đúng sự kiện đó.
- **Sao phát quà không dùng khuôn mặt cho nhanh?** — Người tham gia chỉ đồng ý cho dùng khuôn mặt để check-in (BR-55);
  dùng vào việc khác là vượt phạm vi đồng ý.
- **Danh sách liên hệ có đáng tin không?** — Chỉ gồm người tự tick đồng ý, có lưu giờ đồng ý, gỡ được. Giới hạn đã biết:
  biểu mẫu công khai không xác minh được người điền có đúng là chủ email không (`docs/GIOI_HAN_DA_BIET.md` R-10).
