# Đăng ký sự kiện qua link / mã QR — kế hoạch và đặc tả logic (v0.1, 26/10/2026)

> Thay cách trường đang làm: người tổ chức gửi **link Google Form / mã QR**, sinh viên điền biểu mẫu rồi bấm Gửi.
> Từ bản này, link và mã QR do **chính hệ thống** sinh ra, biểu mẫu nằm trên web, người đăng ký đi thẳng tới
> check-in bằng khuôn mặt — không còn bảng tính rời phải chép tay sang hệ thống điểm danh.

---

## 1. Các quyết định đã chốt (26/10/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Tài khoản của người đăng ký qua biểu mẫu | **Tự tạo ngầm bằng email**: điền form + nhập mã 6 số gửi về email là xong, không phải đặt mật khẩu. Đặt mật khẩu là bước tuỳ chọn sau cùng. |
| Q2 | Các ô của biểu mẫu | **Cố định cho mọi sự kiện**: họ tên, email, đơn vị, số điện thoại (không bắt buộc). Đúng BR-04. |
| Q3 | Trang danh sách công khai (MH-05) | **Giữ cả hai đường**: link/QR là đường chính; ai tự tìm trên danh sách thì nút Đăng ký mở cùng biểu mẫu. |
| Q4 | Gửi mã xác nhận | **Gửi email thật qua Gmail SMTP** (thư viện chuẩn Python, không cài thêm). Mã in ra terminal chỉ còn cho môi trường dev/test. |

---

## 2. Luồng sử dụng

```
NGƯỜI QUẢN LÝ                                    NGƯỜI THAM GIA (điện thoại)
─────────────                                    ───────────────────────────
Công bố sự kiện
   │
   ▼
Trang chi tiết (MH-22): khối "Link đăng ký"
   • link  …/dk/<id sự kiện>   [Sao chép]
   • mã QR                      [Tải mã QR]
   │  dán vào nhóm Zalo / in poster / chiếu slide
   └──────────────────────────────────────────►  Quét QR / bấm link
                                                    │
                                                    ▼
                                                 Biểu mẫu đăng ký (MH-08, không cần đăng nhập)
                                                    tên + giờ + địa điểm sự kiện
                                                    Họ tên · Email · Đơn vị · SĐT (không bắt buộc)
                                                    [Gửi đăng ký]
                                                    │
                                                    ▼
                                                 Nhập mã 6 số đã gửi về email   [Xác nhận]
                                                    │
                          ┌─────────────────────────┼──────────────────────────┐
                          ▼                         ▼                          ▼
                  Email MỚI                 Email ĐÃ CÓ tài khoản        Đã đăng ký từ trước
                  → tạo tài khoản           → ghi đăng ký vào            → báo "Bạn đã đăng ký
                    người tham gia            tài khoản đó                  lúc HH:mm", không ghi thêm
                  → ghi đăng ký             → KHÔNG tự đăng nhập
                  → ĐĂNG NHẬP luôn            (mời đăng nhập bằng
                                               mật khẩu của mình)
                          │
                          ▼
                  Trang "Đã đăng ký"
                    [Gửi khuôn mặt ngay (khuyến khích)]   → MH-31 chụp trực tiếp trên điện thoại
                    [Đặt mật khẩu]  (tuỳ chọn, để đăng nhập lại về sau)
                    [Để sau]        → tới sự kiện vẫn được check-in thủ công
```

Phần sau khi đăng ký **giữ nguyên**: gửi khuôn mặt, check-in, xác nhận danh sách, thống kê, lịch sử.

---

## 3. Quy tắc nghiệp vụ mới / sửa

