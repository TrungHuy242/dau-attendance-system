# Kịch bản demo 5 phút — Ban tổ chức sự kiện (một vai: Trưởng ban)

> Dùng khi thuyết trình trước cô / hội đồng. Câu in nghiêng sau **Nói:** là lời gợi ý, nói theo ý mình, không cần
> thuộc lòng.
>
> **Vì sao chỉ một vai.** Bản trước cần 4 cửa sổ trình duyệt và 3 tài khoản: dễ bấm nhầm cửa sổ, dễ lẫn cookie giữa
> các cửa sổ ẩn danh. Trưởng ban có **đủ mọi quyền** trong sự kiện của mình (docs/08 mục 4), nên một tài khoản đi được
> trọn luồng. Phần "mỗi nhóm chỉ thấy đúng việc của mình" trình bày bằng **một slide bảng phân quyền** (Phần 3), kèm
> bằng chứng là bộ test ma trận quyền ở máy chủ.
>
> **Đã chạy thử.** Claude chạy trọn kịch bản ngày 24/11/2026 trên bản Docker cục bộ: cùng mã với bản đang deploy
> (nhánh `trien-khai`), nhưng dùng CSDL riêng nên không đụng dữ liệu link công khai. Kết quả **21/21 bước đạt**, mỗi cảnh
> một ảnh `frontend/screenshots/DEMO_*.png`. Script: `frontend/e2e/that-demo-mot-vai.mjs`.
> **Chưa chạy được bằng script:** nhận diện bằng camera thật, vì camera giả không có khuôn mặt (chi tiết ở Phần 5).
>
> Dữ liệu demo toàn bộ là **giả** (seed + `docs/du-lieu-test/khach_moi_demo.csv`).

---

## Phần 0 — Chuẩn bị (làm trước, không tính vào 5 phút)

### 0.1 Dựng lại dữ liệu demo (trong vòng 2 giờ trước giờ demo)

Nhắn Claude: **"dựng môi trường demo"**. Claude **hỏi anh xác nhận trước**, vì bước này xóa dữ liệu SK-<năm>-001 trên
link công khai: ai đang thử ở sự kiện đó sẽ mất phần của họ. Anh đồng ý thì Claude chạy trên VPS:

1. `don_demo`: xóa khách mời, các lượt đăng ký thêm và các ô đồng ý nhận email của SK-<năm>-001 còn sót từ lần tập trước.
   Không xóa tài khoản, không đụng hồ sơ khuôn mặt.
2. `seed`: SK-<năm>-001 bắt đầu sau 15 phút, kéo dài 2 giờ, đã có ban tổ chức 2 người, bật quà 30 phần. Seed cũng xóa
   phiên check-in và biên nhận quà của sự kiện mẫu.
3. Kiểm khói link: trang mở được, đăng nhập được.

Lệnh dự phòng khi không có Claude: xem Phụ lục A.

> **Vì sao "trong vòng 2 giờ":** nút "Mở phiên check-in" chỉ bật trong khung [bắt đầu − 30 phút, kết thúc] (BR-11).
> Quá giờ thì dựng lại, mất khoảng 1 phút.
>
> **Quên dựng lại thì sao:** nhập CSV sẽ báo *"Đã thêm thành công 0 khách mời. Bỏ qua 4 dòng."*, còn biểu mẫu báo
> đại biểu đã đăng ký. Claude đã thử đúng trường hợp này. Gặp thì xử lý theo Phần 2.

### 0.2 Khuôn mặt của người demo

Trên link công khai, đăng nhập **SV** (MSSV `2100000001`, mật khẩu `123456`) → **Hồ sơ khuôn mặt** → trạng thái phải là
**"Hợp lệ"**. Nếu chưa có thì gửi bằng **"Chụp trực tiếp (khuyến khích)"**. Người đứng trước camera lúc demo chính là
người đã chụp. Xong thì **đăng xuất**.

> Nếu trạng thái là **"Chờ xác minh"** (khuôn mặt này đã có ở một tài khoản khác trên cùng CSDL), lúc check-in sẽ hiện
> *"Chào Trần Sinh Viên — mời gặp ban tổ chức để xác nhận"* và tên vào khung **"Chờ xác minh"**. Khi đó bấm **"Xác nhận
> đúng người"** rồi nói đây là luồng xác minh tại sự kiện (BR-36). Luồng vẫn chạy, chỉ thêm một bước.

