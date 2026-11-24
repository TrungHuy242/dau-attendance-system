# Hệ thống điểm danh sự kiện bằng nhận diện khuôn mặt — DAU

Hệ thống quản lý sự kiện và điểm danh người tham gia bằng nhận diện khuôn mặt dành cho **Trường Đại học Kiến trúc Đà Nẵng (DAU)**. Ứng dụng thay thế điểm danh giấy và quét mã dễ điểm danh hộ bằng check-in trực tiếp trước camera (laptop hoặc điện thoại), kèm thử thách chống giả mạo và quy trình xác minh tại cửa cho các trường hợp ngoại lệ. Hệ thống hỗ trợ trọn vòng đời sự kiện: cấp tài khoản nhà trường, đăng ký tham gia (kể cả khách ngoài trường qua link / mã QR), phân nhóm ban tổ chức theo từng sự kiện, theo dõi khách mời, phát quà, chốt kết quả và xuất danh sách có nhật ký kiểm toán.

---

## Thử ngay

- **Bản chạy thử công khai:** https://daucheckin.zcloudviet.xyz

| Vai trò | Đăng nhập | Mật khẩu |
|---|---|---|
| Người quản lý sự kiện (Trưởng ban) | `quanly.nguyen@dau.edu.vn` | `123456` |
| Người tham gia (sinh viên) | `2100000001` (MSSV — sinh viên **chỉ** đăng nhập bằng MSSV) | `123456` |
| Quản trị viên | `admin@dau.edu.vn` | *Cung cấp riêng cho hội đồng* |

> Dữ liệu trên bản demo là **dữ liệu giả** (tên, MSSV, email và đơn vị hư cấu). Camera trình duyệt chỉ hoạt động trên HTTPS — đường dẫn trên đã có chứng chỉ HTTPS.

---

## Tính năng chính

Hệ thống có 3 vai trò **cộng dồn** (một cán bộ / giảng viên có thể vừa quản lý sự kiện này vừa tham gia sự kiện khác):

- **Quản trị viên (`ADMIN`):**
  - Cấp tài khoản nhà trường (tạo lẻ hoặc nhập CSV), khóa tài khoản, cấp lại mật khẩu tạm, cấp hoặc thu quyền Người quản lý sự kiện.
  - Xem toàn bộ sự kiện và đổi Trưởng ban khi cần; quản lý trạng thái hồ sơ khuôn mặt (chỉ xem trạng thái, vô hiệu hóa hoặc xóa có lý do — không thấy ảnh).
  - Tra cứu nhật ký thao tác toàn hệ thống (chỉ ghi thêm, không sửa, không xóa).
- **Người quản lý sự kiện (`ORGANIZER`):**
  - Tạo, sửa, công bố sự kiện (nội bộ trường hoặc công khai), bật cấu hình quà tặng và chia sẻ link / mã QR đăng ký.
  - Phân công **Ban tổ chức** theo từng sự kiện gồm Trưởng ban, Nhóm Quản lý sự kiện (vận hành camera, check-in thủ công, xác minh tại cửa — không thấy email) và Nhóm Mời khách (quản lý khách mời, phát quà, xuất danh sách liên hệ).
  - Mở phiên check-in trước camera, đối chiếu các ca chờ xác minh, check-in thủ công (bắt buộc nguyên nhân và lý do), chốt kết quả, sửa sau chốt có lịch sử và xuất CSV.
- **Người tham gia (`PARTICIPANT`):**
  - Tìm và đăng ký sự kiện (khách ngoài trường đăng ký qua link / mã QR, có ô tùy chọn đồng ý nhận thông tin).
  - Gửi hồ sơ khuôn mặt một lần (chụp trực tiếp có thử thách chống giả mạo hoặc tải ảnh lên chờ xác minh) và tự xóa dữ liệu bất kỳ lúc nào.
  - Check-in trước camera, theo dõi sự kiện sắp tới (thêm vào lịch `.ics`, hủy trước hạn) và xem lại lịch sử tham gia.

---

## Kiến trúc

