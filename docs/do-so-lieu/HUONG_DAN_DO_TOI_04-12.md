# Buổi đo tối 04/12/2026 — điền các ô "Chưa đo" của báo cáo v13

Dành cho anh. Chạy mô hình THẬT (SFace, chống giả mạo thụ động mặc định) trên laptop, mạng Wi-Fi nội bộ. Mục tiêu là
lấp đúng các chỗ còn trống trong báo cáo:

| Báo cáo | Mốc đo | Nội dung |
|---|---|---|
| Bảng 3.4 TN-01 | `TN-01` | Người đã đăng ký đi qua cửa vào (laptop) |
| Bảng 3.4 TN-02 | `TN-02-1M` | Cửa ra bằng điện thoại, người đi cách khoảng 1 m — đo lại sau khi đã nới ngưỡng N12 |
| Bảng 3.4 TN-04 | `TN-04` | Người KHÔNG đăng ký đứng / đi trước camera |
| Bảng 3.4 TN-05, 06, 07 | `TN-05`, `TN-06`, `TN-07` | Ảnh in A4, ảnh trên màn hình điện thoại, video |
| Bảng 3.4 TN-03 | `TN-03` (tùy chọn) | Ngoài trời — tối nay chỉ đo được **ngoài trời buổi tối có đèn**, báo cáo sẽ ghi đúng như vậy |
| Mục 3.5.4 / 3.6.4 | (tự động, mọi mốc) + `TRE-2TRAM` | Độ trễ trong LAN, khi một và hai trạm cùng gửi |
| Bảng 3.8 "Ngưỡng chưa hiệu chỉnh" | `TN-01`, `TN-02-1M`, `TN-04` | Phân bố độ giống người thật / người lạ trên camera thật |
| Mục 3.7 (tùy chọn) | `MFN-01`, `MFN-04` | MobileFaceNet tự train trên camera thật |

**Cần có:** laptop có webcam, 1 điện thoại làm trạm (2 nếu có), giá đỡ / chồng sách để kê điện thoại, **ít nhất 3 bạn
đã đăng ký** (TNV01–TNV03) và **1–2 bạn KHÔNG đăng ký** (gọi là `LA`). Giả mạo: ảnh màu in A4 (nếu in được), một điện
thoại hiện ảnh, một điện thoại / máy tính bảng phát video quay mặt của một bạn đã đăng ký — **chỉ khi bạn đó đồng ý**,
và xóa ngay sau buổi đo. Dự kiến 90–120 phút.

**Mỗi tình huống: gõ mốc TRƯỚC, làm sau.** Mốc chia tệp đo theo tình huống — đây là chỗ buổi 29/11 bị thiếu (không tách
được ảnh giả với mặt thật bị loại nhầm). Mở một cửa sổ PowerShell riêng trong `backend/` cho việc gõ mốc:

```powershell
.venv\Scripts\python -m app.commands.danh_dau TN-01 "trong nhà, 3 bạn"
.venv\Scripts\python -m app.commands.danh_dau NGHI      # giữa hai tình huống, lúc chỉnh máy / đổi người
```

---

## 1. Chuẩn bị (T − 45 phút)

1. Làm mục 1.1 và 1.2 của `HUONG_DAN_TAP_DUOT_N7.md` (CSDL riêng `dau_tapduot`, `scripts\chay_lan.ps1`, chứng chỉ gốc
   trên điện thoại). CSDL `dau_tapduot` còn từ buổi trước thì dùng tiếp, không cần tạo lại; **không** dùng CSDL dev.
2. Trong `backend/.env` đặt thư mục đo riêng cho tối nay (thay dòng `MEASURE_LOG_DIR` cũ nếu có):

   ```env
   MEASURE_LOG_DIR=../do_lieu/do_0412
   ```

3. Chạy migration mới nhất (M7 thêm một cột), rồi khởi động bằng `scripts\chay_lan.ps1`:

   ```powershell
   .venv\Scripts\python -m alembic upgrade head
   ```

4. `.venv\Scripts\python -m app.commands.kiem_tra_tap_duot` — mọi mục ĐẠT mới bắt đầu.
5. Hồ sơ khuôn mặt: mỗi TNV gửi lại bằng **Chụp trực tiếp** ở MH-31 nếu chưa có. Bạn `LA` **không** có tài khoản hoặc có
   tài khoản nhưng **không đăng ký** sự kiện.
