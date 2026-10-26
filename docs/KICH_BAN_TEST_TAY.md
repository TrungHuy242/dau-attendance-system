# Kịch bản test tay toàn bộ hệ thống

> Dùng cho: kiểm tay mọi chức năng trên **backend thật**, theo đúng thứ tự một sự kiện diễn ra ngoài đời.
> Mỗi ca có mã `TC-xx`, đánh dấu `[x]` khi đạt. Ca nào sai thì ghi lại theo **mẫu báo lỗi** ở cuối file.
> Viết 25/10/2026. Thời gian làm hết: khoảng **3 tiếng**, chia được thành 4 buổi (A–D, E–G, H, I).

---

## Phần 0 — Hiểu hệ thống trong 3 phút

### Ba vai trò

| Vai trò | Là ai | Làm gì |
|---|---|---|
| **Quản trị viên** (Admin) | Phòng CNTT của trường | Quản lý tài khoản, cấp quyền người quản lý, xem mọi sự kiện, xem hồ sơ khuôn mặt, xem nhật ký. **Không** tham gia sự kiện. |
| **Người quản lý sự kiện** | Cán bộ, giảng viên tổ chức sự kiện | Tạo / công bố sự kiện, mở phiên check-in, check-in thủ công, xác nhận danh sách, xuất báo cáo. Vẫn là người tham gia ở sự kiện người khác. |
| **Người tham gia** | Sinh viên, giảng viên, khách ngoài trường | Tự tạo tài khoản, gửi khuôn mặt một lần, đăng ký sự kiện, check-in trước camera, xem lịch sử. |

### Vòng đời một sự kiện (đọc kỹ — cả kịch bản đi theo đúng trục này)

```
Người quản lý            Người tham gia               Người quản lý (tại sự kiện)         Sau sự kiện
─────────────            ──────────────               ───────────────────────────         ───────────
Tạo bản nháp  ──►  Công bố  ──►  Đăng ký + gửi khuôn mặt  ──►  Mở phiên check-in  ──►  Kết thúc phiên  ──►  Xác nhận danh sách  ──►  Thống kê / xuất CSV
                                                                │  camera nhận diện                         │  sửa kết quả (bắt buộc lý do,
                                                                │  + check-in thủ công                      │  lưu lịch sử)
```

**Hai trạng thái chạy riêng, đừng nhầm:**
- **Sự kiện:** Bản nháp → Đã công bố → Đang diễn ra → Đã kết thúc (tự đổi theo giờ).
- **Phiên check-in:** Đang mở → Đã đóng → Đã xác nhận. Mỗi sự kiện **một** phiên. Mở được trong khung
  **[giờ bắt đầu − 30 phút, giờ kết thúc]**; tới giờ kết thúc phiên tự đóng.

**Hồ sơ khuôn mặt của người tham gia:**
- *Chưa có hồ sơ* → **Chụp trực tiếp** (có thử thách chớp mắt / quay đầu) → *Hợp lệ* ngay.
- *Chưa có hồ sơ* → **Tải ảnh lên** → *Chờ xác minh* → tới sự kiện, người quản lý đối chiếu giấy tờ:
  "Xác nhận đúng người" → *Hợp lệ* · "Không đúng người" → về *Chưa có hồ sơ*.
- Admin chỉ **xem** và **vô hiệu hóa / xóa**, không duyệt.

**Tại màn check-in:** người đứng trước camera → hệ thống tìm ra là ai → ra **thử thách** (chớp mắt / quay
trái / quay phải) để chắc là người thật → đạt thì ghi nhận. Ai không check-in được bằng camera thì
người quản lý **check-in thủ công** (bắt buộc chọn nguyên nhân + nhập lý do, nhãn "Thủ công").

---

## Phần 1 — Chuẩn bị

### 1.1. Bật hệ thống

```
# Cửa sổ terminal 1 — backend (GIỮ CỬA SỔ NÀY MỞ: mã xác nhận email in ở đây)
cd D:\TrungHuy\DOANTN\backend
.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000

# Cửa sổ terminal 2 — frontend
cd D:\TrungHuy\DOANTN\frontend
npm run dev
```

Mở `https://localhost:5173`. Cần **webcam** cho phần E.

### 1.2. Hai cửa sổ trình duyệt cùng lúc

Hai tab trong **cùng một** cửa sổ dùng chung đăng nhập — đăng nhập người khác là tab kia bị đổi theo.
Nên dùng:
- **Cửa sổ thường** cho Admin / Người quản lý.
- **Cửa sổ ẩn danh** (`Ctrl + Shift + N`) cho Người tham gia.

### 1.3. Tài khoản dùng trong kịch bản (mật khẩu seed: `123456`)

