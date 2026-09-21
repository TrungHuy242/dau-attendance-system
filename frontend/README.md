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

Trang `/login` hiện đang là **đăng nhập giả lập** — ba nút chọn vai trò, chưa gọi máy chủ. Phần này sẽ được thay bằng biểu mẫu đăng nhập thật khi nối API giả lập (MSW).

Ở chế độ phát triển còn có trang `/dev/styleguide` để soát nhanh hệ màu, kiểu chữ và các thành phần giao diện dùng chung. Trang này không được đăng ký ở bản phát hành.

---

## Trạng thái hiện tại

Đã xong khung ứng dụng: định tuyến, phân quyền theo vai trò, ba bố cục giao diện, hệ thiết kế và các thành phần dùng chung. Các màn hình nghiệp vụ còn ở dạng khung rỗng, sẽ làm lần lượt ở những bước sau.

Việc còn nợ được ghi trong [`TODO.md`](TODO.md).

---

## Lưu ý về dữ liệu

Kho mã này **không chứa** ảnh khuôn mặt, vector đặc trưng, hay danh sách sinh viên thật. Toàn bộ dữ liệu dùng để thử nghiệm đều là tên và mã số sinh viên hư cấu.