6. Tạo sự kiện `Đo 04/12` (Trưởng ban, MH-21): bắt đầu = giờ T, kết thúc = T + 3 giờ, công khai, Công bố. TNV01–TNV03 đăng
   ký. Từ T − 30 phút mở phiên, vào MH-23. Cửa VÀO để chế độ **Thụ động** (mặc định).

Phiếu đồng ý: như `HUONG_DAN_BUOI_DO.md` mục 2, **giữ** dòng "Ảnh và video thử giả mạo".

---

## 2. Các tình huống (làm theo thứ tự)

Bảng tay dùng đúng định dạng của `tong_hop_bang_tay`, lưu ở `do_lieu/do_0412/`. Mỗi lượt một dòng. `so_giay`: từ lúc
bước vào khung tới lúc banner ra kết quả, quá 15 giây ghi `HET_GIO` và 15.

### TN-01 — người đã đăng ký, cửa vào laptop (≈ 10 phút)

Mốc `TN-01`. Mỗi TNV đi qua trước laptop **5 lượt**: 2 lượt đứng lại nhìn camera, 3 lượt đi bình thường không dừng,
cách camera 0,5–1 m. Lượt đầu ra `ACCEPTED`, các lượt sau `ALREADY_RECORDED` — cả hai đều tính nhận đúng.

Ghi `tay_tn01.csv`: `luot,nguoi_that,ket_qua,nhan_la,so_giay,ghi_chu` (ví dụ `1,TNV01,ACCEPTED,TNV01,1.4,đứng lại`).

### TN-04 — người không đăng ký (≈ 5 phút)

Mốc `TN-04`. Mỗi bạn `LA` đứng trước laptop **10 giây**, rồi đi qua **3 lượt**. Đúng là: "Chưa nhận ra — nếu chưa đăng
ký...", **không có họ tên**. Có họ tên = nhận nhầm, ghi rõ.

Ghi `tay_tn04.csv`, cùng cột, `nguoi_that` = `LA`, `nhan_la` = `-` (hoặc mã TNV nếu bị nhận nhầm).

### TN-02 — cửa ra bằng điện thoại, cách 1 m (≈ 15 phút)

1. `danh_dau NGHI`. Trên MH-23 bật công tắc **Có check-out** (BR-79), bấm **Trạm điện thoại** → cửa **RA**, tên
   `Cửa ra` → quét QR bằng điện thoại. Điện thoại **đặt ngang** (N12), kê cao ngang mặt, camera trước hướng ra lối đi.
2. Mốc `TN-02-1M`. Mỗi TNV đi ngang qua điện thoại **cách khoảng 1 m, 5 lượt**, đi bình thường. Sau mỗi lượt ra, quay lại
   đi qua laptop để vào lại (ra `REENTERED`) — lượt vào lại không cần ghi tay.
3. Ghi `tay_tn02.csv`, cùng cột, `ket_qua` là `CHECKED_OUT` / `ALREADY_CHECKED_OUT` / `HET_GIO`...; `ghi_chu` ghi
   khoảng cách và tư thế điện thoại.
4. Còn thời gian: mốc `TN-02-05M`, lặp lại ở 0,5 m để có điểm so sánh.

### TRE-2TRAM — độ trễ khi hai trạm cùng gửi (≈ 5 phút)

Mốc `TRE-2TRAM`. 3 phút liên tục luôn có người trước **cả laptop và điện thoại** cùng lúc (người đã check-in đứng trước
cửa VÀO nhận "Đã check-in lúc...", vẫn đúng mục đích). Không cần ghi tay.

### TN-05, TN-06, TN-07 — chống giả mạo thụ động, cửa vào laptop (≈ 20 phút)

`danh_dau NGHI` (công tắc **Có check-out** để nguyên — đã có lượt ra thì không tắt được). Người cầm ảnh / màn hình đứng **ngoài khung**, đưa ảnh vào giữa
khung cách camera 30–60 cm, giữ **10 giây** mỗi lượt, nghiêng / dịch nhẹ như người thật.

| Mốc | Loại (`loai_tan_cong`) | Số lượt |
|---|---|---|
| `TN-05` | `ANH_IN` ảnh màu in A4 của TNV01 | 10 (bỏ nếu không in được) |
| `TN-06` | `ANH_MAN_HINH` ảnh trên điện thoại, độ sáng tối đa | 10 |
| `TN-07` | `VIDEO` video mặt TNV trên điện thoại / máy tính bảng | 10 |