| Gọi tắt | Email | Vai trò | Dùng để |
|---|---|---|---|
| **AD** | `admin@dau.edu.vn` | Quản trị viên | Phần B, H |
| **QL** | `quanly.nguyen@dau.edu.vn` | Người quản lý + tham gia | Tạo sự kiện, chạy check-in |
| **SV** | `sv.2100000001@dau.edu.vn` | Người tham gia | Người **không** có khuôn mặt → check-in thủ công |
| **KH** | `khach01@truong-ngoai.test` | Người tham gia (ngoài trường) | Bị chặn ở sự kiện nội bộ |
| **KHOA** | `khoa.taikhoan@dau.edu.vn` | Đã bị khóa | Thử đăng nhập bị chặn |
| **TAM** | `tamthoi.doimatkhau@dau.edu.vn` | Mật khẩu tạm | Bị bắt đổi mật khẩu |
| **ANH** | tự tạo ở TC-03 | Người tham gia | **Chính anh** — người có khuôn mặt, đứng trước webcam |
| **QL2** | Admin tạo ở TC-11 | Sẽ được cấp quyền quản lý | Đổi người quản lý (TC-71) |

> Nếu đăng nhập seed báo sai mật khẩu: trong `backend/` chạy `.venv\Scripts\python.exe -m app.commands.seed`
> (chạy lại an toàn, không tạo trùng).

### 1.4. Các sự kiện sẽ tạo ở phần C

| Gọi tắt | Tên | Giờ | Đối tượng | Số chỗ | Dùng để |
|---|---|---|---|---|---|
| **E1** | `TEST-Hội thảo` | bắt đầu **bây giờ + 20 phút**, kết thúc **+ 3 tiếng** | Công khai | **2** | Xác minh giấy tờ, check-in thủ công, xác nhận, sửa kết quả |
| **E2** | `TEST-Workshop` | như E1 | Công khai | để trống (không giới hạn) | Check-in khuôn mặt thành công |
| **E3** | `TEST-Nội bộ` | bắt đầu **ngày mai** | Nội bộ trường | 30 | Nút "Mở phiên" bị khóa vì quá sớm, chặn khách ngoài trường, đổi người quản lý |
| **E4** | `TEST-Nháp` | ngày mai | Công khai | 30 | Để nguyên bản nháp — không hiện ra ngoài |

---

## A — Công khai và tài khoản

### TC-01 · Danh sách sự kiện công khai (MH-05) — chưa đăng nhập
1. Cửa sổ ẩn danh, mở `https://localhost:5173/events`.
2. Bấm bộ lọc **Thời gian: Sắp diễn ra**, **Địa điểm: …**.
- [ ] Thấy danh sách sự kiện đã công bố, mỗi thẻ có tên, giờ, địa điểm, số chỗ.
- [ ] Sự kiện nội bộ có nhãn **"Nội bộ trường"**.
- [ ] Lọc xong danh sách đổi theo; lọc không ra gì thì hiện *"Không có sự kiện nào khớp bộ lọc."*
- [ ] **Không** thấy sự kiện bản nháp.

### TC-02 · Chi tiết sự kiện khi chưa đăng nhập (MH-06)
1. Bấm **Xem chi tiết** một sự kiện công khai.
2. Bấm **Đăng ký** (chưa đăng nhập).
- [ ] Trang chi tiết có giờ, địa điểm, đối tượng, số chỗ, hạn đăng ký, người quản lý.
- [ ] Bấm **Đăng ký** → mở **trang đăng ký** `/dk/<id sự kiện>` (người của trường đăng nhập, khách điền biểu mẫu). Kiểm ở nhóm J.

### TC-03 · Tạo tài khoản (MH-02) — tạo tài khoản **ANH**
1. Ở `/login` bấm **Tạo tài khoản**.
2. Thử bấm **Tạo tài khoản** khi để trống; thử mật khẩu ngắn; thử "Nhập lại mật khẩu" khác.
3. Điền thật: Họ và tên của anh, email **`<tên-anh>.test@dau.edu.vn`** (email chưa dùng), mật khẩu ≥ 8 ký tự,
   Đơn vị `Khoa Công nghệ thông tin`. Số điện thoại để trống.
- [ ] Để trống / sai → báo lỗi ngay dưới ô, không gửi.
- [ ] Tạo xong chuyển sang màn **Xác nhận email**.
- [ ] Tạo lại bằng **chính email đó** → báo email đã tồn tại.

### TC-04 · Xác nhận email (MH-03)
1. Nhìn **cửa sổ terminal backend**: có dòng `[DEV MAIL] Verification code for <email>: 123456` (6 số).
2. Nhập **sai** mã trước → rồi nhập đúng mã.
3. (Tuỳ chọn) bấm **Gửi lại mã** → phải chờ 60 giây mới gửi lại được.
- [ ] Sai mã → báo lỗi, không qua.
- [ ] Đúng mã → *"Email đã được xác nhận"* → **Tiếp tục** vào trang người tham gia.
- [ ] Màn **không** còn dòng *"mã hiện trong công cụ dev ở góc dưới màn hình"* (câu này chỉ đúng với chế độ mock,
  đã bỏ ngày 26/10 cùng đợt tối giản chữ).

