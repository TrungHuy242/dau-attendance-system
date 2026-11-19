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
| **Người tham gia** | Sinh viên, giảng viên, khách ngoài trường | Dùng tài khoản trường cấp (khách: đăng ký qua link), gửi khuôn mặt một lần, đăng ký sự kiện, check-in trước camera, xem lịch sử. |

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
# Cửa sổ terminal 1 — backend (giữ cửa sổ này mở)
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

> **Sinh viên đăng nhập bằng MSSV, không bằng email** (docs/06 v0.2). KHOA = `2100000099`, TAM = `2100000088`.
> Quản trị viên, người quản lý, khách: đăng nhập bằng email.

| Gọi tắt | Email | Vai trò | Dùng để |
|---|---|---|---|
| **AD** | `admin@dau.edu.vn` | Quản trị viên | Phần B, H |
| **QL** | `quanly.nguyen@dau.edu.vn` | Người quản lý + tham gia | Tạo sự kiện, chạy check-in |
| **SV** | đăng nhập `2100000001` (email `sv.2100000001@dau.edu.vn`) | Người tham gia | Người **không** có khuôn mặt → check-in thủ công |
| **KH** | `khach01@truong-ngoai.test` | Người tham gia (ngoài trường) | Bị chặn ở sự kiện nội bộ |
| **KHOA** | `khoa.taikhoan@dau.edu.vn` | Đã bị khóa | Thử đăng nhập bị chặn |
| **TAM** | `tamthoi.doimatkhau@dau.edu.vn` | Mật khẩu tạm | Bị bắt đổi mật khẩu |
| **ANH** | AD cấp ở TC-03 (`<tên-anh>_2251229999@dau.edu.vn`) | Người tham gia | **Chính anh** — người có khuôn mặt, đứng trước webcam |
| **AN** | đăng nhập `2251220001` | Người tham gia | Seed dạng trường cấp: mật khẩu là MSSV `2251220001`, bị bắt đổi lần đầu |
| **QL2** | Admin tạo ở TC-11 | Sẽ được cấp quyền quản lý | Đổi người quản lý (TC-71) |
| **VH** | `quanly.vanhanh@dau.edu.vn` | Người quản lý, **Nhóm Quản lý sự kiện** của SK-<năm>-001 | Phần K: mở phiên, đứng camera, check-in thủ công |
| **MK** | `quanly.moikhach@dau.edu.vn` | Người quản lý, **Nhóm Mời khách** của SK-<năm>-001 | Phần K: khách mời, quà, xuất danh sách liên hệ |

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

### TC-03 · Quản trị viên cấp tài khoản cho **ANH** bằng file CSV (MH-11, docs/06)
> Ở trường không tự tạo tài khoản: nhà trường cấp, **tên đăng nhập là MSSV**, mật khẩu ban đầu cũng là MSSV.
> Dùng MSSV **giả** cho bài test, ví dụ `2251229999` — không dùng MSSV thật.
1. Mở Notepad, gõ rồi lưu thành `ds.csv` (chọn Encoding **UTF-8**):
   ```
   Họ tên,Đơn vị,MSSV
   <Họ tên anh>,Khoa Công nghệ thông tin,2251229999
   Người Sai,Khoa Kiến trúc,225122
   ```
2. Đăng nhập **AD** → **Tài khoản** → **Nhập danh sách** → **Chọn file CSV** → chọn `ds.csv`.
- [ ] Bảng xem trước hiện *"2 dòng · 1 dòng lỗi"*, cột Email hiện email tự sinh; dòng 3 báo *"MSSV gồm 10 chữ số"*; nút **Tạo 2 tài khoản** bị khóa.
3. Xóa dòng `Người Sai` trong file, lưu, bấm **Chọn file khác** → chọn lại. Nhập lý do `Cấp tài khoản thử nghiệm` → **Tạo 1 tài khoản**.
- [ ] Hiện *"Đã tạo 1 tài khoản"* kèm *"Sinh viên đăng nhập bằng MSSV, mật khẩu ban đầu là MSSV…"*.
- [ ] Ô tìm kiếm gõ `2251229999` → ra đúng tài khoản ANH, cột **MSSV** = `2251229999`.
4. Bấm **Nhập danh sách** lần nữa với cùng file → **Tạo 1 tài khoản**.
- [ ] *"Đã tạo 0 tài khoản"*, *"Bỏ qua 1 dòng vì MSSV đã có tài khoản"* — không tạo trùng.
5. (Tuỳ chọn) bấm **Tải file mẫu**, mở bằng Excel → tiếng Việt hiển thị đúng dấu.

