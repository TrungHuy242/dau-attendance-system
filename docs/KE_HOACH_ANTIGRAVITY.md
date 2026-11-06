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

**Mục tiêu.** Anh cầm một tài liệu là tổ chức được buổi đo, không phải hỏi thêm, và số đo ra dùng được cho báo cáo.

**File.** Tạo `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md`, `docs/do-so-lieu/mau_tai_khoan_tnv.csv`, `backend/tests/test_mau_buoi_do.py`.
Không sửa code ứng dụng. Không sửa file nào khác.

**File CSV.** Dòng đầu đúng `Họ tên,Email,Đơn vị,MSSV`. Mười dòng tên giả `Tình nguyện viên 01` đến `10`, email `tnv01@dau.edu.vn`
đến `tnv10@dau.edu.vn`, đơn vị `Thử nghiệm`, MSSV `2251229801` đến `2251229810`.

**Ba sự thật của hệ thống quyết định cách đo. Tài liệu phải viết đúng theo đây:**

1. `ALREADY_RECORDED` trả về **trước khi mở thử thách** (`_pha_1_tim_nguoi` trong `recognition_service.py`). Người đã có bản ghi trong
   phiên thì không phải qua thử thách nữa. Một sự kiện có đúng một phiên, nên mỗi người chỉ có **một** lượt `ACCEPTED` mỗi sự kiện.
2. Vì vậy buổi đo dùng **bốn sự kiện riêng**, không dùng chung: `Đo 0 - Thử camera`, `Đo 1 - Trong nhà`, `Đo 2 - Ngược sáng`,
   `Đo 3 - Chống giả mạo`. Thứ tự: tạo, công bố, tình nguyện viên đăng ký xong rồi mới mở phiên.
3. `do_nguong_trung` đọc hồ sơ đang có trong CSDL. Chạy sau khi xóa hồ sơ thì không còn gì để đo, và hồ sơ thử cũ còn sót thì làm sai `max`.

**Tài liệu gồm đúng các phần sau, theo thứ tự:**

