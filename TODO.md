# TODO — việc hoãn lại, chưa làm

## Playwright — kết quả báo cáo cũ KHÔNG còn tái lập được (30/09/2026)

Trước 30/09/2026 mọi script Playwright nằm ở **thư mục tạm của phiên làm việc** và đã bị dọn
mất. Từ 30/09/2026 bộ kiểm nằm trong repo: `frontend/e2e/`, chạy `npm run e2e` (cần
`npm run dev` đang chạy). Dưới đây là những con số trong báo cáo cũ **không thể chạy lại để
kiểm** — chỉ còn là lời khẳng định lúc đó, kèm ảnh chụp trong `frontend/screenshots/`.

**Đã dựng lại trong `frontend/e2e/` (tái lập được):**

| Bộ mới | Thay cho | Phủ |
|---|---|---|
| `s23-dot2.mjs` — 21 kiểm | S-23 đợt 2 (báo cáo cũ 26/26) | Một request tại một thời điểm (SLOW), trần 3 lần/giây, thử thách → ghi nhận, **khóa 3 giây**, MSSV che, chèn bản ghi, 5 lượt gần nhất, ALREADY_RECORDED tone trung tính, thủ công tự tạm dừng, kết thúc phiên → S-25 |
| `s23-dot3.mjs` — 26 kiểm | S-23 đợt 3 (báo cáo cũ 47/47) | 3 lỗi camera, **giãn nhịp mất mạng 1/2/4/8s** + phục hồi, **token hết hạn** (làm mới đúng 1 lần), buổi bị đóng từ nơi khác, mở S-23 cho buổi đã đóng, **rời trang: hủy request + dừng camera** |
| `giao-dien-dau.mjs` — 29 kiểm | ảnh DAU_01..06 | Nhận diện xanh DAU, banner MH-23 (ACCEPTED, NOT_REGISTERED), MH-24 |
| `phan-trang.mjs` — 6 kiểm | — | Phân trang tiếng Việt ở 6 bảng |
| `mock-bi-bo-qua.mjs` — 2 kiểm | — | Lỗi đăng nhập 502 khi MSW bị bỏ qua |
| `chuyen-huong.mjs` — 13 kiểm | — | Đợt 2: vai trò cộng dồn, menu hai nhóm, lọc vai trò |
| `su-kien.mjs` — 45 kiểm | — | Đợt 3a/3b: MH-20/21/22/25, BR-11 khóa nút kèm lý do, BR-33 hộp lý do, BR-18 trên MH-23, MH-10/12/13, trang người tham gia, cảnh báo đủ chỗ / hết hạn, cột thao tác không bị cắt |
| `dien-thoai.mjs` — 22 kiểm | — | Đợt 3b: MH-23 390×844 — camera trước, bố cục dọc, ẩn danh sách bên cạnh, header không tràn, không cuộn ngang |

> Từ đợt 3a (04/10/2026) route là `/organizer/events/:eventId/checkin` và `/results`; các tên
> S-23/S-25 trong bảng dưới là tên cũ của MH-23/MH-24 (file 04 mục 9).

**KHÔNG tái lập được (script đã mất, chưa dựng lại):**

| Báo cáo cũ | Con số đã báo | Phần chưa có trong `e2e/` |
|---|---|---|
| S-23 đợt 2 | 26/26 | Banner **xếp hàng mỗi người ≥ 3 giây** khi nhiều người liên tiếp; khung hướng dẫn khớp vùng trung tâm trên ảnh thật (`object-fit: contain`); lật gương chỉ ở hiển thị; màn hình gọn trong một khung nhìn 1440×900; phím Space tạm dừng |
| S-23 đợt 3 | 47/47 | **Bảng mục 7 — mỗi dòng banner một ảnh** (NO_FACE, MULTIPLE_FACES, LOW_CONFIDENCE, NOT_IN_CLASS, 3 loại thử thách, LIVENESS_FAILED, ACCEPTED, ALREADY_RECORDED) kèm kiểm "không lộ MSSV đầy đủ" từng dòng; ảnh danh sách chọn SV thủ công |
| S-25 | 52/52 | Toàn bộ: điền sẵn số tiết, có phép, thủ công SV đến muộn, xác nhận, sửa sau xác nhận (A.14: nguyên nhân / "Vì sao sửa?"), lịch sử, 4 trạng thái, lỗi khi xác nhận, OPEN → kết thúc, cột ước tính |
| S-30 | 24/24 | Toàn bộ trừ màu vạch: ô chọn phòng, kéo vạch bằng chuột/phím, vạch dốc > 45°, lưu thất bại, phòng mới → tạo, F5 |
| S-22 chọn phòng | 2/2 | Ô chọn phòng khóa phòng chưa cấu hình |
| S-29 | (Đợt S-29) | Lỗi camera ở đăng ký, **ảnh xem trước object URL thu hồi đúng 4 đường**, cảnh báo trùng |
| S-40 / S-41 / S-42 | 7/7 · 5/5 · 5/5 | Toàn bộ |
| S-31 | 6/6 | Toàn bộ, gồm tải CSV và lọc vượt ngưỡng |
| S-27 · UC-21 | 8/8 · 6/6 | Sửa sự kiện → timeline tính lại; công tắc bật/tắt giữa buổi |
| Đường demo | 8/8 | Tài khoản mẫu 3 vai, widget dev mở được |
| CSV mở bằng Excel | kiểm tay qua Excel COM | Script tải file + đọc ô bằng Excel |
| Các màn Admin, S-02, S-20..S-22 | các đợt trước 20/09–24/09 | Toàn bộ |

Các **test Vitest** luôn nằm trong repo (427 trước chuyển hướng; 332 sau đợt 3b — xem báo cáo đợt 3b).

**Playwright trong repo — đã duyệt (01/10/2026).** `playwright` ghim `1.62.1` trong
`devDependencies`; `e2e/lib/chung.mjs` chỉ nạp từ `node_modules` của dự án (bỏ đường tìm trong
cache `npx`). Máy mới: `npm i` rồi `npx playwright install chromium`.

**Thứ tự dựng lại phần chưa có — để sau buổi báo cáo:**

