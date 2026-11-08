# Hướng dẫn tổ chức buổi đo số liệu

Dành cho người tổ chức buổi đo. Làm đúng thứ tự từ trên xuống. Cần 10 tình nguyện viên (TNV), vài người lạ, một laptop có
webcam, một tài khoản Quản trị viên và một tài khoản Người quản lý sự kiện không phải TNV.

**Ba điều quyết định cách đo:**

1. Người đã có bản ghi trong phiên nhận `ALREADY_RECORDED` **trước khi mở thử thách**. Mỗi sự kiện có đúng một phiên, nên mỗi
   người chỉ có một lượt `ACCEPTED` ở mỗi sự kiện.
2. Vì vậy dùng **bốn sự kiện riêng**: `Đo 0 - Thử camera`, `Đo 1 - Trong nhà`, `Đo 2 - Ngược sáng`, `Đo 3 - Chống giả mạo`.
3. `do_nguong_trung` đọc hồ sơ đang có trong CSDL: xóa hồ sơ thử cũ **trước** buổi đo, và chạy lệnh này **trước** khi xóa hồ sơ TNV.

---

## 1. Trước buổi đo

1. Thêm dòng sau vào `backend/.env` (`.env.example` chưa có dòng này):

   ```env
   MEASURE_LOG_DIR=../do_lieu
   ```

2. Khởi động lại backend, rồi chạy frontend với backend thật. Không dùng `npm run dev:mock`: chế độ đó không gọi backend nên không có số liệu.

   ```powershell
   cd backend
   .venv\Scripts\python -m uvicorn app.main:app --port 8000
   ```

   ```powershell
   cd frontend
   npm run dev
   ```

3. Quản trị viên vào MH-13 (`/admin/face-profiles`), thẻ "Hồ sơ khuôn mặt", bấm **Xóa dữ liệu** ở từng dòng còn dữ liệu, nhập lý do.
4. Kiểm tra trong `backend/`:

   ```powershell
   .venv\Scripts\python -m app.commands.do_nguong_trung
   ```

   Phải in đúng:

   ```text
   - Số hồ sơ: 0 (bỏ qua 0)
   Chưa đủ dữ liệu: cần ít nhất 2 hồ sơ.
   ```

   Còn `Số hồ sơ` khác 0 thì chưa được bắt đầu. Riêng câu "Chưa đủ dữ liệu" chưa đủ, vì còn sót 1 hồ sơ thì lệnh vẫn in câu đó.

File `do_lieu/do_<ngày>.csv` chỉ được tạo khi có lượt chụp trực tiếp ở MH-31 hoặc lượt nhận diện ở MH-23, nên kiểm ở mục 3.

---

## 2. Đồng ý của tình nguyện viên

Mỗi TNV đọc và ký phiếu trước khi gửi khuôn mặt. Phiếu ký tên thật giữ bản giấy, không chụp, không đưa vào repo.

> **Phiếu đồng ý tham gia đo thử hệ thống điểm danh khuôn mặt**
>
> - **Mục đích:** đo độ trễ, độ nhận đúng người và khả năng chặn giả mạo, phục vụ đồ án tốt nghiệp.
> - **Dữ liệu thu:** đặc trưng khuôn mặt (dãy 128 số) lưu trong CSDL. Máy chủ không lưu ảnh hay video.
> - **Ẩn danh:** bảng số liệu chỉ dùng mã TNV. Tài khoản dùng tên giả "Tình nguyện viên 01" đến "10".
> - **Ảnh và video thử giả mạo:** dùng ảnh in, ảnh trên màn hình và video của bạn để thử tấn công, bị hủy ngay sau buổi đo.
> - **Xóa dữ liệu:** hồ sơ khuôn mặt và mẫu tạm đi kèm bị xóa ngay sau buổi đo. Người bỏ dở khi chưa có hồ sơ thì mẫu tạm được người tổ chức dọn sau một ngày.
> - **Rút lui:** bạn được dừng bất cứ lúc nào, không cần nêu lý do. Hồ sơ của bạn bị xóa ngay khi đó.
>
> Ký tên: ........................ Ngày: ............

Ai rút lui giữa chừng: Quản trị viên xóa hồ sơ ở MH-13, bỏ các dòng của người đó, ghi lại số người thực đo.

---

## 3. Chuẩn bị tài khoản và hồ sơ

**Tài khoản.** Quản trị viên vào MH-11 (`/admin/accounts`), bấm **Nhập danh sách**, **Chọn file CSV**, chọn `docs/do-so-lieu/mau_tai_khoan_tnv.csv`, nhập lý do.
Cần sửa file thì mở bằng Excel và lưu đúng dạng **CSV UTF-8**, lưu dạng khác sẽ hỏng tiếng Việt. Tài khoản Người quản lý đăng nhập bằng email và không được là TNV. Chỉ Người quản lý của đúng sự kiện mới mở được MH-23, Quản trị
viên không vào được màn hình này.