### TC-05 · Đăng nhập: sai mật khẩu, tài khoản khóa, mật khẩu tạm (MH-01)
1. Đăng nhập **SV** với mật khẩu sai.
2. Đăng nhập **KHOA** / `123456`.
3. Đăng nhập **TAM** / `123456`.
- [ ] Sai mật khẩu → *"Đăng nhập không thành công."*, không nói rõ là sai email hay sai mật khẩu.
- [ ] KHOA → bị chặn với *"Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."*
- [ ] TAM → vào được nhưng **bị giữ ở màn Đổi mật khẩu** với khung *"Bạn đang dùng mật khẩu tạm"*;
  bấm menu khác cũng không đi được.

### TC-06 · Đổi mật khẩu (MH-04)
1. Vẫn là **TAM**: nhập mật khẩu hiện tại `123456`, mật khẩu mới `Test@2026`, nhập lại → **Đổi mật khẩu**.
2. Đăng nhập lại TAM bằng `Test@2026`.
- [ ] Trước khi bấm đã thấy cảnh báo *"Sau khi đổi mật khẩu, bạn sẽ được đăng xuất…"*.
- [ ] Đổi xong bị đăng xuất, màn đăng nhập hiện *"Mật khẩu đã được đổi, vui lòng đăng nhập lại"*.
- [ ] Đăng nhập bằng mật khẩu mới vào thẳng trang người tham gia.

---

## B — Quản trị viên: tài khoản

Cửa sổ thường, đăng nhập **AD**.

### TC-10 · Tổng quan (MH-10)
- [ ] Thấy 6 ô số liệu: sự kiện đã công bố, người tham gia, hồ sơ khuôn mặt hợp lệ, hồ sơ chờ xác minh,
  phiên đang mở, tỷ lệ check-in thủ công. Có dòng *"Số liệu tính lúc …"*.

### TC-11 · Tạo tài khoản hộ (MH-11) — tạo **QL2**
1. **Tài khoản** → **Thêm tài khoản**.
2. Họ tên `QL2 Thử nghiệm`, email `ql2.test@dau.edu.vn`, đơn vị `Phòng Đào tạo`, vai trò **Người tham gia**.
3. **Cuộn xuống trong hộp thoại**: ô **Lý do** (bắt buộc, ≥ 5 ký tự) → `Tạo tài khoản thử nghiệm quản lý`.
- [ ] Ô Vai trò chỉ có **Người tham gia** và **Quản trị viên** (người quản lý phải cấp quyền sau).
- [ ] Nút **Thêm tài khoản** khóa cho tới khi có lý do.
- [ ] Tạo xong hiện hộp **Mật khẩu tạm** (chỉ hiện một lần) → bấm **Sao chép**, dán ra Notepad giữ lại → **Tôi đã sao chép**.

### TC-12 · Cấp quyền người quản lý (MH-11)
1. Dòng **QL2** → **Cấp quyền quản lý** → nhập lý do → xác nhận.
- [ ] Vai trò QL2 đổi thành người quản lý sự kiện; có thông báo *"Đã cập nhật quyền người quản lý"*.
- [ ] Dòng **Quản trị viên Hệ thống** có nhãn **"Bạn"**, không cấp/thu quyền được cho admin.

### TC-13 · Khóa / mở khóa (MH-11)
1. Khóa **KH** (có lý do) → mở cửa sổ ẩn danh đăng nhập KH.
2. Quay lại **Mở khóa** KH (có lý do).
- [ ] KH bị khóa thì không đăng nhập được; mở khóa xong đăng nhập lại được.
- [ ] Không có cách tự khóa chính tài khoản admin đang đăng nhập.

### TC-14 · Cấp lại mật khẩu (MH-11)
1. Dòng **SV** → **Cấp lại mật khẩu** (có lý do) → ghi lại mật khẩu tạm.
2. Ẩn danh đăng nhập SV bằng mật khẩu tạm → bị bắt đổi → đổi về một mật khẩu anh nhớ (ví dụ `Test@2026`).
- [ ] SV có nhãn **Mật khẩu tạm** trong danh sách cho tới khi đổi xong.
- [ ] Từ đây trong kịch bản, **SV dùng mật khẩu mới** này.

### TC-15 · Tìm kiếm và lọc (MH-11)
- [ ] Ô tìm theo họ tên / email lọc đúng.
- [ ] Lọc **Tất cả vai trò** → chọn từng vai trò lọc đúng.
- [ ] Bật **Chưa đổi mật khẩu lần đầu** → chỉ còn tài khoản đang dùng mật khẩu tạm (QL2).

---

## C — Người quản lý: tạo và công bố sự kiện

Cửa sổ thường, đăng nhập **QL**. Ghi lại **giờ hiện tại** trước khi bắt đầu.

### TC-20 · Sự kiện tôi quản lý (MH-20)
- [ ] Thấy bảng sự kiện của QL (mã, tên, giờ, địa điểm, trạng thái, số đăng ký, phiên check-in).