1. **Đường demo** — đúng luồng trình bày cho GVHD.
2. **S-25** — khép luồng lõi (mở buổi → nhận diện → xem lại → xác nhận).
3. **S-29** — ảnh xem trước object URL thu hồi đúng 4 đường (xác nhận / hủy / chụp lại / rời
   trang) — quyền riêng tư.
4. Các màn còn lại.

## Hàng chờ duyệt mắt

Ảnh do Playwright chụp, đang chờ người làm đồ án xem và duyệt phần thẩm mỹ
(CLAUDE.md mục 10 — Claude chịu trách nhiệm chức năng, không tự duyệt giao diện).
Duyệt cái nào thì gạch cái đó.
Mở `frontend/screenshots/index.html` để xem hết một lượt trên cùng một trang.

| | Ảnh trong `frontend/screenshots/` | Nội dung |
|---|---|---|
| [ ] | `DOT3B_01..06`, `DAU_04_MH-23-accepted.png` | Đợt 3b: MH-23 điện thoại 390×844 (thử thách, đã check-in, chưa đăng ký), banner màn rộng, cảnh báo đủ chỗ / hết hạn, MH-24 |
| [ ] | `DOT3A_01..14` | Đợt 3a: MH-20 (có dữ liệu, rỗng), MH-21 (lỗi, hộp lý do), MH-22 (quá sớm, mở được), MH-25 (có dữ liệu, chưa chọn), MH-10, MH-12 (+ hộp đổi), MH-13, trang người tham gia, MH-32 |
| [ ] | `S-20_1_co-du-lieu.png` | Lớp phụ trách, 2 lớp, dòng phụ cỡ chữ `base` |
| [ ] | `S-20_5_doi-nguoi-dung-khong-ro-cache.png` | Đổi người dùng không rò cache (SEC-01) |
| [ ] | `S-02_1_chua-nhap.png` | Đổi mật khẩu, form trống |
| [ ] | `S-02_2_loi-validate-client.png` | Lỗi validate phía client |
| [ ] | `S-02_3_sai-mat-khau-hien-tai.png` | Lỗi 422 từ server, gắn dưới đúng ô |
| [ ] | `S-02_4_thanh-cong-buoc-dang-nhap-lai.png` | Đổi xong, về trang đăng nhập kèm lời nhắn |
| [ ] | `S-12_1_co-du-lieu.png` | Lớp học phần, 5 lớp |
| [ ] | `S-12_2_modal-sua-nguong-vang.png` | Modal sửa, chú thích BR-09 cạnh ô ngưỡng |
| [ ] | `S-12_3_loi-ma-lop-trung.png` | Lỗi 409 từ server gắn dưới ô Mã lớp |
| [ ] | `S-12_4_dang-tai.png` | Khung chờ dạng bảng, 8 cột |
| [ ] | `S-12_5_loi.png` | Lỗi tải trang + nút Thử lại |
| [ ] | `S-12_6_rong-tim-khong-thay.png` | Rỗng do tìm kiếm không khớp |
| [ ] | `S-14_1_co-du-lieu.png` | Phân công giảng viên, có lớp chưa phân công |
| [ ] | `S-14_2_modal-phan-cong.png` | Modal có ô chọn GV, nút khóa khi chưa nhập lý do |
| [ ] | `S-14_3_sau-khi-phan-cong.png` | KTPM2026.01 đã có giảng viên |
| [ ] | `S-14_4_dang-tai.png` | Khung chờ |
| [ ] | `S-14_5_loi.png` | Lỗi tải trang |
| [ ] | `S-14_6_rong.png` | Chưa có lớp nào để phân công |
| [ ] | `S-12_7_modal-doi-nguong-bat-buoc-ly-do.png` | Đổi ngưỡng — thao tác riêng, bắt buộc lý do |
| [ ] | `S-14_7_chan-khi-co-buoi-mo.png` | 409 — lớp đang có buổi điểm danh mở |
| [ ] | `S-11_1_co-du-lieu.png` | Quản lý tài khoản, 99 tài khoản |
| [ ] | `S-11_2_dong-cua-chinh-minh.png` | Nhãn "Bạn", hai nút bị khóa |
| [ ] | `S-11_3_mat-khau-tam-hien-mot-lan.png` | Mật khẩu tạm, không có nút X |
| [ ] | `S-11_4_ep-doi-mat-khau-tam.png` | Đăng nhập bằng mật khẩu tạm → ép đổi |
| [ ] | `S-11_5_dang-tai.png` · `S-11_6_loi.png` · `S-11_7_rong.png` | Ba trạng thái còn lại |
| [ ] | `S-15_1_co-du-lieu.png` | Hồ sơ khuôn mặt — không cột ảnh (BR-13) |
| [ ] | `S-15_2_modal-xoa-go-lai-mssv.png` | Xóa: lý do + gõ lại MSSV |
| [ ] | `S-15_3_dang-tai.png` · `S-15_4_loi.png` · `S-15_5_rong.png` | Ba trạng thái còn lại |
| [ ] | `S-13_1_buoc-dau.png` | Import — bước 1, chưa chọn lớp |
| [ ] | `S-13_2_xem-truoc-co-loi-khoa-nut.png` | Xem trước đủ 3 loại dòng, còn lỗi → nút khóa |
| [ ] | `S-13_3_hoan-tat.png` | Nhập xong, sĩ số 40 → 42 |
| [ ] | `S-13_4_du-lieu-song-qua-F5.png` | Dữ liệu mock sống qua lần tải lại |
| [ ] | `S-13_5_loi.png` | Lỗi đọc file + nút Thử lại |
| [ ] | `S-11_8_loc-chua-doi-mat-khau.png` | Bộ lọc "Chưa đổi mật khẩu lần đầu" |
| [ ] | `S-10_1_co-du-lieu.png` | Tổng quan — 6 thẻ số liệu, không biểu đồ |
| [ ] | `S-16_1_co-du-lieu.png` | Audit Log — 4 bộ lọc, phân trang máy chủ |
| [ ] | `S-16_2_drawer-gia-tri-cu-moi.png` | Drawer chi tiết, `excused: false → true` |
| [ ] | `S-21_1_co-du-lieu-buoi-dang-mo.png` | Chi tiết lớp — dải BR-02, nút "Vào phiên nhận diện" |
| [ ] | `S-21_2_tab-buoi-diem-danh.png` | Tab lịch sử buổi, mới nhất trước |
| [ ] | `S-21_3_dang-tai.png` · `S-21_4_loi.png` | Khung chờ dạng bảng, lỗi + nút thử lại |
| [ ] | `S-21_5_rong-chua-co-buoi.png` · `S-21_6_rong-chua-co-sinh-vien.png` | Hai trạng thái rỗng của hai tab |
| [ ] | `S-21_7_khong-thuoc-phan-cong.png` | Mở lớp của GV khác — báo rõ, không im lặng chuyển hướng |
| [ ] | `S-22_1_form-chon-san-lop.png` | Mở buổi — vào từ S-21, lớp chọn sẵn |
| [ ] | `S-22_2_bat-theo-doi-ra-vao.png` | Bật ra/vào → ô Phòng học mới hiện |
| [ ] | `S-22_3_loi-phong-chua-cau-hinh.png` | 422 — phòng chưa cấu hình vạch ảo |
| [ ] | `S-22_4_loi-409-lop-da-co-buoi-mo.png` | 409 — BR-02 |
| [ ] | `S-22_5_mo-buoi-thanh-cong.png` · `S-22_6_buoi-moi-hien-o-S-21.png` | Mở xong chuyển sang S-23; quay lại thấy buổi mới |
| [ ] | `S-22_7_dang-tai.png` · `S-22_8_rong-chua-co-lop.png` · `S-22_9_loi.png` | Ba trạng thái còn lại |
| [ ] | `S-29_1_chua-chon-sinh-vien.png` | Đăng ký khuôn mặt — người cần đăng ký lên đầu bảng |
| [ ] | `S-29_2_camera-dang-chay.png` | Webcam GIẢ của Chromium (hình tròn xanh) — không phải camera thật |
| [ ] | `S-29_3_anh-dat.png` · `S-29_4_da-kich-hoat.png` | Chụp đạt → tick đối chiếu → kích hoạt |
| [ ] | `S-29_5_anh-khong-dat.png` | Ảnh không đạt, nút xác nhận khóa |
| [ ] | `S-29_6_trung-cung-lop.png` · `S-29_7_trung-lop-khac.png` | BR-20 — cùng lớp có tên; lớp khác ẩn tên và nói vì sao |
| [ ] | `S-29_8` · `S-29_9` · `S-29_10` | Ba lỗi camera: bị từ chối, không có camera, đang bận |
| [ ] | `S-29_11_dang-tai.png` · `S-29_12_loi.png` · `S-29_13_rong-chua-co-lop.png` | Ba trạng thái dữ liệu còn lại |
| [ ] | `S-23_1_dang-quet.png` | Phiên nhận diện — đang quét, khung hướng dẫn, camera lật gương |
| [ ] | `S-23_2_thu-thach.png` · `S-23_3_da-diem-danh.png` | Thử thách "Chào {tên} — hãy chớp mắt" → dấu tích xanh + MSSV đã che |
| [ ] | `S-23_4_tam-dung.png` · `S-23_5_thu-cong-dang-mo.png` | Tạm dừng; modal thủ công chọn sẵn SV, vòng nhận diện tự dừng |
| [ ] | `S-23_6_xac-nhan-ket-thuc.png` · `S-23_7_da-khoa.png` | Hộp thoại kết thúc đúng nguyên văn; buổi đã khóa, không bật camera |
| [ ] | `S-23_8_khung-huong-dan-camera-4x3.png` | Camera 4:3 — dải trống hai bên, khung vẫn trùng vùng trung tâm |
| [ ] | `S-23_9_man-1366x768.png` · `…1280x720` · `…1920x1080` | Gọn một khung nhìn ở ba cỡ màn laptop phổ biến |
| [ ] | **Cỡ chữ banner — thử thật cách 2 m** | Đã thêm bậc "màn hình công khai" 48/32px (design.md). Người làm đồ án đứng thử cách laptop 2 m rồi chốt |
| [ ] | `S-23_t01` … `S-23_t11` | ĐỦ 11 dòng bảng đặc tả mục 7 (t06a/t06b: quay trái / quay phải) |
| [ ] | `S-23_e01_loi-camera.png` · `S-23_e02_mat-ket-noi.png` | Lỗi camera → tạm dừng; mất kết nối sau 3 lần lỗi |
| [ ] | `S-23_e03_bi-dong-tu-noi-khac.png` · `S-23_e04_danh-sach-thu-cong-dang-mo.png` | Buổi bị đóng từ nơi khác → LOCKED; danh sách chọn SV trong modal |
| [x] | `S-25_01_da-dong-co-du-lieu.png` | Buổi đã đóng — số tiết vắng điền sẵn, MSSV đầy đủ |
| [x] | `S-25_02_gv-nhap-so-tiet-va-co-phep.png` | GV nhập 1 tiết cho SV đến muộn, tick Có phép |
| [x] | `S-25_03_modal-thu-cong-mssv-day-du.png` · `S-25_04_sau-thu-cong-nhan-thu-cong.png` | Thủ công SV đến muộn; nhãn Thủ công + nguyên nhân · lý do |
| [x] | `S-25_05_hop-thoai-xac-nhan.png` · `S-25_06_da-xac-nhan.png` | Hộp thoại tóm tắt con số; chế độ đã xác nhận |
| [x] | `S-25_07_modal-sua-bat-buoc-ly-do.png` · `S-25_08_lich-su-thay-doi.png` | Sửa sau xác nhận (ReasonModal); lịch sử gom theo lần sửa |
| [x] | `S-25_09_dang-tai.png` · `S-25_10_loi.png` · `S-25_11_rong.png` | Ba trạng thái còn lại |
| [x] | `S-25_12_loi-khi-xac-nhan.png` | Máy chủ từ chối xác nhận — thông điệp máy chủ, vẫn ở chế độ đóng |
| [x] | `S-25_13_buoi-dang-mo.png` · `S-25_14_sau-ket-thuc-sang-che-do-dong.png` | Buổi còn mở → kết thúc ngay tại S-25 |
| [x] | `S-25_15_da-xac-nhan-co-ra-vao.png` · `S-25_16_nhieu-thu-cong-kem-nguyen-nhan.png` · `S-25_17_loc-chi-dong-vang.png` | Cột "Có mặt (ước tính)"; nhiều thủ công; lọc Vắng |
| [x] | `S-21_8_loi-vao-S-25.png` | S-21 thêm lối vào S-25 từ lịch sử buổi |
| [x] | `S-25_18_modal-vi-sao-sua.png` · `S-25_19_lich-su-nhan-nham-nguoi.png` | A.14: Có mặt (Khuôn mặt) → Vắng hỏi "Vì sao sửa?"; lịch sử có dòng riêng |
| [x] | *Chụp lại 25/09* — S-21_1, S-21_2, toàn bộ S-23, S-25, S-29 | Alert info nền trung tính + vạch trái; nhãn Có mặt tone trung tính |
| [x] | `S-27_*` · `S-31_*` · `S-40_*` · `S-41_*` · `S-42_*` | Năm màn chế độ tăng tốc — đã duyệt mắt 25/09/2026 |
| [x] | `S-30_1_chua-chon-phong.png` · `S-30_2_dang-tai.png` · `S-30_3_loi.png` | Cấu hình camera — chưa chọn phòng, đang tải, lỗi |
| [x] | `S-30_4_co-du-lieu.png` · `S-30_5_doi-phia-trong.png` | room-A305: vạch, phía trong, cảnh báo 15 phút; đổi phía → mũi tên lật |
| [x] | `S-30_6_vach-qua-doc.png` · `S-30_7_luu-that-bai.png` | Vạch dốc > 45°: đứt nét + chữ lỗi; lưu thất bại giữ nguyên vạch |
| [x] | `S-30_8_rong-phong-moi.png` · `S-30_9_ve-vach-phong-moi.png` · `S-30_10_sau-khi-tao.png` | Phòng chưa có cấu hình → vẽ → tạo → F5 vẫn còn |