```text
Trình duyệt (Laptop / Điện thoại — React + Ant Design)
       │  HTTPS (camera yêu cầu ngữ cảnh an toàn)
       ▼
Caddy (reverse proxy, tự cấp và gia hạn chứng chỉ HTTPS)
       │  HTTP nội bộ :8080
       ▼
┌──────────────────────────────────────────────────────────┐
│  Một container ứng dụng (FastAPI — Python 3.12)          │
│  ├── Giao diện React đã đóng gói (/*)                    │
│  ├── API REST (/api/*)                                   │
│  └── Mô hình AI chạy CPU (OpenCV YuNet + SFace,          │
│      MediaPipe Face Landmarker)                          │
└──────────────────────────────────────────────────────────┘
       │  SQLAlchemy 2 + psycopg 3
       ▼
PostgreSQL 16 (tài khoản, sự kiện, đăng ký, điểm danh, nhật ký)
```

**Vì sao đóng gói trong một container:** Frontend gọi `/api` theo đường dẫn tương đối trên cùng nguồn gốc với backend, còn refresh token nằm trong cookie `HttpOnly` đặt `SameSite=lax`. Nếu tách frontend và backend ra hai tên miền khác nhau, trình duyệt sẽ chặn gửi cookie làm mới phiên và làm gãy đăng nhập. Gộp chung trong một container giúp giữ cùng tên miền, tránh lỗi cookie chéo nguồn gốc và triển khai gọn nhẹ.

---

## Công nghệ

| Nhóm | Công nghệ & thư viện |
|---|---|
| **Frontend** | React 18, TypeScript (strict), Vite, Ant Design v5, React Router v6, TanStack Query v5, Zustand, React Hook Form, Zod, Axios, Recharts, Day.js, `vite-plugin-mkcert` |
| **Backend** | Python 3.12, FastAPI, Uvicorn, PostgreSQL 16, SQLAlchemy 2, Alembic, `psycopg` 3, Pydantic v2 (`pydantic-settings`), `argon2-cffi`, `PyJWT` |
| **AI nhận diện & chống giả mạo** | OpenCV (`opencv-contrib-python`: YuNet phát hiện khuôn mặt, SFace trích xuất đặc trưng 128 chiều), MediaPipe (`mediapipe`: Face Landmarker cho thử thách chớp mắt / quay đầu) |
| **Kiểm thử** | Pytest, HTTPX (backend); Vitest, MSW, Playwright (frontend) |
| **Triển khai** | Docker (build đa tầng Node 22 + Python 3.12 slim), Docker Compose, Caddy 2 |

---

## Chạy trên máy

Các lệnh dưới đây viết cho **Windows PowerShell**; điểm khác trên macOS / Linux được chú thích ngay bên dưới.

### Cách A — Docker (nhanh nhất)

Yêu cầu: Docker Desktop đang chạy. Thực hiện từ thư mục gốc kho mã:

```powershell
docker compose -f deploy/docker-compose.local.yml up --build
```

Khi khởi động xong (migration chạy tự động), mở trình duyệt tại `http://localhost:8080`.

Ở cửa sổ terminal thứ hai, nạp dữ liệu mẫu (tài khoản và sự kiện giả):

```powershell
docker compose -f deploy/docker-compose.local.yml exec app python -m app.commands.seed
```

Dừng và xóa sạch dữ liệu thử cục bộ khi không dùng nữa:

```powershell
docker compose -f deploy/docker-compose.local.yml down -v
```

*(Các lệnh Docker ở trên chạy giống nhau trên Windows PowerShell và macOS / Linux. Trình duyệt coi `localhost` là ngữ cảnh an toàn nên camera hoạt động được trên `http://localhost:8080`.)*

### Cách B — Chạy từng phần (để phát triển)

Yêu cầu: **Python 3.12**, **PostgreSQL** đang chạy trên máy và **Node.js LTS** (đã kiểm trên v22).

**1. Backend** (PowerShell, từ thư mục gốc kho mã):