### TC-21 · Tạo sự kiện — kiểm lỗi nhập (MH-21)
1. **Tạo sự kiện**. Để trống tên, bấm **Tạo bản nháp**.
2. Đặt **Kết thúc trước Bắt đầu**; đặt **Hạn đăng ký sau Kết thúc**.
- [ ] Mỗi lỗi báo ngay dưới đúng ô, không tạo được.

### TC-22 · Tạo 4 sự kiện E1–E4 (MH-21)
Tạo lần lượt theo bảng ở mục 1.4. Hạn đăng ký của E1, E2 **đặt bằng giờ kết thúc**.
- [ ] Mỗi lần tạo xong: *"Đã tạo bản nháp"*, chuyển sang trang chi tiết, trạng thái **Bản nháp**.
- [ ] Bản nháp có dòng *"Bản nháp chưa công bố nên chưa ai đăng ký được."* và nút mở phiên khóa kèm chữ
  *"Công bố sự kiện trước khi mở phiên check-in."*

### TC-23 · Công bố (MH-22)
1. Ở chi tiết **E1, E2, E3** bấm **Công bố** → xác nhận. **E4 để nguyên.**
- [ ] Trạng thái thành **Đã công bố**; mở cửa sổ ẩn danh `/events` thấy E1, E2, E3 — **không** thấy E4.
- [ ] Ở **E3** (bắt đầu ngày mai), nút mở phiên **khóa kèm lý do** *"Mở được từ HH:mm — 30 phút trước giờ bắt đầu."*
- [ ] Ở **E1** (bắt đầu sau 20 phút), nút **Mở phiên check-in** bấm được. **Chưa bấm.**

### TC-24 · Sửa sự kiện sau khi công bố (MH-21)
1. **E3** → **Sửa** → đổi **giờ bắt đầu** lùi 1 tiếng → **Lưu**.
- [ ] Hiện hộp *"Vì sao đổi thời gian hoặc địa điểm?"* — bắt buộc lý do mới lưu được.
2. Sửa **mô tả** (không đổi giờ, địa điểm) → Lưu.
- [ ] Lần này **không** hỏi lý do.

---

## D — Người tham gia: đăng ký và hồ sơ khuôn mặt

### TC-30 · Đăng ký sự kiện (MH-06)
1. Ẩn danh, đăng nhập **ANH** → `/events` → **E1** → **Đăng ký**. Làm tương tự với **E2**.
2. Đăng xuất, đăng nhập **SV** → đăng ký **E1**.
- [ ] Đăng ký xong hiện *"Đã đăng ký thành công"* + giờ đăng ký; số chỗ E1 thành **2 / 2**.
- [ ] Trên danh sách sự kiện có nhãn **"Bạn đã đăng ký"**.

### TC-31 · Hết chỗ, nội bộ, hủy đăng ký (MH-06)
1. Đăng nhập **KH** → **E1**.
- [ ] Nút Đăng ký khóa kèm *"Sự kiện đã đủ chỗ…"*.
2. KH → **E3** (nội bộ).
- [ ] Nút khóa kèm *"Sự kiện nội bộ trường: chỉ tài khoản email @dau.edu.vn đăng ký được."*
3. Đăng nhập **SV** → **E1** → **Hủy đăng ký** → xác nhận → rồi **Đăng ký** lại.
- [ ] Hủy xong số chỗ về 1 / 2; đăng ký lại được.
4. Đăng nhập **AD** → mở một sự kiện công khai.
- [ ] Hiện *"Tài khoản quản trị viên không tham gia sự kiện."*, không có nút Đăng ký.

### TC-32 · Trang chính người tham gia (MH-30)
Đăng nhập **ANH** → trang chính.
- [ ] *"Xin chào, <tên>"*; mục **Sự kiện sắp tới đã đăng ký** có E1, E2.
- [ ] Ô **Hồ sơ khuôn mặt** báo chưa có hồ sơ hợp lệ, có nút **Mở hồ sơ khuôn mặt**.

### TC-33 · Gửi khuôn mặt bằng **Tải ảnh lên** (MH-31)
Chuẩn bị: một **ảnh chân dung của chính anh** (JPG/PNG, < 5 MB, chính diện, rõ mặt).
1. **Hồ sơ khuôn mặt** → **Gửi khuôn mặt**.
2. Bảng đồng ý: thử bấm **Tiếp tục** khi **chưa tick** → rồi tick ô đồng ý → **Tiếp tục**.
3. Chọn **Tải ảnh lên** → **Chọn ảnh từ máy** → xem lại ảnh → **Gửi**.
- [ ] Ô đồng ý **không tick sẵn**; chưa tick thì không đi tiếp. Nêu đủ: mục đích, dữ liệu thu, ai xem, thời hạn lưu, cách xóa.
- [ ] Màn chọn cách gửi có câu *"Tải ảnh lên thì hồ sơ cần ban tổ chức đối chiếu giấy tờ…"*.
- [ ] Chọn file không phải ảnh / ảnh > 5 MB → báo lỗi rõ.
- [ ] Gửi xong: *"Đã gửi — hồ sơ đang chờ xác minh"*; trạng thái **Chờ xác minh**.
- [ ] Trang chính (MH-30) báo hồ sơ đang chờ xác minh.

