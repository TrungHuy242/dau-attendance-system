# Hệ thống điểm danh bằng nhận diện khuôn mặt — Frontend

> **Đồ án tốt nghiệp, đang trong quá trình phát triển.** Chưa phải bản hoàn chỉnh, chưa triển khai thực tế.
> Khoa Công nghệ Thông tin — Trường Đại học Kiến trúc Đà Nẵng.

Đây là phần giao diện người dùng (frontend) của hệ thống. Phần backend nằm ở kho mã riêng, phát triển sau.

---

## Mục tiêu

Xây dựng hệ thống điểm danh sinh viên bằng nhận diện khuôn mặt, thay cho việc gọi tên hoặc ký tên thủ công, kèm module theo dõi ra/vào để **ước tính** thời lượng có mặt trong buổi học.

Hệ thống phục vụ 3 nhóm người dùng:

| Vai trò | Làm được gì |
|---|---|
| **Quản trị viên** | Quản lý tài khoản, lớp học phần, import sinh viên, phân công giảng viên, theo dõi hồ sơ khuôn mặt, xem nhật ký thao tác |
| **Giảng viên** | Mở buổi điểm danh, chạy phiên nhận diện qua camera, điểm danh thủ công khi cần, đóng và xác nhận buổi, xem timeline ra/vào, thống kê và báo cáo |
| **Sinh viên** | Xem lịch sử điểm danh của bản thân và chi tiết từng buổi |

### Nguyên tắc nghiệp vụ đã chốt

- Thời lượng có mặt luôn hiển thị kèm chữ **"ước tính"**. Hệ thống không tự quy đổi thời lượng hay đi trễ thành số tiết vắng — giảng viên nhập và xác nhận.
- Điểm danh thủ công bắt buộc chọn nguyên nhân và nhập lý do. Nhãn nguồn **Thủ công** hiển thị khác hẳn **Khuôn mặt**.
- Màn hình hồ sơ khuôn mặt **chỉ hiện trạng thái**: không có ảnh, không có vector đặc trưng, không có nút tải ảnh lên.
- Frontend không lưu ảnh khuôn mặt xuống đĩa hay `localStorage`.

---

## Công nghệ

| Nhóm | Thư viện |
|---|---|
| Nền | React 18 · TypeScript (strict) · Vite |
| Giao diện | Ant Design v5 |
| Định tuyến | React Router v6 |
| Trạng thái máy chủ | TanStack Query v5 |
| Trạng thái ứng dụng | Zustand |
| Biểu mẫu | React Hook Form · Zod |
| HTTP | Axios |
| Biểu đồ | Recharts |
| Ngày giờ | Day.js |
| HTTPS khi phát triển | vite-plugin-mkcert |

Hệ màu và kiểu chữ: xem [`src/shared/theme/design.md`](src/shared/theme/design.md).

---

## Chạy thử

Yêu cầu **Node.js LTS** (đã kiểm trên v22).

```bash
npm i
npm run dev
```

Mở `https://localhost:5173`.

Lần chạy đầu, `vite-plugin-mkcert` sẽ sinh chứng chỉ tự ký để bật HTTPS; Windows có thể hỏi quyền cài chứng chỉ gốc. Nếu từ chối, ứng dụng vẫn chạy được trên `localhost` qua HTTP — trình duyệt coi `localhost` là ngữ cảnh an toàn nên camera vẫn hoạt động. HTTPS chỉ thực sự cần khi mở từ máy hoặc điện thoại khác qua mạng LAN.

### Các lệnh khác

```bash
npm run build     # kiểm kiểu dữ liệu rồi đóng gói bản phát hành
npm run preview   # xem thử bản đã đóng gói
npm run lint      # soát mã nguồn
npm test          # test logic (Vitest)
npm run e2e       # kiểm giao diện bằng Playwright (e2e/) — cần npm run dev đang chạy
```

Trước lần chạy `npm run e2e` đầu tiên, tải trình duyệt cho Playwright (thư viện đã có trong `devDependencies`, cài cùng `npm i`):

```bash
npx playwright install chromium
```