### 0.3 Hai cửa sổ trình duyệt

| Cửa sổ | Đăng nhập | Mở sẵn ở trang |
|---|---|---|
| Chrome thường | **QL** `quanly.nguyen@dau.edu.vn` / `123456` — Trưởng ban | SK-<năm>-001 → thẻ **Ban tổ chức** |
| Chrome ẩn danh | *(không đăng nhập)* | để trống, chờ dán link đăng ký |

- Chỉ **một** tài khoản đăng nhập, nên không còn lo lẫn cookie.
- Cửa sổ ẩn danh chỉ mở biểu mẫu công khai.
- **Đừng** bấm "Mở biểu mẫu" ở cửa sổ QL: nó mở biểu mẫu trong chính phiên đăng nhập của Trưởng ban.

Thêm:
- **Phóng to trình duyệt:** chọn mức sao cho bảng **Quà tặng** vẫn thấy cột nút bên phải. Ở bề ngang hẹp (khoảng 1280px),
  bảng phải cuộn ngang mới thấy nút "Đánh dấu đã nhận". Máy chiếu Full HD thì 125% vẫn ổn; laptop 1366px thì để 100–110%.
- Ở cửa sổ QL, **cấp sẵn quyền camera** cho trang: mở thử màn check-in của một sự kiện khác rồi thoát, hoặc vào cài đặt trang.
- Để tệp `docs/du-lieu-test/khach_moi_demo.csv` ở Desktop. Mở sẵn Excel để xem tệp CSV tải về.

---

## Phần 1 — Kịch bản 5 phút

| Thời gian | Cảnh | Ở đâu |
|---|---|---|
| 0:00 – 0:30 | Mở đầu: bài toán | (slide hoặc nói) |
| 0:30 – 1:00 | 1. Trưởng ban lập ban tổ chức | Chrome — QL |
| 1:00 – 1:40 | **Slide bảng phân quyền** | Slide (Phần 3) |
| 1:40 – 2:35 | 2. Khách mời và đăng ký qua link | Chrome — QL, Chrome ẩn danh |
| 2:35 – 3:25 | 3. Ngày sự kiện: check-in | Chrome — QL |
| 3:25 – 3:55 | 4. Bàn quà | Chrome — QL |
| 3:55 – 4:35 | 5. Chốt danh sách và danh sách liên hệ | Chrome — QL |
| 4:35 – 5:00 | Kết luận | |

### 0:00 – 0:30 · Mở đầu

**Nói:** *"Ở bản trước, mỗi sự kiện chỉ có một người quản lý làm tất cả: mở phiên check-in, đón khách, xuất danh sách.
Sự kiện lớn của trường thì không một người nào làm xuể. Theo góp ý của cô, em bổ sung chức năng **Ban tổ chức**: chia
việc theo nhóm, quản lý khách mời, phát quà và thu thập email liên hệ — mỗi người chỉ có đúng quyền với phần việc của
mình. Em demo bằng tài khoản Trưởng ban, người có đủ quyền, còn phần chia quyền em trình bày bằng bảng."*

### 0:30 – 1:00 · Cảnh 1 — Trưởng ban lập ban tổ chức

*Ảnh: `DEMO_01_BanToChuc.png`, `DEMO_01b_TimThanhVien.png`*

**Làm:** đang ở thẻ **Ban tổ chức** của SK-<năm>-001.
- Chỉ vào dòng **"Trưởng ban: Nguyễn Quản Lý"** và bảng 2 thành viên:
  - Trần Văn Vận Hành — **Nhóm Quản lý sự kiện**
  - Lê Thị Mời Khách — **Nhóm Mời khách**
- Chỉ vào khung **"Thêm thành viên ban tổ chức"**: ô tìm kiếm, ô chọn nhóm, nút "Thêm thành viên".
- Bấm vào ô tìm kiếm, gõ `quanly` → hiện *"Không tìm thấy người quản lý nào"*. Bấm ra ngoài để đóng.

