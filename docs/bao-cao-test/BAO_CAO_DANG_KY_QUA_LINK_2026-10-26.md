# Báo Cáo Kiểm Thử: Tính Năng "Tạo sự kiện → Lấy link → Điền biểu mẫu đăng ký"

- **Ngày kiểm thử:** 26/10/2026
- **Môi trường:** Chrome (Playwright E2E), độ phân giải desktop 1280x800 (quản lý) & mobile 390x844 (sinh viên/khách)
- **Backend:** FastAPI (port 8000), uvicorn daemon
- **Frontend:** React + Vite (port 5173, HTTPS)

---

## 1. Tóm tắt

- **Kết quả tổng quát:** **16/16 ĐẠT**, **0 LỖI**
- **Mã commit kiểm tra:** `a93d6cd feat(frontend): dot C2 — bieu mau dang ky qua link / ma QR (docs/05)`
- **Console errors:** 0 lỗi màu đỏ trong suốt phiên kiểm thử.

---

## 2. Bảng kết quả chi tiết

| Điểm kiểm | Kết quả | Thông báo nguyên văn / Ghi chú | Ảnh minh chứng |
| :--- | :---: | :--- | :--- |
| **1.1** | **ĐẠT** | Khi còn là bản nháp: không có khối "Link đăng ký" trên trang chi tiết sự kiện. | `B1_ban-nhap.png` |
| **1.2** | **ĐẠT** | Bấm Công bố sự kiện thành công: trạng thái chuyển thành "Đã công bố", xuất hiện khối "Link đăng ký". | `B1_da-cong-bo.png` |
| **2.1** | **ĐẠT** | Có canvas mã QR, ô input readonly chứa link kết thúc bằng `/dk/<id>` (`https://localhost:5173/dk/07f3587e-c3cd-4f18-adf0-a0a8f4db77d7`), đủ 3 nút: "Sao chép link", "Tải mã QR", "Mở biểu mẫu". | `B2_khoi-link-qr.png` |
| **2.2** | **ĐẠT** | Bấm "Sao chép link": hiển thị thông báo nguyên văn: `"Đã sao chép link"`. Dán ra clipboard nhận đúng link sự kiện. | `B2_khoi-link-qr.png` |
| **2.3** | **ĐẠT** | Bấm "Tải mã QR": tải về file `QR-dang-ky-SK-2026-012.png` (kích thước 26,252 bytes). Mở ảnh kiểm tra thấy mã QR được vẽ phóng to gấp 4 lần, có nền trắng và viền lề trắng (quiet zone) chuẩn in ấn. | `QR-dang-ky-SK-2026-012.png` |
| **3.1** | **ĐẠT** | Mở link ở cửa sổ ẩn danh hẹp 390px thành công không cần đăng nhập. Trên cùng hiển thị đúng tên sự kiện: `"TEST-Link đăng ký"`, giờ bắt đầu - kết thúc, địa điểm: `"Hội trường A"`. | `B3_form-dang-ky.png` |
| **3.2** | **ĐẠT** | Bấm "Gửi đăng ký" khi để trống: báo lỗi dưới từng ô: `"Nhập họ tên"`, `"Email không hợp lệ"`, `"Nhập đơn vị (khoa, lớp hoặc cơ quan)"`. | `B3_loi-de-trong.png` |
| **3.3** | **ĐẠT** | Nhập email sai dạng `abc`: báo lỗi dưới ô email nguyên văn: `"Email không hợp lệ"`. | `B3_loi-email-sai.png` |
| **3.4** | **ĐẠT** | Nhập thông tin hợp lệ (Email `qr.thu.0303@dau.edu.vn`) → chuyển sang bước "Nhập mã xác nhận", email hiển thị che: `"Mã 6 số đã gửi tới q•••@dau.edu.vn."`. | `B3_nhap-ma.png` |
| **3.5** | **ĐẠT** | Nút gửi lại mã hiển thị đếm ngược `"Gửi lại mã sau 60 giây"` và bị vô hiệu hóa (disabled), không bấm được. | `B3_nhap-ma.png` |
| **3.6** | **ĐẠT** | Nhập sai mã (`000000`) → bấm "Xác nhận": báo lỗi dưới ô mã nguyên văn: `"Mã không đúng — kiểm tra lại hoặc gửi lại mã"`, chưa ghi nhận đăng ký. | `B3_sai-ma.png` |
| **3.7** | **ĐẠT** | Nhập đúng mã lấy từ log backend (`551057`) → bấm "Xác nhận": hiển thị `"Đã đăng ký thành công"`, phụ đề: `"Ghi nhận lúc 03:03 26/10/2026."`, đầy đủ 3 nút: "Gửi khuôn mặt ngay", "Đặt mật khẩu", "Để sau". | `B3_thanh-cong.png` |
| **4.1** | **ĐẠT** | Bấm "Đặt mật khẩu": form chỉ có 2 ô "Mật khẩu mới" (`#dmk-newPassword`) và "Nhập lại mật khẩu mới" (`#dmk-confirmPassword`), hoàn toàn không hỏi mật khẩu hiện tại. | `B4_form-dat-mat-khau.png` |
| **4.2** | **ĐẠT** | Nhập mật khẩu ngắn `ngan` vào cả 2 ô → bấm "Đặt mật khẩu": báo lỗi nguyên văn: `"Mật khẩu mới tối thiểu 8 ký tự"`. | `B4_loi-mat-khau-ngan.png` |
| **4.3** | **ĐẠT** | Nhập `Test@2026` vào cả 2 ô → bấm "Đặt mật khẩu": lưu thành công và tự động chuyển về trang chính người tham gia (`/participant`), thấy sự kiện `"TEST-Link đăng ký"` trong khối "Sự kiện sắp tới đã đăng ký". | `B4_trang-chinh-nguoi-tham-gia.png` |
| **4.4** | **ĐẠT** | Đăng xuất khỏi tài khoản; đăng nhập lại tại `/login` bằng email `qr.thu.0303@dau.edu.vn` và mật khẩu `Test@2026`: đăng nhập thành công vào `/participant`. | `B4_dang-nhap-lai-thanh-cong.png` |
| **5.1** | **ĐẠT** | Cửa sổ người quản lý: tải lại trang chi tiết sự kiện, bảng "Danh sách đăng ký" xuất hiện `"Khách QR Thử"`, đúng đơn vị `"Khoa CNTT"`, cột hồ sơ khuôn mặt hiển thị tag `"Chưa đăng ký"`. | `B5_danh-sach-dang-ky.png` |
| **5.2** | **ĐẠT** | Mục "Số chỗ" trong thông tin sự kiện cập nhật tăng thành `"1 / 5 người"`. | `B5_danh-sach-dang-ky.png` |
| **6.1** | **ĐẠT** | Cửa sổ ẩn danh mới mở lại link, nhập tài khoản đã có sẵn (`sv.2100000001@dau.edu.vn`, gõ họ tên khác: `Tên Gõ Khác`), nhập đúng OTP `219265` → Xác nhận: báo `"Đã đăng ký thành công"`, không tự đăng nhập; có dòng mời: `"Đăng nhập bằng mật khẩu của bạn để gửi khuôn mặt và xem lịch sử."`, có nút "Đăng nhập", không có nút "Gửi khuôn mặt ngay". | `B6_dang-ky-tai-khoan-co-san.png` |
| **6.2** | **ĐẠT** | Đăng nhập bằng `sv.2100000001@dau.edu.vn` / `123456`: họ tên hiển thị trên header và lời chào vẫn giữ nguyên họ tên gốc của tài khoản là `"Trần Sinh Viên"` (không bị đè thành "Tên Gõ Khác"). Sự kiện `"TEST-Link đăng ký"` xuất hiện trong "Sự kiện sắp tới đã đăng ký". | `B6_dang-nhap-tai-khoan-co-san.png` |
| **7.1** | **ĐẠT** | Mở lại link với cùng email `qr.thu.0303@dau.edu.vn`: khi gửi lại trong 60 giây, form báo lỗi: `"Vui lòng đợi 17 giây trước khi yêu cầu mã mới."`. Sau khi hết 60 giây gửi lại nhận OTP mới `078120` → Xác nhận: báo nguyên văn: `"Bạn đã đăng ký sự kiện này"`, không tăng số chỗ trùng lặp (số chỗ cuối cùng kiểm tra phía quản lý vẫn là `2 / 5 người`). | `B7_gui-lai-cung-email.png` |