> Ảnh không có mặt / nhiều người / mờ → bị từ chối với lý do cụ thể và *"hệ thống không lưu gì"*. Thử nếu muốn.

---

## E — Tại sự kiện: màn hình check-in (cần webcam)

Đợi tới lúc **giờ hiện tại ≥ giờ bắt đầu E1 − 30 phút** (tức là ngay, vì E1 bắt đầu sau 20 phút).
Cửa sổ thường: **QL**. Người đứng trước webcam: **anh**.

### TC-40 · Chi tiết sự kiện: danh sách đăng ký (MH-22)
QL → **E1**.
- [ ] Bảng đăng ký có ANH và SV với cột **Hồ sơ khuôn mặt** chỉ hiện **trạng thái** (không ảnh).
- [ ] Có khung báo trước *"1 người đăng ký đang 'Chờ xác minh'"* (là ANH).

### TC-41 · Mở phiên (MH-22 → MH-23)
1. **Mở phiên check-in** → xác nhận. Cho phép trình duyệt dùng camera.
- [ ] Chuyển sang màn check-in: camera bên trái, banner *"Mời bạn tiếp theo đứng vào khung"*, bên phải
  có **5 lượt gần nhất**, khung **Chờ xác minh**, danh sách *Đã check-in / Chưa check-in*.
- [ ] Từ chối quyền camera (thử ở lần khác) → có thông báo rõ, không trắng màn.

### TC-42 · Xác nhận tại sự kiện — **Không đúng người** (MH-23)
1. Anh đứng vào giữa khung, nhìn thẳng → làm theo thử thách (chớp mắt / quay đầu).
- [ ] Banner *"Chào <tên anh> — mời gặp ban tổ chức để xác nhận"*.
- [ ] Tên anh hiện trong khung **Chờ xác minh**; **chưa** vào danh sách Đã check-in.
- [ ] Banner chỉ có **họ tên + đơn vị** — không email, không số điện thoại, không MSSV.
2. Bấm tên anh trong khung Chờ xác minh → **Không đúng người** → nhập lý do → xác nhận.
- [ ] *"Đã ghi 'Không đúng người' — không ghi nhận check-in"*; anh vẫn ở *Chưa check-in*.
- [ ] Ẩn danh (ANH) → Hồ sơ khuôn mặt về **Chưa có hồ sơ**.

### TC-43 · Xác nhận tại sự kiện — **Xác nhận đúng người** (MH-31 → MH-23)
1. ANH tải ảnh lên lại (như TC-33) → **Chờ xác minh**.
2. Đứng trước camera → thử thách → vào khung Chờ xác minh → QL bấm **Xác nhận đúng người**.
- [ ] *"Đã xác nhận — ghi nhận check-in bằng khuôn mặt"*; anh vào **Đã check-in** với nhãn nguồn **Khuôn mặt**.
- [ ] Hồ sơ của ANH thành **Hợp lệ**.
3. Bước ra rồi đứng vào lại.
- [ ] Banner tông **xám trung tính** *"<tên> — đã check-in lúc HH:mm"* — **không** xanh, **không** thêm dòng mới.

### TC-44 · Check-in thủ công (MH-23)
1. QL bấm **Check-in thủ công** (hoặc bấm tên **SV** trong *Chưa check-in*).
2. Thử bấm **Ghi nhận** khi chưa chọn nguyên nhân / chưa nhập lý do.
3. Chọn nguyên nhân **Chưa có hồ sơ khuôn mặt**, lý do `SV chưa gửi khuôn mặt` → **Ghi nhận**.
- [ ] Thiếu nguyên nhân hoặc lý do → không ghi được.
- [ ] SV vào *Đã check-in* với nhãn **Thủ công** (khác hẳn nhãn Khuôn mặt: viền đứt, biểu tượng khác).

### TC-45 · Tạm dừng / kết thúc phiên (MH-23)
1. Bấm **Tạm dừng** (hoặc phím **Space**) → **Tiếp tục**.
- [ ] Tạm dừng thì banner *"Đang tạm dừng"*, không nhận diện; tiếp tục chạy lại.
2. **Kết thúc phiên** → xác nhận.
- [ ] Camera tắt (đèn webcam tắt), chuyển sang màn kết quả.

### TC-46 · Gửi khuôn mặt bằng **Chụp trực tiếp** + check-in thành công (MH-31 → MH-23, sự kiện E2)
1. QL → **E2** → **Mở phiên check-in**. *(ANH đã đăng ký E2 ở TC-30.)*
2. ANH → Hồ sơ khuôn mặt → **Gửi lại khuôn mặt** → đồng ý → **Chụp trực tiếp (khuyến khích)** → làm thử thách
   → **Chụp ảnh** → xem lại (thử **Chụp lại** một lần) → **Gửi**.