**Nói:** *"Người tạo sự kiện là Trưởng ban. Trưởng ban tự lập ban tổ chức với hai nhóm: Nhóm Quản lý sự kiện lo
check-in, Nhóm Mời khách lo khách mời và quà. Ô tìm kiếm chỉ ra người có quyền quản lý **chưa** ở trong ban; ở đây cả
ba người quản lý mẫu đều đã ở trong ban nên không còn ai. Quyền này **chỉ có trong sự kiện này**, không phải một vai
trò mới trên toàn hệ thống — sang sự kiện khác thì không còn."*

### 1:00 – 1:40 · Slide bảng phân quyền

Chuyển sang slide ở **Phần 3**. **Nói** theo ghi chú dưới slide.

### 1:40 – 2:35 · Cảnh 2 — Khách mời và đăng ký qua link

*Ảnh: `DEMO_02_NhapCSV.png` → `DEMO_02b`, `DEMO_02c_LinkQR.png`, `DEMO_03_BieuMauDK.png` → `DEMO_03c`*

**Làm — QL, thẻ Khách mời:**
1. Bấm **"Nhập danh sách"** → kéo `khach_moi_demo.csv` vào → **"Tải lên danh sách"**.
   - Hộp thoại báo *"Đã thêm thành công 3 khách mời. Bỏ qua 1 dòng."*
   - Phần "Các dòng bị bỏ qua" ghi: *"Dòng 4: pham.gia@vien-quy-hoach.test — Email trùng lặp trong danh sách nhập"*.
2. Bấm **Đóng**. Bảng hiện:
   - Lê Khách Mời **"Đã đăng ký"** (đã đăng ký từ trước)
   - Đại biểu Cơ quan, TS. Phạm Văn Giả **"Đã mời"**

**Làm — QL, thẻ Tổng quan:** chỉ vào khung **Link đăng ký** (mã QR + link) → bấm **"Sao chép link"**.

**Làm — Chrome ẩn danh:** dán link, mở biểu mẫu.
1. Chỉ vào ô **"Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ chức."** — **chưa tick sẵn**.
2. Điền `Đại biểu Cơ quan` · `dai.bieu@co-quan-gia.test` · `Cơ quan Giả định`, **tick** ô đồng ý → **Gửi đăng ký**
   → **"Đã đăng ký thành công"**.
3. Nếu hiện thêm bước gửi ảnh khuôn mặt thì bấm **Để sau**.

> Hiện bước gửi ảnh hay không tùy vào email này đã từng đăng ký chưa. Lần đầu: tài khoản khách mới, có bước gửi ảnh.
> Đã tập trước bằng email này: email khách cũ không được cấp phiên (docs/05), nên chỉ báo đã ghi nhận. Cả hai đều đúng.

**Làm — QL, thẻ Khách mời:** tải lại trang → dòng Đại biểu Cơ quan chuyển **"Đã mời" → "Đã đăng ký"**.

**Nói:** *"Nhóm Mời khách — ở đây là Trưởng ban — nhập danh sách đại biểu từ tệp CSV; dòng trùng bị bỏ qua và nói rõ lý
do. Đại biểu tự đăng ký qua link hoặc quét mã QR, không cần tài khoản trường; gửi ảnh khuôn mặt là **tùy chọn**. Ô đồng
ý nhận email **không tick sẵn** — chỉ ai tự tick mới vào danh sách liên hệ. Trạng thái khách mời tự cập nhật, không ai
phải đánh dấu tay."*

> Có điện thoại và mạng ổn: thay cửa sổ ẩn danh bằng **điện thoại quét mã QR** trên màn hình. Gây ấn tượng hơn, nhưng
> thêm một chỗ có thể hỏng. Script chưa chạy bước này trên điện thoại.

### 2:35 – 3:25 · Cảnh 3 — Ngày sự kiện: check-in

*Ảnh: `DEMO_04_ManCheckin.png`, `DEMO_04b_HopThoaiThuCong.png`, `DEMO_04c_SauThuCong.png`, `DEMO_04d_KetThucPhien.png`*

**Làm — QL, thẻ Tổng quan:** khung **Phiên check-in** → **"Mở phiên check-in"** → hộp thoại *"Mở phiên check-in?"* → bấm
nút xác nhận → tự chuyển sang màn hình check-in, camera chạy.

1. **Người demo (khuôn mặt của SV) đứng trước camera**, làm theo thử thách (chớp mắt / quay đầu):
   - banner **Trần Sinh Viên · Khoa Kiến trúc**
   - "5 lượt gần nhất" thêm một dòng
   - khung "Đã check-in" thêm tên, **không** có nhãn "Thủ công" (nguồn **Khuôn mặt** hiện ở trang Kết quả check-in)
