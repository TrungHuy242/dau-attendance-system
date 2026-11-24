# Rà soát giao diện frontend — 24/11/2026

> Claude rà toàn bộ frontend trên server mock: 23 trang, 4 nhóm (công khai, quản trị viên, người quản lý, người tham
> gia), mỗi trang chụp ở bề ngang 1440 và 390 (điện thoại). Script: mở trang, chờ dữ liệu, ghi lỗi console, đo tràn
> ngang, đếm chữ / nút. Ảnh: `frontend/screenshots/AUDIT_*_d.png` (máy tính), `AUDIT_*_m.png` (điện thoại).
>
> **Không có lỗi console nào** ở 46 lần mở trang. **Chưa rà:** luồng camera thật, các hộp thoại (chỉ rà trang).
>
> Mức: **P1** — gây khó dùng rõ ràng hoặc lỗi hiển thị; **P2** — chữ thừa, lặp, rối mắt; **P3** — nhỏ, sửa khi rảnh.

## Đã sửa ngay hôm nay

| Việc | Kết quả |
|---|---|
| Tên tab "Điểm danh DAU" → **"Check-in sự kiện DAU"** | `index.html`, `APP_NAME` |
| Biểu tượng tab: logo Vite tím → **huy hiệu DAU** (cắt từ `logo-dau.png`, 32/48/180px) | Rõ trên tab sáng và tối |
| Trang đăng nhập làm lại theo nhận diện DAU: dải xanh mang tên ứng dụng, thẻ đăng nhập đè lên dải, chân trang ghi tư cách đồ án | Ảnh `LOGIN_1440.png`, `LOGIN_1280.png`, `LOGIN_dt390.png` |
| Câu hướng dẫn đăng nhập: 2 dòng → 1 dòng | |
| 2 nhãn còn chữ "điểm danh" ở thẻ Quà tặng → "Check-in", "Chưa check-in" | |

## Đợt sửa 24/11/2026 (người làm đồ án duyệt "theo đề xuất")

| # | Đã làm | Ghi chú |
|---|---|---|
| 1 | Thống kê: ô chọn co theo màn hình; mở trang tự chọn sự kiện đang diễn ra / gần nhất | Hết tràn ngang ở 390px |
| 2 | Kết quả check-in: phân trang 20 dòng, ô tìm họ tên (gõ không dấu) / MSSV, nút lọc Tất cả · Có mặt · Vắng · Thủ công kèm số | Trang 88 người: 6.243px → 1.790px. 3 test Vitest mới cho hàm lọc |
| 3 | Bảng không còn cắt cột ở 1280 và 1440: Sự kiện tôi quản lý (mã vào dòng phụ, giờ 2 dòng, bỏ cột Tư cách), Danh sách đăng ký, Quà tặng (cột Đơn vị cố định bề ngang) | Đo bằng script: không bảng nào cuộn ngang ở 1280 |
| 4 | Màn check-in: menu trái thu vào nút ☰ | Khung "Chờ xác minh (0)" **giữ nguyên** — đó là trạng thái rỗng bắt buộc (CLAUDE.md mục 4) |
| 5 | **Không sửa** — "ĐH Kiến trúc Đà Nẵng" lặp chỉ có trong dữ liệu mock; seed backend thật chỉ ghi "Khoa Kiến trúc" | Đính chính |
| 6 | Trang chính người tham gia: khung nhắc còn **một** dòng, chỉ khi có sự kiện đang diễn ra hoặc chưa có hồ sơ khuôn mặt dùng được | |
| 7 | Cột "Tư cách" thành dòng phụ dưới tên sự kiện — **vẫn hiện "Trưởng ban"** vì docs/08 MH-20 yêu cầu kèm nhãn mọi tư cách | |
| 8 | Bỏ nhãn "Đã công bố" ở trang công khai (thẻ và chi tiết); giữ "Đang diễn ra", "Đã kết thúc" | Mặc định lọc / ô tìm theo tên: chưa làm |

## Đợt sửa 25/11/2026 — mục #8 đến #14

| # | Đã làm | Ghi chú |
|---|---|---|
| 8 | Trang công khai: bộ lọc Thời gian **Chưa kết thúc** (mặc định) · Đã kết thúc · Tất cả; ô tìm theo tên hoặc mã, gõ không dấu | Không dùng `upcoming=true` của máy chủ vì nó chỉ giữ sự kiện chưa bắt đầu, sự kiện **đang diễn ra** sẽ bị ẩn. Lọc theo `status` máy chủ trả về. Trên điện thoại hai bộ lọc thành ô chọn (3 nút tràn ngang ở 390px). 4 test Vitest mới |
| 9 | Tài khoản: 3 liên kết mỗi dòng gom vào nút **⋯** | Mục bị khóa vẫn hiện lý do bằng chữ ngay dưới (thay Tooltip) |
| 10 | Nhật ký: cột Lý do cắt 2 dòng, cột cố định bề ngang; dòng không có lý do ghi "—"; câu gợi ý "Bấm vào một dòng để xem đầy đủ…" | Ngăn chi tiết vẫn hiện đủ lý do. Không còn cuộn ngang ở 1280 và 1440 |
| 11 | Danh sách đăng ký dưới 1200px hiện dạng danh sách: họ tên, đơn vị · MSSV, trạng thái hồ sơ, "Gỡ đồng ý" | Mốc 1200 vì bảng 6 cột còn cuộn ngang 303px ở 768, 247px ở 1024. Còn lại: dải 1200–1279px cuộn ngang 71px |
| 12 | "Audit Log" → **"Nhật ký thao tác"** (menu, tiêu đề, câu nhắc trong hộp thoại) | |
| 13 | Tổng quan: tỷ lệ làm tròn ("18%"); bỏ dòng phụ "Xem chi tiết" | Màu cảnh báo vẫn so trên giá trị gốc |
| 14 | Chi tiết công khai: mô tả thành đoạn riêng có tiêu đề "Giới thiệu sự kiện", ngăn bằng đường hairline | |
| thêm | Thẻ Link đăng ký: cột link + nút xuống dưới mã QR khi màn hẹp | Trước đây nút "Sao chép link" lòi ra ngoài thẻ ở 320px |

