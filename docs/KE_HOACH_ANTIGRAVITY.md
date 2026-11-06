# Kế hoạch cho Antigravity — chuẩn bị buổi đo và tách ngưỡng trùng

> Lập 05/11/2026. Làm **từng việc một**, xong một việc thì dừng, báo cáo theo mục 6, chờ chấm rồi mới sang việc sau.

## 1. Câu lệnh giao việc

Chép nguyên đoạn này cho Antigravity, thay `A1` bằng việc đang làm:

```text
Đọc CLAUDE.md và docs/KE_HOACH_ANTIGRAVITY.md. Chỉ làm việc A1 theo đúng mô tả, không làm sang việc khác.
Tuân thủ mục 2. Xong thì báo cáo đúng mẫu ở mục 6, kèm nguyên văn kết quả lệnh. Không commit, không push.
```

## 2. Luật bắt buộc

- **Không commit, không push.** Chỉ để thay đổi trong cây làm việc cho Claude chấm.
- **Không đọc, không in, không sửa `backend/.env`.** Test chạy trên CSDL test qua `conftest.py`.
- **Không thêm thư viện, không thêm migration**, không đổi hợp đồng API, không sửa frontend trừ khi việc đó ghi rõ.
- Python chạy bằng `backend/.venv/Scripts/python`. Bộ test backend: `.venv/Scripts/python -m pytest -q -p no:cacheprovider`.
- **Không đưa dữ liệu thật vào repo:** không ảnh, video, embedding, họ tên hay MSSV thật. Tài khoản mẫu chỉ dùng tên giả.
- Không xóa chú thích giải thích "vì sao". Không tự refactor phần đang chạy tốt.
- Yêu cầu mâu thuẫn với CLAUDE.md hoặc docs/04 thì dừng lại hỏi, không tự quyết.
- Không báo "xong" khi chưa có kết quả lệnh. Báo số test thì ghi rõ phủ gì, chưa phủ gì.

## 3. Phân việc 8 mục còn lại

| Mục còn lại | Ai làm | Ghi chú |
|---|---|---|
| Đẩy 6 commit lên GitHub | **Anh** | Chạy `git push origin main` **trước** khi giao việc A1 |
| Đo số liệu | Antigravity chuẩn bị (A2, A3), **anh** đo cùng tình nguyện viên | Cần người thật |
| Thử lại camera thật sau B4 | **Anh**, theo phần 0 của hướng dẫn A3 | Bộ test dùng AI giả lập |
| Thử trên điện thoại | Antigravity sửa hướng dẫn (A4), **anh** thử | Cần máy thật |
| B8 tách ngưỡng trùng | Antigravity (A1), **anh** chốt giá trị sau khi đo | Mặc định giữ 0.363 |
| B7 nhiều khuôn mặt | Chờ số liệu | Chưa làm, xem mục 5 |
| B9 kênh liên hệ xóa dữ liệu | Antigravity (A5) sau khi có địa chỉ | Anh phải cung cấp địa chỉ |
| Báo cáo Word | **Anh**, theo `docs/THONG_SO_CHO_BAO_CAO.md` mục 1 | File không nằm trong repo |
| Chuyển sang `dau_app`, đặt lịch xóa dữ liệu | **Anh**, theo `backend/README.md` mục 4.1 và 23.3 | Động tới `.env` và máy thật |
| Hỏi cô (BR-08, đối chiếu đề cương) | **Anh** | |

Thứ tự: **A1 → A2 → A3 → A4**. A5 và A6 chỉ làm khi đủ điều kiện ở mục 5.

Hạn: xong A1 đến A4 trước **08/11/2026**, buổi đo xong trước **15/11**, vì sau đó còn phần ban tổ chức (`08_DacTa_BanToChuc.md`) và hạn
nộp báo cáo là **09/12**. Không làm việc T nào của bản đó trước khi có tag `v1.0-do-so-lieu`.

## 4. Các việc làm ngay

### A1 · Tách ngưỡng kiểm trùng (B8)

**Mục tiêu.** Kiểm trùng so một người với cả trường, nên cần ngưỡng riêng với ngưỡng so 1:1. Việc này **không đổi hành vi
mặc định**: giá trị mặc định vẫn là 0.363, anh chốt giá trị mới sau buổi đo.

