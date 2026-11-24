# Hệ thống điểm danh sự kiện bằng nhận diện khuôn mặt — Frontend

> **Bản chạy thử công khai:** https://daucheckin.zcloudviet.xyz (tổng quan đồ án và hướng dẫn chạy bằng Docker xem [`README.md`](../README.md)).
> Khoa Công nghệ Thông tin — Trường Đại học Kiến trúc Đà Nẵng.

Đây là phần giao diện người dùng (frontend) của hệ thống. Backend (FastAPI + PostgreSQL) nằm ở thư mục [`backend/`](../backend/README.md) cùng kho mã.

---

## Mục tiêu

Điểm danh người tham gia sự kiện của trường bằng nhận diện khuôn mặt: người của trường dùng
tài khoản nhà trường cấp (khách ngoài trường đăng ký qua link), gửi khuôn mặt một lần, đăng ký sự kiện, rồi check-in trước camera (laptop hoặc điện
thoại). Người quản lý sự kiện xác nhận danh sách và xuất kết quả.

Hệ thống phục vụ 3 vai trò, **cộng dồn** — một tài khoản có thể vừa quản lý sự kiện vừa tham gia sự kiện khác:

| Vai trò | Làm được gì |
|---|---|
| **Quản trị viên** | Quản lý tài khoản và cấp quyền người quản lý, xem tất cả sự kiện và đổi người quản lý, quản lý trạng thái hồ sơ khuôn mặt, xem nhật ký thao tác |
| **Người quản lý sự kiện** | Tạo / sửa / công bố sự kiện, xem danh sách đăng ký, mở phiên check-in, check-in thủ công khi cần, xác nhận danh sách, thống kê và xuất danh sách |
| **Người tham gia** | Đăng ký sự kiện, gửi khuôn mặt, check-in, xem lịch sử tham gia |

### Nguyên tắc nghiệp vụ đã chốt

- Mỗi sự kiện một phiên check-in, chỉ mở trong khung 30 phút trước giờ bắt đầu tới giờ kết thúc.
- Màn hình check-in quay về phía đám đông: lượt thành công chỉ hiện **họ tên + đơn vị** — không email, số điện thoại, MSSV.
- Check-in thủ công bắt buộc chọn nguyên nhân và nhập lý do. Nhãn nguồn **Thủ công** hiển thị khác hẳn **Khuôn mặt**. Người quản lý không tự check-in thủ công hay tự sửa kết quả của chính mình.
- Màn hình hồ sơ khuôn mặt **chỉ hiện trạng thái**: không có ảnh, không có vector đặc trưng, không có nút tải ảnh lên.
- Frontend không lưu ảnh khuôn mặt xuống đĩa hay `localStorage`.

Đặc tả đầy đủ: [`docs/04_DacTa_SuKien_v0.1.md`](../docs/04_DacTa_SuKien_v0.1.md).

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

Yêu cầu **Node.js LTS** (đã kiểm trên v22) và **backend đang chạy** ở `http://localhost:8000`
(cách chạy: [`backend/README.md`](../backend/README.md) mục 1–5 và mục 8 để nạp dữ liệu mẫu; hoặc chạy nhanh cả hệ thống bằng Docker theo [`README.md`](../README.md)).

```powershell
cd frontend
Copy-Item .env.example .env.development   # lần đầu (macOS / Linux: cp .env.example .env.development)
npm ci
npm run dev
```

Mở `https://localhost:5173`. Vite chuyển mọi request `/api` sang backend (xem `vite.config.ts`),
nên frontend luôn làm việc với **dữ liệu thật trong PostgreSQL** — không còn dữ liệu giả.
Backend chưa chạy thì trang đăng nhập báo lỗi kết nối.

Lần chạy đầu, `vite-plugin-mkcert` sẽ sinh chứng chỉ tự ký để bật HTTPS; Windows có thể hỏi quyền cài chứng chỉ gốc. Nếu từ chối, ứng dụng vẫn chạy được trên `localhost` qua HTTP — trình duyệt coi `localhost` là ngữ cảnh an toàn nên camera vẫn hoạt động. HTTPS chỉ thực sự cần khi mở từ máy hoặc điện thoại khác qua mạng LAN.

### Các lệnh khác

```powershell
npm run build     # kiểm kiểu dữ liệu rồi đóng gói bản phát hành
npm run preview   # xem thử bản đã đóng gói
npm run lint      # soát mã nguồn
npx vitest run    # test logic (Vitest; trên PowerShell dùng đường dẫn có ổ đĩa viết hoa)
npm run dev:mock  # chạy với lớp API giả lập (MSW) — CHỈ dùng cho bộ e2e
npm run e2e       # kiểm giao diện bằng Playwright (e2e/) — cần npm run dev:mock đang chạy
```