Ba ảnh còn lại của S-20 (`_2_rong`, `_3_dang-tai`, `_4_loi`) đã đưa xem ở các lượt
trước và không nhận yêu cầu sửa nào.

---

## Câu hỏi mở của S-30 — đã chốt 25/09/2026

1. Ảnh chụp camera: **chưa làm**. Khung vẽ để trống kèm dòng "Hình camera sẽ hiện khi nối
   backend". Xem BE-S30a.
2. `GET /rooms`: **đã làm** (Phụ lục A.15), thay ô gõ mã phòng ở S-22 và S-30 bằng ô chọn.
3. Giới hạn 45°: **giữ** — xem G5 ở bảng giả định chờ PoC bên dưới.
4. Sửa cấu hình phòng khi đang có buổi theo dõi ở phòng đó: **chặn 409** (Phụ lục A.15).
5. Tách thông tin đăng nhập camera: xem BE-S30b.

## Giả định của S-23 chờ PoC xác nhận

Ghi 24/09/2026. S-23 chạy trọn vòng trên **mock** — mọi kết quả nhận diện là do kịch bản
ép ra. Bốn giả định dưới đây là về **model thật**, chưa ai kiểm. PoC (tuần 7, webcam thật)
phải xác nhận hoặc bác bỏ từng cái. Sai cái nào thì sửa đúng phần ghi ở cột cuối.