- [ ] Phải qua thử thách mới tới bước chụp; ảnh xem lại đúng ảnh vừa chụp.
- [ ] Gửi xong: *"Đã gửi — hồ sơ hợp lệ"* (**không** qua chờ xác minh).
3. Đứng trước camera ở màn check-in E2 → làm thử thách.
- [ ] Banner **xanh** *"Đã check-in"* + tên + đơn vị, giữ **ít nhất 3 giây**; tên vào **5 lượt gần nhất** và không tự mất.

### TC-47 · Người chưa đăng ký đứng trước camera (MH-23)
1. QL tạo nhanh một sự kiện **E5** (giờ như E1, công khai), công bố, mở phiên — **ANH không đăng ký E5**.
2. Anh đứng trước camera ở E5.
- [ ] Banner *"Bạn chưa đăng ký sự kiện này, gặp ban tổ chức"* — **không** hiện tên anh.
3. Kết thúc phiên **E2**. **Giữ phiên E5 đang mở** — TC-71 cần một sự kiện có phiên đang mở (phiên đã đóng
   thì không mở lại được, mỗi sự kiện chỉ một phiên).

---

## F — Sau sự kiện: kết quả, xác nhận, sửa, thống kê

QL, sự kiện **E1**.

### TC-50 · Rà soát và xác nhận (MH-24)
1. Chi tiết E1 → **Kết quả check-in**.
- [ ] Khung *"Rà soát trước khi xác nhận"*; bảng có ANH (Có mặt · Khuôn mặt) và SV (Có mặt · Thủ công).
2. **Xác nhận danh sách** → đọc tóm tắt → xác nhận.
- [ ] Khung đổi thành *"Danh sách đã được xác nhận lúc …"*.

### TC-51 · Sửa kết quả sau khi xác nhận + lịch sử (MH-24)
1. Dòng **ANH** → **Sửa** → đổi trạng thái sang **Vắng** → *Vì sao sửa?* chọn **Rời sự kiện sau khi check-in**
   → nhập lý do → **Lưu thay đổi**.
- [ ] Không có lý do thì không lưu được; lưu xong dòng có nhãn **Đã sửa**.
2. Bấm **Lịch sử** ở dòng đó.
- [ ] Thấy giá trị cũ → mới, người sửa, thời điểm, lý do, "Vì sao sửa".

### TC-52 · Thống kê và xuất CSV (MH-25)
1. Menu **Thống kê & xuất danh sách** → chọn **E1**.
- [ ] Số đăng ký, có mặt, tỷ lệ thủ công, bảng nguyên nhân thủ công, danh sách tham gia.
2. **Xuất danh sách** → mở file CSV bằng **Excel**.
- [ ] Tiếng Việt **không lỗi font**; cột MSSV giữ nguyên dạng số đầy đủ (không thành `2.1E+09`).

---

## G — Người tham gia xem lại

### TC-60 · Lịch sử tham gia (MH-32)
ANH → **Lịch sử tham gia**.
- [ ] Có E1, E2 (các sự kiện đã đóng phiên), mới nhất trước.
- [ ] Bấm dòng **E1** → mở rộng chi tiết: trạng thái **Vắng**, câu *"Kết quả này đã được người quản lý điều chỉnh sau khi xác nhận danh sách."*

---

## H — Quản trị viên: sự kiện, hồ sơ khuôn mặt, nhật ký

Đăng nhập **AD**.

### TC-70 · Tất cả sự kiện (MH-12)
- [ ] Thấy mọi sự kiện **kể cả bản nháp E4**; tìm kiếm theo mã / tên / người quản lý chạy đúng.
- [ ] Admin **không** có nút sửa nội dung sự kiện — chỉ có **Đổi người quản lý**.

### TC-71 · Đổi người quản lý (MH-12)
1. Nút **Đổi** chỉ khóa trong 2 trường hợp, luôn kèm lý do bằng chữ:
- [ ] Sự kiện **đã kết thúc** (ví dụ sự kiện seed *Triển lãm Đồ án Tốt nghiệp…*) → *"Sự kiện đã kết thúc"*.
- [ ] **E5** (phiên vẫn đang mở từ TC-47) → *"Phiên đang mở — đóng phiên trước"*. Kiểm xong, QL vào màn
  check-in E5 bấm **Kết thúc phiên**.
- [ ] **E1** (chưa kết thúc, phiên đã đóng) thì nút **Đổi** bấm được — đúng thiết kế, không phải lỗi.
2. Dòng **E3** → **Đổi** → chọn **QL2** → lý do → xác nhận.
- [ ] *"Đã đổi người quản lý"*; cửa sổ ẩn danh đăng nhập **QL2** (mật khẩu tạm ở TC-11 → đổi mật khẩu) thấy **E3**
  trong *Sự kiện tôi quản lý*; **QL** không còn thấy E3.

