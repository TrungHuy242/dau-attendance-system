# Đăng ký sự kiện qua link / mã QR — đặc tả logic (v0.3, 31/10/2026)

> Thay cách trường đang làm: người tổ chức gửi **link Google Form / mã QR**, sinh viên điền biểu mẫu rồi bấm Gửi.
> Link và mã QR do **chính hệ thống** sinh ra, biểu mẫu nằm trên web, người đăng ký đi thẳng tới check-in bằng
> khuôn mặt — không còn bảng tính rời phải chép tay sang hệ thống điểm danh.
>
> **v0.3 (31/10/2026) — một biểu mẫu chung.** Bỏ khối "Người của trường — Đăng nhập để đăng ký" giữa trang; nút
> Đăng nhập chỉ ở góc phải thanh trên. Ai cũng điền cùng biểu mẫu: email trùng **tài khoản trường** và **họ tên khớp**
> → ghi đăng ký vào đúng tài khoản đó (không đăng nhập hộ, không sửa tài khoản). Sửa BR-41, BR-43.
>
> **v0.2 (26/10/2026) — bỏ mã email.** Bản v0.1 bắt nhập mã 6 số gửi về Gmail; người dùng thấy rườm rà. v0.2: điền
> đúng biểu mẫu là xong; danh tính của khách được xác minh bằng **đối chiếu giấy tờ tại sự kiện** (BR-36) thay cho
> mã email.

---

## 1. Các quyết định đã chốt

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Các ô của biểu mẫu | **Cố định cho mọi sự kiện**: họ tên, email, đơn vị, số điện thoại (không bắt buộc). Đúng BR-04. |
| Q2 | Trang danh sách công khai (MH-05) | **Giữ cả hai đường**: link/QR là đường chính; nút Đăng ký ở trang sự kiện mở cùng biểu mẫu. |
| Q3 *(v0.2)* | Chặn "gửi mặt mình dưới tên người khác" khi không có mã email | **Đối chiếu giấy tờ tại sự kiện**: ảnh của khách luôn "Chờ xác minh", lần check-in đầu người quản lý bấm "Giấy tờ khớp" / "Không khớp". |
| Q4 *(v0.3)* | Phân biệt người của trường và người ngoài | **Cùng một biểu mẫu.** Email trùng tài khoản trường + họ tên khớp → ghi vào tài khoản đó (ảnh đã có trong tài khoản, không hỏi lại). Email mới → tài khoản khách + gửi ảnh (tùy chọn). Đã đăng nhập thì một nút Đăng ký. |
| Q7 *(31/10)* | Email trùng tài khoản trường mà không đăng nhập — chặn đăng ký hộ thế nào | **Họ tên phải khớp** tài khoản (không phân biệt hoa thường, khoảng trắng; giữ dấu). Không cấp phiên, không sửa tài khoản: biết email của bạn khác thì cùng lắm đăng ký hộ, không vào được tài khoản; check-in vẫn bằng khuôn mặt. |
| Q5 *(v0.2)* | Người ngoài gửi ảnh bằng cách nào | **Chụp trực tiếp hoặc tải ảnh lên** (như MH-31), có ô đồng ý riêng (BR-23). |
| Q6 *(26/10)* | Khách ngoài trường phần lớn là đại biểu, cấp cao | **Ảnh tùy chọn** (không gửi → check-in thủ công) + **câu chữ lịch sự**: banner "mời gặp ban tổ chức để xác nhận", nút "Xác nhận đúng người" / "Không đúng người". Người xác nhận vẫn là người quản lý của sự kiện. |

---

## 2. Luồng sử dụng

```
NGƯỜI QUẢN LÝ                                  NGƯỜI THAM GIA (điện thoại)
─────────────                                  ───────────────────────────
Công bố sự kiện
   │
Trang chi tiết (MH-22): khối "Link đăng ký"
   • link …/dk/<id sự kiện>  [Sao chép]  • mã QR [Tải mã QR]
   │  dán vào nhóm Zalo / in poster / chiếu slide
   └───────────────────────────────────────►  Quét QR / bấm link → MH-08 (không cần đăng nhập trước)
                                                  │
                                     MỘT biểu mẫu: Họ tên · Email · Đơn vị · SĐT  [Gửi đăng ký]
                                     (nút Đăng nhập ở góc phải thanh trên)
                     ┌────────────────────────────┴───────────────────────────────┐
                     ▼                                                            ▼
          EMAIL TRÙNG TÀI KHOẢN TRƯỜNG                                  EMAIL MỚI (KHÁCH NGOÀI TRƯỜNG)
          họ tên khớp → ghi vào tài khoản đó                            → tạo tài khoản khách + ghi đăng ký NGAY
          sai tên → "Họ tên không khớp…" dưới ô Họ tên                  → "Đã đăng ký thành công"
          không đăng nhập hộ, không hỏi ảnh                               [Gửi ảnh khuôn mặt] → MH-31 (không bắt buộc)
          → "Đăng nhập bằng MSSV để xem"                                  → hồ sơ "Chờ xác minh"

TẠI SỰ KIỆN (MH-23): khách đứng trước camera → qua thử thách → banner "mời gặp ban tổ chức để xác nhận"
  → người quản lý "Xác nhận đúng người" → hồ sơ Hợp lệ + bản ghi check-in  /  "Không đúng người" → không ghi, hồ sơ về Chưa có
KHÁCH KHÔNG GỬI ẢNH (thường là đại biểu): người quản lý check-in thủ công như mọi trường hợp không dùng camera.
```