2. Bấm **"Check-in thủ công"** (hoặc bấm tên trong khung "Chưa check-in") → chọn **Lê Khách Mời** → nguyên nhân
   **"Chưa có hồ sơ khuôn mặt"**, lý do `Khách ngoài trường không gửi ảnh` → **Ghi nhận** → khung "Đã check-in" có
   Lê Khách Mời, nhãn **Thủ công**.
3. Bấm **"Kết thúc phiên"** → **Kết thúc phiên** → tự sang trang **Kết quả check-in**:
   - Có mặt 2/3
   - Trần Sinh Viên nguồn **Khuôn mặt**, Lê Khách Mời nguồn **Thủ công** kèm nguyên nhân
   - Đại biểu Cơ quan **Vắng**

**Nói:** *"Nhóm Quản lý sự kiện vận hành check-in. Banner chỉ hiện họ tên và đơn vị — **không** email, **không** MSSV,
vì màn hình quay về phía đám đông. Khách không gửi ảnh thì check-in thủ công, bắt buộc nguyên nhân và lý do, và luôn
ghi rõ nguồn 'Thủ công' để phân biệt với nhận diện khuôn mặt. Người trong ban tổ chức không tự check-in thủ công cho
chính mình — máy chủ chặn."*

### 3:25 – 3:55 · Cảnh 4 — Bàn quà

*Ảnh: `DEMO_05_Qua.png`*

**Làm — QL:** trên trang Kết quả check-in bấm **"Chi tiết sự kiện"** → thẻ **Quà tặng**.
1. Bảng chỉ có **2 người có mặt**: Trần Sinh Viên, Lê Khách Mời. Đại biểu Cơ quan chưa đến nên **không** có tên.
2. Dòng Lê Khách Mời → **"Đánh dấu đã nhận"**:
   - cột Quà tặng: *"Đã nhận lúc HH:mm bởi Nguyễn Quản Lý"*
   - **Đã phát 1 · Còn lại 29**

**Nói:** *"Chỉ người đã điểm danh có mặt mới nhận quà, mỗi người một phần, hệ thống đếm số còn lại và ghi ai phát. Phát
quà **không** dùng khuôn mặt — người tham gia chỉ đồng ý cho dùng khuôn mặt để check-in."*

### 3:55 – 4:35 · Cảnh 5 — Chốt danh sách và danh sách liên hệ

*Ảnh: `DEMO_06_XacNhan.png`, `DEMO_07_ThongKe.png`*

**Làm — QL:**
1. Thẻ **Tổng quan** → **"Kết quả check-in"** → **"Xác nhận danh sách"** → hộp thoại *"Xác nhận danh sách tham gia?"* →
   bấm nút xác nhận → *"Danh sách đã được xác nhận lúc HH:mm"*.
2. Menu trái **"Thống kê & xuất danh sách"** → chọn SK-<năm>-001 (nếu chưa chọn sẵn) → **"Danh sách liên hệ"** → mở tệp
   trong Excel: **đúng 1 dòng** — Đại biểu Cơ quan, loại **Khách**, kèm cột **Đồng ý lúc**.

**Nói:** *"Chỉ Trưởng ban được xác nhận danh sách; sau khi xác nhận, mọi thay đổi đều phải có lý do và lưu lịch sử. Danh
sách liên hệ để gửi thư cảm ơn chỉ gồm người đã tự tick đồng ý — Lê Khách Mời không tick nên không có. Người đó đổi ý
thì ban tổ chức gỡ đồng ý, bắt buộc nêu lý do."*

### 4:35 – 5:00 · Kết luận

**Nói:** *"Tóm lại, chức năng Ban tổ chức chia một sự kiện cho nhiều người làm song song: Trưởng ban điều phối, Nhóm
Quản lý sự kiện lo check-in, Nhóm Mời khách lo khách mời và quà. Quyền của từng nhóm do máy chủ kiểm, có bộ test ma
trận quyền đi kèm, và mỗi thao tác đều được ghi vào nhật ký để quản trị viên xem lại. Hệ thống đang chạy trên mạng tại
daucheckin.zcloudviet.xyz. Em xin hết phần demo."*