### Đăng nhập khi phát triển

Trang `/login` là biểu mẫu thật, gọi `POST /auth/login` của lớp API giả lập (MSW). Danh sách tài khoản thử nghiệm in sẵn ngay dưới biểu mẫu — **chỉ hiện ở chế độ phát triển**, không có trong bản phát hành. Mật khẩu chung: `123456`.

### Công cụ khi phát triển

| Công cụ | Ở đâu | Làm gì |
|---|---|---|
| Trang kiểu mẫu | `/dev/styleguide` | Soát hệ màu, kiểu chữ, thành phần dùng chung |
| Bộ chuyển kịch bản | Góc phải dưới màn hình | Ép kết quả của endpoint nhận diện, và **Khôi phục dữ liệu mẫu** |

Dữ liệu giả lập được lưu trong `sessionStorage` của tab đang mở: tải lại trang (F5) thì giữ nguyên thay đổi, đóng tab là mất. Muốn về trạng thái gốc thì bấm **Khôi phục dữ liệu mẫu**. Cả hai công cụ này đều không có trong bản phát hành.

### Tạo lại file mẫu import sinh viên

Màn hình **Import sinh viên** cho tải về một file Excel mẫu. File đó được sinh sẵn bằng script Python rồi commit vào kho mã — frontend **không** đọc và **không** ghi file Excel, việc đó thuộc về backend.

```bash
pip install openpyxl
python tools/tao_file_mau_import.py
```

Kết quả ghi đè `frontend/public/templates/mau-import-sinh-vien.xlsx`. Chỉ cần chạy lại khi đổi danh sách cột.

---

## Trạng thái hiện tại

Đang chạy hoàn toàn trên lớp API giả lập (MSW) — chưa nối backend thật.

**21 / 21 màn hình xong** (cập nhật 25/09/2026) — cả 21 đã qua duyệt mắt.

"Xong" nghĩa là: build sạch, test xanh, ảnh chụp đủ trạng thái đã qua duyệt mắt của
người làm đồ án (CLAUDE.md mục 10).

| Khối | Màn hình | Tình trạng |
|---|---|---|
| Xác thực | S-01 Đăng nhập · S-02 Đổi mật khẩu | Xong |
| Quản trị | S-10 Tổng quan · S-11 Tài khoản · S-12 Lớp học phần · S-13 Import sinh viên · S-14 Phân công giảng viên · S-15 Hồ sơ khuôn mặt · S-16 Nhật ký thao tác | Xong |
| Giảng viên | S-20 Lớp phụ trách · S-21 Chi tiết lớp · S-22 Mở buổi · S-23 Phiên nhận diện · S-29 Đăng ký khuôn mặt | Xong |
| Giảng viên | S-25 Đóng & xác nhận buổi · S-30 Cấu hình camera & vạch ảo | Xong |
| Giảng viên | S-31 Thống kê & báo cáo *(tối giản: bảng thay biểu đồ)* · S-27 Timeline ra/vào *(tối giản: timeline chỉ xem, sửa sự kiện qua bảng; có công tắc bật/tắt giữa buổi — UC-21)* | Xong |
| Sinh viên | S-40 Trang chính · S-41 Lịch sử điểm danh · S-42 Chi tiết buổi | Xong |

Màn hình cấu hình camera (S-30) chưa có hình camera thật để vẽ vạch lên — cần endpoint
backend (TODO BE-S30a).

S-23 chạy được trọn vòng trên webcam giả và kịch bản ép kết quả, nhưng dựa trên bốn giả
định về model **chưa được PoC xác nhận** — xem mục "Giả định của S-23 chờ PoC xác nhận"
trong `TODO.md`.

Việc còn nợ được ghi trong [`TODO.md`](../TODO.md) ở thư mục gốc của kho mã.

---

## Lưu ý về dữ liệu

Kho mã này **không chứa** ảnh khuôn mặt, vector đặc trưng, hay danh sách sinh viên thật. Toàn bộ dữ liệu dùng để thử nghiệm đều là tên và mã số sinh viên hư cấu.