---

## 3. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| **BR-37** | Mỗi sự kiện **đã công bố, chưa kết thúc** có một link đăng ký `/dk/<id sự kiện>` và mã QR mã hoá đúng link đó. Bản nháp: link báo không tìm thấy. Đã kết thúc / quá hạn / hết chỗ: báo bằng chữ, không hiện biểu mẫu. |
| ~~BR-38~~ | *(Bỏ ở v0.2)* Xác nhận email bằng mã 6 số. |
| **BR-39** *(v0.2)* | Biểu mẫu khách với **email mới**: tạo tài khoản khách (`{PARTICIPANT}`, `is_guest = true`, email **chưa** xác nhận, **chưa** có mật khẩu), ghi đăng ký ngay, **cấp phiên** để gửi ảnh. |
| **BR-40** | Tài khoản chưa có mật khẩu tự **đặt mật khẩu** khi đang đăng nhập, không cần mật khẩu cũ. Khách đặt mật khẩu rồi **vẫn là khách**. |
| **BR-41** *(v0.3)* | Email trùng **tài khoản trường** → ghi đăng ký vào tài khoản đó **chỉ khi họ tên khớp** (không phân biệt hoa thường / khoảng trắng, giữ dấu); sai tên → *"Họ tên không khớp với tài khoản trường của email này."* dưới ô Họ tên. **Không cấp phiên, không sửa** họ tên / đơn vị / SĐT của tài khoản. Quản trị viên → từ chối (BR-02). Email **khách** đã có từ trước → ghi đăng ký nhưng **không cấp phiên**, không đổi họ tên (gõ email của khách khác không chiếm được tài khoản người đó). Tài khoản bị khóa → từ chối. |
| **BR-42** *(v0.2)* | **Ảnh của khách luôn "Chờ xác minh"** (lý do `GUEST`), kể cả chụp trực tiếp có thử thách — chụp trực tiếp chỉ chứng minh người thật, không chứng minh đúng tên đã khai. Trùng hồ sơ người khác thì lý do `DUPLICATE`. Khách gửi khuôn mặt **không** cần email đã xác nhận (BR-03 không áp cho khách). |
| **BR-43** *(v0.3)* | Sự kiện **nội bộ trường**: vẫn cùng biểu mẫu, nhưng **chỉ nhận email của tài khoản trường** (họ tên khớp, BR-06). Email ngoài / chưa có tài khoản / tài khoản khách → *"Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp…"* dưới ô Email, **không** tạo tài khoản khách. |
| BR-07 (giữ) | Còn mở, chưa quá hạn, còn chỗ, mỗi người một đăng ký. Hết chỗ đúng lúc gửi → không để lại tài khoản khách rỗng. |
| BR-04 (giữ) | Chỉ thu họ tên, email, đơn vị; số điện thoại không bắt buộc. |
| **BR-08 (sửa)** | Quét QR tại cửa = **đăng ký tại chỗ bằng điện thoại của chính người đó** — được phép nếu còn chỗ và chưa quá hạn. *Cần báo lại cô.* |

---

## 4. Kỹ thuật

| Phần | Nội dung |
|---|---|
| API | `POST /api/public/events/{id}/guest-registrations` (công khai) · `POST /api/auth/set-password` |
| CSDL | `users.has_password` (b3c9d2e7a415), `users.is_guest` (c7e1a4f9d203); bảng `registration_requests` của v0.1 đã gỡ |
| Chống lạm dụng | `GUEST_REGISTRATION_IP_LIMIT` lượt / IP / `GUEST_REGISTRATION_IP_WINDOW_MINUTES` phút (đếm trong bộ nhớ); chỉ tin `X-Forwarded-For` khi kết nối đến từ chính máy chủ (proxy Vite) |
| Frontend | MH-08 `/dk/:eventId`; MH-22 khối "Link đăng ký" (`QRCode` có sẵn của antd); MH-06 khách bấm Đăng ký → MH-08; MH-31 cho khách gửi ảnh không cần xác nhận email; MH-13 lý do "Khách tự đăng ký" |
| Địa chỉ trong QR | `VITE_PUBLIC_BASE_URL` (demo bằng điện thoại: địa chỉ LAN của laptop, không phải `localhost`) |
| Gửi thư | Không cần cho luồng này. `MAILER_BACKEND=smtp` vẫn có cho xác nhận email khi tự tạo tài khoản (MH-02/03). |

---

## 5. Không làm ở bản này

- Người quản lý tự thêm câu hỏi riêng cho biểu mẫu (kiểu Google Form) — hướng phát triển.
- Khách gửi lại ảnh khi quay lại lần sau mà không có phiên (khách cần đặt mật khẩu để đăng nhập lại).
- Gửi email nhắc lịch / xác nhận đăng ký.