Trước lần chạy `npm run e2e` đầu tiên, tải trình duyệt cho Playwright (thư viện đã có trong `devDependencies`, cài cùng `npm ci`):

```powershell
npx playwright install chromium
```

### Đăng nhập khi phát triển

Trang `/login` gọi `POST /api/auth/login` của backend. Tài khoản mẫu do lệnh seed của backend tạo
(`python -m app.commands.seed`), mật khẩu chung `123456`. Danh sách tài khoản thử nghiệm in sẵn ngay
dưới biểu mẫu — **chỉ hiện ở chế độ phát triển**, không có trong bản phát hành.

### Vì sao còn lớp giả lập (MSW)

Bộ e2e cần ép đủ các kết quả nhận diện (chấp nhận, đã check-in, chưa đăng ký, chờ xác minh…) để chụp
từng trạng thái màn check-in. Webcam giả của Playwright không có mặt người, nên trên backend thật chỉ
ra được "không thấy mặt". Vì vậy `src/mocks/` vẫn giữ, nhưng **chỉ bật khi chạy `npm run dev:mock`**
(hoặc ép bằng `VITE_USE_MOCK=true`). `npm run dev` và bản phát hành không bao giờ dùng nó.

### Công cụ khi phát triển

| Công cụ | Ở đâu | Làm gì |
|---|---|---|
| Trang kiểu mẫu | `/dev/styleguide` | Soát hệ màu, kiểu chữ, thành phần dùng chung |
| Bộ chuyển kịch bản | Góc trái dưới — **chỉ ở `npm run dev:mock`** | Ép kết quả của endpoint nhận diện, và **Khôi phục dữ liệu mẫu** |

Ở chế độ giả lập, dữ liệu lưu trong `sessionStorage` của tab đang mở: đóng tab là mất. Cả hai công cụ đều không có trong bản phát hành.

---

## Trạng thái hiện tại

Đã nối backend thật (23/10/2026): mọi màn hình gọi API của `backend/`; nhận diện khuôn mặt và
chống giả mạo chạy bằng model thật (YuNet + SFace, MediaPipe) — đã thử bằng webcam thật.

Đủ mọi màn hình trong đặc tả (`docs/04_DacTa_SuKien_v0.1.md` mục 2). Bản này gắn tag git
`frontend-su-kien-v1.1` (thêm hai cách gửi khuôn mặt và xác minh giấy tờ tại sự kiện, sửa 08/10/2026).

| Khối | Màn hình |
|---|---|
| Công khai | Danh sách sự kiện (lọc sắp diễn ra / trong nhà / ngoài trời, nhãn "Nội bộ trường"), chi tiết + đăng ký / hủy đăng ký, biểu mẫu đăng ký qua link `/dk/:eventId` |
| Chung | Đăng nhập (quay lại đúng trang sau khi đăng nhập), đổi mật khẩu, trang lỗi 403 / 404 |
| Quản trị viên | Tổng quan, tài khoản (tạo hộ, khóa, cấp lại mật khẩu, cấp / thu quyền người quản lý), tất cả sự kiện (đổi người quản lý), hồ sơ khuôn mặt + danh sách "Chờ xác minh" (chỉ xem, vô hiệu hóa có lý do; không ảnh), nhật ký |
| Người quản lý | Sự kiện tôi quản lý, tạo / sửa sự kiện, chi tiết sự kiện (thấy trước ai "Chờ xác minh"), check-in (máy tính và điện thoại, khung "Chờ xác minh" đối chiếu giấy tờ), kết quả và xác nhận, thống kê và xuất danh sách |
| Người tham gia | Trang chính (sự kiện sắp tới đã đăng ký, trạng thái hồ sơ), hồ sơ khuôn mặt của tôi (đồng ý; chụp trực tiếp có thử thách hoặc tải ảnh lên đã xóa thông tin ẩn; xem lại, gửi, tự xóa), lịch sử tham gia (bấm dòng xem chi tiết) |

Việc còn nợ được ghi trong [`TODO.md`](../TODO.md) ở thư mục gốc của kho mã.

---

## Lưu ý về dữ liệu

Kho mã này **không chứa** ảnh khuôn mặt, vector đặc trưng, hay danh sách người dùng thật. Toàn bộ dữ liệu thử nghiệm là tên, MSSV, email và đơn vị hư cấu; khách ngoài trường dùng tên miền không có thật.
