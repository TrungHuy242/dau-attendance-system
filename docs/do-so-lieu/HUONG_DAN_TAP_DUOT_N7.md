# Hướng dẫn tập dượt sự kiện thật trên mạng LAN (N7)

Dành cho người tổ chức buổi tập (anh). Làm đúng thứ tự từ trên xuống. Buổi tập chạy **toàn bộ luồng của sự kiện thật ở
N8** trên laptop của anh, qua mạng Wi-Fi nội bộ, với 2 trạm camera. Có hai mục tiêu:

1. **Bắt lỗi trước N8.** Ca nào sai thì ghi lại và sửa trước ngày 07/12. Không sửa code giữa buổi.
2. **Đo độ trễ khi nhiều trạm cùng gửi** (docs/09 mục 3.3). Backend chạy mô hình tuần tự, nên cần biết hai hay ba
   trạm cùng lúc làm mỗi lượt chậm đi bao nhiêu.

**Cần có:** laptop có webcam (Trưởng ban, trạm VÀO), 1–2 điện thoại (trạm RA, tùy chọn thêm một trạm VÀO), 3–4 bạn
tham gia, một mạng Wi-Fi mà laptop và điện thoại cùng vào được. Dự kiến 90 phút.

| Vai | Ai | Tài khoản |
|---|---|---|
| Quản trị viên | Anh | `admin@dau.edu.vn` do lệnh seed tạo |
| Trưởng ban | Anh | `quanly.nguyen@dau.edu.vn` do lệnh seed tạo |
| Sinh viên Nhóm Check-in (thử N6) | TNV04 | MSSV `2251229804` |
| Người tham gia | TNV01, TNV02, TNV03 | MSSV `2251229801` đến `2251229803` |
| Khách ngoài trường (tùy chọn) | Một bạn bất kỳ | Email giả, ví dụ `khach.tapduot@truong-ngoai.test` |

---

## 1. Chuẩn bị (làm trước buổi tập, từ T − 60 phút)

### 1.1 CSDL riêng cho buổi tập

Khuôn mặt thật của các bạn **không vào CSDL dev hiện tại** (đang có dữ liệu của các bạn cùng lớp) và **không lên bản
deploy**. Tạo một CSDL riêng rồi xóa nó sau buổi tập.

1. Trong psql (hoặc pgAdmin), bằng tài khoản chủ:

   ```sql
   CREATE DATABASE dau_tapduot;
   ```

2. Sao lưu `backend/.env` thành `backend/.env.truoc-n7` (để trả lại sau buổi tập).
3. Trong `backend/.env`, đổi **tên CSDL** ở cuối `DATABASE_URL` và `MIGRATION_DATABASE_URL` thành `dau_tapduot`. Giữ
   nguyên phần còn lại. Thêm dòng:

   ```env
   MEASURE_LOG_DIR=../do_lieu/n7
   ```

4. Trong `backend/`, chạy lần lượt:

   ```powershell
   .venv\Scripts\python -m alembic upgrade head
   .venv\Scripts\python -m app.commands.tao_tai_khoan_csdl
   .venv\Scripts\python -m app.commands.seed
   ```

   Lệnh seed tạo tài khoản quản trị viên, người quản lý và vài sự kiện mẫu, tất cả đều là dữ liệu giả.

5. Kiểm tra CSDL chưa có hồ sơ khuôn mặt nào:

   ```powershell
   .venv\Scripts\python -m app.commands.do_nguong_trung
   ```

   Phải in `Số hồ sơ: 0`.

### 1.2 Chạy backend và frontend cho mạng LAN

