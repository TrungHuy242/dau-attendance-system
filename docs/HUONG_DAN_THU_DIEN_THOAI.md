# Hướng dẫn thử màn hình check-in trên điện thoại

Tài liệu này hướng dẫn mở ứng dụng đang chạy trên laptop từ một chiếc điện thoại Android
(ví dụ POCO) trong cùng mạng Wi-Fi, để thử màn hình check-in bằng camera trước.

**Vì sao phải làm nhiều bước như vậy?** Trình duyệt chỉ cho trang web dùng camera khi trang
được mở qua `https://` (hoặc từ chính máy đó qua `localhost`). Điện thoại mở trang qua địa chỉ
IP của laptop, nên bắt buộc phải có `https://`, và điện thoại phải tin chứng chỉ của laptop.

Làm một lần cho mỗi điện thoại. Lần sau chỉ cần làm Bước 1, 2 và 6.

---

## Chuẩn bị

- Laptop Windows đã chạy được dự án (`npm install` xong trong thư mục `frontend`).
- Điện thoại Android có Chrome, **đã đặt khóa màn hình** (mã PIN, hình vẽ hoặc mật khẩu).
  Android không cho cài chứng chỉ khi điện thoại chưa có khóa màn hình.
- Laptop và điện thoại **bắt được cùng một mạng Wi-Fi**.
- Cáp USB, hoặc một cách chép tệp sang điện thoại (Zalo, Google Drive, email cho chính mình…).

---

## Bước 1. Chạy dev server cho máy khác trong mạng truy cập được

Trước khi bật dev server, phải chạy backend cổng 8000 trên laptop bằng:

```powershell
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

trong thư mục `backend/`.

*Giải thích:* Điện thoại chỉ gọi Vite, Vite chuyển `/api` qua proxy về backend, nên backend giữ
`HOST=127.0.0.1`. Không chạy backend với `--host 0.0.0.0`.

Tiếp theo, mở terminal trong thư mục `frontend`, chạy:

```powershell
npm run dev -- --host
```

Phần `-- --host` báo cho Vite mở cổng cho cả mạng nội bộ, không chỉ riêng laptop. Màn hình sẽ
in ra mấy dòng như sau:

```text
  ➜  Local:   https://localhost:5173/
  ➜  Network: https://192.168.1.23:5173/
```

Dòng **Network** chính là địa chỉ để gõ trên điện thoại.

Lần đầu chạy, Windows có thể hỏi "Cho phép Node.js truy cập mạng?". Chọn **Mạng riêng
(Private)** rồi bấm **Cho phép**. Nếu lỡ bấm Hủy, xem lỗi số 3 ở cuối tài liệu.

> Lần đầu tiên chạy trên một máy, plugin tự tải công cụ mkcert về từ GitHub nên cần có mạng
> Internet.

## Bước 2. Tìm địa chỉ IP của laptop

Nếu dòng **Network** ở Bước 1 chỉ có một địa chỉ thì dùng luôn địa chỉ đó. Nếu có nhiều dòng
(laptop có cài VirtualBox, WSL, VPN…), làm như sau để chọn đúng:

1. Mở terminal mới, chạy `ipconfig`.
2. Tìm đoạn có tiêu đề **Wireless LAN adapter Wi-Fi**.
3. Lấy số ở dòng **IPv4 Address**, thường có dạng `192.168.x.x` hoặc `10.x.x.x`.

Bỏ qua các địa chỉ của `vEthernet (WSL)`, `VirtualBox`, `VMware`, thường bắt đầu bằng
`172.` hoặc `192.168.56.`.

### Đặt địa chỉ cho mã QR

Mục này chỉ cần khi mở MH-22 trên laptop bằng `localhost` và muốn quét mã QR ở màn hình đó
bằng điện thoại để mở `/dk`.

1. Mở `frontend/.env`, chưa có file thì tạo từ `frontend/.env.example`.
2. Đặt `VITE_PUBLIC_BASE_URL=https://<IP>:5173` đúng IP ở Bước 2 (ví dụ:
   `VITE_PUBLIC_BASE_URL=https://192.168.1.23:5173`).
3. Khởi động lại dev server vì Vite chỉ đọc file này lúc khởi động.
4. *Lưu ý:*
   - Để trống thì QR lấy địa chỉ trang đang mở (mở bằng `localhost` thì điện thoại quét QR
     sẽ không mở được).
   - Đổi mạng là đổi IP, phải đặt lại.
   - `frontend/.env` đã nằm trong `.gitignore`.

## Bước 3. Lấy chứng chỉ gốc mkcert trên laptop