| Mã | Quy tắc |
|---|---|
| **BR-37** | Mỗi sự kiện **đã công bố, chưa kết thúc** có một link đăng ký `/dk/<id sự kiện>` và mã QR mã hoá đúng link đó. Bản nháp và sự kiện đã kết thúc: link báo "Sự kiện chưa mở đăng ký / đã kết thúc", không hiện biểu mẫu. |
| **BR-38** | Đăng ký qua biểu mẫu **bắt buộc xác nhận email bằng mã 6 số** trước khi ghi đăng ký. Lý do: khuôn mặt và kết quả check-in gắn với người đăng ký — không xác nhận thì ai cũng đăng ký hộ / giả danh bằng email người khác được. Mã hết hạn sau 15 phút, sai quá 5 lần thì phải gửi lại, gửi lại cách nhau tối thiểu 60 giây (dùng lại tham số `VERIFY_CODE_*` sẵn có). |
| **BR-39** | Xác nhận mã với **email mới**: tạo tài khoản `{PARTICIPANT}`, `email_verified = true`, **chưa có mật khẩu**, ghi đăng ký, đăng nhập luôn. Tài khoản chưa có mật khẩu không đăng nhập bằng mật khẩu được cho tới khi tự đặt (BR-40). |
| **BR-40** | Tài khoản chưa có mật khẩu tự **đặt mật khẩu** khi đang đăng nhập, không cần mật khẩu cũ. Đã có mật khẩu thì dùng màn Đổi mật khẩu như cũ. |
| **BR-41** | Xác nhận mã với **email đã có tài khoản**: ghi đăng ký vào tài khoản đó. Tài khoản **đã có mật khẩu** → **không tự đăng nhập** — mã email không được thay mật khẩu để vào một tài khoản có sẵn (có thể là tài khoản người quản lý). Tài khoản **chưa có mật khẩu** (tạo qua chính luồng này từ trước) → được đăng nhập, vì mã email là thông tin đăng nhập duy nhất của họ. Tài khoản bị khóa: từ chối. Tài khoản quản trị viên: từ chối (BR-02). Họ tên / đơn vị trong form **không ghi đè** hồ sơ có sẵn. |
| **BR-42** | Trước khi xác nhận mã, hệ thống **không tiết lộ** email đã có tài khoản hay chưa, và không hiện họ tên của tài khoản có sẵn. Mọi email hợp lệ đều nhận cùng một câu "Đã gửi mã tới e•••@dau.edu.vn". |
| BR-07 (giữ) | Điều kiện đăng ký kiểm **ở bước xác nhận mã** (lúc thực sự ghi): sự kiện còn mở, chưa quá hạn, còn chỗ, mỗi người một đăng ký. Kiểm thêm một lần ở bước gửi form để báo sớm. |
| BR-06 (giữ) | Sự kiện nội bộ: email phải thuộc `@dau.edu.vn` — báo ngay ở bước gửi form. Bước nhập mã chính là bước "đã xác nhận email". |
| BR-04 (giữ) | Chỉ thu họ tên, email, đơn vị; số điện thoại không bắt buộc. |
| **BR-08 (sửa)** | Quét QR tại cửa = **đăng ký tại chỗ bằng điện thoại của chính người đó** — được phép nếu sự kiện còn chỗ và chưa quá hạn. *Cần báo lại cô (đang ở mục "Hỏi cô").* |

---

## 4. Thay đổi kỹ thuật

### 4.1. Backend (Đợt C1)

| Phần | Thay đổi |
|---|---|
| **Gửi email thật** | Thêm `MAILER_BACKEND = "smtp"` bên cạnh `"console"`: `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` đọc từ `.env`. Dùng `smtplib` + `email.message` (STARTTLS). Thư tiếng Việt: mã 6 số + hạn 15 phút, không kèm thông tin cá nhân khác. Lỗi gửi thư → báo lỗi rõ cho người dùng, không ghi mã ra log. Test dùng mailer giả, **không gửi thư thật**. |
| **Bảng mới `registration_requests`** | id, event_id, email, full_name, organization, phone, code_hash, expires_at, failed_attempts, last_sent_at, created_at, completed_at. Lưu yêu cầu chờ xác nhận — chưa tạo tài khoản, chưa ghi đăng ký khi chưa nhập đúng mã. Mã chỉ lưu dạng băm. |
| **Cột mới `users.has_password`** | `true` mặc định (mọi tài khoản cũ). Tài khoản tạo qua biểu mẫu: `false`, `hashed_password` là chuỗi băm ngẫu nhiên không ai biết. Đăng nhập bằng mật khẩu với `has_password = false` → báo chung "Đăng nhập không thành công". |
| **API mới (công khai)** | `POST /api/public/events/{id}/registration-requests` — nhận form, kiểm sự kiện + BR-06, gửi mã, trả `{ requestId, emailMasked, resendAfterSeconds }`. · `POST /api/public/registration-requests/{id}/resend` · `POST /api/public/registration-requests/{id}/verify` `{ code }` → `{ outcome: "NEW_ACCOUNT" \| "EXISTING_ACCOUNT" \| "ALREADY_REGISTERED", registeredAt, ...}`; với `NEW_ACCOUNT` trả kèm access token + đặt cookie refresh như đăng nhập. |
| **API mới (đã đăng nhập)** | `POST /api/auth/set-password` `{ newPassword }` — chỉ khi `has_password = false` (BR-40). |
| **Hợp đồng** | `User` trả thêm `hasPassword` (frontend dùng `.strict()` → sửa schema cả hai phía cùng đợt). |
| **Nhật ký** | Không ghi `audit_logs` cho đăng ký (đăng ký hiện tại cũng không ghi — đây là thao tác của người tham gia, không phải thao tác quản trị). |
| **Chống lạm dụng** | Gửi mã: 60 giây / email (sẵn có). Thêm giới hạn **5 yêu cầu / 10 phút / địa chỉ IP** để không ai dùng form spam thư vào email người khác. |