---

## Phần 2 — Dự phòng

| Sự cố | Xử lý ngay, không dừng demo |
|---|---|
| Camera không nhận ra / thử thách không qua | Nói *"điều kiện ánh sáng ở đây chưa tốt, em check-in thủ công"* → check-in thủ công cho Trần Sinh Viên, nguyên nhân **"Nhận diện thất bại"**. Đây chính là đường script đã chạy |
| Hiện *"mời gặp ban tổ chức để xác nhận"* thay vì banner tên | Hồ sơ đang "Chờ xác minh" (mục 0.2) → bấm **"Xác nhận đúng người"** trong khung Chờ xác minh, nói về BR-36 |
| Trình duyệt hỏi quyền camera | Bấm Cho phép. Lần sau cấp quyền trước (mục 0.3) |
| Nút "Mở phiên check-in" bị khóa, kèm dòng chữ giờ mở | Sự kiện quá khung giờ: nhắn Claude dựng lại (mục 0.1, khoảng 1 phút), rồi tải lại trang |
| CSV báo "Đã thêm thành công 0 khách mời" / biểu mẫu báo đã đăng ký | Quên dựng lại sau lần tập. Nói ý chính (*"dòng trùng bị bỏ qua, nêu lý do"* — chính là điều đang hiện), sang cảnh sau |
| Link công khai không vào được | Dùng link dự phòng `https://103-68-84-204.sslip.io` (cùng CSDL). Cả hai cùng hỏng thì chiếu video dự phòng |
| Bấm nhầm, dữ liệu rối | Bỏ cảnh đó, nói ý chính, sang cảnh sau. Sau buổi demo nhắn Claude dựng lại |
| Thừa thời gian | Mở cửa sổ khác (Edge), đăng nhập **MK** `quanly.moikhach@dau.edu.vn` → gõ `…/organizer/events/<id>/checkin` → hiện **"Không có quyền truy cập check-in"**, đèn camera không sáng: bằng chứng sống cho slide |

---

## Phần 3 — Slide bảng phân quyền

Một slide, chiếu ở phút 1:00. Dựng bảng bằng PowerPoint/Word, không chụp màn hình.

**Tiêu đề slide:** Mỗi nhóm chỉ có quyền trong phần việc của mình

| Việc trong một sự kiện | Trưởng ban | Nhóm Quản lý sự kiện | Nhóm Mời khách |
|---|:---:|:---:|:---:|
| Sửa, công bố sự kiện · thêm / bớt thành viên | ✔ | — | — |
| Mở / đóng phiên, check-in (khuôn mặt + thủ công) | ✔ | ✔ | — |
| **Xác nhận danh sách, sửa kết quả** | ✔ | — | — |
| Xem danh sách đăng ký, khách mời | ✔ có email | ✔ **không email** | ✔ có email |
| Thêm / nhập khách mời | ✔ | — | ✔ |
| Phát quà | ✔ | — | ✔ |
| Xuất có email, Danh sách liên hệ | ✔ | — | ✔ |

**Dòng dưới bảng (3 ý, chữ nhỏ):**
- Quyền chỉ có trong **một** sự kiện — không thêm vai trò mới toàn hệ thống.
- Không ai tự check-in thủ công, tự xác nhận, tự sửa kết quả hay tự phát quà cho **chính mình** (BR-53).
- **Máy chủ kiểm từng yêu cầu**; ẩn nút chỉ là giao diện. Test ma trận: **35 API × 5 tư cách = 175 trường hợp**.

> Bảng rút gọn từ docs/08 mục 4. Cột Admin bỏ khỏi slide cho gọn: Admin chỉ **xem**, không thao tác trong sự kiện.
> Số 175 đếm bằng `pytest tests/test_ban_to_chuc_ma_tran.py --collect-only` (185 test trong tệp, trong đó 175 là ma
> trận), ngày 24/11/2026. Các test này nằm trong lần chạy backend `600 passed` của Claude ngày 23/11/2026.