**Làm.**
1. `backend/app/core/config.py`: thêm `FACE_DUPLICATE_THRESHOLD: float = 0.363` ngay sau `FACE_MATCH_THRESHOLD`, kèm chú
   thích vì sao tách. Thêm kiểm tra cấu hình: `FACE_DUPLICATE_THRESHOLD` nhỏ hơn `FACE_MATCH_THRESHOLD` thì không khởi động
   được, báo lỗi rõ tên hai tham số.
2. `backend/app/services/face_profile_service.py`, hàm `_luu_ho_so`: **chỉ** dòng tính `is_duplicate` dùng ngưỡng mới.
3. **Không đổi** các chỗ dùng `FACE_MATCH_THRESHOLD` còn lại: khóa đổi mặt trong `_luu_ho_so`, so vé thử thách trong
   `face_profile_service.py`, và ba chỗ trong `recognition_service.py`. Đây đều là so một với một hoặc so trong danh sách.
4. `backend/.env.example`: thêm dòng tham số. Tài liệu: thêm vào bảng ở `docs/THONG_SO_CHO_BAO_CAO.md` mục 2, sửa hàng "Nhận
   diện" cho đúng, sửa R-09 và mục "Đã có" trong `docs/GIOI_HAN_DA_BIET.md`, thêm vào `backend/README.md` mục 18.2.

**Test bắt buộc**, thêm vào `backend/tests/test_face_profiles.py`, dùng fake engine có sẵn trong file:

| # | Tình huống | Kỳ vọng |
|---|---|---|
| 1 | Giữ mặc định, độ giống đúng bằng 0.363 với tài khoản khác | `PENDING_VERIFICATION`, lý do `DUPLICATE` như cũ |
| 2 | Ngưỡng trùng đặt 0.6, độ giống 0.5, chụp trực tiếp | `ACTIVE`, không báo trùng |
| 3 | Ngưỡng trùng đặt 0.6, độ giống 0.7 | `PENDING_VERIFICATION`, lý do `DUPLICATE` |
| 4 | Ngưỡng trùng đặt 0.6, hồ sơ `ACTIVE` gửi mặt độ giống 0.5 so với mặt cũ | Khóa đổi mặt **không** đổi: vẫn tính theo 0.363, nên giữ `ACTIVE` |
| 5 | Ngưỡng trùng nhỏ hơn ngưỡng nhận diện | Tạo `Settings` báo lỗi |

**Nghiệm thu.** Toàn bộ bộ test backend xanh, không sửa test cũ, không có file frontend trong diff.

### A2 · Lệnh đo phân bố độ giống giữa các hồ sơ

**Mục tiêu.** Có số để chốt `FACE_DUPLICATE_THRESHOLD` sau buổi đo: so từng cặp hồ sơ của hai tài khoản khác nhau, xem độ giống cao
nhất tới đâu. Cột `similarity_score` của file đo tự động không dùng được, vì nó chỉ ghi người được nhận ra.

**File.** Tạo `backend/app/commands/do_nguong_trung.py` và `backend/tests/test_do_nguong_trung.py`. Sửa `backend/README.md` mục 24.3,
`docs/THONG_SO_CHO_BAO_CAO.md` mục 4. Không sửa file nào khác.

**Lệnh chạy:** `python -m app.commands.do_nguong_trung`, không có tham số.

**Ba hàm và `main`:**

1. `lay_embeddings(db: Session) -> list[bytes]`: chỉ `db.query(FaceProfile.embedding)`, lọc trạng thái `ACTIVE` và
   `PENDING_VERIFICATION`, `embedding` khác rỗng. **Không lấy `user_id`**, để lệnh không cầm danh tính.
2. `tinh_phan_bo(embeddings: list[bytes]) -> dict`: hàm thuần, không đụng CSDL.
   - Hằng `NGUONG_THU = (0.363, 0.40, 0.45, 0.50, 0.55, 0.60)`.
   - Đọc bằng `np.frombuffer(..., dtype=np.float32)`, đổi sang `float64`, chuẩn hóa độ dài về 1.
   - Dữ liệu khác 512 byte hoặc vector độ dài 0 thì bỏ qua, đếm vào `so_bo_qua`.
   - Tính cosine mọi cặp **hai hồ sơ khác nhau, mỗi cặp một lần**: nhân ma trận, lấy `np.triu_indices(n, k=1)`. Không dùng
     `get_face_engine()`, vì sẽ nạp mô hình.
   - Trả về đúng các khóa: `so_ho_so`, `so_bo_qua`, `so_cap`, `min`, `p50`, `p95`, `p99`, `max`, `dat_nguong`.
   - `p50`, `p95`, `p99` dùng `phan_vi` trong `app/core/do_so_lieu.py`, không tự viết.
   - `dat_nguong` là dict `{ngưỡng: số cặp}`, phép so `>=`.
   - Dưới 2 hồ sơ hợp lệ: `so_cap = 0`, sáu chỉ số thành `None`, `dat_nguong` toàn 0.