### TC-04 · ANH đăng nhập lần đầu bằng MSSV (MH-01 → MH-04)
1. Đăng xuất. Ở `/login`: ô **Tên đăng nhập** gõ **email tự sinh** `<tên cuối>_2251229999@dau.edu.vn`, mật khẩu `2251229999`.
- [ ] Báo *"Tài khoản hoặc mật khẩu không đúng."* — sinh viên **không** đăng nhập bằng email được.
- [ ] Trang đăng nhập **không** có nút / liên kết *"Tạo tài khoản"*; có dòng *"Sinh viên đăng nhập bằng MSSV, lần đầu mật khẩu cũng là MSSV."*
2. Gõ `2251229999` / `2251229999`.
- [ ] Vào được nhưng **bị giữ ở màn Đổi mật khẩu**, khung *"Bạn đang dùng mật khẩu tạm"* nói rõ *"mật khẩu ban đầu (MSSV)"*.
3. Mật khẩu hiện tại `2251229999`, mật khẩu mới tự đặt (≥ 8 ký tự) → **Đổi mật khẩu** → đăng nhập lại bằng `2251229999`
   và mật khẩu mới.
- [ ] Vào thẳng trang người tham gia. Từ giờ **ANH** luôn đăng nhập bằng MSSV.
- [ ] Mở `https://localhost:5173/register` → tự chuyển về trang đăng nhập.

### TC-05 · Đăng nhập: sai mật khẩu, tài khoản khóa, mật khẩu tạm (MH-01)
1. Đăng nhập **SV** với mật khẩu sai.
2. Đăng nhập **KHOA** / `123456`.
3. Đăng nhập **TAM** / `123456`.
- [ ] Sai mật khẩu → *"Tài khoản hoặc mật khẩu không đúng."*, không nói rõ là sai email / MSSV hay sai mật khẩu.
- [ ] KHOA → bị chặn với *"Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."*
- [ ] TAM → vào được nhưng **bị giữ ở màn Đổi mật khẩu** với khung *"Bạn đang dùng mật khẩu tạm"*;
  bấm menu khác cũng không đi được.
4. Đăng nhập **SV** sai mật khẩu **5 lần liên tiếp**, rồi gõ đúng mật khẩu `123456`.
- [ ] Lần gõ đúng vẫn báo *"Tài khoản hoặc mật khẩu không đúng."* (đang khóa 15 phút, BR-49).
5. Đăng nhập **AD** → **Tài khoản** → SV → **Cấp lại mật khẩu**, rồi đăng nhập SV bằng MSSV làm mật khẩu.
- [ ] Vào được ngay, không phải chờ hết 15 phút. Đổi mật khẩu về `123456` hoặc chạy lại seed để các bước sau dùng được.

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
2. **Loại tài khoản** chọn **Giảng viên, cán bộ**. Họ tên `QL2 Thử nghiệm`, email `ql2.test@dau.edu.vn`, đơn vị `Phòng Đào tạo`.
3. **Cuộn xuống trong hộp thoại**: ô **Lý do** (bắt buộc, ≥ 5 ký tự) → `Tạo tài khoản thử nghiệm quản lý`.
- [ ] Ô Loại tài khoản có **Sinh viên**, **Giảng viên, cán bộ**, **Quản trị viên** (người quản lý phải cấp quyền sau).
- [ ] Nút **Thêm tài khoản** khóa cho tới khi có lý do.
- [ ] Email `ql2.test@…` không có MSSV → tạo xong hiện hộp **Mật khẩu tạm** (chỉ hiện một lần) → bấm **Sao chép**, dán ra Notepad giữ lại → **Tôi đã sao chép**.
4. (Tuỳ chọn) **Thêm tài khoản** loại **Sinh viên**, họ tên `Thu Test`, ô **MSSV** `2251229997`: email tự hiện `test_2251229997@dau.edu.vn`.
- [ ] Tạo xong **không** hiện hộp mật khẩu tạm mà báo *"mật khẩu ban đầu là MSSV 2251229997"*.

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
1. Dòng **SV** → **Cấp lại mật khẩu** (có lý do) → báo mật khẩu về MSSV, **không** hiện hộp mật khẩu tạm.
2. Ẩn danh đăng nhập SV bằng MSSV làm mật khẩu → bị bắt đổi → đổi về một mật khẩu anh nhớ (ví dụ `Test@2026`).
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