**Ghi chú người nói (đọc khi chiếu slide):** *"Cùng một sự kiện, mỗi nhóm thấy màn hình khác nhau. Nhóm Quản lý sự kiện
mở được phiên check-in nhưng không thấy email của ai — họ không cần email để đón khách. Nhóm Mời khách lo khách mời và
quà nhưng không mở được phiên check-in. Chỉ Trưởng ban được chốt danh sách. Và quan trọng: việc ẩn nút chỉ là giao diện —
máy chủ kiểm quyền ở từng yêu cầu, gõ thẳng đường dẫn vẫn bị từ chối. Em có bộ test gọi từng API với từng tư cách để
chắc điều đó."*

---

## Phần 4 — Nếu bị hỏi

- **Sao demo chỉ một tài khoản?** — Một người thuyết trình, một cửa sổ: ít chỗ hỏng. Trưởng ban có đủ quyền nên đi được
  trọn luồng; chỗ khác nhau giữa các nhóm em trình bày bằng bảng và chứng minh bằng test máy chủ. Có thời gian thì em
  đăng nhập Nhóm Mời khách cho thầy cô xem nó bị chặn ở màn hình check-in.
- **Sao không thêm vai trò mới cho Nhóm Quản lý / Nhóm Mời khách?** — Vì quyền chỉ có trong từng sự kiện; một người có
  thể là Nhóm Mời khách ở sự kiện này và không là gì ở sự kiện khác. Thêm vai trò toàn hệ thống sẽ cho họ quyền ở mọi sự
  kiện (docs/08 mục 4).
- **Ẩn nút có đủ an toàn không?** — Không, và không dựa vào nó: mọi API kiểm tư cách của người gọi trong đúng sự kiện đó.
- **Sao phát quà không dùng khuôn mặt cho nhanh?** — Người tham gia chỉ đồng ý cho dùng khuôn mặt để check-in (BR-55);
  dùng vào việc khác là vượt phạm vi đồng ý.
- **Danh sách liên hệ có đáng tin không?** — Chỉ gồm người tự tick đồng ý, có lưu giờ đồng ý, gỡ được. Giới hạn đã biết:
  biểu mẫu công khai không xác minh được người điền có đúng là chủ email không (`docs/GIOI_HAN_DA_BIET.md` R-10).

---

## Phần 5 — Kiểm chứng (Claude, 24/11/2026)

| Mục | Kết quả |
|---|---|
| Môi trường | `deploy/docker-compose.local.yml` (nhánh `trien-khai` 60acd04 — cùng mã với bản đang deploy), PostgreSQL riêng trong Docker, **không** chạy trên link công khai |
| Lần 1: dọn + seed + chạy | 21/21 bước đạt. Ảnh `DEMO_01` → `DEMO_07` |
| Lần 2 **không** dọn (đối chứng) | Trượt đúng chỗ dự đoán: CSV *"Đã thêm thành công 0 khách mời. Bỏ qua 4 dòng"*, biểu mẫu không báo "Đã đăng ký thành công". Thủ tục ở mục 0.1 là cần thiết |
| Lần 3: dọn + seed lại | 21/21 bước đạt. Biểu mẫu không hiện bước gửi ảnh vì email khách đã có → ghi vào mục cảnh 2 |
| Console trình duyệt | Không lỗi |
| **Chưa phủ** | Nhận diện khuôn mặt bằng camera thật: camera giả không có khuôn mặt, bước đó được thay bằng check-in thủ công. Luồng camera đã kiểm tay ở buổi test tay phần K (19/11/2026, `docs/KICH_BAN_TEST_TAY.md`). Bước điện thoại quét QR chưa chạy. Script **chưa chạy trên link công khai** — anh tập trên link thật sau khi dựng lại dữ liệu (mục 0.1) |

### Phụ lục A — Lệnh dựng lại dữ liệu (khi không có Claude)

Chạy từ thư mục repo trên máy anh (Git Bash). Địa chỉ VPS và khóa SSH xem `deploy/HUONG_DAN_VPS.md`.

```bash
ssh -i ~/.ssh/dau_vps root@<địa chỉ VPS> \
  "cd /opt/dau && docker compose -f deploy/docker-compose.yml exec -T app python -" < backend/app/commands/don_demo.py
ssh -i ~/.ssh/dau_vps root@<địa chỉ VPS> \
  "cd /opt/dau && docker compose -f deploy/docker-compose.yml exec -T app python -m app.commands.seed"
```

`don_demo` đọc từ đầu vào chuẩn (`python -`) nên chạy được cả khi container trên VPS chưa có tệp này.