| # | Giả định | Vì sao quan trọng | Nếu SAI thì sửa |
|---|---|---|---|
| G1 | **Nhịp 3 khung/giây đủ bắt một cái chớp mắt.** Chớp mắt kéo dài ~100–400 ms; khung cách nhau ≥ 334 ms, lại chỉ một request một lúc nên nhịp thực còn thấp hơn. | Chớp mắt lọt giữa hai khung → server trả `CHALLENGE_PENDING` mãi → hết giờ → `LIVENESS_FAILED` cho một SV thật. | **A.13 pha 2**: đổi `imageBase64` thành một **chuỗi khung ngắn** (`frames: string[]`, ví dụ 5–8 khung liên tiếp) cho riêng khung có `challengeId`; hoặc nới trần 3 khung/giây **chỉ trong pha CHALLENGE** (CLAUDE.md §7 phải ghi ngoại lệ). Có thể phải tăng `CHALLENGE_TTL_MS`. |
| G2 | **Độ trễ `recognize` thật đủ thấp** (mock đang 150 ms). Phát hiện mặt + embedding + liveness trên CPU có thể 300–1500 ms. | Một request một lúc → trễ 1 s nghĩa là nhịp thực ≤ 1 khung/giây: làm G1 tệ hơn, thử thách 5 s chỉ còn 3–4 khung, hàng người đi chậm. | **A.13**: `expiresAt` phải tính theo độ trễ đo được (dùng trường `latencyMs` đã có) chứ không cố định 5 s. **A.9**: bỏ giả định "nhịp riêng 150 ms". Reducer: thời gian giữ banner và `CHALLENGE_GRACE_MS` phải xem lại. `TIMEOUT_NHAN_DIEN_MS` (8 s) có thể quá ngắn. |
| G3 | **Phát hiện `MULTIPLE_FACES` và lọc `CENTER_ZONE` hoạt động như mô tả.** Detector trả đủ hộp mặt, "mặt lớn nhất trong vùng trung tâm" chọn đúng người đứng trước máy. | Trong lớp, **các bạn đứng xếp hàng phía sau luôn lọt vào khung**. Luật 1 hiểu theo chữ ("nhiều hơn một khuôn mặt") thì gần như mọi khung đều thành `MULTIPLE_FACES` và không ai điểm danh được. | **A.13 / đặc tả mục 5**: định nghĩa lại `MULTIPLE_FACES` = **từ hai mặt trở lên NẰM TRONG `CENTER_ZONE`** (hoặc vượt ngưỡng kích thước), không phải "trong cả khung". Tỷ lệ `CENTER_ZONE` (hiện 50% × 70%) phải chỉnh theo khoảng cách đứng thật. Cân nhắc trả kèm hộp mặt trong phản hồi ở chế độ dev để soi. |
| G4 | **Đo được `TURN_LEFT` / `TURN_RIGHT` bằng landmark** (ước lượng góc quay đầu từ 5 điểm mốc ở ảnh 640 px). | Landmark 5 điểm đo góc quay kém chính xác ở độ phân giải thấp; và phải chốt **trái của ai**: SV thấy ảnh lật gương, còn server nhận khung **chưa lật**. | **A.13 `CHALLENGE_TYPE`**: bỏ `TURN_LEFT`/`TURN_RIGHT`, chỉ giữ `BLINK` (hoặc thay bằng thử thách khác); nếu giữ thì A.13 phải ghi rõ quy ước: "trái" là **trái của sinh viên** = bên PHẢI của khung hình chưa lật. |
| G5 | **Khung cửa nằm NGANG trong hình camera** (vạch ảo dốc ≤ 45°). S-30 và mock chặn vạch dốc hơn (Phụ lục A.15). | `insideSide` chỉ có ABOVE/BELOW; vạch gần thẳng đứng thì "trên/dưới" mất nghĩa. | PoC-03 cho thấy phải đặt camera nghiêng → đổi `insideSide` sang phía theo chiều vạch (`LEFT_OF_AB` / `RIGHT_OF_AB`), bỏ chặn 45° trong `shared/utils/virtualLine.ts`. |