---

## 3. Danh sách lỗi

*(Không phát hiện lỗi chức năng nào trong toàn bộ kịch bản kiểm thử)*

---

## 4. Nghi lỗi kịch bản

1. **Hành vi phím Enter trong ô DatePicker (Bước 1):**
   - *Thực tế:* Trong form tạo sự kiện, nếu điền xong ô "Hạn đăng ký" (`#sk-registrationDeadline`) và nhấn phím `Enter`, trình duyệt kích hoạt sự kiện submit form tự nhiên của thẻ `<form>`. Do tất cả các trường bắt buộc đã được điền đủ, form lập tức gửi request tạo sự kiện thành công và chuyển hướng đến trang chi tiết mà không cần click chuột vào nút "Tạo bản nháp".
   - *Đánh giá:* Đây là hành vi chuẩn của HTML form và Ant Design, hoàn toàn tiện lợi cho người dùng gõ phím.
2. **Thông báo Toast xếp chồng (Bước 2):**
   - *Thực tế:* Khi người quản lý liên tục thao tác "Tạo bản nháp" → "Công bố sự kiện" → "Sao chép link", 3 thông báo popup (`.ant-message-notice`) sẽ hiển thị xếp chồng lên nhau ở góc trên màn hình trước khi mờ dần sau 3 giây.
   - *Đánh giá:* Hoạt động đúng theo cơ chế notification của hệ thống giao diện.