Dev server dùng chứng chỉ do mkcert tạo ra. Để điện thoại tin chứng chỉ này, điện thoại cần
**chứng chỉ gốc** (giống "con dấu" của người cấp).

1. Mở File Explorer, gõ vào thanh địa chỉ:
   ```
   %USERPROFILE%\.vite-plugin-mkcert
   ```
2. Trong thư mục này có tệp **`rootCA.pem`**. Chép tệp này ra Desktop.
3. Đổi tên bản vừa chép thành **`rootCA.crt`**. Một số máy Android chỉ nhận đuôi `.crt`.

> ⚠️ **Tuyệt đối không chép tệp `rootCA-key.pem`** sang điện thoại hay gửi cho bất kỳ ai. Đó
> là khóa bí mật: ai có nó thì giả được mọi trang web trên những máy đã tin chứng chỉ gốc này.
> Chỉ chép `rootCA.pem`.

## Bước 4. Chép chứng chỉ sang điện thoại

Chọn một cách:

- **Cáp USB:** cắm điện thoại, chọn chế độ "Truyền tệp", chép `rootCA.crt` vào thư mục
  **Download** của điện thoại.
- **Gửi cho chính mình** qua Zalo, Google Drive hoặc email, rồi trên điện thoại bấm tải tệp về.
  Tệp sẽ nằm trong thư mục **Download**.

## Bước 5. Cài chứng chỉ trong phần Cài đặt của điện thoại

Tên mục khác nhau tùy phiên bản MIUI / HyperOS. Cách nhanh nhất là mở **Cài đặt**, gõ
**"chứng chỉ"** vào ô tìm kiếm, chọn **"Cài đặt chứng chỉ"** hoặc **"Chứng chỉ CA"**.

Đường đi thường gặp trên POCO:

> **Cài đặt** → **Mật khẩu & bảo mật** → **Quyền riêng tư** (hoặc **Cài đặt bổ sung**) →
> **Mã hóa & thông tin xác thực** → **Cài đặt chứng chỉ** → **Chứng chỉ CA**

Sau đó:

1. Điện thoại cảnh báo "Dữ liệu của bạn sẽ không ở chế độ riêng tư". Bấm **Vẫn cài đặt**.
   Cảnh báo này là bình thường, vì chứng chỉ gốc cho phép giải mã những trang dùng chứng chỉ
   do nó cấp. Chứng chỉ này chỉ dùng cho laptop phát triển của mình.
2. Nhập mã khóa màn hình.
3. Chọn tệp `rootCA.crt` trong thư mục Download.
4. Thấy thông báo "Đã cài đặt chứng chỉ CA" là xong.

Kiểm lại: trong **Mã hóa & thông tin xác thực** → **Thông tin xác thực đáng tin cậy** → thẻ
**Người dùng**, có một mục tên bắt đầu bằng **mkcert**.

## Bước 6. Mở trang check-in trên điện thoại

1. Mở **Chrome** trên điện thoại (nên dùng Chrome; trình duyệt riêng của MIUI có thể không
   dùng chứng chỉ vừa cài).
2. Gõ địa chỉ ở dòng Network, ví dụ `https://192.168.1.23:5173`. Nhớ gõ đủ **`https://`** và
   **`:5173`**.
3. **Đăng nhập:** sinh viên dùng MSSV, người quản lý dùng email. Dùng tài khoản người quản lý của mình.
   Màn hình check-in chỉ người quản lý của đúng sự kiện vào được.
4. Vào **Sự kiện tôi quản lý** → chọn sự kiện đang diễn ra → bấm **Vào màn hình check-in**
   (nếu phiên chưa mở thì nút ghi **Mở phiên check-in**). Hoặc gõ thẳng
   `https://<IP>:5173/organizer/events/<mã sự kiện>/checkin`, mã lấy trên thanh địa chỉ ở
   trang chi tiết sự kiện. Muốn mở được phiên thì đặt giờ sự kiện theo
   `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md` mục 3.
5. Chrome hỏi quyền camera, bấm **Cho phép**.

Kết quả đúng: **camera trước** bật, **bố cục dọc** (camera ở trên, thông báo kết quả ở dưới,
không có danh sách bên cạnh). Kết quả là của backend thật, người thử phải có hồ sơ khuôn mặt
và đã đăng ký sự kiện đó.

Khi thử xong, bấm **Tạm dừng** hoặc rời trang để camera tắt.

---

## Lỗi thường gặp và cách xử lý