---

## Chờ văn bản của trường

### BR-09 `[XM]` — ca biên 20.0% chẵn

**Đang dùng `>` (nghiêm ngặt): `absencePercent > absenceThresholdPercent`.**
Nghĩa là vắng **đúng 20.0%** hiện **KHÔNG** bị đánh dấu vượt ngưỡng.

Seed đã dựng sẵn ca biên để thử:

| MSSV | Họ tên | Lớp | Tiết vắng | % | Hiện tại |
|---|---|---|---|---|---|
| 2100000081 | Nguyễn Hữu Toàn | NLCB2026.01 | 6 / 30 | **20.0% chẵn** | không cảnh báo |
| 2100000082 | Trần Thị Tố Uyên | NLCB2026.01 | 7 / 30 | 23.3% | cảnh báo |

Khi có quy chế đào tạo của trường:

1. Đối chiếu quy chế ghi **"từ 20%"** (→ đổi sang `>=`) hay **"vượt 20%"** (→ giữ `>`).
2. Sửa phép so sánh ở `src/mocks/handlers/reports.ts` (hàm tính `exceedsThreshold`).
3. Cập nhật BR-09 trong `01_Actors_UseCase_RBAC_v0.3.md` mục 7, bỏ nhãn `[XM]`.
4. Sửa lại test ca biên trong `src/mocks/data/__tests__/seed.test.ts`
   (hiện đang khẳng định có **đúng 1** sinh viên ở mức 20.0% chẵn).

Ngưỡng vẫn phải là **tham số cấu hình** `classSection.absenceThresholdPercent`,
không hard-code số 20 vào logic.

---

## Nguồn cho báo cáo

### Seed data và test là nguồn cho chương kiểm thử

208 test hiện có sẽ trở thành các **TC-xx** trong chương kiểm thử của báo cáo.
Khi viết chương đó thì **lấy từ đây ra, không viết lại từ đầu**.

| File | Số ca | Nội dung |
|---|---|---|
| `src/shared/schemas/__tests__/schemas.test.ts` | 23 | Ràng buộc BR ở tầng schema: BR-06, BR-08, BR-11, BR-14, BR-19, BR-20, BR-21, BR-23 |
| `src/mocks/data/__tests__/seed.test.ts` | 33 | Dữ liệu mẫu khớp hợp đồng + BR-02, BR-07, BR-09, BR-10, BR-15, BR-25, BR-28, BR-29, NFR-01 |
| `src/mocks/__tests__/handlers.test.ts` | 123 | Endpoint mock: RBAC theo phạm vi, 6 `outcome` nhận diện, độ trễ giả |
| `src/shared/api/__tests__/authRefresh.test.ts` | 14 | Refresh token: REFRESH-01..08, BOOT-01..03, E2E-01..03 |
| `src/shared/api/__tests__/queryCache.test.ts` | 8 | Chống rò cache giữa hai phiên: CACHE-01..05 (xem SEC-01) |

Mỗi ca đã mang sẵn mã BR trong tên, chỉ cần đánh số TC và đối chiếu.
Chạy lại bằng `npm test` để lấy kết quả đưa vào báo cáo.

---

## Chương kiểm thử — ca bảo mật

### SEC-01 · Rò cache giữa hai phiên đăng nhập

**Phát hiện 21/09/2026 bằng kiểm tra thủ công. 112 test tự động không bắt được.**

Đây là ví dụ thật cho phần *giới hạn của kiểm thử tự động* trong báo cáo — nên
viết vào chương kiểm thử, không chỉ để trong lịch sử git.

**Triệu chứng.** Đăng xuất giảng viên A rồi đăng nhập giảng viên B trên cùng
một tab: thanh trên cùng hiện tên B, nhưng nội dung màn hình là dữ liệu của A.
Tải lại trang thì đúng.

**Nguyên nhân.** `queryClient` của TanStack Query được tạo ở phạm vi module nên
sống suốt vòng đời trang, lâu hơn phiên đăng nhập. `clearSession()` chỉ dọn
Zustand. Khóa cache lúc đó là `['lecturer','class-sections']` — không gắn với
người dùng nào — nên người đăng nhập sau đọc trúng kết quả của người trước.
`staleTime: 30_000` giữ nó "còn tươi" nên không refetch.

**Mức độ.** Lần phát hiện vô hại vì cache chứa mảng rỗng. Đảo chiều thì rò thật:
giảng viên mới nhìn thấy danh sách lớp của người trước. Máy tính dùng chung ở
văn phòng khoa là đúng kịch bản đó. Vi phạm CLAUDE.md mục 6.

**Vì sao test không bắt được.** Không hàm nào sai cả. Mỗi hàm làm đúng việc của
nó; lỗi nằm ở **vòng đời** của một đối tượng so với vòng đời của phiên đăng nhập.
CLAUDE.md mục 2 chốt không test UI, nên không có test nào diễn lại được chuỗi
"đăng nhập A → đăng xuất → đăng nhập B → nhìn màn hình". Nó chỉ lộ ra khi có
người thực sự làm chuỗi thao tác đó và nhìn kết quả.