### TC-72 · Thu quyền người quản lý (MH-11)
1. **Tài khoản** → **QL2** → **Thu quyền quản lý**.
- [ ] Bị chặn vì QL2 còn quản lý E3 chưa kết thúc (có thông báo rõ).
2. Đổi E3 về lại **QL** (như TC-71), rồi thu quyền QL2 lại.
- [ ] Lần này thu được.

### TC-73 · Hồ sơ khuôn mặt (MH-13)
1. **Hồ sơ khuôn mặt** → lọc trạng thái, tìm theo tên.
- [ ] Chỉ có **trạng thái** — không ảnh, không vector, không nút tải ảnh.
- [ ] Tab **Chờ xác minh** (nếu có người đang chờ) — admin chỉ xem và vô hiệu hóa, **không** có nút duyệt.
2. Dòng **ANH** → **Vô hiệu hóa** → lý do.
- [ ] ANH (ẩn danh) → Hồ sơ khuôn mặt: *"Hồ sơ đang bị quản trị viên vô hiệu hóa nên chưa gửi lại được…"*.
3. Dòng **ANH** → **Xóa dữ liệu** → gõ **sai** email trước, rồi gõ đúng email → lý do.
- [ ] Gõ sai email thì nút khóa; xóa xong trạng thái về **Chưa có hồ sơ**.

### TC-74 · Nhật ký (MH-14)
1. **Audit Log** → lọc theo vai trò, hành động, khoảng thời gian; tìm theo tên.
- [ ] Có đủ các thao tác anh vừa làm: tạo tài khoản, cấp/thu quyền, khóa, cấp lại mật khẩu, tạo/công bố/sửa
  sự kiện, đổi người quản lý, mở/đóng phiên, check-in thủ công, xác nhận, sửa kết quả, xác minh giấy tờ, xuất danh sách,
  vô hiệu hóa/xóa hồ sơ.
2. Mở dòng **Sửa kết quả check-in** (từ TC-51).
- [ ] Chi tiết hiện **Giá trị thay đổi** (cũ → mới) — **không** báo *"Không tìm thấy lịch sử thay đổi"*.
- [ ] Không có nút sửa / xóa / xuất nhật ký.

---

## I — Phân quyền, lỗi, điều hướng

### TC-80 · Sai vai trò → trang 403 (MH-07)
- [ ] **SV** gõ thẳng `/admin` → trang **403** (không im lặng chuyển trang).
- [ ] **SV** gõ `/organizer` → 403.
- [ ] **QL** gõ `/admin` → 403.
- [ ] **AD** gõ `/participant` → 403.
- [ ] Chưa đăng nhập gõ `/organizer` → về `/login`; đăng nhập xong quay lại đúng trang đó.

### TC-81 · Trang không tồn tại (MH-07)
- [ ] Gõ `/abc-xyz` → trang **404**, có đường quay về.

### TC-82 · Backend tắt → không trắng màn
1. Ở cửa sổ terminal backend bấm `Ctrl + C` (tắt backend). Trên web, mở một trang danh sách bất kỳ.
- [ ] Hiện khung lỗi *"Không tải được …"* kèm nút **Thử lại** — không trắng màn, không treo.
2. Bật lại backend → bấm **Thử lại**.
- [ ] Dữ liệu hiện lại bình thường.

### TC-83 · Giữ đăng nhập khi tải lại trang
- [ ] Đang đăng nhập bất kỳ vai trò nào, bấm `F5` → vẫn đăng nhập, ở đúng trang cũ.
- [ ] Đăng xuất → bấm nút **Back** của trình duyệt → không xem lại được trang cần đăng nhập.

### TC-84 · Màn hẹp (thu nhỏ cửa sổ hoặc `F12` → chế độ điện thoại)
- [ ] Dưới khoảng 990px chiều rộng: menu trái ẩn, có nút **☰** trên thanh tiêu đề, bấm mở menu trượt.
- [ ] Màn check-in ở chế độ điện thoại: camera trên, banner dưới, danh sách bên cạnh ẩn.

---

## J — Đăng ký qua link / mã QR (docs/05 v0.2, MH-08) — không mã email

Dùng sự kiện **E2** (công khai, đang nhận đăng ký).

### TC-90 · Khối "Link đăng ký" (MH-22)
QL → chi tiết **E2**.
- [ ] Có khối **Link đăng ký**: mã QR, ô link kết thúc bằng `/dk/<id E2>`, nút **Sao chép link**, **Tải mã QR**, **Mở biểu mẫu**.
- [ ] **Tải mã QR** → tải về file `QR-dang-ky-<mã sự kiện>.png`.
- [ ] Chi tiết **E4** (bản nháp) → **không** có khối Link đăng ký.