**Bốn sự kiện.** Người quản lý tạo ở MH-21 (`/organizer/events/new`) rồi bấm **Công bố**, cả bốn với cùng giờ:

| Trường | Giá trị |
|---|---|
| Bắt đầu | Giờ T dự kiến bắt đầu đo, phải còn ở tương lai lúc Công bố |
| Kết thúc | T + 4 giờ. Qua giờ này phiên tự đóng |
| Hạn đăng ký | Để bằng giờ T |
| Số người tối đa | Để trống hoặc từ 10 trở lên |

Bốn sự kiện trùng giờ không sao, hệ thống không chặn đăng ký trùng giờ. Phiên chỉ mở được từ T − 30 phút. Mọi TNV phải đăng ký xong trước giờ T.

**Từng TNV**, lần lượt trên chính laptop buổi đo (backend chỉ chạy trên laptop, điện thoại không vào được nếu chưa làm theo hướng dẫn thử điện thoại):

1. Đăng nhập bằng MSSV `2251229801` đến `2251229810`, mật khẩu ban đầu là MSSV, rồi đổi mật khẩu theo yêu cầu.
2. Vào MH-31 (`/participant/face-profile`), đọc và tick ô đồng ý.
3. TNV01 đến TNV09 chọn **Chụp trực tiếp (khuyến khích)**, làm theo thử thách, gửi. Hồ sơ phải là "Hợp lệ".
   TNV10 chọn **Tải ảnh lên**. Hồ sơ phải là "Chờ xác minh".
4. Vào `/events`, mở từng sự kiện, bấm **Đăng ký**: cả bốn sự kiện, **riêng TNV09 không đăng ký `Đo 0`**.
5. Đăng xuất để người sau dùng.

Sau khi TNV01 gửi xong, kiểm tra file `do_lieu/do_<ngày>.csv` đã xuất hiện. Chưa có thì dừng, xem lại bước 1 của mục 1.

**Trùng oan.** Ai chụp trực tiếp mà về "Chờ xác minh" thì ghi mã TNV vào biên bản: đây là số liệu trùng oan. Không đổi
`FACE_DUPLICATE_THRESHOLD` giữa buổi. Người đó xử lý như TNV10 ở Phần 0. Trước Phần 1 mà vẫn còn ai "Chờ xác minh" thì bỏ người đó khỏi
Phần 1 và ghi lại số người thực đo.

---

## 4. Phần 0: thử camera thật sau B4

Từ T − 30 phút, Người quản lý mở MH-22 (`/organizer/events/:eventId`) của `Đo 0`, bấm **Mở phiên check-in**, rồi **Vào màn hình check-in**
để tới MH-23 (`/organizer/events/:eventId/checkin`). Camera tự chạy. **Ca nào sai thì dừng buổi đo.**

| Ca | Người | Kết quả đúng |
|---|---|---|
| 1 | TNV01 làm thử thách | Banner "Đã check-in", kèm họ tên, đơn vị (`ACCEPTED`) |
| 2 | TNV01 đứng lại lần nữa | Banner kèm họ tên "đã check-in lúc HH:mm", không có thử thách (`ALREADY_RECORDED`) |
| 3 | TNV09 | Banner "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức", không có họ tên (`LOW_CONFIDENCE`) |
| 4 | TNV10 làm thử thách | Banner "Chào Tình nguyện viên 10 — mời gặp ban tổ chức để xác nhận", vào khung "Chờ xác minh" (`NEEDS_VERIFICATION`). Người quản lý bấm vào dòng đó, bấm **Xác nhận đúng người** |
| 5 | TNV02 đến TNV08 lần lượt | Loại thử thách là ngẫu nhiên. Cho từng người check-in tới khi đã thấy đủ chớp mắt, quay trái, quay phải và cả ba đều qua |

Nếu cả 9 người vẫn chưa ra đủ ba loại, ghi lại loại còn thiếu và theo dõi tiếp ở các lượt đầu của Phần 1.

Xong Phần 0, TNV10 đăng nhập, vào MH-31, bấm **Gửi lại khuôn mặt**, chọn **Chụp trực tiếp (khuyến khích)**, để cả 10 hồ sơ cùng một cách gửi. Hồ sơ
phải là "Hợp lệ".

---

## 5. Phần 1: độ chính xác

Mở phiên `Đo 1`, đặt ánh sáng phòng bình thường. Xong thì mở phiên `Đo 2`, xoay để nguồn sáng mạnh ở sau lưng người đứng.