**Cách nhanh (N13, 28/11):** sau khi xong mục 1.1 và đã cài chứng chỉ gốc lên điện thoại, chạy ở thư mục gốc repo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\chay_lan.ps1                    # buổi tập (CSDL dau_tapduot)
powershell -ExecutionPolicy Bypass -File scripts\chay_lan.ps1 -Csdl dau_sukien   # sự kiện thật N8
```

Script tự tìm IP Wi-Fi, đặt `VITE_PUBLIC_BASE_URL`, mở backend và frontend ở hai cửa sổ riêng, rồi chạy lệnh kiểm tra
mục 1.2b. Script không đọc hay in `backend/.env`. Muốn làm tay thì theo các bước dưới.

Làm theo `docs/HUONG_DAN_THU_DIEN_THOAI.md` từ Bước 1 đến Bước 5. Tóm tắt:

1. Backend: `.venv\Scripts\python -m uvicorn app.main:app --port 8000` trong `backend/`. Không thêm `--host 0.0.0.0`.
2. Tìm IP Wi-Fi của laptop (`ipconfig`, dòng **IPv4 Address** của **Wireless LAN adapter Wi-Fi**).
3. **Bắt buộc ở buổi này:** đặt `VITE_PUBLIC_BASE_URL=https://<IP>:5173` trong `frontend/.env`. Mã QR ghép trạm và
   mã QR đăng ký đều lấy địa chỉ này; để trống thì điện thoại quét QR sẽ mở `localhost` và không vào được.
4. Frontend: `npm run dev -- --host` trong `frontend/`. Không dùng `npm run dev:mock`, vì chế độ đó không gọi backend
   nên không có số liệu.
5. Cài chứng chỉ gốc `rootCA.crt` lên **mọi điện thoại** sẽ làm trạm hoặc dùng để đăng ký.
6. Trên mỗi điện thoại, mở `https://<IP>:5173` và thấy trang chủ, không có cảnh báo bảo mật. Chưa được thì xem mục
   "Lỗi thường gặp" của hướng dẫn điện thoại.

**Dừng ở đây nếu điện thoại chưa mở được trang.** Các phần sau đều cần điều này.

### 1.2b Lệnh kiểm tra tự động

Trong `backend/`, khi backend đang chạy:

```powershell
.venv\Scripts\python -m app.commands.kiem_tra_tap_duot
```

Lệnh in ĐẠT / CHƯA cho từng mục: đúng CSDL `dau_tapduot`, migration mới nhất, đã bật ghi số liệu và ghi được vào
thư mục, đủ 3 tệp mô hình, backend trả lời, `VITE_PUBLIC_BASE_URL` là HTTPS và khớp IP Wi-Fi hiện tại, có chứng chỉ gốc.
Lệnh không in mật khẩu hay chuỗi kết nối. **Còn mục CHƯA thì sửa rồi chạy lại**, chưa bắt đầu buổi tập.

Kịch bản 12 ca ở mục 3.2 và đường đo ở mục 3.3 đã được chạy thử tự động bằng mô hình giả
(`backend/tests/test_tap_duot_n7.py`). Nếu hôm tập có ca sai, nhiều khả năng nguyên nhân là camera, mạng hoặc ánh sáng,
không phải logic.

### 1.3 Phiếu đồng ý

Mỗi bạn đọc và ký phiếu ở `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md` mục 2 trước khi gửi khuôn mặt. Ở buổi này không thử
giả mạo, nên bỏ dòng "Ảnh và video thử giả mạo". Phiếu giữ bản giấy, không chụp, không đưa vào repo.

---

## 2. Dựng sự kiện (T − 45 phút)

### 2.1 Tài khoản

Quản trị viên vào MH-11 (`/admin/accounts`), bấm **Nhập danh sách**, chọn `docs/do-so-lieu/mau_tai_khoan_tnv.csv`,
nhập lý do. File có 10 dòng; buổi này chỉ dùng TNV01 đến TNV04, các dòng thừa không ảnh hưởng.

### 2.2 Sự kiện "Tập dượt N7"

Trưởng ban vào MH-21 (`/organizer/events/new`):