**Đã xử lý.** Hai lớp chắn độc lập, mỗi lớp có test riêng canh:

| Lớp | Cơ chế | Test canh |
|---|---|---|
| 1 | Dọn cache khi `user.id` đổi (kể cả thành `null`) | CACHE-01, CACHE-02, CACHE-02b |
| 2 | Gắn `user.id` vào đầu mọi khóa cache | CACHE-03, CACHE-04, CACHE-05 |

Đã kiểm ngược bằng cách phá từng lớp và xác nhận đúng nhóm test chuyển đỏ.
Ảnh chứng minh: `frontend/screenshots/S-20_5_doi-nguoi-dung-khong-ro-cache.png`.

### TEST-01 · Test xanh nhưng màn hình hỏng

**Phát hiện 23/09/2026 khi chụp màn hình S-16.** Ngang hàng với SEC-01 về mức độ đáng đưa vào báo cáo — đây là ví dụ về **giới hạn của chính bộ test**, không phải của kiểm thử tự động nói chung.

**Triệu chứng.** Drawer chi tiết của S-16 báo *"Không tìm thấy lịch sử thay đổi cho bản ghi này"*, console báo 404 — trong khi test tương ứng vẫn xanh.

**Nguyên nhân.** Seed ghi `targetId` là **id sinh viên**, trong khi `targetType` của chính dòng đó là `AttendanceRecord`. Dữ liệu tự mâu thuẫn với chính nó.

**Vì sao test không bắt được.** Hai bên đi hai đường khác nhau:

| | Lấy `recordId` từ đâu |
|---|---|
| Test cũ | `db.attendanceChanges[0].recordId` — **thẳng từ db** |
| Màn hình | `auditLog.targetId` → rồi mới gọi `/attendance/{id}/changes` |

Test kiểm được **endpoint**, không kiểm được **liên kết giữa hai bảng**. Endpoint hoạt động hoàn hảo; cái hỏng là con đường dẫn tới nó.

**Bài học.** *Test phải đi đúng con đường màn hình đi, không đi đường tắt qua `db`.* Lấy id thẳng từ `db` là bỏ qua đúng đoạn có thể sai — đoạn nối giữa hai bảng.

**Đã xử lý.** Sửa seed để `targetId` trỏ đúng loại đối tượng, và thêm test đi đúng đường: đọc `targetId` từ audit log rồi gọi endpoint bằng chính giá trị đó. Đã kiểm ngược — quay lại cách seed cũ thì test mới đỏ.

---

### TOOL-01 · Công cụ soát thiết kế tự động bắt được lỗi mà test và mắt người bỏ qua

**Phát hiện 23/09/2026 khi chạy `hallmark audit` trên S-21/S-22.** Nguyên liệu cho
**chương công nghệ** — ví dụ cụ thể về giá trị của công cụ soát thiết kế tự động.

**Lỗi.** Màn hình S-22 có hai điều khiển cùng nhãn **"Hủy"**: đường dẫn trên đầu
trang (về trang chi tiết lớp) và nút dưới form (gọi `navigate(-1)`, lùi một bước
trong lịch sử trình duyệt). Cùng một chữ, hai hành vi. Người gõ thẳng địa chỉ rồi
bấm nút dưới form sẽ bị đẩy **ra khỏi ứng dụng**.

**Vì sao các lớp kiểm chứng khác đều bỏ qua.**

| Lớp | Vì sao không bắt được |
| --- | --- |
| Test tự động (208 test) | Chỉ test hàm logic, không test giao diện (CLAUDE.md mục 2) |
| Ảnh chụp Playwright | Hai nút đều hiện đúng, bấm đều chạy — ảnh tĩnh không cho thấy chúng đi đâu |
| Type check, lint | Hai lời gọi `navigate` đều hợp lệ về kiểu |

**Công cụ bắt được vì nó soát theo một danh mục anti-pattern có tên** (*same label,
two behaviours*), không soát theo "có chạy không".

**Đã sửa.** Đường dẫn trên đầu gọi **tên nơi đến**; cả hai về cùng một đích; bỏ
`navigate(-1)`.

---

### SEC-03 · Hai quyết định hợp lý, ghép lại thành lỗ hổng

**Phát hiện khi chốt đặc tả S-23 (23/09/2026).** Nguyên liệu cho chương bảo mật —
ví dụ về lỗ hổng **không nằm ở chỗ nào cụ thể** mà nằm ở chỗ hai quyết định gặp nhau.

| Quyết định | Riêng lẻ thì | Nguồn |
| --- | --- | --- |
| Mật khẩu ban đầu của SV là MSSV | Hợp lý: SV nhớ được, quản trị viên không phải phát mật khẩu từng người | SEC-02 |
| S-23 hiện họ tên + MSSV cho GV đối chiếu người thật | Hợp lý: BR-21 | CLAUDE.md §8 |

**Ghép lại:** màn hình S-23 quay về phía **cả lớp** (đặc tả S-23 mục 1). Ai chưa đăng
nhập lần đầu mà bị hiện MSSV trước lớp thì bất kỳ bạn nào ngồi dưới cũng đăng nhập
thay được.

**Xử lý.** S-23 che MSSV thành `2100****81` (`shared/utils/studentCode.ts`, có test).
MSSV đầy đủ chỉ hiện ở S-21 và S-25 — màn hình của riêng GV.

---

### SEC-02 · Mật khẩu ban đầu bằng MSSV

**Chốt 22/09/2026 khi làm S-13.** Đây là một **đánh đổi có chủ đích**, không phải sơ suất — ghi vào chương bảo mật của báo cáo kèm nguyên văn phần đánh giá rủi ro dưới đây.

Sinh viên nhập từ Excel được tạo tài khoản luôn, mật khẩu ban đầu **bằng chính MSSV**, kèm cờ `mustChangePassword`.

**Rủi ro.** Mật khẩu ban đầu bằng MSSV **đoán được** bởi người biết MSSV — mà MSSV không phải bí mật: nó nằm trên thẻ sinh viên, trong danh sách lớp, trên bài kiểm tra.

