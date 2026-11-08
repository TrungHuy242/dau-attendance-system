# Tài khoản do nhà trường cấp — đặc tả logic (v0.2, 30/10/2026)

> Thay MH-02 "Tạo tài khoản" và MH-03 "Xác nhận email". Ở trường, sinh viên **không tự tạo tài khoản**:
> nhà trường cấp tài khoản, **tên đăng nhập là MSSV**, mật khẩu ban đầu cũng là MSSV.
> Hệ thống làm đúng như vậy. Khách ngoài trường vẫn đăng ký qua link / QR như docs/05.
>
> **v0.2 (30/10/2026):** sinh viên **chỉ** đăng nhập bằng MSSV (v0.1 cho cả email). MSSV **không** đoán từ email.
> **Sửa 07/11/2026:** email sinh viên tự sinh từ tên và MSSV; form chọn loại tài khoản trước; giảng viên được dùng email ngoài.

---

## 1. Các quyết định đã chốt (27/10/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Tài khoản vào hệ thống bằng cách nào | Quản trị viên **nhập danh sách CSV** (cả lớp / khóa một lần) **và** vẫn tạo lẻ từng người (MH-11). |
| Q2 | Mật khẩu ban đầu là MSSV — lần đầu đăng nhập | **Bắt đổi mật khẩu** ngay lần đầu. MSSV in trên thẻ, danh sách lớp — giữ nguyên là ai cũng đăng nhập hộ được, mà hệ thống lưu khuôn mặt. |
| Q3 *(v0.2)* | Ô đăng nhập nhận gì | Sinh viên **chỉ MSSV** — gõ email của sinh viên bị từ chối. Tài khoản **không có MSSV** (quản trị viên, giảng viên / người quản lý, khách) dùng email. |
| Q5 *(sửa 07/11/2026)* | Còn cần email khi cấp tài khoản sinh viên | **Tự sinh**, không nhập: tên cuối bỏ dấu, gạch dưới, MSSV, `@dau.edu.vn`. Giảng viên, cán bộ nhập email riêng, được dùng email ngoài trường. |
| Q4 | Trang tự tạo tài khoản + xác nhận email bằng mã | **Gỡ hẳn** — cả giao diện lẫn API. Tài khoản trường cấp coi như đã xác nhận email. |

---

## 2. Luồng

```
QUẢN TRỊ VIÊN (MH-11)                                  SINH VIÊN
─────────────────────                                  ─────────
[Nhập danh sách] chọn file CSV                         Tên đăng nhập: 2251229905   (MSSV, không dùng email)
  → xem trước, dòng sai báo ngay
  → nhập lý do → [Tạo N tài khoản]                     Mật khẩu: 2251229905
  → "Đã tạo N, bỏ qua M (đã có tài khoản)"               │
                                                         ▼
[Tạo tài khoản] một người                              Bắt đổi mật khẩu (MH-04) → dùng bình thường
  → có MSSV (sinh viên): đăng nhập bằng MSSV, mật khẩu ban đầu = MSSV
  → không có MSSV (giảng viên): đăng nhập bằng email, mật khẩu tạm ngẫu nhiên, hiện một lần
```

---