### TC-25 · Xóa bản nháp (MH-22)
1. **Tạo sự kiện** tên `TEST-Xóa` (giờ bất kỳ) → **Tạo bản nháp**. **Không dùng E4** — E4 còn cần ở phần H và J.
2. Ở chi tiết `TEST-Xóa` bấm **Xóa bản nháp**.
- [ ] Hiện hộp *"Xóa bản nháp này?"* — bấm **Hủy** thì không có gì thay đổi.
3. Bấm lại **Xóa bản nháp** → xác nhận.
- [ ] Hiện *"Đã xóa bản nháp"*, quay về **Sự kiện tôi quản lý**, không còn `TEST-Xóa`.
- [ ] Mở chi tiết **E1** (đã công bố): **không** có nút Xóa bản nháp — sự kiện đã công bố chỉ sửa được.
- [ ] Đăng nhập **QL2** (hoặc Admin): không xóa được sự kiện của QL1.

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
- [ ] Nút khóa kèm *"Sự kiện nội bộ trường: chỉ tài khoản trường cấp đăng ký được."*
3. Đăng nhập **SV** → **E1** → **Hủy đăng ký** → xác nhận → rồi **Đăng ký** lại.
- [ ] Hủy xong số chỗ về 1 / 2; đăng ký lại được.
- [ ] (B11) Sự kiện có phiên **đã xác nhận** mà hạn đăng ký còn: người vắng bấm Hủy đăng ký thì báo *"Phiên check-in đã xác nhận, không hủy đăng ký được."*, tên vẫn còn trong danh sách.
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
2. (Nếu khung *"Chờ xác minh"* còn người) bấm **Kết thúc phiên**.
- [ ] Hộp xác nhận báo *"Còn N người chờ xác minh — kết thúc phiên thì họ phải check-in thủ công."* → bấm **Hủy**.
3. QL mở **Sửa** sự kiện đang có phiên (vd. E1).
- [ ] Ô **Bắt đầu** bị khóa kèm chữ *"Đã mở phiên check-in — không đổi được giờ bắt đầu…"*; sửa **Kết thúc** sớm hơn → báo lỗi dưới ô; kéo dài → lưu được.
4. **Kết thúc phiên** → xác nhận.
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
- [ ] Banner *"Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức"* — **không** hiện tên anh
  (01/11/2026: máy chỉ so trong danh sách đăng ký, không còn câu "Bạn chưa đăng ký sự kiện này").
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

### TC-60 · Sự kiện đã đăng ký (MH-32, đổi tên từ "Lịch sử tham gia" 11/11/2026)
ANH → **Sự kiện đã đăng ký**.
- [ ] Mở sẵn tab **Sắp tới**: mỗi sự kiện chưa kết thúc có nhãn đếm ngược, dòng *"Hủy được đến …"* (quá hạn thì
  *"Đã quá hạn đăng ký, không hủy được nữa."*, không có nút Hủy), nút **Xem chi tiết**, **Thêm vào lịch**, **Hủy đăng ký**.
- [ ] **Thêm vào lịch** → tải file `lich-SK-….ics`, mở trên điện thoại thêm được vào lịch.
- [ ] **Hủy đăng ký** → hộp hỏi lại → *"Đã hủy đăng ký"*, dòng biến mất; sang **Tìm sự kiện** thẻ đó không còn "Bạn đã đăng ký".
- [ ] Trang chính: sự kiện trong 24 giờ tới hiện khung nhắc trên cùng; nút **Xem tất cả (n)** mở tab Sắp tới.
- [ ] Tab **Đã kết thúc**: có E1, E2 (các sự kiện đã đóng phiên), mới nhất trước.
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
  sự kiện, xóa bản nháp, đổi người quản lý, mở/đóng phiên, check-in thủ công, xác nhận, sửa kết quả, xác minh giấy tờ, xuất danh sách,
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