**Cửa sổ rủi ro.** Tồn tại trong khoảng **từ lúc import tới lần đăng nhập đầu tiên** của sinh viên. Sau lần đó mật khẩu đã đổi và rủi ro đóng lại.

**Giảm thiểu đang áp dụng.**

| Biện pháp | Ở đâu |
|---|---|
| Bắt buộc đổi mật khẩu ở lần đăng nhập đầu | Chặn ở **server**: mọi endpoint trả 403 `PASSWORD_CHANGE_REQUIRED` trừ 4 đường tối thiểu |
| Admin nhìn thấy ai chưa kích hoạt | Bộ lọc **"Chưa đổi mật khẩu lần đầu"** ở S-11 |
| Người bấm nhập biết trước | Câu cảnh báo ngay trên bảng xem trước của S-13 |

**Hướng phát triển.** Gửi **email kích hoạt** có liên kết dùng một lần thay cho mật khẩu đặt sẵn. Khi đó không tồn tại mật khẩu đoán được ở bất kỳ thời điểm nào.

**Phương án đã cân nhắc và loại.** Sinh mật khẩu tạm ngẫu nhiên cho từng sinh viên (như chức năng cấp lại mật khẩu của Admin) an toàn hơn, nhưng một lớp 88 sinh viên là 88 mật khẩu phải phát tay từng người — trên thực tế sẽ dẫn tới việc in cả danh sách ra giấy, tức là tạo một lỗ hổng lớn hơn ở chỗ khác.

---

### TEST-02 · Độ phủ test — đo một lần, KHÔNG đặt làm ngưỡng chặn

Đo ngày **23/09/2026** bằng `vitest run --coverage` (`@vitest/coverage-v8`), trên
111 file trong `src/`.

| | Tỷ lệ |
| --- | --- |
| Dòng (lines) | **50,6%** — 1.000/1.977 |
| Câu lệnh (statements) | 49,1% — 1.113/2.266 |
| Nhánh (branches) | 38,1% — 522/1.369 |
| Hàm (functions) | 36,0% — 232/645 |

**Phân bố mới là phần đáng đọc, không phải con số tổng:**

| Vùng | Độ phủ dòng | Giải thích |
| --- | --- | --- |
| `shared/constants` | 100% | |
| `mocks/data` (seed) | 96,2% | |
| `mocks/session.ts` | 98,4% | Phân quyền, token_version |
| `shared/stores` | 93,3% | |
| `shared/schemas` | 89,7% | |
| `shared/api` | 75,8% | `axiosClient.ts` 0% — chỉ chạy trên trình duyệt |
| `mocks/handlers` | 72,5% | `lecturer.ts` chỉ **38,4%** |
| **`features/**` (mọi màn hình)** | **≈ 0%** | Không có test UI — đúng theo CLAUDE.md mục 2 |
| `shared/components` | 0% | Như trên |
| `shared/theme` | 0% | Chỉ là hằng số |

**Không đặt làm ngưỡng chặn CI.** Lý do: ép đạt một tỷ lệ sẽ đẩy tôi đi viết test
cho `tokens.ts` và các component hiển thị — nơi test không phát hiện được gì — thay
vì cho `handlers/lecturer.ts`. Con số này để **biết vùng nào mỏng**, không để đạt.

**Vùng mỏng đã xác định:** `mocks/handlers/lecturer.ts` 38,4%. Đây chính là nơi
chứa 12 endpoint chưa có màn hình nào gọi tới (xem TEST-01 và CLAUDE.md mục 12) —
độ phủ và danh sách endpoint chưa phủ chỉ ra **cùng một chỗ** bằng hai đường khác nhau.
Bước 8 và 9 sẽ nâng vùng này lên cùng lúc với dựng màn hình.

**Ghi chú cho báo cáo:** 50,6% nghe thấp, nhưng mẫu số gồm cả ~4.300 dòng giao diện
mà đồ án CÓ CHỦ ĐÍCH không test tự động (kiểm bằng ảnh chụp, xem CLAUDE.md mục 10).
Nếu chỉ tính tầng logic — mock handler, schema, phân quyền, store — độ phủ nằm
trong khoảng **72–100%**.

---

## Việc cho backend

Những thứ **không thể** làm ở frontend, ghi lại để khi viết backend không bỏ sót.

### BE-S27 · Tính lại timeline khi có quãng tắt theo dõi

Mock tính lại khoảng có mặt sau khi GV hiệu chỉnh sự kiện (Phụ lục A.17), **trừ** SV có
khoảng đóng vì `TRACKING_OFF`. Backend thật cần lưu các quãng bật/tắt theo dõi của buổi
để tính lại đúng cả ca này. S-27 bản tối giản chưa có kéo thả trên timeline.

### BE-S30a · Ảnh chụp camera cho màn hình cấu hình vạch ảo

`GET /rooms/:roomId/camera-snapshot` trả **một** khung JPEG để GV đặt vạch đúng khung cửa.
Ràng buộc bắt buộc: **không lưu ảnh** (BR-26) — chỉ đọc một khung từ luồng rồi trả về,
không ghi đĩa, không cache; **chỉ GV và Admin**; **chỉ phục vụ lúc cấu hình** (không có
luồng xem liên tục). FE đang để khung vẽ trống với dòng "Hình camera sẽ hiện khi nối backend".

### BE-S30b · Tách thông tin đăng nhập camera khỏi `cameraSource`

`cameraSource` có thể chứa `rtsp://user:pass@…`. Backend lưu thông tin đăng nhập camera ở
trường/kho bí mật riêng, **không bao giờ trả về FE**; `cameraSource` trong API chỉ còn địa
chỉ không kèm mật khẩu. Màn hình S-30 hiện chỉ nhắc "Không ghi mật khẩu vào đây".

### BE-01 · Khóa tạm tài khoản sau 5 lần đăng nhập sai liên tiếp

Biện pháp chống dò mật khẩu. **Đặc biệt quan trọng khi mật khẩu ban đầu đoán được** (xem SEC-02): không có giới hạn số lần thử thì một người biết danh sách MSSV có thể dò lần lượt cả lớp.