## 3. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| **BR-44** | **Không tự tạo tài khoản.** Người của trường có tài khoản do quản trị viên cấp (tạo lẻ hoặc nhập CSV). Khách ngoài trường chỉ có tài khoản khách qua link / QR (docs/05). Thay BR-01 cũ. |
| **BR-45** *(sửa 07/11/2026)* | **MSSV** gồm 10 chữ số, **chỉ** lấy từ cột / ô MSSV khi cấp tài khoản. **Mỗi MSSV một tài khoản.** **Email sinh viên tự sinh** theo quy ước của trường: `Nguyễn Văn Hùng`, `2251229905` → `hung_2251229905@dau.edu.vn`. Đổi email không đổi MSSV. Khách ngoài trường không có MSSV. |
| **BR-46** | **Mật khẩu ban đầu**: có MSSV → là MSSV; không có MSSV → mật khẩu tạm ngẫu nhiên hiện một lần cho quản trị viên. Cả hai **bắt đổi ở lần đăng nhập đầu**. *(Sửa 06/11/2026, theo quy trình của trường.)* Cấp lại mật khẩu (MH-11): có MSSV → về MSSV, sinh viên tự đổi lại; không có MSSV → mật khẩu tạm ngẫu nhiên. Cả hai bắt đổi ở lần đăng nhập kế tiếp. |
| **BR-47** *(v0.2)* | **Sinh viên đăng nhập bằng MSSV, không bằng email.** Tài khoản không có MSSV đăng nhập bằng email. Gõ email của sinh viên, sai MSSV hay sai mật khẩu đều cùng một câu *"Tài khoản hoặc mật khẩu không đúng."* — không lộ tài khoản nào tồn tại. |
| **BR-48** *(sửa 07/11/2026)* | **Nhập CSV**: tối đa **200 dòng** một file; cột `Họ tên, Đơn vị, MSSV` — **đủ cả 3 cột**, email tự sinh (BR-45). File còn cột Email thì bỏ qua cột đó. Mọi tài khoản là **Người tham gia**, đã xác nhận email. **Một dòng sai thì không tạo dòng nào** — báo lỗi theo số dòng để sửa file. MSSV **đã có tài khoản thì bỏ qua** và báo lại (nhập lại cùng file không tạo trùng). Mỗi tài khoản tạo ra ghi một dòng nhật ký, chung lý do. |
| **BR-49** *(04/11/2026)* | **Đăng nhập sai** liên tiếp **5 lần** thì tên đăng nhập đó bị khóa đăng nhập **15 phút** (`LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES`). Đếm theo tên gõ vào, kể cả tên không tồn tại. Trong lúc khóa vẫn cùng một câu báo, mật khẩu đúng cũng bị từ chối, lần thử không kéo dài thời gian khóa. Đăng nhập đúng thì xóa đếm. Quản trị viên **cấp lại mật khẩu** thì gỡ khóa ngay. |
| BR-03, BR-06 (giữ) | Gửi khuôn mặt / đăng ký sự kiện nội bộ cần email đã xác nhận. Tài khoản trường cấp luôn đã xác nhận, nên với người của trường hai quy tắc này không còn chặn ai. |

---

## 4. Kỹ thuật

| Phần | Nội dung |
|---|---|
| API gỡ | `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/verify-email/send`; module gửi thư; bảng `email_verification_codes` (migration gỡ bảng). |
| API sửa | `POST /api/auth/login` nhận `identifier` (MSSV, hoặc email với tài khoản không có MSSV) — vẫn nhận khóa `email` cũ. `POST /api/users` nhận thêm `studentCode`: sinh viên điền và email tự sinh; giảng viên, cán bộ, quản trị viên bỏ trống và bắt buộc có `email`. |
| API mới | `POST /api/users/import` `{ rows: [{ fullName, organization, studentCode }], reason }` → `{ created, skipped: [{ row, studentCode }] }`. |
| CSDL | Chỉ mục **duy nhất** trên `users.student_code` (bỏ qua giá trị rỗng). |
| Tốc độ | Băm mật khẩu Argon2 ~0,18 s / tài khoản → 200 dòng ~36 s; giao diện hiện đang xử lý, request nhập có thời gian chờ riêng. |
| Frontend | Gỡ `/register`, `/verify-email`, nút "Tạo tài khoản". MH-01 ô "Tên đăng nhập" (MSSV; cán bộ: email). MH-11 thêm ô MSSV + nút "Nhập danh sách" (đọc CSV ngay trên trình duyệt, xem trước, tải file mẫu). |

---

## 5. Không làm ở bản này

- Quên mật khẩu tự phục hồi qua email — sinh viên liên hệ quản trị viên để cấp lại.
- Đồng bộ tự động với hệ thống đào tạo của trường.
- Nhập tài khoản giảng viên bằng CSV (không có MSSV → cần phát mật khẩu tạm từng người) — tạo lẻ.