## J — Đăng ký qua link / mã QR (docs/05 v0.3, MH-08) — một biểu mẫu chung, không mã email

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
- [ ] Chỉ **một biểu mẫu** (Họ và tên, Email, Đơn vị, SĐT); nút **Đăng nhập** ở góc phải thanh trên, **không** có khối "Người của trường" giữa trang. **Không** có bước nhập mã email.
- [ ] Để trống → báo lỗi dưới từng ô.
- [ ] Gửi xong → **"Đã đăng ký thành công"**, ghi rõ ảnh **không bắt buộc**, nút **Gửi ảnh khuôn mặt** và **Để sau**.
4. Bấm **Gửi ảnh khuôn mặt**.
- [ ] Sang **Hồ sơ khuôn mặt của tôi**, **không** bị chặn "Tài khoản chưa được xác nhận"; có nút **Gửi khuôn mặt**.
5. *(Cần ảnh chân dung thật của chính người thử — Antigravity BỎ QUA bước này.)* Đồng ý → Tải ảnh lên hoặc Chụp trực tiếp → Gửi.
- [ ] Hồ sơ **"Chờ xác minh"** — kể cả chụp trực tiếp.
- [ ] AD → **Hồ sơ khuôn mặt** → tab **Chờ xác minh**: dòng của khách có lý do **"Khách tự đăng ký"**.

### TC-92 · Người của trường — đăng nhập từ link
1. Ẩn danh, mở link E2, bấm **Đăng nhập** ở góc phải → đăng nhập **SV** bằng MSSV `2100000001` (hoặc tài khoản trường chưa đăng ký E2).
- [ ] Đăng nhập xong **quay lại đúng link E2**, thấy *"Đăng ký bằng tài khoản …"* + nút **Đăng ký**, **không** có biểu mẫu, **không** hỏi ảnh.
2. Bấm **Đăng ký**.
- [ ] *"Đã đăng ký thành công"*.

### TC-93 · Người của trường điền biểu mẫu (không đăng nhập)
1. Ẩn danh, mở link E2, điền email của **ANH** (tài khoản trường) nhưng **họ tên sai** → **Gửi đăng ký**.
- [ ] Báo dưới ô Họ tên: *"Họ tên không khớp với tài khoản trường của email này."*, **không** đăng ký.
2. Sửa họ tên đúng (viết hoa / thường tùy ý) → **Gửi đăng ký**.
- [ ] *"Đã đăng ký thành công"* + *"Đăng ký đã ghi vào tài khoản trường của bạn…"*, **không** hỏi ảnh, **không** tự đăng nhập (góc phải vẫn là nút Đăng nhập).
- [ ] Đăng nhập ANH bằng MSSV → **Trang chính** thấy E2 trong sự kiện đã đăng ký.

### TC-94 · Khách quay lại lần sau
1. Ẩn danh, mở link **E1** (còn chỗ thì dùng E1, hết chỗ thì dùng một sự kiện công khai khác), điền **đúng email khách ở TC-91** → **Gửi đăng ký**.
- [ ] *"Đã đăng ký thành công"* nhưng **không** tự đăng nhập (không có nút *Gửi ảnh khuôn mặt*).
2. Gửi lại lần nữa cùng sự kiện.
- [ ] *"Bạn đã đăng ký sự kiện này"*, không đăng ký trùng.

### TC-95 · Sự kiện không nhận khách / không nhận đăng ký
- [ ] Mở link **E3** (nội bộ) khi chưa đăng nhập → vẫn biểu mẫu, có dòng *"Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp…"*. Điền email khách → báo dưới ô Email, **không** đăng ký; điền email + họ tên đúng của tài khoản trường → đăng ký được.
- [ ] Mở `/dk/<id E1>` khi E1 đã đủ chỗ → *"Sự kiện không nhận đăng ký"* + lý do đủ chỗ.
- [ ] Mở `/dk/<id E4>` (bản nháp) → *"Không tìm thấy sự kiện"*.