| Phần | Nội dung bắt buộc |
|---|---|
| Trước buổi đo | Thêm dòng `MEASURE_LOG_DIR=../do_lieu` vào `backend/.env` (anh tự sửa, `.env.example` chưa có dòng này), khởi động lại backend. File `do_lieu/do_<ngày>.csv` chỉ xuất hiện sau lượt chụp trực tiếp hoặc nhận diện đầu tiên. Chạy `npm run dev`, không dùng `npm run dev:mock`. Admin xóa mọi hồ sơ khuôn mặt thử cũ ở MH-13, rồi chạy `do_nguong_trung`: phải in `Chưa đủ dữ liệu: cần ít nhất 2 hồ sơ.` Chưa ra câu này thì chưa được bắt đầu |
| Đồng ý của tình nguyện viên | Phiếu ngắn: mục đích, dữ liệu thu (đặc trưng khuôn mặt, không lưu ảnh), chỉ dùng mã TNV trong bảng, ảnh in và video tấn công thử bị hủy sau buổi đo, **hồ sơ khuôn mặt xóa ngay sau buổi đo, mẫu tạm dọn sau một ngày**, được rút lui bất cứ lúc nào |
| Chuẩn bị tài khoản và hồ sơ | Admin nhập `mau_tai_khoan_tnv.csv`. Mỗi người đăng nhập bằng MSSV (mật khẩu ban đầu là MSSV), đổi mật khẩu, gửi khuôn mặt bằng **Chụp trực tiếp** ở MH-31. Riêng TNV10 gửi bằng Tải ảnh lên để dùng ở Phần 0. Tài khoản người quản lý chạy MH-23 không phải tình nguyện viên. Ai bị về "Chờ xác minh" do trùng thì ghi lại mã TNV: đây là số liệu trùng oan, không đổi ngưỡng giữa buổi |
| Phần 0: thử camera thật sau B4 | Dùng `Đo 0`, mọi người đăng ký trừ TNV09 (loại thử thách là ngẫu nhiên, ít người thì không thấy đủ ba loại). Năm ca: TNV01 được `ACCEPTED`; TNV01 lặp lại được `ALREADY_RECORDED`; TNV09 nhận `LOW_CONFIDENCE` với câu *"Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức"*; TNV10 nhận `NEEDS_VERIFICATION`, người quản lý bấm "Xác nhận đúng người"; ba thử thách chớp mắt, quay trái, quay phải đều qua. Ca nào sai thì dừng buổi đo. Xong Phần 0, TNV10 gửi lại bằng Chụp trực tiếp |
| Phần 1: độ chính xác | Cả 10 người đăng ký `Đo 1` và `Đo 2`. Mỗi người 5 lượt ở `Đo 1` vào `do_lieu/chinh_xac_trong_nha.csv`, 5 lượt ở `Đo 2` vào `do_lieu/chinh_xac_nguoc_sang.csv`. Thêm 20 lượt `LA` (người không đăng ký), 10 lượt mỗi file. Giải thích rõ: lượt đầu của mỗi người là `ACCEPTED`, các lượt sau là `ALREADY_RECORDED`; cả hai đều tính nhận đúng nếu banner đúng tên. Cách điền: `nhan_la` lấy từ họ tên trên banner đổi về mã TNV, không ra tên thì ghi `-`; quá 15 giây ghi `HET_GIO`. Ghi N = 10 |
| Phần 2: chống giả mạo | Chỉ dùng `Đo 3`, cả 10 người đăng ký nhưng **không ai tự check-in** ở sự kiện này. `ANH_IN`, `ANH_MAN_HINH`, `VIDEO`, mỗi loại 10 lượt, vào `do_lieu/chong_gia_mao.csv`. Lượt nào banner ra `ALREADY_RECORDED` thì **vô hiệu, không ghi vào bảng**, vì lượt đó không qua thử thách. Lọt một lượt thì người bị giả đó đã có bản ghi: đổi sang người khác. Ghi đúng `outcome_cuoi`, để báo cáo phân biệt chặn do thử thách (`LIVENESS_FAILED`) với không nhận ra (`LOW_CONFIDENCE`) |
| Phần 3: xếp hàng (số liệu cho B7) | Dùng phiên `Đo 1`. 20 lượt có người đứng sau, 10 lượt cách 1 m và 10 lượt cách 2 m, vào `do_lieu/xep_hang.csv`, cùng cột với bảng chính xác, ghi `1m` hoặc `2m` ở `ghi_chu`. Số cần lấy là số lượt `MULTIPLE_FACES` theo từng khoảng cách, đếm bằng Excel |
| Phần 4: tổng hợp | **Làm ngay khi hồ sơ còn.** Chạy trong `backend/`: `do_nguong_trung` đầu tiên, chép kết quả vào `do_lieu/nguong_trung.txt`. Rồi `tong_hop_do_tre ..\do_lieu\do_<ngày>.csv --loai RECOGNIZE`, `--loai LIVENESS`, `tong_hop_bang_tay chinh-xac` cho từng file, `tong_hop_bang_tay gia-mao`. Bảng: chỉ số → lệnh → file nguồn → đưa vào đâu trong báo cáo. Thời gian check-in trọn vẹn chỉ lấy từ các dòng `ACCEPTED`: chép riêng ra `do_lieu/luot_dau.csv` rồi chạy `chinh-xac`, vì `so_giay` của file đầy đủ trộn cả lượt không qua thử thách |
| Sau buổi đo | Theo đúng thứ tự: kiểm đã có `nguong_trung.txt`; Admin xóa hồ sơ của 10 tình nguyện viên ở MH-13; chạy `do_nguong_trung` phải ra câu chưa đủ dữ liệu; hủy ảnh in, xóa ảnh và video tấn công thử; bỏ dòng `MEASURE_LOG_DIR`; **sau một ngày** chạy `python -m app.commands.don_du_lieu_khuon_mat` để dọn mẫu tạm của các thử thách bỏ dở. Giữ file CSV không có danh tính, không commit `do_lieu/` |
| Cách viết kết quả | Mẫu nhỏ: chỉ báo số đo được kèm N và số lượt, không suy rộng ra toàn trường. Nói rõ Phần 1 đo **độ nhận đúng người**, chỉ 20 lượt `ACCEPTED` là đi trọn thử thách. Ngưỡng trùng chỉ chốt phía tránh báo oan: `do_nguong_trung` không đo mức bỏ sót |

**Test `backend/tests/test_mau_buoi_do.py`.** Đọc file trong `docs/do-so-lieu/` theo đường dẫn tính từ `__file__`, không chép dữ liệu vào test.

| # | Tình huống | Kỳ vọng |
|---|---|---|
| 1 | Dòng đầu `mau_tai_khoan_tnv.csv` | Đúng `Họ tên,Email,Đơn vị,MSSV` |
| 2 | Đưa 10 dòng qua `import_users` trên `session_test`, actor là admin tạo trong test | Tạo đủ 10 tài khoản, không dòng nào bị từ chối |
| 3 | Đăng nhập bằng MSSV `2251229801` và mật khẩu ban đầu | Thành công, bị bắt đổi mật khẩu |
| 4 | Header `mau_do_chinh_xac.csv`, `mau_chong_gia_mao.csv` | Khớp `HEADER_CHINH_XAC`, `HEADER_GIA_MAO` |
| 5 | Mọi `python -m app.commands.<tên>` trong `HUONG_DAN_BUOI_DO.md` | `app/commands/<tên>.py` tồn tại |

Dọn dữ liệu theo mẫu `clean_db`. Test không được gọi `SessionLocal`.