3. `in_ket_qua(kq: dict) -> None`: in theo mẫu dưới, số làm tròn 4 chữ số. Dưới 2 hồ sơ thì in `Chưa đủ dữ liệu: cần ít nhất 2 hồ
   sơ.` thay cho phần thống kê.
4. `main() -> None`: theo mẫu `don_du_lieu_khuon_mat.py`: đặt stdout UTF-8, `SessionLocal()`, `try / except / finally` đóng phiên.
   Lỗi thì in `LỖI: <tên kiểu lỗi>` ra stderr, thoát mã 1. Chỉ in tên kiểu lỗi, không in nội dung lỗi.

**Mẫu đầu ra:**

```text
Phân bố độ giống giữa các hồ sơ khuôn mặt
- Số hồ sơ: 10 (bỏ qua 0)
- Số cặp: 45
- Thấp nhất 0.0123 | p50 0.1502 | p95 0.2901 | p99 0.3310 | cao nhất 0.3412
- Số cặp đạt ngưỡng:
  0.363: 0 (0.00%)
  0.40: 0 (0.00%)
  ...
Lưu ý: số này chỉ có nghĩa khi mỗi người chỉ có một hồ sơ. Một người có hai tài khoản sẽ làm lệch kết quả.
```

**Luật riêng:**

- **Chỉ đọc:** không `commit`, không ghi file.
- **Tuyệt đối không in** id, họ tên, email, MSSV hay giá trị vector.
- **Không thêm migration, không thêm thư viện, không sửa frontend.**

**Bẫy khi viết test.** `main()` dùng `SessionLocal`, trỏ vào **CSDL chạy thật**, không phải CSDL test. Mọi test gọi `main()` **bắt
buộc** có `monkeypatch.setattr(do_nguong_trung, "SessionLocal", session_test)`. Thiếu dòng này là chạy trên dữ liệu thật, trừ thẳng 2 điểm.

**Dữ liệu test.** Dùng vector 128 chiều có giá trị biểu diễn chính xác, để biên đúng thật, không dùng 0.363 (A1 đã vấp lỗi sai số float):
`A = (1, 0, 0, ...)`, `B = (0, 1, 0, ...)`, `C = (0.5, 0.5, 0.5, 0.5, 0, ...)`. Khi đó A·B = 0 và A·C = B·C = 0.5 chính xác.

**Test bắt buộc:**

| # | Tình huống | Kỳ vọng |
|---|---|---|
| 1 | `tinh_phan_bo([A, B, C])` | `so_ho_so` 3, `so_cap` 3, `min` 0.0, `max` 0.5, `p50` 0.5 |
| 2 | `tinh_phan_bo([A, C])`, độ giống đúng bằng 0.5 | `dat_nguong[0.50]` là 1, `dat_nguong[0.55]` là 0 |
| 3 | Hai vector giống hệt nhau | `so_cap` 1, `max` xấp xỉ 1.0, không có cặp một hồ sơ với chính nó |
| 4 | `[]` và `[A]` | Không lỗi, `so_cap` 0, các chỉ số `None`, `dat_nguong` toàn 0 |
| 5 | `[A, b"sai", vector toàn 0]` | `so_ho_so` 1, `so_bo_qua` 2, `so_cap` 0 |
| 6 | CSDL có đủ `ACTIVE`, `PENDING_VERIFICATION`, `DISABLED`, `NOT_ENROLLED`, và một `ACTIVE` có `embedding` rỗng | `lay_embeddings` trả đúng 2 phần tử |
| 7 | `main()` với dữ liệu có họ tên, email giả, đọc qua `capsys` | Đầu ra không chứa id, email, họ tên, có câu lưu ý cuối |
| 8 | `main()` khi dưới 2 hồ sơ | In câu chưa đủ dữ liệu, không ném lỗi |
| 9 | Đọc `user_id`, `status`, `updated_at`, `embedding` trước và sau khi chạy `main()` | Không đổi gì |