| Trường | Giá trị |
|---|---|
| Tên | `Tập dượt N7` |
| Bắt đầu | Giờ T, phải còn ở tương lai lúc bấm Công bố |
| Kết thúc | T + 60 phút |
| Hạn đăng ký | Bằng giờ T |
| Đối tượng | Công khai (để thử khách ngoài trường) |
| Ngưỡng đủ thời lượng | 80 % |
| Có quà tặng | Bật |
| Biểu mẫu đăng ký | Bật. MSSV: Bắt buộc. Lớp / Chi đoàn: Không bắt buộc. Thêm một câu "Chọn một" bắt buộc, ví dụ "Bạn biết sự kiện qua đâu?" với hai lựa chọn. Lời cảm ơn tùy ý |

Bấm **Lưu**, rồi **Công bố**.

### 2.3 Ban tổ chức (thử N6)

MH-22 → thẻ **Ban tổ chức** → ô tìm gõ `2251229804` → chọn dòng "Sinh viên · MSSV 2251229804" → **Nhóm Check-in** →
**Thêm thành viên**.

### 2.4 Từng bạn tham gia

Lần lượt trên laptop, hoặc trên điện thoại của chính bạn đó:

1. Đăng nhập bằng MSSV, mật khẩu ban đầu là MSSV, đổi mật khẩu theo yêu cầu.
2. Vào MH-31 (`/participant/face-profile`), tick ô đồng ý, chọn **Chụp trực tiếp (khuyến khích)**, làm theo thử thách,
   gửi. Hồ sơ phải là "Hợp lệ".
3. Mở trang sự kiện, bấm **Đăng ký**: phải sang biểu mẫu `/dk/...`, MSSV điền sẵn và bị khóa. Chọn câu trả lời, gửi.
   Trang xong phải hiện lời cảm ơn của sự kiện.
4. Đăng xuất.

TNV04 làm cả bốn bước, tức là vừa trong Nhóm Check-in vừa là người tham dự, để thử BR-53 ở mục 3.

**Khách ngoài trường (tùy chọn):** Trưởng ban thêm email khách vào thẻ **Khách mời**. Khách quét mã QR đăng ký trên
MH-22 bằng điện thoại, điền biểu mẫu mà không đăng nhập. Gửi ảnh khuôn mặt là tùy chọn.

---

## 3. Chạy sự kiện (từ T − 30 phút)

### 3.1 Mở phiên và ghép trạm

1. Trưởng ban mở MH-22 → **Mở phiên check-in** → **Vào màn hình check-in** (MH-23). Công tắc ở **VÀO**.
2. Bấm **Trạm điện thoại** → chọn cửa **RA**, tên trạm `Cửa ra` → **Tạo mã QR**. Điện thoại 1 quét mã (mã dùng một
   lần, có hạn). Màn điện thoại phải hiện chữ lớn "CỬA RA", camera trước chạy. Trong danh sách "Các trạm của phiên
   này" trên laptop, trạm phải chuyển sang "Đang chạy".
3. Có điện thoại thứ hai thì thêm trạm **VÀO** tên `Cửa phụ` theo cách tương tự.

### 3.2 Kịch bản ra / vào

Mỗi ca ghi một dòng vào `do_lieu/n7/tap_duot.csv` theo mẫu `docs/do-so-lieu/mau_tap_duot_n7.csv`. **Ca nào sai thì
ghi lại rồi làm tiếp**, không sửa code giữa buổi.