Đã xử lý hết danh sách rà soát 24/11.

## P1 — nên sửa trước khi chấm

| # | Trang | Vấn đề | Đề xuất | Công |
|---|---|---|---|---|
| 1 | Thống kê & xuất danh sách | **Tràn ngang trên điện thoại**: ô chọn sự kiện có bề ngang cố định. Mở trang ra thì trống trơn ("Chưa chọn sự kiện") | Ô chọn co theo màn hình; **chọn sẵn sự kiện gần nhất** | Nhỏ |
| 2 | Kết quả check-in | **Không phân trang**: 88 người là một trang dài 6.200px, 89 nút "Sửa". Không có ô tìm tên. Sự kiện 300 người gần như không dùng được | Phân trang 20 dòng như các bảng khác; ô tìm theo tên / MSSV; nút lọc nhanh Có mặt · Vắng · Thủ công | Vừa |
| 3 | Sự kiện tôi quản lý · Danh sách đăng ký · Quà tặng | **Cột cuối bị cắt** ngay ở màn 1440 (cột "Phiên check-in", cột thao tác) — phải cuộn ngang trong bảng mới thấy | Bớt cột (xem #7), ghim cột thao tác bên phải, ẩn cột ít dùng ở màn hẹp | Nhỏ–vừa |
| 4 | Màn check-in | Menu trái vẫn hiện khi màn hình quay về đám đông; khung "Chờ xác minh (0)" chiếm đầu cột phải cả khi không có ai | Ẩn menu trái ở màn check-in (chế độ toàn màn hình); thu gọn khung Chờ xác minh khi rỗng | Nhỏ |

## P2 — chữ thừa, lặp, rối mắt

| # | Trang | Vấn đề | Đề xuất |
|---|---|---|---|
| 5 | Mọi bảng có cột Đơn vị, màn check-in | "…, ĐH Kiến trúc Đà Nẵng" lặp ở **mọi dòng** → mỗi dòng xuống 2 hàng, bảng dài gấp đôi | Tài khoản của trường chỉ hiện khoa ("Khoa Kiến trúc"); khách ngoài trường giữ nguyên tên cơ quan |
| 6 | Trang chính người tham gia | 2 thanh thông báo trên cùng lặp **đúng** 2 sự kiện đã có trong khung "Sự kiện sắp tới" ngay bên dưới | Bỏ thanh thông báo, hoặc chỉ giữ một dòng cho sự kiện **đang diễn ra** |
| 7 | Sự kiện tôi quản lý | Cột "Tư cách" toàn chữ "Trưởng ban"; mỗi dòng 2 nhãn trạng thái | Chỉ hiện tư cách khi **không** phải Trưởng ban (nhãn nhỏ cạnh tên) |
| 8 | Sự kiện của trường (công khai) | Mọi thẻ có nhãn "Đã công bố" — với người xem công khai nhãn này vô nghĩa (họ chỉ thấy sự kiện đã công bố). Mặc định "Tất cả" trộn sự kiện đã kết thúc lên cùng | Bỏ nhãn "Đã công bố" ở trang công khai; mặc định lọc "Sắp diễn ra"; thêm ô tìm theo tên |
| 9 | Quản trị viên · Tài khoản | 3 liên kết thao tác lặp mỗi dòng (60 liên kết / trang, chữ đỏ "Khóa" dày đặc) | Gom vào một nút "⋯" mỗi dòng |
| 10 | Audit Log | Cột Lý do bị cắt chữ, không đọc hết được; nhãn "Không bắt buộc lý do" lặp nhiều dòng | Bấm dòng để xem đủ lý do; dòng không có lý do để "—" |
| 11 | Chi tiết sự kiện (điện thoại) | Bảng đăng ký chỉ thấy 2 cột, phải cuộn ngang | Ở màn hẹp hiện dạng danh sách (tên + trạng thái hồ sơ) thay cho bảng |

## P3 — nhỏ

| # | Trang | Vấn đề | Đề xuất |
|---|---|---|---|
| 12 | Menu quản trị viên | "Audit Log" là chữ tiếng Anh duy nhất trong menu | "Nhật ký thao tác" |
| 13 | Tổng quan (quản trị viên) | "18.07%" thừa số lẻ; thẻ "Người tham gia" có dòng phụ "Xem chi tiết" không mang thông tin | "18%"; dòng phụ ghi số mới trong tuần hoặc bỏ |
| 14 | Chi tiết sự kiện (công khai) | Đoạn mô tả dính sát dòng "Người quản lý", không tách đoạn | Tách mô tả thành đoạn riêng có tiêu đề nhỏ |

## Không thấy vấn đề

Đăng nhập (sau khi làm lại), Tạo sự kiện, Biểu mẫu đăng ký `/dk`, Hồ sơ khuôn mặt, Sự kiện đã đăng ký, Ban tổ chức,
Khách mời, trang 404.