Dọn dữ liệu theo mẫu fixture `clean_db` trong `tests/test_face_retention.py`.

**Tài liệu.** README mục 24.3 thêm mục "3. Lệnh đo độ giống giữa các hồ sơ": lệnh chạy, ý nghĩa, câu lưu ý, và cách đọc số để chốt
ngưỡng: chọn giá trị cao hơn `max` của các cặp khác người một khoảng an toàn. `docs/THONG_SO_CHO_BAO_CAO.md` mục 4 thêm một dòng về lệnh.

**Nghiệm thu.** Toàn bộ bộ test backend xanh. Báo cáo đủ mọi mục ở mục 6 của kế hoạch, kể cả "Chưa phủ" và "Chỗ làm khác mô tả".
Claude sẽ phá thử: đổi `k=1` thành `k=0`, đổi `>=` thành `>`, bỏ lọc trạng thái, bỏ phần chuẩn hóa độ dài. Cả bốn phải làm test đỏ.

### A3 · Hướng dẫn buổi đo và mẫu dữ liệu

**Mục tiêu.** Anh cầm một tài liệu là tổ chức được buổi đo, không phải hỏi thêm. Việc này chỉ sửa tài liệu và file mẫu.

**Làm.** Tạo `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md` và `docs/do-so-lieu/mau_tai_khoan_tnv.csv`.

File CSV dùng đúng cột của nhập tài khoản: `Họ tên,Email,Đơn vị,MSSV`. Mười dòng tên giả `Tình nguyện viên 01` đến `10`, email
`tnv01@dau.edu.vn` đến `tnv10@dau.edu.vn`, đơn vị `Thử nghiệm`, MSSV `2251229801` đến `2251229810`.

Tài liệu gồm đúng các phần sau:

| Phần | Nội dung bắt buộc |
|---|---|
| Trước buổi đo | Đặt `MEASURE_LOG_DIR=../do_lieu`, khởi động lại backend, gọi thử một lượt để thấy file `do_<ngày>.csv`. Không dùng `npm run dev:mock`. Chạy `npm run dev` |
| Đồng ý của tình nguyện viên | Phiếu ngắn: mục đích, dữ liệu thu, chỉ dùng mã TNV trong bảng, **xóa hồ sơ khuôn mặt ngay sau buổi đo**, được rút lui bất cứ lúc nào |
| Phần 0: thử camera thật sau B4 | Năm ca: người đã đăng ký được `ACCEPTED`; lặp lại được `ALREADY_RECORDED`; người chưa đăng ký nhận `LOW_CONFIDENCE` với câu *"Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức"*; hồ sơ tải ảnh lên nhận `NEEDS_VERIFICATION`; ba thử thách chớp mắt, quay trái, quay phải đều qua. Ca nào sai thì dừng buổi đo |
| Phần 1: độ chính xác | 10 người × 10 lượt, chia hai file: `do_lieu/chinh_xac_trong_nha.csv` và `do_lieu/chinh_xac_nguoc_sang.csv`, mỗi người 5 lượt mỗi file. Thêm 20 lượt `LA` (người không đăng ký). Ghi N = số người trong danh sách đăng ký |
| Phần 2: chống giả mạo | `ANH_IN`, `ANH_MAN_HINH`, `VIDEO`, mỗi loại 10 lượt, vào `do_lieu/chong_gia_mao.csv` |
| Phần 3: xếp hàng (số liệu cho B7) | 20 lượt có người đứng sau, 10 lượt cách 1 m và 10 lượt cách 2 m, vào `do_lieu/xep_hang.csv`, ghi khoảng cách ở `ghi_chu` |
| Phần 4: tổng hợp | Đúng các lệnh `tong_hop_do_tre`, `tong_hop_bang_tay chinh-xac`, `tong_hop_bang_tay gia-mao`, `do_nguong_trung`, và số liệu nào vào bảng nào của báo cáo |
| Sau buổi đo | Xóa hồ sơ khuôn mặt tình nguyện viên, giữ file CSV không có danh tính, không commit `do_lieu/` |
| Cách viết kết quả | Mẫu nhỏ: chỉ báo số đo được kèm N và số lượt, không suy rộng ra toàn trường |

**Nghiệm thu.** Chép tạm vài dòng mẫu đúng tên cột vào một thư mục tạm và chạy thật hai lệnh `tong_hop_bang_tay`, dán kết quả
vào báo cáo. Cột phải khớp `HEADER_CHINH_XAC`, `HEADER_GIA_MAO` trong `tong_hop_bang_tay.py`. Nhập thử file TNV bằng test hoặc
gọi hàm nhập trên CSDL test để chắc không dòng nào bị từ chối, sau đó dọn sạch.