```powershell
cd backend
python -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass   # chỉ cho cửa sổ này, xem ghi chú dưới
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"   # in ra chuỗi bí mật cho JWT_SECRET
```

*(Windows mặc định chặn chạy script PowerShell nên lệnh kích hoạt môi trường ảo sẽ báo "running scripts is disabled";
dòng `Set-ExecutionPolicy -Scope Process` chỉ mở cho cửa sổ đang dùng, đóng cửa sổ là hết, không đổi cài đặt máy.
macOS / Linux: bỏ dòng đó, thay dòng kích hoạt và dòng chép tệp bằng `source .venv/bin/activate` và `cp .env.example .env`.)*

Mở `backend/.env` và sửa hai chỗ:

- `JWT_SECRET`: dán chuỗi vừa in ra ở dòng cuối. Để nguyên chuỗi mẫu thì backend từ chối chạy.
- `DATABASE_URL` và `DATABASE_URL_TEST`: điền mật khẩu PostgreSQL của máy (hai database phải khác nhau).

Sau đó mở `psql` (hoặc pgAdmin) bằng tài khoản `postgres` để tạo hai database:

```sql
CREATE DATABASE dau_attendance;
CREATE DATABASE dau_attendance_test;
```

Tiếp tục chạy migration, tải 3 tệp mô hình AI (tự kiểm SHA-256), nạp dữ liệu mẫu và khởi động server:

```powershell
alembic upgrade head
python -m app.commands.tai_mo_hinh
python -m app.commands.seed
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Chi tiết cấu hình (tài khoản CSDL quyền hẹp, Swagger UI, danh sách API) xem [`backend/README.md`](backend/README.md).

**2. Frontend** (cửa sổ PowerShell thứ hai, từ thư mục gốc kho mã):

```powershell
cd frontend
Copy-Item .env.example .env.development
npm ci
npm run dev
```

*(macOS / Linux: thay `Copy-Item` bằng `cp .env.example .env.development`.)*

Mở trình duyệt tại `https://localhost:5173`. Chi tiết (chứng chỉ HTTPS `mkcert`, chạy thử từ điện thoại qua mạng LAN) xem [`frontend/README.md`](frontend/README.md).

---

## Kiểm thử

**Backend (`pytest`)** — chạy trên `DATABASE_URL_TEST` riêng, không đụng dữ liệu chạy:

```powershell
cd backend
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
pytest -v
```

*(macOS / Linux: dùng `source .venv/bin/activate` thay dòng kích hoạt PowerShell.)*

**Frontend — test logic (`vitest`):**

```powershell
cd frontend
npx vitest run
```

*(Lưu ý trên Windows PowerShell: vào đúng đường dẫn với ký tự ổ đĩa viết hoa, ví dụ `Set-Location "D:\...\frontend"`, để Vitest tìm đúng runner.)*

**Frontend — kiểm giao diện đầu-cuối (`e2e` với Playwright ở chế độ mock):**

Cài trình duyệt Chromium cho Playwright (chỉ cần một lần, trong `frontend/`):

```powershell
npx playwright install chromium
```

Chạy server giả lập ở cửa sổ 1 và chạy toàn bộ bộ e2e ở cửa sổ 2:

```powershell
# Cửa sổ 1
cd frontend
npm run dev:mock

# Cửa sổ 2
cd frontend
npm run e2e
```

*(Nếu muốn chạy server mock ở cổng khác, ví dụ `5174`, dùng Git Bash / macOS / Linux: `npm run dev:mock -- --port 5174 --strictPort` rồi `BASE=https://localhost:5174 npm run e2e`.)*

**Kết quả kiểm thử gần nhất:**

| Bộ kiểm thử | Kết quả | Ghi nhận |
|---|---|---|
| Backend (`pytest`) | **600 passed** | Chạy ngày 23/11/2026 (nhánh `trien-khai`) |
| Frontend logic (`npx vitest run`) | **668 passed / 41 tệp** | Chạy ngày 23/11/2026 |
| Frontend E2E (`npm run e2e`) | **14/14 bộ đạt** | Chạy ngày 23/11/2026 |