Frontend không làm được việc này — đếm số lần sai ở trình duyệt thì xoá `localStorage` là hết. Phải đếm ở phía máy chủ, theo tài khoản và theo địa chỉ IP.

---

**Bài học ghi vào báo cáo.** Test tự động chỉ kiểm được những kịch bản mà người
viết đã nghĩ tới. Lỗi nảy sinh khi hai thành phần có vòng đời khác nhau cùng tồn
tại — bộ nhớ đệm sống lâu hơn phiên đăng nhập — thường không ai nghĩ tới trước.
Nó được phát hiện nhờ thao tác thủ công, rồi mới được mã hóa thành test chặn
hồi quy.

**Đã cưỡng chế ở tầng kiểu, không dựa vào trí nhớ.** Sửa một lỗi là xong một
lần; chặn cả loại lỗi mới là xong mãi. Từ 21/09/2026:

| Tầng | Cơ chế | Bắt được kiểu sai nào |
|---|---|---|
| `tsc` | `scopedKey()` trả kiểu có dấu `ScopedKey`; `useScopedQuery` chỉ nhận kiểu đó | Đi đúng cửa nhưng quên gắn phạm vi cho khóa |
| `oxlint` | `no-restricted-imports` cấm `useQuery`/`useMutation`/`useQueryClient` ngoài `shared/api/` | Đi vòng qua cửa, gọi thẳng TanStack Query |

Hai tầng bắt hai kiểu sai khác nhau, không thay thế được cho nhau — đã kiểm
ngược bằng cách viết thử từng dạng vi phạm và xác nhận đúng tầng tương ứng báo
lỗi.

---

## Kỹ thuật, làm sau

- [ ] Xóa các câu về giai đoạn chuyển đổi trong CLAUDE.md sau khi xong đợt 6.
- [ ] **Bước 10:** tách chunk bằng `React.lazy` theo route (bundle hiện **1.590 kB**,
      gzip 491 kB — đo lại 23/09/2026 sau khi xong khối Quản trị; con số 1.058 kB
      bên dưới là của đợt 4, giữ lại để thấy đà tăng).
      Đợt 4 làm bundle tăng 892 → 1.058 kB vì `LoginPage` là màn hình đầu tiên của
      ứng dụng dùng tới Zod, React Hook Form và `antd/Form` — trước đó Zod chỉ nằm
      trong lớp mock (dev-only). Đây là chi phí thật của stack đã chốt, không phải
      rò rỉ: đã kiểm `dist/` không chứa chuỗi nào của `src/mocks/data`.
- [x] ~~`LoginPage` `width: 420` là px rời~~ — xong 21/09/2026, đổi sang hằng `CARD_WIDTH`
- [ ] **Bước 10:** `StyleguidePage` đang vào bundle production dù route bị chặn — chuyển sang `React.lazy` cùng lúc tách chunk theo route
- [ ] **Khi menu có divider/submenu:** lọc item không có `key` trước khi `map` trong `AppShell`
- [x] **Ảnh xem trước S-29 — đường 3 (Hủy) được HAI cơ chế cùng che** (chấp nhận
      24/09/2026). Hủy gọi `clear()` rồi `onDone()`; `onDone()` làm panel unmount và
      hook `usePreviewUrl` tự thu hồi (đường 4). Kiểm ngược bỏ `clear()` ở Hủy thì
      kiểm tra Playwright VẪN XANH — không phải lỗi, mà là kiểm tra không tách riêng
      được đường 3. Phải phá cả hai cơ chế cùng lúc mới đỏ.
- [ ] **Test chập chờn `UC-01: sai mat khau tra 401...`** — đỏ MỘT lần ngày 24/09/2026
      với `TypeError: Body is unusable: Body has already been read` trong lượt chạy
      toàn bộ (237 test, 6 file song song). Chạy riêng 3/3 xanh, chạy toàn bộ lần
      hai xanh. Đã loại trừ: không có `Response` dùng chung ở cấp module trong mock.
      Chưa tìm ra nguyên nhân. Nếu đỏ lại, ghi thời điểm và file nào chạy cùng lúc.
- [ ] **`AppShell` ở màn hẹp (≤ 414px):** nút mở menu ☰ nằm đè lên tiêu đề trang
      (thấy ở `S-29_14_mobile-375.png` — tiêu đề bị cắt thành "…ng ký khuôn mặt").
      Lỗi của layout dùng chung, có từ trước S-29; phát hiện 24/09/2026 khi đo
      bề rộng điện thoại cho audit. Chưa sửa vì ngoài phạm vi bước đang làm.
- [x] ~~**Bước 6:** đưa `/change-password` vào trong layout theo role~~ — xong 21/09/2026 (S-02)
- [ ] **Tuần 8:** nhúng Inter + JetBrains Mono vào `public/` thay vì tải từ Google Fonts.
      Lý do: hôm demo mạng trường chập chờn thì font không tải được, giao diện nhảy
      sang font dự phòng. Làm cùng lúc với đóng gói Docker.
      Kèm theo: gỡ 2 thẻ `<link>` Google Fonts trong `index.html`, và khi đó mục 1
      của checklist STEP5 mục 9 ("không request nào ra mạng thật") mới tick được.

---

## Ghi chú của đợt 4 (refresh token)

- **Điều hướng khi hết phiên đi qua route guard, không qua `window.location`.**
  `clearSession()` đặt `user = null`, `RequireAuth` render lại và tự
  `<Navigate to="/login" state={{ from }} />`. Cách này giữ được đường dẫn cũ để
  quay lại sau khi đăng nhập, còn `window.location` thì nạp lại cả trang và mất
  thông tin đó. Nếu sau này có màn hình gọi API **ngoài** cây `RequireAuth` thì
  phải xem lại điểm này.
- **Chưa có "đăng nhập lại rồi tiếp tục việc đang làm".** Hiện phiên hết hạn là
  mất thao tác đang dở (ví dụ form điền một nửa). Chấp nhận được ở phạm vi đồ án.
- **`testTimeout` đã nâng lên 30s** trong `vitest.config.ts`. Trần 5s mặc định làm
  một test của đợt 3 đỏ ngẫu nhiên, vì mỗi handler mock ngủ 400–900ms theo thiết kế.