| Ca | Ở đâu | Ai / làm gì | Kết quả đúng |
|---|---|---|---|
| 1 | Laptop (VÀO) | TNV01 làm thử thách | Banner "Đã ghi nhận" kèm họ tên + đơn vị. Bộ đếm "Đã vào" tăng 1 |
| 2 | Laptop (VÀO) | TNV01 đứng lại | Tông trung tính "Đã check-in lúc HH:mm", không có thử thách |
| 3 | Điện thoại (RA) | TNV03, **chưa** check-in | "Chưa check-in", không có họ tên, không ghi gì |
| 4 | Điện thoại (RA) | TNV01 làm thử thách | "Đã check-out". Laptop: "Đã ra" tăng 1, "Đang trong hội trường" giảm 1 |
| 5 | Điện thoại (RA) | TNV01 đứng lại | "Đã check-out trước đó", không có thử thách |
| 6 | Laptop (VÀO) | TNV01 quay lại | "Đã vào lại" |
| 7 | Laptop (VÀO) | TNV02, TNV03, TNV04 lần lượt | Đều "Đã ghi nhận" |
| 8 | Laptop | TNV04 đăng nhập, mở MH-23, bấm **Check-out thủ công** cho TNV02, chọn nguyên nhân, nhập lý do | Ghi được, nhãn "Thủ công" |
| 9 | Laptop | TNV04 thử **Check-out thủ công cho chính mình** | Không có tên mình trong danh sách chọn, hoặc máy chủ báo không được (BR-53) |
| 10 | Laptop | TNV04 gõ thẳng `/organizer/events/new` | Trang 403 |
| 11 | Laptop | Khách ngoài trường (nếu có) | Có ảnh: "mời gặp ban tổ chức để xác nhận" → Trưởng ban **Xác nhận đúng người**. Không ảnh: check-in thủ công |
| 12 | Điện thoại (RA) | TNV03 check-out **trước giờ kết thúc hơn 15 phút** | Báo cáo gắn nhãn "Về sớm" |

### 3.3 Đo độ trễ khi nhiều trạm cùng gửi

Mọi lượt nhận diện đều tự ghi vào `do_lieu/n7/do_<ngày>.csv`, có cột `nguon` (LAPTOP hoặc tên trạm) và `huong`.
Không cần bấm giờ tay. Chỉ cần tạo đủ ba tình huống, **mỗi tình huống khoảng 3 phút**, luôn có người đứng trước camera:

| Pha | Camera đang có người đứng trước | Ghi giờ bắt đầu, kết thúc vào biên bản |
|---|---|---|
| A | Chỉ laptop | |
| B | Laptop + điện thoại 1 cùng lúc | |
| C | Laptop + cả hai điện thoại cùng lúc (chỉ khi có điện thoại thứ hai) | |

Ai đã check-in thì đứng trước trạm VÀO sẽ nhận ngay "Đã check-in lúc …", không qua thử thách. Vẫn đúng mục đích: mỗi
khung hình vẫn đi qua mô hình nhận diện. Đứng trước trạm RA khi đã ra thì tương tự.


### 3.4 Đo chống giả mạo thụ động (N11)

Đặt cả hai cửa ở chế độ **Thụ động**. Ghi mỗi lượt vào `do_lieu/n7/thu_dong.csv` theo cột của
`docs/do-so-lieu/mau_chong_gia_mao.csv` (`luot,loai_tan_cong,nguoi_bi_gia,ket_qua_cuoi,outcome_cuoi,ghi_chu`).

| Loại | Số lượt | Đúng là |
|---|---|---|
| Người thật đi qua cửa, **không dừng** | 10 | Được ghi trong khoảng 1–2 giây, không phải làm động tác |
| `ANH_IN` ảnh in A4 của một bạn đã đăng ký | 10 | "Chưa xác nhận được người thật…", không có họ tên |
| `ANH_MAN_HINH` ảnh trên điện thoại | 10 | Như trên |
| `VIDEO` video của bạn đó trên điện thoại / máy tính bảng | 10 | Như trên (loại khó nhất — ghi lại số lượt lọt) |

Lọt một lượt thì người bị giả đã có bản ghi: đổi sang ảnh của người khác. Tỉ lệ chặn của từng loại là con số đưa vào báo
cáo. Nếu lọt nhiều, thử tăng `PASSIVE_LIVENESS_THRESHOLD` trong `backend/.env` (ví dụ 0.9) rồi đo lại, ghi cả hai mức.