**Nghiệm thu.** Chạy thật hai lệnh `tong_hop_bang_tay` trên file tạm có vài dòng theo đúng hướng dẫn, gồm một dòng `ALREADY_RECORDED`, một
`HET_GIO`, một `LA`, dán kết quả vào báo cáo. Toàn bộ bộ test backend xanh. Mọi tên nút, câu chữ, mã màn hình phải đối chiếu với code,
không chép từ trí nhớ. Chỗ nào hướng dẫn không làm được thì ghi ở "Chỗ làm khác mô tả", không tự sửa code. Claude sẽ đi lại từng bước
của tài liệu theo code và kiểm thêm những điểm không báo trước.

### A4 · Cập nhật hướng dẫn thử điện thoại

**Mục tiêu.** `docs/HUONG_DAN_THU_DIEN_THOAI.md` viết từ 08/10, lúc frontend còn chạy mock. Từ 23/10 `npm run dev` gọi backend thật, nên làm theo
bản cũ sẽ vấp. Việc này chỉ sửa đúng một file đó. Không sửa code, không sửa `frontend/.env`, không sửa `frontend/.env.example`.

**Giữ nguyên:** Bước 2, 3, 4, 5, các lỗi 1, 2, 4, 5, 6, 7, 9, phần gỡ chứng chỉ, và cảnh báo không chép `rootCA-key.pem`.

**Thêm:**

1. **Bước 1:** trước dev server, phải chạy backend cổng 8000 trên laptop bằng `.venv\Scripts\python -m uvicorn app.main:app --port 8000` trong `backend/`.
   Giải thích: điện thoại chỉ gọi Vite, Vite chuyển `/api` qua proxy về backend, nên backend giữ `HOST=127.0.0.1`. Không chạy backend với `--host 0.0.0.0`.
2. **Mục mới sau Bước 2, "Đặt địa chỉ cho mã QR":** chỉ cần khi mở MH-22 trên laptop bằng `localhost`. Mở `frontend/.env`, chưa có file thì tạo từ
   `frontend/.env.example`, đặt `VITE_PUBLIC_BASE_URL=https://<IP>:5173` bằng đúng IP ở Bước 2, rồi khởi động lại dev server vì Vite chỉ đọc file này lúc
   khởi động. Để trống thì QR lấy địa chỉ trang đang mở. Đổi mạng là đổi IP, phải đặt lại. `frontend/.env` đã nằm trong `.gitignore`.
3. **Mục kết quả mới cuối tài liệu:** bảng để anh điền, hai cột **Wi-Fi trường** và **Hotspot**, năm dòng: mở được trang, bật camera trước, check-in thành
   công, bố cục dọc đúng, quét QR ở MH-22 mở được `/dk`.

**Sửa:**

4. **Bước 6, đăng nhập:** sinh viên đăng nhập bằng MSSV, tài khoản người quản lý bằng email. **Bỏ dòng ghi mật khẩu `123456`**, viết là dùng tài khoản người
   quản lý của mình. Màn hình check-in chỉ người quản lý của đúng sự kiện vào được.
5. **Bước 6, đường dẫn:** bỏ `ev-01`, đó là mã của dữ liệu mock. Ghi `https://<IP>:5173/organizer/events/<mã sự kiện>/checkin`, mã sự kiện lấy trên thanh địa chỉ
   ở trang chi tiết sự kiện. Muốn mở được phiên thì đặt giờ sự kiện theo `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md` mục 3.
6. **Bước 6, kết quả:** bỏ hai câu "Kết quả nhận diện vẫn do lớp API giả lập quyết định" và "Đổi kịch bản bằng nút công cụ phát triển". Thay bằng: kết quả là của
   backend thật, người thử phải có hồ sơ khuôn mặt và đã đăng ký sự kiện đó.
7. **Lỗi 3:** tách phần Wi-Fi trường chặn các máy nhìn thấy nhau thành một lỗi riêng, không viết lặp. Cách xử lý là dùng hotspot. Dùng hotspot thì IP đổi, phải
   chạy lại Bước 1, 2 và đặt lại mục QR.
8. **Lỗi 8:** viết lại vì MSW không còn dùng khi chạy `npm run dev`. Lỗi mới: trang mở được nhưng không đăng nhập được. Nguyên nhân thường gặp là backend chưa chạy
   cổng 8000 hoặc lỡ chạy `npm run dev:mock`.

**Nghiệm thu.** Dán kết quả lệnh sau vào báo cáo, phải không in dòng nào:

```text
grep -nE "123456|ev-01|MSW|giả lập|bình thí nghiệm|service worker" docs/HUONG_DAN_THU_DIEN_THOAI.md
```

Mọi lệnh, cổng, tên biến, tên nút, đường dẫn phải đối chiếu với `frontend/vite.config.ts`, `frontend/.env.example`, `frontend/package.json`,
`frontend/src/app/router.tsx`, không chép từ trí nhớ. Dán `git diff --stat` để chứng minh chỉ sửa một file. Chưa thử trên điện thoại thật thì ghi ở "Chưa phủ".
Claude sẽ đối chiếu từng dòng với code và kiểm thêm những điểm không báo trước.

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
