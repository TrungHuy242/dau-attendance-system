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

| Phần | Tình trạng |
|---|---|
| Khung ứng dụng, phân quyền, hệ thiết kế | Xong |
| Xác thực: đăng nhập, đổi mật khẩu, làm mới phiên | Xong |
| Quản trị: tài khoản, lớp học phần, phân công giảng viên, hồ sơ khuôn mặt, import sinh viên | Xong |
| Quản trị: nhật ký thao tác, tổng quan | Chưa làm |
| Giảng viên: danh sách lớp phụ trách | Xong |
| Giảng viên: buổi điểm danh, nhận diện, ra/vào, báo cáo | Chưa làm |
| Sinh viên | Chưa làm |

Việc còn nợ được ghi trong [`TODO.md`](../TODO.md) ở thư mục gốc của kho mã.

---

## Lưu ý về dữ liệu

Kho mã này **không chứa** ảnh khuôn mặt, vector đặc trưng, hay danh sách sinh viên thật. Toàn bộ dữ liệu dùng để thử nghiệm đều là tên và mã số sinh viên hư cấu.