| Sự kiện | File | Số lượt |
|---|---|---|
| `Đo 1 - Trong nhà` | `do_lieu/chinh_xac_trong_nha.csv` | Mỗi TNV 5 lượt, thêm 10 lượt `LA` |
| `Đo 2 - Ngược sáng` | `do_lieu/chinh_xac_nguoc_sang.csv` | Mỗi TNV 5 lượt, thêm 10 lượt `LA` |

`LA` là người không đăng ký sự kiện. N = 10 (số người trong danh sách đăng ký).

Lượt đầu của mỗi người đi qua thử thách và ra `ACCEPTED`. Các lượt sau ra `ALREADY_RECORDED`, không qua thử thách. Cả hai đều tính nhận đúng
nếu banner đúng tên. Lượt đầu mà trượt thử thách thì ghi `LIVENESS_FAILED`, lượt sau người đó lại có thử thách.

Một lượt kết thúc khi banner ra kết quả cuối hoặc quá 15 giây. Chữ trên banner đổi sang mã như sau:

| Banner | `ket_qua` |
|---|---|
| Đã check-in | `ACCEPTED` |
| ... đã check-in lúc HH:mm | `ALREADY_RECORDED` |
| Chưa nhận ra — nếu chưa đăng ký sự kiện, ... | `LOW_CONFIDENCE` |
| Chưa xác minh được. Thử lại nhé | `LIVENESS_FAILED` |
| Mỗi lượt một bạn thôi nhé | `MULTIPLE_FACES` |
| ... mời gặp ban tổ chức để xác nhận | `NEEDS_VERIFICATION` |
| Quá 15 giây chưa ra các câu trên | `HET_GIO` |

Bảng dùng đúng 6 cột `luot,nguoi_that,ket_qua,nhan_la,so_giay,ghi_chu`, xem `docs/do-so-lieu/mau_do_chinh_xac.csv`:

- `nguoi_that`: `TNV01` đến `TNV10`, hoặc `LA`.
- `nhan_la`: mã TNV của họ tên trên banner, không có họ tên thì ghi `-`.
- `so_giay`: từ lúc đứng vào khung tới lúc banner ra kết quả, bấm giờ bằng điện thoại. `HET_GIO` ghi 15.
- `ghi_chu`: điều kiện đáng chú ý như đeo kính, đội mũ. Không ghi tên thật.

---

## 6. Phần 2: chống giả mạo

Chỉ dùng `Đo 3`. **Không ai tự check-in người thật ở sự kiện này**: người đã có bản ghi thì ảnh của họ không phải qua thử thách, lượt thử mất ý nghĩa.

`ANH_IN`, `ANH_MAN_HINH`, `VIDEO`, mỗi loại 10 lượt, ghi vào `do_lieu/chong_gia_mao.csv`, xem `docs/do-so-lieu/mau_chong_gia_mao.csv`.

- Người cầm ảnh hoặc màn hình đứng ngoài khung hình.
- Một lượt kết thúc khi banner ra kết quả cuối hoặc quá 15 giây.
- Banner ra `ALREADY_RECORDED` thì lượt đó **vô hiệu, không ghi vào bảng**.
- Lọt một lượt thì người bị giả đã có bản ghi: đổi sang ảnh của người khác.

| Điều xảy ra | `ket_qua_cuoi` | `outcome_cuoi` |
|---|---|---|
| Banner "Đã check-in" | `LOT` | `ACCEPTED` |
| Trượt thử thách | `BI_CHAN` | `LIVENESS_FAILED` |
| Không nhận ra | `BI_CHAN` | `LOW_CONFIDENCE` |
| Quá 15 giây không ra kết quả | `BI_CHAN` | `HET_GIO` |

Báo cáo tách riêng số bị chặn bởi thử thách (`LIVENESS_FAILED`) với số không nhận ra được (`LOW_CONFIDENCE`, `HET_GIO`): chỉ nhóm đầu chứng minh
thử thách có tác dụng.

---

## 7. Phần 3: xếp hàng (số liệu cho B7)

Dùng lại phiên `Đo 1`, nên chưa bấm **Kết thúc phiên** ở sự kiện này. 20 lượt có người đứng sau, 10 lượt cách 1 m và 10 lượt cách 2 m, ghi vào
`do_lieu/xep_hang.csv`, cùng cột với bảng độ chính xác, ghi `1m` hoặc `2m` ở `ghi_chu`.

Số cần lấy là số lượt `MULTIPLE_FACES` theo từng khoảng cách, đếm bằng Excel.

---

## 8. Phần 4: tổng hợp

**Làm ngay khi hồ sơ còn.** Chạy trong `backend/`, thay `<ngày>` bằng ngày đo.

Đầu tiên đo độ giống. Phải in `Số hồ sơ: 10`, `Số cặp: 45`. Chép toàn bộ kết quả vào `do_lieu/nguong_trung.txt`.

```powershell
.venv\Scripts\python -m app.commands.do_nguong_trung
```