### TC-96 · Đặt mật khẩu cho tài khoản khách (tuỳ chọn)
1. Vẫn phiên khách ở TC-91 → trang chính có dòng *"Bạn chưa đặt mật khẩu…"* → **Đặt mật khẩu**.
- [ ] Form **không** hỏi mật khẩu hiện tại. Đặt `Test@2026` → về trang chính, dòng nhắc biến mất.
- [ ] Đăng xuất, đăng nhập bằng email khách + `Test@2026` → đăng nhập được.

---

## K — Ban tổ chức, khách mời, quà, email liên hệ (docs/08, thêm 15/11/2026)

> Theo đúng "một ngày sự kiện" ở docs/07 mục 3, trên sự kiện mẫu **SK-<năm>-001** (seed: QL là Trưởng ban, VH thuộc Nhóm
> Quản lý, MK thuộc Nhóm Mời khách, sự kiện bật quà 30 phần). Chạy `python -m app.commands.seed` ngay trước khi làm phần này:
> seed xóa phiên check-in và biên nhận quà cũ của sự kiện mẫu để bắt đầu lại từ đầu.
>
> **Đã tự động hóa** TC-100 → TC-107 bằng `frontend/e2e/that-ban-to-chuc.mjs` (chạy trên CSDL test, cách chạy ở đầu file),
> trừ phần **camera thật** ở TC-104. Phần K làm tay để anh nhìn tận mắt và để thử camera, xác minh giấy tờ.
> Ba cửa sổ ẩn danh cùng lúc: QL, VH, MK.
>
> **Kết quả làm tay 17–19/11/2026** (CSDL test, backend 8001, giao diện 5175): **đạt cả TC-100 → TC-109, trừ một ý**
> ở TC-104 — "Chờ xác minh → Không đúng người" **chưa kiểm tay trên camera thật** (để trống ô bên dưới); ý này chỉ có test
> tự động phủ: pytest dịch vụ xác minh và bộ e2e `checkin-xac-minh` (mock). Mỗi ý anh báo "đúng" được đối chiếu với log
> máy chủ và nhật ký trong CSDL; TC-107 (từ ý Danh sách liên hệ trở đi) và TC-109 do Claude chạy lại bằng Playwright trên
> giao diện thật (16/16 và 46/46 kiểm tra đạt) vì lần làm tay đầu không có yêu cầu nào tới máy chủ.
> Mẹo: phần đăng ký qua `/dk` (TC-103) mở bằng **trình duyệt khác** — các cửa sổ ẩn danh Chrome dùng chung cookie, đăng ký
> bằng email mới tạo tài khoản khách và đăng nhập luôn, đè lên phiên của VH / MK.

### TC-100 · Trưởng ban xem ban tổ chức (MH-20, MH-22)
- [x] QL mở MH-20: SK-<năm>-001 có cột **Tư cách** = "Trưởng ban".
- [x] MH-22 → thẻ **Ban tổ chức**: dòng "Trưởng ban: …", bảng có VH (Nhóm Quản lý sự kiện) và MK (Nhóm Mời khách).
- [x] Đổi nhóm của VH sang Nhóm Mời khách rồi đổi lại; "Bỏ khỏi ban tổ chức" hỏi lại trước khi bỏ (bấm Hủy).

### TC-101 · Mỗi tư cách thấy đúng phần của mình
- [x] VH mở SK-<năm>-001: **không** có nút Sửa; có "Mở phiên check-in"; bảng đăng ký **không** có cột Email.
- [x] MK mở SK-<năm>-001: không có nút Sửa, **không** có nút mở phiên; có thẻ **Khách mời** và **Quà tặng**.
- [x] MK gõ thẳng đường dẫn `/organizer/events/<id>/checkin`: trang báo **không có quyền**, đèn camera **không** sáng.

### TC-102 · Nhóm Mời khách lập danh sách khách mời (MH-22 thẻ Khách mời)
- [x] MK thêm KH (`khach01@truong-ngoai.test`, đã đăng ký sẵn) → trạng thái **Đã đăng ký**.
- [x] MK thêm một email chưa có (ví dụ `dai.bieu@co-quan-gia.test`) → **Đã mời**.
- [x] Nhập CSV có một dòng trùng email: kết quả báo số dòng đã thêm và **dòng bị bỏ qua kèm lý do**.
- [x] VH xem thẻ Khách mời: chỉ xem, **không** có cột Email, không có nút Thêm.