### TC-91 · Khách ngoài trường — email mới (MH-08)
1. Cửa sổ ẩn danh, thu hẹp như điện thoại (khoảng 390px). Mở link vừa sao chép.
2. Bấm **Gửi đăng ký** khi để trống.
3. Điền: họ tên `Khách QR Thử`, email **`khach.<giờ phút>@truong-ngoai.test`** (email chưa dùng), đơn vị `Công ty Thử` → **Gửi đăng ký**.
- [ ] Mở link không cần đăng nhập; trên cùng có tên, giờ, địa điểm của E2.
- [ ] Có hai phần: **Người của trường** (nút *Đăng nhập để đăng ký*) và **Khách ngoài trường** (biểu mẫu). **Không** có bước nhập mã email.
- [ ] Để trống → báo lỗi dưới từng ô.
- [ ] Gửi xong → **"Đã đăng ký thành công"**, ghi rõ ảnh **không bắt buộc**, nút **Gửi ảnh khuôn mặt** và **Để sau**.
4. Bấm **Gửi ảnh khuôn mặt**.
- [ ] Sang **Hồ sơ khuôn mặt của tôi**, **không** bị chặn "Cần xác nhận email trước"; có nút **Gửi khuôn mặt**.
5. *(Cần ảnh chân dung thật của chính người thử — Antigravity BỎ QUA bước này.)* Đồng ý → Tải ảnh lên hoặc Chụp trực tiếp → Gửi.
- [ ] Hồ sơ **"Chờ xác minh"** — kể cả chụp trực tiếp.
- [ ] AD → **Hồ sơ khuôn mặt** → tab **Chờ xác minh**: dòng của khách có lý do **"Khách tự đăng ký"**.

### TC-92 · Người của trường — đăng nhập từ link
1. Ẩn danh, mở link E2, bấm **Đăng nhập để đăng ký** → đăng nhập **KH** (hoặc tài khoản trường chưa đăng ký E2).
- [ ] Đăng nhập xong **quay lại đúng link E2**, thấy *"Đăng ký bằng tài khoản …"* + nút **Đăng ký**, **không** có biểu mẫu, **không** hỏi ảnh.
2. Bấm **Đăng ký**.
- [ ] *"Đã đăng ký thành công"*.

### TC-93 · Khách gõ email của tài khoản trường
1. Ẩn danh, mở link E2, phần khách điền email của **SV** → **Gửi đăng ký**.
- [ ] Báo ngay dưới ô email: *"Email này đã có tài khoản — đăng nhập để đăng ký."*, **không** đăng ký hộ.

### TC-94 · Khách quay lại lần sau
1. Ẩn danh, mở link **E1** (còn chỗ thì dùng E1, hết chỗ thì dùng một sự kiện công khai khác), điền **đúng email khách ở TC-91** → **Gửi đăng ký**.
- [ ] *"Đã đăng ký thành công"* nhưng **không** tự đăng nhập (không có nút *Gửi ảnh khuôn mặt*).
2. Gửi lại lần nữa cùng sự kiện.
- [ ] *"Bạn đã đăng ký sự kiện này"*, không đăng ký trùng.

### TC-95 · Sự kiện không nhận khách / không nhận đăng ký
- [ ] Mở link **E3** (nội bộ) khi chưa đăng nhập → chỉ có *"Sự kiện nội bộ trường: đăng nhập bằng tài khoản @dau.edu.vn…"* + nút đăng nhập, **không** có biểu mẫu khách.
- [ ] Mở `/dk/<id E1>` khi E1 đã đủ chỗ → *"Sự kiện không nhận đăng ký"* + lý do đủ chỗ.
- [ ] Mở `/dk/<id E4>` (bản nháp) → *"Không tìm thấy sự kiện"*.

### TC-96 · Đặt mật khẩu cho tài khoản khách (tuỳ chọn)
1. Vẫn phiên khách ở TC-91 → trang chính có dòng *"Bạn chưa đặt mật khẩu…"* → **Đặt mật khẩu**.
- [ ] Form **không** hỏi mật khẩu hiện tại. Đặt `Test@2026` → về trang chính, dòng nhắc biến mất.
- [ ] Đăng xuất, đăng nhập bằng email khách + `Test@2026` → đăng nhập được.

---

## Phần cuối — Dọn dẹp sau khi test

- [ ] ANH tự xóa dữ liệu khuôn mặt (nếu chưa xóa ở TC-73).
- [ ] Không cần xóa sự kiện / tài khoản test — chúng chỉ nằm trong CSDL dev trên máy anh, không lên git.
  (Nhật ký thao tác thì **không xóa được** — đúng thiết kế.)

---

## Mẫu báo lỗi (gửi Claude từng lỗi một)

```
Mã ca:      TC-xx, bước y
Vai trò:    (AD / QL / SV / ANH …)
Mong đợi:   (dòng [ ] trong kịch bản)
Thực tế:    (thấy gì — chép nguyên văn thông báo nếu có)
Ảnh:        (chụp cả cửa sổ trình duyệt, có thanh địa chỉ)
Console:    (nếu được: F12 → Console, chụp các dòng đỏ)
```

Báo **từng lỗi một**, sửa xong lỗi này mới sang lỗi khác — theo đúng cách làm của đồ án.