---

## Bảo mật & quyền riêng tư

- **Phiên đăng nhập an toàn:** Access token chỉ giữ trong bộ nhớ ứng dụng (Zustand), không lưu `localStorage`; refresh token nằm trong cookie `HttpOnly` (`SameSite=lax`); nhập sai mật khẩu liên tiếp 5 lần bị khóa đăng nhập tạm 15 phút (`BR-49`).
- **Không lưu ảnh khuôn mặt:** Frontend không lưu ảnh xuống đĩa hay `localStorage` (ảnh xem trước khi tự gửi chỉ giữ tạm bằng object URL trong bộ nhớ và thu hồi ngay; ảnh tải lên được vẽ lại qua canvas để xóa thông tin ẩn EXIF/GPS). Backend xử lý ảnh hoàn toàn trong bộ nhớ, chỉ lưu vector đặc trưng 128 chiều và không bao giờ trả ảnh hay vector qua API (`BR-27`, `BR-31`).
- **Đồng ý rõ ràng & quyền tự xóa:** Khi gửi khuôn mặt, người dùng phải tự tick ô đồng ý riêng (không tick sẵn, nêu mục đích, phạm vi truy cập và thời hạn lưu 12 tháng — `BR-23`) và có thể tự xóa hồ sơ khuôn mặt bất kỳ lúc nào (`BR-28`).
- **Không lộ dữ liệu nhạy cảm trên màn hình công khai:** Màn hình check-in quay về phía đám đông chỉ hiện **họ tên + đơn vị**, không hiện email, số điện thoại hay MSSV (`BR-16`, `BR-58`).
- **Xác minh ngoại lệ & chống xung đột lợi ích:** Ảnh tải lên, tài khoản khách và các ca nghi vấn trùng mặt luôn ở trạng thái *Chờ xác minh* để ban tổ chức đối chiếu tại sự kiện (`BR-36`); máy chủ chặn thành viên ban tổ chức tự check-in thủ công, tự xác nhận, tự sửa kết quả hoặc tự đánh dấu quà cho chính mình (`BR-18`, `BR-53`).
- **Phân quyền ở backend & nhật ký chỉ ghi thêm:** Mọi kiểm tra quyền thực thi ở backend (ẩn nút trên giao diện chỉ để gọn); bảng `audit_logs` có trigger PostgreSQL chặn sửa/xóa và hỗ trợ chạy ứng dụng bằng tài khoản CSDL quyền hẹp.

---

## Tài liệu

- [Đặc tả hệ thống sự kiện & điểm danh](docs/04_DacTa_SuKien_v0.1.md) (`docs/04_DacTa_SuKien_v0.1.md`)
- [Đặc tả đăng ký qua link / mã QR](docs/05_DangKyQuaLink.md) (`docs/05_DangKyQuaLink.md`)
- [Đặc tả tài khoản do nhà trường cấp](docs/06_TaiKhoanTruongCap.md) (`docs/06_TaiKhoanTruongCap.md`)
- [Đặc tả ban tổ chức, khách mời, quà tặng và email liên hệ](docs/08_DacTa_BanToChuc.md) (`docs/08_DacTa_BanToChuc.md`)
- [Quyết định thiết kế (ADR)](docs/QUYET_DINH_THIET_KE.md) (`docs/QUYET_DINH_THIET_KE.md`)
- [Giới hạn đã biết và rủi ro](docs/GIOI_HAN_DA_BIET.md) (`docs/GIOI_HAN_DA_BIET.md`)
- [Hướng dẫn triển khai lên VPS](deploy/HUONG_DAN_VPS.md) (`deploy/HUONG_DAN_VPS.md`)

---

## Tác giả

Đồ án tốt nghiệp — Khoa Công nghệ Thông tin, Trường Đại học Kiến trúc Đà Nẵng, 2026.

- **Sinh viên thực hiện:** `<Họ tên sinh viên — MSSV>`
- **Giảng viên hướng dẫn:** `<Giảng viên hướng dẫn>`