### 4.2. Frontend (Đợt C2)

| Phần | Thay đổi |
|---|---|
| **MH-08 mới** `/dk/:eventId` — Biểu mẫu đăng ký | Công khai, ưu tiên điện thoại. 3 bước: **Điền thông tin** → **Nhập mã** (đếm ngược 60 giây cho nút Gửi lại) → **Xong**. Đủ 4 trạng thái; sự kiện bản nháp / đã kết thúc / hết chỗ / quá hạn → thông báo bằng chữ, không hiện form. Đang đăng nhập bằng tài khoản người tham gia → điền sẵn họ tên, email (khóa), đơn vị và bỏ bước nhập mã, đăng ký thẳng như hiện nay. |
| **MH-22** chi tiết sự kiện (người quản lý) | Khối **"Link đăng ký"** khi sự kiện đã công bố và chưa kết thúc: ô link + **Sao chép**, mã QR (component `QRCode` có sẵn của Ant Design — **không thêm thư viện**) + **Tải mã QR** (PNG), **Mở biểu mẫu**. |
| **Địa chỉ trong link/QR** | Lấy từ biến `VITE_PUBLIC_BASE_URL`; để trống thì dùng địa chỉ trang hiện tại. Lý do: demo trên laptop, `localhost` trong QR thì điện thoại **không mở được** — phải là địa chỉ mạng LAN (`https://192.168.x.x:5173`). |
| **MH-06** chi tiết sự kiện công khai | Chưa đăng nhập: nút **Đăng ký** mở MH-08 (thay vì đưa sang trang đăng nhập). Đã đăng nhập: giữ như cũ. |
| **Đặt mật khẩu** | Trang "Đã đăng ký" và trang chính người tham gia (MH-30) hiện thẻ **Đặt mật khẩu** khi `hasPassword = false`. |
| **Mock MSW + e2e** | Handler giả cho 4 API mới; bộ e2e mới `dang-ky-qua-link.mjs` (mock) — đi đủ 3 nhánh email mới / email có sẵn / đã đăng ký, mã sai, mã hết hạn, sự kiện hết chỗ. |

### 4.3. Tài liệu và thử thật (Đợt C3)

- Cập nhật `docs/04`: MH-08, UC-26 *Đăng ký qua link/QR*, UC-27 *Đặt mật khẩu lần đầu*, BR-37 → BR-42, sửa BR-08.
- `docs/KICH_BAN_TEST_TAY.md`: thêm nhóm ca **Đăng ký qua link/QR**.
- **Thử thật trên điện thoại**: frontend chạy `--host` trong mạng LAN, điện thoại quét QR trên màn laptop → điền form → nhận mã qua Gmail thật → gửi khuôn mặt → check-in. (Điện thoại phải cài chứng chỉ gốc mkcert — xem `docs/HUONG_DAN_THU_DIEN_THOAI.md`.)

---

## 5. Lịch (Code Freeze 01/11/2026)

| Ngày | Việc |
|---|---|
| 26/10 | Chốt kế hoạch này. Commit đợt tối giản chữ + kịch bản test tay. |
| 27 – 28/10 | **Đợt C1 — backend** (SMTP, bảng yêu cầu, 4 API, đặt mật khẩu, test). |
| 28 – 29/10 | **Đợt C2 — frontend** (MH-08, khối link/QR, MH-06, đặt mật khẩu, mock, e2e). |
| 30/10 | **Đợt C3** — thử thật trên điện thoại, cập nhật đặc tả, kịch bản test tay. |
| 30 – 31/10 | Đo số liệu 2.3 – 2.5 (đăng ký tình nguyện viên bằng chính link/QR mới). Test tay toàn bộ. |
| 01/11 | Code Freeze, tag `v1.0`. |

**Rủi ro:** lịch rất sát. Nếu C1 + C2 trễ quá 29/10 thì bỏ giới hạn theo IP và đặt mật khẩu (giữ phần lõi: link/QR + form + mã email + tạo tài khoản ngầm), ghi vào "Hướng phát triển".

---

## 6. Không làm ở bản này

- Người quản lý tự thêm câu hỏi riêng cho biểu mẫu (kiểu Google Form) — ghi vào hướng phát triển.
- Đăng nhập bằng mã email cho tài khoản có sẵn (BR-41 cố ý không cho).
- Gửi email nhắc lịch, email xác nhận đăng ký kèm vé.
- Link riêng tư / sự kiện không hiện ở danh sách công khai.