Đúng là: "Chưa xác nhận được người thật — không dùng ảnh hay màn hình...". Ở chế độ thụ động, ảnh bị chấm **trước** khi
so khớp: hiện họ tên hoặc "Đã check-in lúc..." = **lọt**. Ghi `tay_gia_mao.csv`:
`luot,loai_tan_cong,nguoi_bi_gia,ket_qua_cuoi,outcome_cuoi,ghi_chu` (`BI_CHAN` / `LOT`).

### TN-03 — ngoài trời (tùy chọn)

Chỉ làm nếu ra được chỗ ngoài trời có đèn. Mốc `TN-03`, như TN-01 (mỗi TNV 3 lượt), ghi `tay_tn03.csv`, `ghi_chu` tả ánh
sáng ("đèn sân, sau 19 giờ"). Báo cáo sẽ ghi "ngoài trời buổi tối"; ngoài trời ban ngày vẫn để chưa đo.

### MFN — MobileFaceNet tự train (tùy chọn, làm CUỐI CÙNG, ≈ 20 phút)

1. `danh_dau NGHI`. Tắt backend. Trong `backend/.env` thêm `FACE_RECOGNIZER=MOBILEFACENET` (tệp
   `backend/ai_models/mobilefacenet_dau.onnx` đã có sẵn). Bật lại backend.
2. Hồ sơ cũ là của SFace nên hệ thống coi như chưa có khuôn mặt: mỗi TNV vào MH-31 **Gửi lại khuôn mặt**, chụp trực tiếp.
3. Mốc `MFN-01`: như TN-01 nhưng mỗi TNV 3 lượt; ghi `tay_mfn01.csv`. Mốc `MFN-04`: như TN-04; ghi `tay_mfn04.csv`.
4. Xong thì **xóa dòng `FACE_RECOGNIZER`** khỏi `.env` để quay về SFace.

---

## 3. Tổng hợp — làm NGAY khi hồ sơ còn (trong `backend/`)

```powershell
# theo mốc + bảng ngưỡng (SFace)
.venv\Scripts\python -m app.commands.tong_hop_theo_moc ..\do_lieu\do_0412\do_2026-12-04.csv ..\do_lieu\do_0412\moc_2026-12-04.csv --that TN-01,TN-02-1M --la TN-04 > ..\do_lieu\do_0412\theo_moc.txt
# nếu đã làm MFN: bảng ngưỡng riêng
.venv\Scripts\python -m app.commands.tong_hop_theo_moc ..\do_lieu\do_0412\do_2026-12-04.csv ..\do_lieu\do_0412\moc_2026-12-04.csv --that MFN-01 --la MFN-04 > ..\do_lieu\do_0412\theo_moc_mfn.txt
# độ trễ chung, theo nguồn, theo số trạm gửi cùng lúc
.venv\Scripts\python -m app.commands.tong_hop_do_tre ..\do_lieu\do_0412\do_2026-12-04.csv --loai RECOGNIZE > ..\do_lieu\do_0412\do_tre.txt
# bảng tay
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\do_0412\tay_tn01.csv
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\do_0412\tay_tn02.csv
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\do_0412\tay_tn04.csv
.venv\Scripts\python -m app.commands.tong_hop_bang_tay gia-mao ..\do_lieu\do_0412\tay_gia_mao.csv
```

Nếu máy chủ đã ghi tệp kiểu cũ trong ngày, dòng mới nằm ở `do_2026-12-04_v2.csv` — dùng tệp `_v2`. Rồi báo Claude: Claude
đọc thẳng thư mục `do_lieu/do_0412/` (tệp chỉ có mã TNV, tên trạm, điểm số — không có danh tính, không có ảnh) và điền
báo cáo.

## 4. Sau buổi đo

1. Kiểm tra `do_lieu/do_0412/` đủ các tệp `.txt` ở mục 3.
2. Quản trị viên xóa mọi hồ sơ khuôn mặt ở MH-13; `do_nguong_trung` phải in `Số hồ sơ: 0`.
3. Hủy ảnh in; xóa ảnh, video giả mạo khỏi mọi thiết bị.
4. Trả `backend/.env` về bản dùng hằng ngày (bỏ `MEASURE_LOG_DIR`, `FACE_RECOGNIZER`, đổi lại tên CSDL).
5. **Không commit** `do_lieu/`.