### A4 · Cập nhật hướng dẫn thử điện thoại

**Mục tiêu.** `docs/HUONG_DAN_THU_DIEN_THOAI.md` viết từ 08/10, trước khi frontend gọi backend thật. Việc này chỉ sửa tài liệu.

**Làm.**
1. Bước 1 thêm: phải chạy backend cổng 8000 trên laptop. Frontend chuyển `/api` qua proxy của Vite nên backend giữ
   `HOST=127.0.0.1`, không mở backend ra mạng.
2. Thêm cách đặt `VITE_PUBLIC_BASE_URL` trong `frontend/.env` thành địa chỉ LAN, để mã QR ở MH-22 mở được từ điện thoại.
3. Bước 6 sửa cách đăng nhập: sinh viên dùng MSSV, tài khoản người quản lý dùng email.
4. Thêm mục lỗi: Wi-Fi trường có thể chặn các máy nhìn thấy nhau, khi đó điện thoại không mở được dù đúng địa chỉ. Cách xử lý
   là dùng hotspot.
5. Thêm bảng kết quả để anh điền, hai cột **Wi-Fi trường** và **Hotspot**, các dòng: mở được trang, bật camera trước, check-in
   thành công, bố cục dọc đúng, quét QR ở MH-22 mở được `/dk`.

**Nghiệm thu.** Mọi lệnh, cổng, tên biến trong tài liệu khớp `frontend/vite.config.ts`, `frontend/.env.example`,
`frontend/package.json`. Giữ nguyên các bước cài chứng chỉ đang đúng.

## 5. Các việc có điều kiện

| Việc | Điều kiện | Nội dung |
|---|---|---|
| **A5 · B9 kênh xóa dữ liệu** | Anh đưa địa chỉ liên hệ chính thức của ban tổ chức | Thêm kênh liên hệ vào `consentDelete` trong `frontend/src/features/participant/constants/labels.ts`. Đổi văn bản đồng ý thì **tăng `FACE_CONSENT_VERSION` ở cả** `backend/app/core/config.py` **và** `frontend/src/shared/constants/face.ts`. Giữ nguyên câu MH-31 về tải ảnh lên |
| **A6 · B7 nhiều khuôn mặt** | Đã có số liệu phần 3, Claude viết mô tả riêng | Không tự làm. Chỉ làm nếu số liệu xấu |
| **Chốt ngưỡng trùng** | Đã có kết quả `do_nguong_trung` | Anh và Claude chọn giá trị, chỉ đổi cấu hình |

## 6. Mẫu báo cáo sau mỗi việc

```text
Việc: A?
File đã sửa / tạo: <danh sách>
Đã làm: <gạch đầu dòng theo từng ý của mô tả>
Bảng test: <số thứ tự tình huống → tên hàm test → kết quả>
Kết quả lệnh: <dán nguyên văn dòng cuối của pytest và các lệnh đã chạy>
Chưa phủ: <những gì chưa kiểm được>
Chỗ làm khác mô tả: <ghi rõ và lý do, không có thì ghi "không">
```

## 7. Cách chấm

Claude đọc diff, chạy lại test, viết test thăm dò khi cần. **Dưới 8 điểm phải sửa rồi chấm lại.**

| Tiêu chí | A1, A2 (code) | A3, A4 (tài liệu) | Điểm |
|---|---|---|---|
| Đúng yêu cầu | Đúng chức năng, không đổi hành vi ngoài phạm vi | Đủ mọi phần bắt buộc, làm theo được | 4 |
| Khớp hệ thống | Không đổi API, đúng tên tham số | Lệnh, cột, cổng, tên biến khớp code | 2 |
| Kiểm chứng | Đủ bảng test, test bắt được lỗi khi phá code | Đã chạy thật phần nghiệm thu | 2 |
| Cấu trúc | Theo mẫu có sẵn, không dư thừa | Ngắn, đúng thứ tự làm | 1 |
| An toàn | Không lộ danh tính, không đụng `.env` | Không dữ liệu thật, có bước xóa hồ sơ | 1 |

Trừ thẳng 2 điểm nếu báo cáo ghi đã chạy mà Claude chạy lại không ra kết quả đó.