---

## 4. Kết thúc sự kiện

1. Tới giờ kết thúc, trạm RA vẫn nhận check-out thêm 30 phút (`CHECKOUT_GRACE_MINUTES`). Cho một bạn check-out trong
   khoảng này.
2. Trưởng ban bấm **Kết thúc phiên**, rồi vào màn **Kết quả**:
   - Bảng có giờ vào, giờ ra, thời gian có mặt, nhãn "Về sớm", nhãn "Không ghi giờ ra", nhãn đủ / thiếu 80 %.
   - Bấm **Xuất lượt ra vào** (file CSV).
3. MH-22 → **Xuất danh sách đăng ký** (CSV có mỗi câu hỏi một cột). Đăng nhập TNV04 (Nhóm Check-in): bảng đăng ký
   **không** có cột "Câu trả lời", không thấy email.
4. Thẻ **Khách mời**: khách đã đến có giờ vào; nếu đã ra thì có giờ ra.
5. Thẻ **Quà tặng**: phát quà cho một người có mặt. Thử phát cho người vắng thì phải bị chặn.
6. Trưởng ban **Xác nhận danh sách**.

## 5. Tổng hợp (khi hồ sơ còn)

Trong `backend/`:

```powershell
.venv\Scripts\python -m app.commands.tong_hop_do_tre ..\do_lieu
7\do_<ngày>.csv --loai RECOGNIZE
```

Lệnh in ba phần:

- **Chỉ số chung:** p50 / p95 / max của độ trễ service, thời gian endpoint, khứ hồi trình duyệt.
- **Theo nguồn:** từng trạm có chậm hơn laptop không. Điện thoại qua Wi-Fi nên khứ hồi dài hơn là bình thường.
- **Theo số nguồn gửi cùng lúc:** cột `server_ms` gồm cả thời gian chờ mô hình. Nếu p95 của "2 nguồn" gấp đôi
  "1 nguồn" thì nghĩa là các trạm đang xếp hàng chờ nhau. Đây là con số đưa vào báo cáo.

Nếu hôm đó backend đã ghi file kiểu cũ trước khi nâng cấp, dòng mới sẽ nằm ở `do_<ngày>_v2.csv`. Tổng hợp file `_v2`.

Chép toàn bộ kết quả vào `do_lieu/n7/tong_hop.txt`.

## 6. Sau buổi tập

Làm đúng thứ tự:

1. Kiểm tra `do_lieu/n7/` đã có `do_<ngày>.csv`, `tap_duot.csv`, `tong_hop.txt`.
2. Quản trị viên vào MH-13 (`/admin/face-profiles`), bấm **Xóa dữ liệu** ở mọi hồ sơ, nhập lý do. Chạy
   `do_nguong_trung`: phải in `Số hồ sơ: 0`.
3. Tắt backend. Trả `backend/.env` về bản `backend/.env.truoc-n7`.
4. Xóa CSDL tập dượt trong psql: `DROP DATABASE dau_tapduot;`
5. Gỡ chứng chỉ gốc trên điện thoại của các bạn (hướng dẫn điện thoại, mục "Gỡ chứng chỉ") nếu các bạn không còn dùng.
6. Giữ `do_lieu/n7/` (chỉ có mã TNV, tên trạm, không có danh tính). **Không commit thư mục này.**

## 7. Những gì cần mang sang N8

Ghi vào biên bản:

- Danh sách ca sai ở mục 3.2, kèm mô tả ngắn. Claude sửa trước 07/12.
- Số người tối đa mà một trạm phục vụ được trong một phút (đếm từ `tap_duot.csv` hoặc bằng mắt).
- Có nên dùng trạm thứ ba ở N8 không: quyết định dựa trên bảng "theo số nguồn gửi cùng lúc".
- Vị trí đặt điện thoại (giá đỡ, ánh sáng, khoảng cách) cho kết quả tốt nhất.