### TC-103 · Đại biểu tự đăng ký qua link, tick đồng ý nhận email (MH-08)
- [x] Cửa sổ ẩn danh mở `/dk/<id>`: ô "Tôi đồng ý nhận thư cảm ơn…" **chưa tick sẵn**.
- [x] Điền email `dai.bieu@co-quan-gia.test`, **tick** ô đồng ý, gửi → "Đã đăng ký thành công".
- [x] MK xem thẻ Khách mời: dòng đó chuyển từ "Đã mời" sang **Đã đăng ký**.

### TC-104 · Nhóm Quản lý mở phiên, đứng camera (MH-23) — **phần chỉ làm tay được**
- [x] VH mở phiên check-in → vào màn hình check-in, camera chạy.
- [x] **ANH** (có khuôn mặt) đứng trước camera → banner họ tên + đơn vị, **không** email / MSSV (BR-58).
- [ ] Nếu hồ sơ của ai đó "Chờ xác minh": banner *"Chào … — mời gặp ban tổ chức để xác nhận"*; VH bấm "Không đúng người"
      (nhập lý do) → người đó **không** vào danh sách Đã check-in (lỗi này từng chập chờn ở mock, đã sửa 15/11).
      *Chưa kiểm tay trên camera thật (19/11) — chỉ có test tự động.* Muốn làm: SV gửi hồ sơ bằng **Tải ảnh lên** và
      **không** chụp trực tiếp trước khi mở phiên, nếu không hồ sơ đã "Hợp lệ" và không bao giờ vào khung Chờ xác minh.
- [x] VH check-in thủ công cho KH (chọn nguyên nhân + lý do) → nguồn **Thủ công**.

### TC-105 · Bàn quà (MH-22 thẻ Quà tặng)
- [x] MK tìm KH → dòng "Có mặt" có nút **Đánh dấu đã nhận** → bấm → "Đã nhận lúc HH:mm bởi …", Đã phát tăng 1.
- [x] Người **vắng** không có trong danh sách quà (trừ người đã nhận quà rồi bị sửa thành vắng).
- [x] "Bỏ đánh dấu" bắt buộc lý do. Thẻ Khách mời: KH chuyển sang **Đã nhận quà**.
- [x] VH **không** có thẻ Quà tặng. Không có bước nào dùng khuôn mặt để phát quà (BR-55).

### TC-106 · Chốt danh sách
- [x] VH kết thúc phiên: **không** có nút "Xác nhận danh sách" (chỉ Trưởng ban).
- [x] QL bấm "Xác nhận danh sách" → "Danh sách đã được xác nhận lúc …".

### TC-107 · Xuất danh sách (MH-25)
- [x] MK: có thêm **Xuất có email** (cột Email ngay sau Họ tên) và **Danh sách liên hệ** — chỉ có người đã tick đồng ý ở TC-103.
- [x] VH: chỉ có "Xuất danh sách" cũ, **không** có hai nút trên.
- [x] MK gỡ đồng ý của đại biểu ở bảng đăng ký MH-22 (bắt buộc lý do) → tải lại Danh sách liên hệ: người đó **không còn**.

### TC-108 · Bật quà ở biểu mẫu sự kiện (MH-21)
- [x] QL sửa một sự kiện chưa có quà: tick "Có quà tặng" → hiện ô số lượng; bỏ tick → ô ẩn.
- [x] Phát quà cho **ít nhất 2 người** ở SK-<năm>-001 (ô số lượng không nhận số dưới 1, nên mới phát 1 phần thì không
      hạ "dưới số đã phát" được). Sửa sự kiện, hạ số lượng về **1** → máy chủ báo *"Số lượng quà mới (1) không được nhỏ hơn
      số quà đã phát (2)."*, không lưu.
- [x] Bỏ tick "Có quà tặng" khi đã phát → *"Đã phát quà, không tắt được."*, không lưu (luật riêng, khác ý trên).

### TC-109 · Nhật ký (MH-14)
- [x] AD lọc nhật ký: có "Thêm / Đổi nhóm / Bỏ thành viên ban tổ chức", "Phát quà tặng", "Xuất danh sách liên hệ",
      "Gỡ đồng ý liên hệ" — đối tượng là **sự kiện**, bấm vào không lỗi 404.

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