**1. Chrome báo "Kết nối của bạn không phải là kết nối riêng tư" (`NET::ERR_CERT_AUTHORITY_INVALID`)**
Điện thoại chưa tin chứng chỉ gốc. Làm lại Bước 5 và kiểm thẻ **Người dùng** có mục mkcert.
Nếu đã cài mà vẫn lỗi, đóng hẳn Chrome (vuốt khỏi danh sách ứng dụng gần đây) rồi mở lại.

**2. Chrome báo `NET::ERR_CERT_COMMON_NAME_INVALID`**
Chứng chỉ không chứa địa chỉ IP đang dùng. Chứng chỉ được tạo cho các IP của laptop **tại lúc
chạy dev server**. Nếu laptop vừa đổi mạng Wi-Fi hoặc được cấp IP mới, tắt dev server
(`Ctrl + C`) rồi chạy lại Bước 1. Plugin sẽ tự tạo chứng chỉ mới cho IP mới. Không cần cài
lại chứng chỉ gốc trên điện thoại.

**3. Trang quay mãi rồi báo "Không thể truy cập trang web này" (`ERR_CONNECTION_TIMED_OUT`)**
- Kiểm hai máy có cùng Wi-Fi không.
- Tường lửa Windows chặn Node.js: mở **Windows Security** → **Tường lửa & bảo vệ mạng** →
  **Cho phép ứng dụng qua tường lửa** → bấm **Thay đổi cài đặt** → tìm **Node.js** → tick ô
  **Riêng tư (Private)**. Nếu mạng Wi-Fi đang để chế độ **Công cộng (Public)**, đổi sang
  **Riêng tư** trong phần cài đặt Wi-Fi của Windows.

**Wi-Fi trường chặn các máy nhìn thấy nhau**
Wi-Fi trường, Wi-Fi quán cà phê hoặc Wi-Fi khách thường **chặn các máy nhìn thấy nhau**.
Cách xử lý là dùng hotspot: bật **điểm phát sóng (hotspot)** trên điện thoại, cho laptop bắt vào.
Dùng hotspot thì IP đổi, phải chạy lại Bước 1, 2 và đặt lại mục QR.

**4. Quên gõ `--host`: dòng Network ghi "use --host to expose"**
Tắt dev server, chạy lại đúng `npm run dev -- --host`.

**5. Mở bằng `http://` (không có chữ s): trang mở được nhưng camera không bật**
Camera chỉ chạy trên `https://`. Gõ lại địa chỉ bắt đầu bằng `https://`.

**6. Màn hình báo bị từ chối quyền camera**
Bấm biểu tượng ổ khóa cạnh thanh địa chỉ → **Quyền** → **Máy ảnh** → **Cho phép**, rồi tải lại
trang. Nếu không thấy, vào **Cài đặt** điện thoại → **Ứng dụng** → **Chrome** → **Quyền** →
**Máy ảnh** → **Cho phép**.

**7. Màn hình báo camera đang bị ứng dụng khác dùng**
Đóng các ứng dụng đang mở camera (Zalo gọi video, ứng dụng máy ảnh, Google Meet…) rồi bấm
**Thử lại**.

**8. Trang mở được nhưng không đăng nhập được**
Nguyên nhân thường gặp: backend chưa chạy cổng 8000, hoặc lỡ chạy `npm run dev:mock`. Hãy kiểm
tra terminal backend đã chạy đúng lệnh ở Bước 1 và chạy frontend bằng `npm run dev -- --host`.
Nếu vừa đổi IP, vào Chrome → **Cài đặt** → **Cài đặt trang web** → **Tất cả trang web** → chọn
địa chỉ IP của laptop → **Xóa và đặt lại**, rồi mở lại.

**9. Không tìm thấy mục "Cài đặt chứng chỉ" hoặc điện thoại báo không cài được**
- Điện thoại chưa đặt khóa màn hình: đặt mã PIN trước.
- Tệp còn đuôi `.pem`: đổi tên thành `.crt`.
- Dùng ô tìm kiếm trong Cài đặt với từ khóa "chứng chỉ" hoặc "certificate".

---

## Gỡ chứng chỉ khi không dùng nữa

Khi bảo vệ xong đồ án, nên gỡ chứng chỉ gốc khỏi điện thoại:

> **Mã hóa & thông tin xác thực** → **Thông tin xác thực đáng tin cậy** → thẻ **Người dùng** →
> chọn mục **mkcert** → **Xóa**.

---

## Bảng kết quả thử nghiệm trên điện thoại

| Nội dung kiểm tra | Wi-Fi trường | Hotspot |
|---|---|---|
| Mở được trang | | |
| Bật camera trước | | |
| Check-in thành công | | |
| Bố cục dọc đúng | | |
| Quét QR ở MH-22 mở được /dk | | |