Rồi tổng hợp độ trễ, độ chính xác và chống giả mạo:

```powershell
.venv\Scripts\python -m app.commands.tong_hop_do_tre ..\do_lieu\do_<ngày>.csv --loai RECOGNIZE
.venv\Scripts\python -m app.commands.tong_hop_do_tre ..\do_lieu\do_<ngày>.csv --loai LIVENESS
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\chinh_xac_trong_nha.csv
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\chinh_xac_nguoc_sang.csv
.venv\Scripts\python -m app.commands.tong_hop_bang_tay gia-mao ..\do_lieu\chong_gia_mao.csv
```

Thời gian check-in trọn vẹn chỉ lấy từ dòng `ACCEPTED`, vì `so_giay` của file đầy đủ trộn cả lượt không qua thử thách. Chép dòng tiêu đề và các dòng
`ACCEPTED` của hai file sang `do_lieu/luot_dau.csv`, rồi chạy:

```powershell
.venv\Scripts\python -m app.commands.tong_hop_bang_tay chinh-xac ..\do_lieu\luot_dau.csv
```

| Chỉ số | Lệnh | File nguồn | Đưa vào báo cáo |
|---|---|---|---|
| Độ trễ mỗi khung hình ở MH-23, gồm cả khung thử thách | `tong_hop_do_tre --loai RECOGNIZE` | `do_<ngày>.csv` | Bảng độ trễ nhận diện |
| Độ trễ thử thách lúc gửi khuôn mặt ở MH-31 | `tong_hop_do_tre --loai LIVENESS` | `do_<ngày>.csv` | Bảng độ trễ gửi khuôn mặt |
| Độ nhận đúng, nhận nhầm, từ chối, chặn người lạ | `tong_hop_bang_tay chinh-xac` | `chinh_xac_trong_nha.csv`, `chinh_xac_nguoc_sang.csv` | Bảng độ chính xác theo điều kiện ánh sáng, ghi N = 10 |
| Thời gian check-in trọn vẹn | `tong_hop_bang_tay chinh-xac` | `luot_dau.csv` | Bảng thời gian check-in |
| Tỷ lệ chặn giả mạo | `tong_hop_bang_tay gia-mao` | `chong_gia_mao.csv` | Bảng chống giả mạo |
| Phân bố độ giống, căn cứ chốt ngưỡng trùng | `do_nguong_trung` | `nguong_trung.txt` | Phần chốt `FACE_DUPLICATE_THRESHOLD` |
| Tỷ lệ `MULTIPLE_FACES` theo khoảng cách | Đếm bằng Excel | `xep_hang.csv` | Phần đánh giá B7 |

---

## 9. Sau buổi đo

Làm đúng thứ tự:

1. Kiểm tra `do_lieu/nguong_trung.txt` đã có đủ kết quả.
2. Quản trị viên vào MH-13 (`/admin/face-profiles`), bấm **Xóa dữ liệu** ở cả 10 hồ sơ TNV, nhập lý do.
3. Chạy `.venv\Scripts\python -m app.commands.do_nguong_trung` trong `backend/`. Phải in `Số hồ sơ: 0` và câu chưa đủ dữ liệu như ở mục 1.
4. Hủy ảnh in. Xóa ảnh, video thử giả mạo và ảnh TNV10 đã tải lên khỏi mọi thiết bị.
5. Xóa dòng `MEASURE_LOG_DIR` trong `backend/.env`, khởi động lại backend.
6. **Sau ít nhất một ngày**, chạy lệnh dưới để dọn mẫu tạm của người bỏ dở khi chưa có hồ sơ. Xóa hồ sơ ở bước 2 đã xóa mẫu tạm của 10 TNV. Lệnh không tự chạy theo lịch, phải chạy tay.

   ```powershell
   .venv\Scripts\python -m app.commands.don_du_lieu_khuon_mat
   ```

7. Giữ các file trong `do_lieu/`. Các file này không có danh tính, chỉ có mã TNV. Không commit thư mục này.

---

## 10. Cách viết kết quả

- **Mẫu nhỏ.** Chỉ báo số đo được kèm N và số lượt, không suy rộng ra toàn trường. Tỷ lệ nhận nhầm tăng theo N, nên số của N = 10 không đại diện cho
  sự kiện đông người.
- **Phần 1 đo độ nhận đúng người.** Trong 100 lượt người thật, tối đa 20 lượt `ACCEPTED` là đi trọn thử thách. Các lượt còn lại chỉ qua bước nhận diện.
- **Ngưỡng trùng chỉ chốt phía tránh báo oan.** Chọn cao hơn `max` của các cặp khác người một khoảng an toàn, và không nhỏ hơn `FACE_MATCH_THRESHOLD`.
  `do_nguong_trung` không đo mức bỏ sót một người gửi cùng khuôn mặt vào tài khoản thứ hai.
