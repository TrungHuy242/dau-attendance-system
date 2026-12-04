# Backend — Hệ thống điểm danh sự kiện bằng nhận diện khuôn mặt (DAU)

Backend xây dựng bằng FastAPI và PostgreSQL (SQLAlchemy 2 + Alembic, driver psycopg 3), phục vụ
frontend ở `../frontend`. Hợp đồng API (tên trường, mã lỗi, mã HTTP) phải khớp frontend:
`frontend/src/shared/schemas` và `frontend/src/mocks/handlers`.

> Muốn chạy nhanh toàn hệ thống bằng Docker mà không cần cài Python và PostgreSQL trên máy, xem mục **Chạy trên máy — Cách A (Docker)** ở [`README.md`](../README.md).

## 1. Cài đặt môi trường

Cần Python 3.12 và PostgreSQL đang chạy trên máy.

```powershell
cd backend
python -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass   # chỉ cho cửa sổ này
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

*(Windows mặc định chặn chạy script PowerShell, lệnh kích hoạt sẽ báo "running scripts is disabled"; dòng
`Set-ExecutionPolicy -Scope Process` chỉ mở cho cửa sổ đang dùng, không đổi cài đặt máy — mỗi cửa sổ mới cần chạy lại.
macOS / Linux: bỏ dòng đó, kích hoạt môi trường ảo bằng `source .venv/bin/activate`.)*

## 2. Tạo hai database

Một database để chạy, một database **riêng** cho test — test không bao giờ đụng dữ liệu chạy.
Mở `psql` (hoặc pgAdmin) bằng tài khoản `postgres` rồi tạo:

```sql
CREATE DATABASE dau_attendance;
CREATE DATABASE dau_attendance_test;
```

## 3. Cấu hình `.env`

```powershell
Copy-Item .env.example .env
```

Mở `.env`, điền mật khẩu thật vào `DATABASE_URL` và `DATABASE_URL_TEST`. Hai chuỗi kết nối là
**bắt buộc** (mã không có giá trị mặc định) và phải trỏ tới hai database khác nhau.

Thay luôn `JWT_SECRET` bằng một chuỗi ngẫu nhiên — để nguyên chuỗi mẫu của `.env.example` thì backend từ chối khởi động
(cả `alembic` và `seed`). Sinh chuỗi bằng:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
Không bao giờ commit `.env`.

Cài mới thì `DATABASE_URL` dùng tài khoản `postgres` là chạy được. Muốn nhật ký thao tác "chỉ ghi thêm"
được chính CSDL bảo đảm (khuyến nghị khi chạy thật) thì làm thêm mục 4.1.

## 4. Chạy migration

```powershell
# Database chạy
alembic upgrade head
# Database test (khi chạy pytest, migration cho database test cũng tự chạy)
alembic -x target=test upgrade head
# Xem phiên bản hiện tại
alembic current
# Tạo migration mới khi có thay đổi model
alembic revision --autogenerate -m "ten_migration"
```

Khi thêm model mới, import module model đó vào `app/models/__init__.py` để Alembic nhìn thấy bảng.

### 4.1. Tài khoản CSDL cho ứng dụng (B6 — nhật ký chỉ ghi thêm ở mức CSDL)

Trigger đã chặn sửa / xóa `audit_logs` và chặn sửa `attendance_changes`, nhưng tài khoản `postgres` (chủ
bảng) vẫn tắt được trigger hoặc `TRUNCATE` bảng. Vì vậy ứng dụng nên chạy bằng tài khoản riêng, quyền hẹp:

| Bảng | Quyền của tài khoản ứng dụng |
|---|---|
| `audit_logs`, `attendance_changes` | chỉ `SELECT`, `INSERT` (sửa, xóa, `TRUNCATE` bị CSDL từ chối) |
| Các bảng khác | `SELECT`, `INSERT`, `UPDATE`, `DELETE` — không `TRUNCATE` |
| `alembic_version` | chỉ đọc |
| Cấu trúc bảng | không tạo / sửa / xóa bảng, không tắt trigger |

Nhóm quyền `dau_app_quyen` do migration `e5b9c3d7a128` tạo (bảng thêm sau này tự nhận quyền thường).
Xóa phiên check-in vẫn kéo theo xóa lịch sử sửa của phiên đó (`ON DELETE CASCADE` chạy bằng quyền chủ
bảng), nên lệnh seed vẫn chạy được bằng tài khoản ứng dụng.

**Chuyển máy đang chạy sang tài khoản ứng dụng — 3 bước:**

1. Trong `.env`, thêm (giữ `DATABASE_URL` cũ nguyên ở bước này):
   ```dotenv
   MIGRATION_DATABASE_URL=postgresql+psycopg://postgres:MAT_KHAU_POSTGRES@localhost:5432/dau_attendance
   DB_APP_USER=dau_app
   DB_APP_PASSWORD=mot-mat-khau-dai-ngau-nhien
   ```
2. Tạo nhóm quyền và tài khoản:
   ```powershell
   alembic upgrade head
   python -m app.commands.tao_tai_khoan_csdl
   ```
   Lệnh không in mật khẩu; chạy lại thì chỉ đặt lại mật khẩu và quyền.
3. Đổi `DATABASE_URL` sang tài khoản mới rồi khởi động lại backend:
   ```dotenv
   DATABASE_URL=postgresql+psycopg://dau_app:mot-mat-khau-dai-ngau-nhien@localhost:5432/dau_attendance
   ```

Sau khi chuyển, `alembic upgrade head` tự dùng `MIGRATION_DATABASE_URL` (tài khoản ứng dụng không tạo bảng
được). `DATABASE_URL_TEST` giữ tài khoản `postgres`: bộ test cần `TRUNCATE` để dọn dữ liệu giữa các test;
riêng `tests/test_quyen_csdl.py` tự tạo một tài khoản tạm cùng nhóm quyền để kiểm các quyền trên.

### 4.2. Tải mô hình AI nhận diện khuôn mặt

Trước lần chạy đầu (để chức năng gửi khuôn mặt và check-in hoạt động), tải 3 tệp mô hình AI (YuNet, SFace, MediaPipe Face Landmarker) về `backend/ai_models/` — lệnh tự kiểm toàn vẹn SHA-256:

```powershell
python -m app.commands.tai_mo_hinh
```

## 5. Chạy server khi phát triển

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Tài liệu API (Swagger UI): http://127.0.0.1:8000/api/docs
- Kiểm tra sức khỏe: http://127.0.0.1:8000/api/health

## 6. Chạy test

Luôn kích hoạt `.venv` trước khi chạy — chạy bằng Python cài toàn máy sẽ che mất việc
`requirements.txt` thiếu gói.

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
pytest -v
```

Test dùng `DATABASE_URL_TEST`, tự chạy migration lên bản mới nhất trước khi bắt đầu, và dừng ngay
nếu `DATABASE_URL_TEST` trùng `DATABASE_URL`.

## 7. Quy ước

- **Lỗi:** mọi lỗi trả JSON `{ code, message, details }`. `code` chỉ là một trong 9 mã của
  `app/core/errors.py` (`ErrorCode`), `message` và `details` bằng tiếng Việt. Ném lỗi bằng các lớp
  có sẵn (`ValidationException`, `NotFoundException`, `BusinessRuleException`...) — mã HTTP tự suy ra.
- **Dữ liệu:** mọi schema kế thừa `ApiSchema` (`app/schemas/base.py`): JSON `camelCase`,
  trong Python `snake_case`.
- **Thời gian:** lưu theo UTC, dùng `utcnow()` (`app/core/time.py`) và kiểu `UtcDateTime`; trả ra
  ISO 8601 có múi giờ (`+00:00`).
- **Phân lớp:** route (`app/api`) chỉ nhận yêu cầu và gọi service; quy tắc nghiệp vụ nằm ở `app/services`.

## 8. Dữ liệu mẫu (Seed Data)

Tạo các tài khoản và sự kiện mẫu ban đầu (quản trị viên, trưởng ban, 2 thành viên ban tổ chức, sinh viên, khách ngoài trường, tài khoản bị khóa, mật khẩu tạm):
```powershell
python -m app.commands.seed
```

Lệnh từ chối chạy khi `ENVIRONMENT=production`; chạy lại nhiều lần không tạo trùng. Mật khẩu mẫu
`123456` (chỉ dùng khi phát triển trên máy cá nhân; riêng sinh viên `2251220001` dùng mật khẩu ban đầu là MSSV và bắt buộc đổi lần đầu). Tài khoản: `admin@dau.edu.vn` (quản trị viên),
`quanly.nguyen@dau.edu.vn` (trưởng ban + người tham gia), `quanly.vanhanh@dau.edu.vn` (Nhóm Check-in),
`quanly.moikhach@dau.edu.vn` (nhóm Mời khách), sinh viên đăng nhập bằng MSSV `2100000001` (email `sv.2100000001@dau.edu.vn`),
`khach01@truong-ngoai.test` (khách ngoài trường), `2100000099` (bị khóa),
`2100000088` (bắt buộc đổi mật khẩu), `2251220001` (đúng dạng trường cấp).

## 9. Xác thực (chức năng 2)

| Endpoint | Ghi chú |
|---|---|
| `POST /api/auth/login` | `{ identifier, password }` → `{ accessToken, user }` + cookie `refresh_token` (HttpOnly, Path=/api/auth). `identifier`: sinh viên CHỈ dùng MSSV, tài khoản không có MSSV dùng email (BR-47); sai gì cũng cùng một câu báo. Sai liên tiếp 5 lần thì khóa đăng nhập 15 phút (BR-49, `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES`); đếm trong bộ nhớ tiến trình, khởi động lại là mất, chạy nhiều worker thì mỗi worker đếm riêng |
| `POST /api/auth/refresh` | Đọc cookie, cấp token + cookie mới; cookie hỏng → 401 và xóa cookie |
| `POST /api/auth/logout` | 204, xóa cookie |
| `GET /api/auth/me` | Người dùng đang đăng nhập |
| `POST /api/auth/change-password` | 204, tăng phiên bản token (mọi phiên cũ chết), xóa cookie |

Quy tắc nằm ở `app/services/auth_service.py`; dependency `get_current_user` / `require_roles` ở `app/api/deps.py`.

## 10. Tài khoản do nhà trường cấp (Chức năng 3 — docs/06, BR-44..BR-47)

Không còn tự tạo tài khoản và mã xác nhận email (đã bỏ `POST /api/auth/register`, `/verify-email*`;
migration `d4a8f2c6e917` xóa bảng `email_verification_codes`). Tài khoản người của trường do Admin cấp:

| Endpoint | Ghi chú |
|---|---|
| `POST /api/users` | Admin tạo lẻ: `{ fullName, email, organization, roles, reason, studentCode? }` → 201, kèm `temporaryPassword` |
| `POST /api/users/import` | Admin nhập danh sách (file CSV đọc ở FE): `{ rows[], reason }` → `{ created, skipped[] }`; email đã có tài khoản thì bỏ qua dòng đó |
| `POST /api/auth/change-password` | Đổi mật khẩu; tài khoản mới cấp bị bắt đổi ở lần đăng nhập đầu (`mustChangePassword`) |
| `POST /api/auth/set-password` | Tài khoản khách tạo qua link / QR đặt mật khẩu lần đầu (BR-40) |

- Sinh viên: MSSV 10 chữ số là tên đăng nhập và mật khẩu ban đầu; MSSV không đoán từ email.
- Cán bộ, giảng viên, khách: đăng nhập bằng email; email luôn bắt buộc khi cấp nhưng với sinh viên chỉ là liên hệ.
- Mẫu CSV (dữ liệu giả): `docs/du-lieu-test/tai-khoan/`.

## 11. Quản trị tài khoản & Nhật ký thao tác (Chức năng 4)

Tất cả các endpoint dưới đây đều yêu cầu vai trò **ADMIN** (tiền tố `/api`):

| Endpoint | Ghi chú |
|---|---|
| `GET /api/users` | Danh sách tài khoản có phân trang: lọc `role`, `mustChangePassword`, tìm kiếm `search`, sắp xếp `sort` |
| `POST /api/users` | Quản trị viên tạo tài khoản hộ (BR-35: chỉ `{PARTICIPANT}` hoặc `{ADMIN}`) $\rightarrow$ trả 201 kèm `temporaryPassword` (12 ký tự) |
| `GET /api/users/{id}` | Xem chi tiết thông tin tài khoản |
| `PATCH /api/users/{id}` | Sửa thông tin tài khoản (chặn tự đổi vai trò của chính mình $\rightarrow$ 422) |
| `POST /api/users/{id}/lock` | Khóa / mở khóa tài khoản (chặn tự khóa chính mình $\rightarrow$ 422; khóa thì phiên cũ chết ngay) |
| `POST /api/users/{id}/reset-password` | Cấp lại mật khẩu tạm $\rightarrow$ trả `temporaryPassword` (phiên cũ chết ngay, chặn tự cấp cho mình $\rightarrow$ 422) |
| `POST /api/users/{id}/organizer` | Cấp / thu quyền Người quản lý sự kiện `{PARTICIPANT, ORGANIZER}` (ADMIN không kiêm vai trò khác $\rightarrow$ 422) |
| `GET /api/audit-logs` | Xem nhật ký thao tác: lọc `actorRole`, `action`, `targetType`, `from`, `to` (ISO 8601), tìm kiếm |

- **Phân trang & Sắp xếp an toàn:** Sử dụng `LIMIT`/`OFFSET` trên database, kiểm tra danh sách cột cho phép (whitelist), chặn SQL injection.
- **Bảng `audit_logs` Append-Only:** Có trigger PostgreSQL chặn hoàn toàn mọi lệnh `UPDATE` và `DELETE`. Trigger không chặn được chủ bảng (`TRUNCATE`, tắt trigger), nên khi chạy thật ứng dụng dùng tài khoản quyền hẹp — mục 4.1. Dọn dẹp dữ liệu test bắt buộc dùng `TRUNCATE TABLE audit_logs CASCADE`, chạy bằng tài khoản chủ bảng.
- **Giao dịch nguyên tử (Atomic transaction):** Thay đổi dữ liệu và ghi nhật ký thực hiện trong cùng một session/transaction duy nhất. Không bao giờ ghi mật khẩu hoặc mật khẩu tạm vào nhật ký.

## 12. Số liệu tổng quan (MH-10)

`GET /api/admin/overview` (chỉ ADMIN) trả đúng các trường của `adminOverviewSchema` ở frontend:
- `participantCount`: đếm số tài khoản có vai trò `PARTICIPANT` (tính năng từ Chức năng 4).
- `eventCount`: đếm số lượng sự kiện đã công bố (`published_at IS NOT NULL`, hoàn thiện ở Chức năng 5).
- `upcomingEventCount`: đếm số sự kiện sắp diễn ra (`published_at IS NOT NULL` và `starts_at > now()`, hoàn thiện ở Chức năng 5).
- Các số liệu về phiên check-in, hồ sơ khuôn mặt và tỷ lệ điểm danh thủ công tiếp tục trả `0`, sẽ cập nhật ở Chức năng 6 và 7.

## 13. Quản lý sự kiện (Chức năng 5)

Thay thế toàn bộ API sự kiện giả lập bằng backend thật với cơ sở dữ liệu PostgreSQL.

### 13.1. Thiết kế dữ liệu & Trạng thái sự kiện
- **Bảng `events`:** Migration mới `fffd53350328_create_events_table.py` nối tiếp `7a2e4c6b8d10`.
- **Mã sự kiện (`code`):** Tự động sinh bởi máy chủ theo định dạng `SK-<năm>-<3 chữ số>` (ví dụ: `SK-2026-001`), tự động tăng dần theo từng năm.
- **Tính toán trạng thái động:** Database **không lưu cột `status`**. Trạng thái được tính toán tại thời điểm đọc thông qua hàm dùng chung duy nhất `get_event_status(event, now)`:
  - `published_at is None` $\rightarrow$ `DRAFT` (Bản nháp)
  - `now < starts_at` $\rightarrow$ `PUBLISHED` (Sắp diễn ra)
  - `now < ends_at` $\rightarrow$ `ONGOING` (Đang diễn ra)
  - Còn lại $\rightarrow$ `ENDED` (Đã kết thúc)
- **Chuẩn hóa dữ liệu trả về (`EventResponse`):** Bộ 18 trường chuẩn camelCase, thời gian chuẩn `UtcDateTime` (`+00:00`), `organizerName` lấy trực tiếp từ `users.full_name`, `registeredCount` qua hàm tách biệt `dem_dang_ky` (sẵn sàng cho Chức năng 6), `checkinSession` giữ `null` (chờ Chức năng 7).

### 13.2. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `GET /api/public/events` | Khách (Không cần đăng nhập) | Danh sách mảng sự kiện công khai đã công bố (không lộ bản nháp). Hỗ trợ query `upcoming=true` (chỉ sự kiện `PUBLISHED`) và `venueType=INDOOR\|OUTDOOR`. Thứ tự: sự kiện chưa kết thúc lên trước (bắt đầu sớm nhất lên đầu), sự kiện `ENDED` xuống cuối (mới nhất lên trước). |
| `GET /api/public/events/{id}` | Khách (Không cần đăng nhập) | Chi tiết sự kiện công khai. Nếu không tồn tại hoặc là bản nháp $\rightarrow$ 404 "Không tìm thấy sự kiện." |
| `GET /api/organizer/events` | ORGANIZER | Mảng danh sách sự kiện do chính người dùng đó quản lý (kể cả bản nháp), sắp theo `startsAt` giảm dần. |
| `GET /api/admin/events` | ADMIN | Danh sách phân trang an toàn (`items`, `total`, `page`, `pageSize`). Tìm kiếm `search` hỗ trợ escape ký tự đặc biệt theo mã sự kiện, tên, tên người quản lý, địa điểm. Sắp xếp an toàn theo `startsAt` hoặc `name`. |
| `POST /api/events` | ORGANIZER (Admin $\rightarrow$ 403) | Tạo sự kiện ở dạng bản nháp (`published_at = null`). Máy chủ tự sinh `code`. Ghi nhật ký `EVENT_CREATE`. |
| `GET /api/events/{id}` | ORGANIZER / ADMIN | Xem chi tiết sự kiện theo phạm vi phân quyền (`lay_su_kien_trong_pham_vi`): Admin xem tất cả; Người quản lý chỉ xem sự kiện của mình (xem bản nháp của người khác trả 404, xem sự kiện đã công bố của người khác trả 403). |
| `PATCH /api/events/{id}` | ORGANIZER chủ sự kiện (Admin $\rightarrow$ 403) | Cập nhật thông tin sự kiện. Chặn khi đã `ENDED` $\rightarrow$ 409; Chặn hạ `capacity` thấp hơn số người đã đăng ký $\rightarrow$ 409. Đổi giờ/địa điểm sau khi công bố bắt buộc lý do $\ge 5$ ký tự $\rightarrow$ 400 nếu thiếu. Ghi nhật ký `EVENT_UPDATE`. |
| `POST /api/events/{id}/publish` | ORGANIZER chủ sự kiện | Công bố sự kiện. Đã công bố rồi $\rightarrow$ 409; Giờ bắt đầu đã qua $\rightarrow$ 422. Ghi nhật ký `EVENT_PUBLISH`. |
| `PUT /api/events/{id}/organizer` | ADMIN | Đổi người quản lý sự kiện. Bắt buộc lý do $\ge 5$ ký tự $\rightarrow$ 400; Sự kiện `ENDED` $\rightarrow$ 409; Người mới không hợp lệ/bị khóa $\rightarrow$ 400. Ghi nhật ký `EVENT_ORGANIZER_CHANGE`. |

### 13.3. Ràng buộc liên module
- **Thu quyền Người quản lý (`POST /api/users/{id}/organizer`):** Kiểm tra nếu người đó đang phụ trách ít nhất một sự kiện chưa kết thúc (`ends_at > utcnow()`) $\rightarrow$ từ chối thu quyền với lỗi 422: *"Người này đang quản lý sự kiện chưa kết thúc. Đổi người quản lý trước khi thu quyền."*
- **Nhật ký thao tác (`audit_logs`):** Ghi nhận đầy đủ 4 hành động mới (`EVENT_CREATE`, `EVENT_UPDATE`, `EVENT_PUBLISH`, `EVENT_ORGANIZER_CHANGE`) với đối tượng `Event` và nhãn hiển thị `<code> · <name>`.


**Sinh mã sự kiện:** `SK-<năm>-<số>` lấy số lớn nhất bằng phép ép kiểu số trong SQL (không so chuỗi,
vì `"999"` đứng sau `"1000"`). Các lần tạo đồng thời xếp hàng qua khóa advisory
`pg_advisory_xact_lock` theo transaction, nên không trùng mã.

## 14. Đăng ký sự kiện (Chức năng 6)

Quản lý đăng ký tham gia sự kiện của người dùng và danh sách người tham gia của Người quản lý / Admin.

### 14.1. Thiết kế dữ liệu
- **Bảng `registrations`:** Migration mới `e493260793d5_create_registrations_table.py` nối tiếp `fffd53350328`.
- Khóa chính `id` UUID, khóa ngoại `event_id` (`ondelete="CASCADE"`), `participant_id`, mốc `registered_at` có múi giờ.
- Ràng buộc duy nhất `uq_registrations_event_participant (event_id, participant_id)`: mỗi người chỉ đăng ký mỗi sự kiện tối đa một lần.
- Đếm thật `registeredCount` từ bảng `registrations`. Ở các danh sách (công khai, người quản lý, admin), số đăng ký được tính gộp bằng một câu `GROUP BY event_id` để tránh hoàn toàn truy vấn N+1.

### 14.2. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `POST /api/events/{id}/registrations` | PARTICIPANT | Đăng ký sự kiện. Danh tính lấy từ token, body rỗng (nếu gửi `participantId` sẽ bị bỏ qua). Khóa dòng sự kiện (`FOR UPDATE`). Kiểm tra theo thứ tự: bản nháp $\rightarrow$ 404, trạng thái không phải `PUBLISHED`/`ONGOING` $\rightarrow$ 422, quá hạn đăng ký $\rightarrow$ 422, sự kiện nội bộ không đúng domain/chưa xác nhận email $\rightarrow$ 422, đã đăng ký $\rightarrow$ 409, hết chỗ $\rightarrow$ 409. Trả 201 `MyRegistration` (`registrationId`, `registeredAt`, `event` đủ 18 trường). |
| `DELETE /api/events/{id}/registrations/me` | PARTICIPANT | Hủy đăng ký trước hạn (BR-34). Sự kiện không tồn tại hoặc chưa đăng ký $\rightarrow$ 404; Quá hạn đăng ký $\rightarrow$ 422. Trả 204 body rỗng, chỗ trống được trả lại ngay. |
| `GET /api/me/registrations` | PARTICIPANT | Danh sách các sự kiện mà người dùng hiện tại đã đăng ký (`MyRegistration[]`), sắp xếp theo thời gian bắt đầu `event.startsAt` tăng dần. |
| `GET /api/events/{id}/registrations` | ORGANIZER / ADMIN | Danh sách người tham gia đã đăng ký sự kiện (`RegistrationRow[]`), dùng lại `lay_su_kien_trong_pham_vi`: Admin xem tất cả; Organizer chỉ xem sự kiện của mình. Trả về thông tin họ tên, email, đơn vị, mã sinh viên (có thể `null`), thời điểm đăng ký, trạng thái hồ sơ khuôn mặt `faceProfileStatus` (cố định `NOT_ENROLLED` theo BR-27). Sắp xếp theo `registeredAt` tăng dần. |

### 14.3. Ràng buộc & Tối ưu hóa
- **Chặn tranh chấp đồng thời (Concurrency):**
  - Khóa dòng sự kiện bằng `SELECT ... FOR UPDATE` trước khi đếm chỗ trống, đảm bảo 2 người tranh chỗ cuối không vượt quá `capacity`.
  - Bắt lỗi `IntegrityError` từ ràng buộc duy nhất `(event_id, participant_id)` để trả về lỗi 409 khi người dùng bấm gửi nhiều yêu cầu cùng lúc, tuyệt đối không để văng lỗi 500.
- **Ràng buộc hạ số chỗ (BR-33):** Khi Organizer sửa sự kiện (`PATCH /api/events/{id}`), nếu `capacity` mới nhỏ hơn số người đã đăng ký thực tế trong bảng `registrations` sẽ bị từ chối với lỗi 409.

## 15. Phiên check-in, điểm danh thủ công, xác nhận (Chức năng 7)

Quản lý toàn bộ vòng đời phiên điểm danh của sự kiện: Mở phiên -> Điểm danh thủ công -> Đóng phiên -> Xác nhận kết quả.

### 15.1. Thiết kế dữ liệu
- **Bảng `checkin_sessions`:**
  - Khóa chính `id` UUID, `event_id` (FK `events.id`, UNIQUE: mỗi sự kiện chỉ có duy nhất một phiên điểm danh theo BR-10).
  - Trạng thái `status`: `OPEN` | `CLOSED` | `CONFIRMED`.
  - `opened_by_id` (FK `users.id`), `opened_by_name` (chụp lại họ tên người quản lý tại thời điểm mở phiên theo BR-09, đảm bảo đổi người quản lý về sau không làm sai lệch lịch sử).
  - Các mốc thời gian có múi giờ: `opened_at`, `closed_at`, `confirmed_at`.
- **Bảng `attendance_records`:**
  - Khóa chính `id` UUID, `session_id` (FK `checkin_sessions.id`, `ondelete="CASCADE"`), `participant_id` (FK `users.id`).
  - Ràng buộc duy nhất `uq_attendance_session_participant (session_id, participant_id)`: mỗi người tối đa một bản ghi mỗi sự kiện (BR-14).
  - Trạng thái `status`: `PRESENT` | `ABSENT`.
  - Nguồn điểm danh `source`: `FACE` | `MANUAL` | `null`.
  - `manual_reason`: 6 nguyên nhân (`RECOGNITION_FAILED`, `LIVENESS_FAILED`, `CAMERA_ERROR`, `NO_FACE_PROFILE`, `PROFILE_DISABLED`, `MANUAL_CHOICE`) hoặc `null`.
  - `reason_note`: Ghi chú lý do (5-300 ký tự) hoặc `null`.
  - Các trường hỗ trợ nhận diện khuôn mặt: `similarity_score`, `liveness_passed`, `recorded_at`, `has_corrections`, `identity_verified`.

### 15.2. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `POST /api/events/{id}/session` | ORGANIZER | Mở phiên check-in cho sự kiện (BR-10, BR-11). Kiểm tra đúng thứ tự: chỉ chủ sự kiện (người khác: bản nháp $\rightarrow$ 404, đã công bố $\rightarrow$ 403; Admin $\rightarrow$ 403); sự kiện bản nháp $\rightarrow$ 422; đã có phiên $\rightarrow$ 409; quá sớm (`now < starts_at - 30 phút`) $\rightarrow$ 422 hiển thị giờ theo múi giờ Việt Nam; quá giờ kết thúc (`now > ends_at`) $\rightarrow$ tạo phiên ở trạng thái `CLOSED` ngay; còn lại $\rightarrow$ `OPEN`. Tự động tạo bản ghi `ABSENT` cho tất cả người đã đăng ký. Ghi nhật ký `SESSION_OPEN`. Trả về 201 `SessionResponse` (đủ 11 trường, `stats` 5 trường). |
| `GET /api/sessions/{id}` | ORGANIZER / ADMIN | Xem chi tiết phiên điểm danh kèm thống kê. Kiểm tra phạm vi xem sự kiện của phiên. Tự động đóng phiên nếu quá giờ kết thúc. Trả về 200 `SessionResponse`. |
| `GET /api/sessions/{id}/attendance` | ORGANIZER / ADMIN | Danh sách điểm danh của phiên (`AttendanceRecordResponse[]`), sắp xếp theo `fullName` tăng dần. Đủ 15 trường mỗi bản ghi. |
| `POST /api/sessions/{id}/attendance/manual` | ORGANIZER | Điểm danh thủ công (BR-17, BR-18). Chặn khi phiên đã `CONFIRMED` $\rightarrow$ 409 mã `SESSION_CLOSED`; phiên `OPEN` hoặc `CLOSED` đều cho phép. Kiểm tra hợp lệ dữ liệu (400 kèm `details` chuẩn: `participantId`, `manualReason`, `reasonNote`). Chặn tự điểm danh cho bản thân (BR-18) $\rightarrow$ 403. Người không đăng ký $\rightarrow$ 404; đã `PRESENT` $\rightarrow$ 409. Cập nhật `status = PRESENT`, `source = MANUAL`, lưu lý do, ghi nhật ký `ATTENDANCE_MANUAL`. |
| `POST /api/sessions/{id}/close` | ORGANIZER | Đóng phiên check-in. Chỉ khi phiên đang `OPEN`, ngược lại $\rightarrow$ 409. Đặt `closed_at`, ghi nhật ký `SESSION_CLOSE`. Trả 200 `SessionResponse`. |
| `POST /api/sessions/{id}/confirm` | ORGANIZER | Xác nhận kết quả điểm danh. Tự động đóng phiên trước. Chỉ khi phiên đang `CLOSED`, ngược lại $\rightarrow$ 409. Đặt `confirmed_at`, người chưa điểm danh giữ nguyên `ABSENT`. Ghi nhật ký `SESSION_CONFIRM`. Trả 200 `SessionResponse`. |

### 15.3. Cơ chế tự đóng phiên & Tích hợp liên module
- **Tự đóng phiên (`tu_dong_dong_phien`):** Khi đọc hoặc ghi phiên (`GET` phiên, `GET` danh sách điểm danh, điểm danh thủ công, xác nhận, và khi gắn `checkinSession` trong `EventResponse`), nếu phiên đang `OPEN` mà thời điểm hiện tại `now > event.ends_at` thì phiên tự động chuyển thành `CLOSED` và lưu `closed_at = ends_at`.
- **Gắn phiên trong `EventResponse`:** Trường `checkinSession` trả về `{ id, status }` hoặc `null`. Ở các endpoint danh sách sự kiện, toàn bộ phiên được truy vấn trước bằng một câu truy vấn duy nhất (`lay_phien_theo_danh_sach`) để tránh triệt để N+1.
- **Ràng buộc đổi người quản lý:** Khi Admin đổi người quản lý (`PUT /api/events/{id}/organizer`), nếu phiên check-in đang `OPEN` thì từ chối với lỗi 409: *"Phiên check-in đang mở. Đóng phiên trước khi đổi người quản lý."*
- **Đồng bộ đăng ký mới sau khi mở phiên:** Khi người tham gia đăng ký sự kiện đã có phiên (và phiên chưa `CONFIRMED`), hệ thống tự động bổ sung một bản ghi `ABSENT` cho người đó. Khi người tham gia hủy đăng ký trước hạn mà bản ghi còn `source is None`, hệ thống tự động xóa bản ghi điểm danh đó.
- **Thống kê trang tổng quan (`/api/admin/overview`):**
  - `openSessionCount`: số phiên đang `OPEN` (gọi tự đóng phiên trước khi đếm).
  - `totalParticipations`: tổng số lượt `PRESENT` thuộc các phiên đã `CONFIRMED`.
  - `manualParticipations`: số lượt `PRESENT` có `source = MANUAL` trong nhóm đó.
  - `manualRatePercent`: tỷ lệ phần trăm điểm danh thủ công làm tròn 1 chữ số thập phân (`manual / total * 100`).



**Demo lặp lại được:** `python -m app.commands.seed` xóa phiên check-in cũ của các sự kiện mẫu (bản
ghi điểm danh xóa theo CASCADE) và đặt lại giờ — chạy ngay trước khi demo là `SK-<năm>-001` về
trạng thái "chưa mở phiên", bắt đầu sau 15 phút. `GET /api/sessions/{id}/verifications` trả rỗng
cho tới khi có chức năng hồ sơ khuôn mặt (chưa thể có hồ sơ chờ xác minh nào).

## 16. Lịch sử tham gia của tôi (Chức năng 8)

Cho phép người tham gia (PARTICIPANT) xem lại kết quả điểm danh của chính mình ở các sự kiện đã kết thúc/đóng phiên.

### 16.1. Thiết kế & Nguyên tắc
- Không có bảng mới, không có migration. Sử dụng dữ liệu từ các bảng `attendance_records`, `checkin_sessions`, `events` và `users`.
- Danh tính người dùng được trích xuất trực tiếp từ JWT Access Token của người đang đăng nhập (`current_user.id`), không nhận `id` từ phía client.
- Chỉ hiển thị các bản ghi ở các phiên đã kết thúc/đóng (`status IN ('CLOSED', 'CONFIRMED')`). Các phiên đang `OPEN` chưa phải kết quả cuối cùng nên không hiển thị.
- Tự động kiểm tra và gọi `tu_dong_dong_phien` cho các phiên liên quan quá giờ kết thúc trước khi lọc.
- Tối ưu hóa hiệu năng: Truy vấn toàn bộ bản ghi, phiên, sự kiện và người dùng bằng một câu `JOIN` duy nhất, sắp xếp theo thời điểm mở phiên `session.openedAt` giảm dần (mới nhất trước), loại bỏ hoàn toàn vấn đề N+1 truy vấn.

### 16.2. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `GET /api/me/attendance` | PARTICIPANT | Danh sách lịch sử điểm danh của người dùng hiện tại (`MyAttendanceItem[]`). Mỗi phần tử gồm `{ record, session }`: `record` đủ 15 trường của `AttendanceRecordResponse`; `session` gồm 6 trường rút gọn `{ id, eventId, eventCode, eventName, openedAt, status }` (không trả `stats`). Sắp theo `session.openedAt` giảm dần. Admin không có vai trò PARTICIPANT gọi $\rightarrow$ 403. |
| `GET /api/me/sessions/{id}` | PARTICIPANT | Xem chi tiết kết quả tham gia của chính mình tại một phiên cụ thể. Trả về `{ session, record }`: `session` gồm 11 trường của `SessionResponse` (kèm `stats` 5 trường); `record` là bản ghi điểm danh của chính người dùng. Nếu phiên không tồn tại hoặc người dùng không có bản ghi trong phiên $\rightarrow$ trả 404: *"Không tìm thấy kết quả của bạn ở sự kiện này."* (không trả 403 để tránh lộ thông tin tồn tại của phiên). |

## 17. Sửa kết quả sau khi xác nhận & Lịch sử sửa (Chức năng 9)

Cho phép người quản lý sửa kết quả điểm danh (Có mặt $\leftrightarrow$ Vắng) của từng người tham gia sau khi phiên đã `CONFIRMED`. Bắt buộc ghi nhận lý do và lưu vết lịch sử cũ $\rightarrow$ mới, ai sửa, lúc nào, đảm bảo tính toàn vẹn và minh bạch.

### 17.1. Cấu trúc Bảng & Trigger (`attendance_changes`)
- **Bảng `attendance_changes` (Migration `7001c1d9dc77`):**
  - `id`: Khóa chính UUID (chuỗi 36 ký tự).
  - `record_id`: FK `attendance_records.id`, `ondelete='CASCADE'`, có index.
  - `field`: Tên trường bị thay đổi (`status`, `source`, `manualReason`).
  - `old_value`, `new_value`: Giá trị cũ và mới dạng chuỗi (cho phép `null`).
  - `reason`: Lý do sửa đổi (Text, bắt buộc).
  - `face_correction_kind`: Phân loại sửa nhận diện khuôn mặt (`MISIDENTIFIED`, `LEFT_AFTER_CHECKIN`, `OTHER` hoặc `null`).
  - `changed_by_id`: FK `users.id` của người thực hiện sửa.
  - `changed_by_name`: Ảnh chụp họ tên người sửa tại thời điểm thực hiện (giống `opened_by_name`).
  - `changed_at`: Timestamp có múi giờ (UTC). Mọi dòng thay đổi trong cùng một lần sửa dùng chung một mốc thời gian.
- **Trigger PostgreSQL (`trg_attendance_changes_no_update`):**
  - Chặn triệt để mọi thao tác `UPDATE` trên bảng `attendance_changes` (lịch sử đã ghi là bất biến).
  - Không chặn `DELETE` vì lệnh seed dữ liệu mẫu xóa phiên check-in của sự kiện mẫu, kéo theo xóa dây chuyền `CASCADE` (phiên $\rightarrow$ bản ghi $\rightarrow$ lịch sử thay đổi).

### 17.2. Quy tắc nghiệp vụ Sửa kết quả (BR-18, BR-19)
- **Kiểm tra theo thứ tự tuần tự:**
  1. Bản ghi không tồn tại $\rightarrow$ 404: *"Không tìm thấy kết quả check-in."*
  2. Phạm vi quản lý: Lấy phiên $\rightarrow$ sự kiện của bản ghi, dùng `lay_su_kien_trong_pham_vi(..., for_update=True)`. Quản lý khác $\rightarrow$ 403; Admin bị chặn ở router $\rightarrow$ 403.
  3. Trạng thái phiên: Gọi `tu_dong_dong_phien`. Nếu phiên chưa `CONFIRMED` $\rightarrow$ 409: *"Chỉ sửa kết quả sau khi đã xác nhận danh sách. Trước đó dùng check-in thủ công."*
  4. BR-18: Người quản lý tự sửa kết quả của chính mình tại sự kiện mình quản lý $\rightarrow$ 403: *"Không tự sửa kết quả của chính mình ở sự kiện mình quản lý."*
  5. BR-19 (Lý do sửa):
     - Thiếu hoặc $< 5$ ký tự (sau khi strip khoảng trắng) $\rightarrow$ 422 (mã `BUSINESS_RULE_VIOLATION`): *"BR-19: mọi lần sửa kết quả đều bắt buộc có lý do, tối thiểu 5 ký tự."*
     - Dài hơn 300 ký tự $\rightarrow$ 400 (`details.reason`).
  6. Giá trị `status`: Nếu có gửi, phải là `PRESENT` hoặc `ABSENT`, ngược lại $\rightarrow$ 400 (`details.status`).
  7. Phân loại 3 cờ nghiệp vụ:
     - `doi_trang_thai`: Có gửi status và khác trạng thái hiện tại của bản ghi.
     - `thanh_thu_cong`: `doi_trang_thai` VÀ status = `PRESENT` VÀ `source` hiện tại là `null` (người vắng, chưa từng có nguồn).
     - `sua_khuon_mat`: `doi_trang_thai` VÀ status = `ABSENT` VÀ `source = 'FACE'`.
  8. Kiểm tra trường đi kèm:
     - `thanh_thu_cong`: Thiếu `manualReason` hoặc không thuộc 6 giá trị hợp lệ $\rightarrow$ 400 (`details.manualReason: "Chọn một trong 6 nguyên nhân"`). Ngược lại nếu không phải `thanh_thu_cong` mà vẫn gửi `manualReason` $\rightarrow$ 400 (`details.manualReason: "Không áp dụng cho lần sửa này"`).
     - `sua_khuon_mat`: Thiếu `faceCorrectionKind` hoặc không thuộc 3 lựa chọn $\rightarrow$ 400 (`details.faceCorrectionKind: "Chọn một trong 3 lựa chọn"`). Ngược lại nếu không phải `sua_khuon_mat` mà vẫn gửi `faceCorrectionKind` $\rightarrow$ 400 (`details.faceCorrectionKind: "Không áp dụng cho lần sửa này"`).
  9. Không có gì thay đổi (`doi_trang_thai = false`) $\rightarrow$ 400: *"Chưa thay đổi trường nào."*
- **Ghi dữ liệu trong một Transaction:**
  - Luôn ghi dòng lịch sử `field = "status"` (cũ $\rightarrow$ mới). Nếu là `sua_khuon_mat` thì dòng này mang `face_correction_kind`.
  - Nếu `thanh_thu_cong`: Ghi thêm 2 dòng lịch sử (`source: null -> MANUAL`, `manualReason: null -> giá trị`), cập nhật bản ghi thành `source = 'MANUAL'`, `manual_reason`, `reason_note = reason`, `similarity_score = null`, `liveness_passed = null`, `recorded_at = utcnow()`.
  - Có mặt $\rightarrow$ Vắng: Giữ nguyên `source` cũ (dấu vết hệ thống đã ghi nhận không bị xóa).
  - Bản ghi cập nhật `has_corrections = True` và `status` mới.
  - Ghi nhật ký thao tác `ATTENDANCE_UPDATE`: `target_type = "AttendanceRecord"`, `target_id = record.id`, `target_label = "<họ tên> · <đơn vị>"`, `reason = reason`.

### 17.3. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `PATCH /api/attendance/{recordId}` | ORGANIZER chủ sự kiện | Sửa kết quả điểm danh của một bản ghi sau khi xác nhận phiên. Body gồm `{ status?, manualReason?, faceCorrectionKind?, reason }`. Trả về 200 `AttendanceRecordResponse` (đủ 15 trường, `hasCorrections = True`). |
| `GET /api/attendance/{recordId}/changes` | ORGANIZER chủ sự kiện / ADMIN | Xem lịch sử sửa đổi của bản ghi điểm danh. Trả về mảng `AttendanceChange[]` gồm đủ 9 trường (`id`, `recordId`, `field`, `oldValue`, `newValue`, `reason`, `faceCorrectionKind`, `changedByName`, `changedAt`), sắp xếp theo `changedAt` tăng dần, tie-breaker `id`. |

---

## 18. Hồ sơ khuôn mặt & Quản lý trạng thái (Chức năng 10)

### 18.1. Thư viện AI & Mô hình nhận diện
- **Lựa chọn thư viện:** `opencv-contrib-python>=4.10,<5` (YuNet phát hiện khuôn mặt + SFace trích xuất đặc trưng). Nhẹ, chạy CPU nhanh, không phụ thuộc trình biên dịch C++ hay GPU.
- **Lệnh tải mô hình:**
  ```bash
  python -m app.commands.tai_mo_hinh
  ```
  Lệnh sẽ tải 2 file mô hình ONNX về thư mục `backend/ai_models/` (đã được cấu hình trong `.gitignore`):
  1. `face_detection_yunet_2023mar.onnx` (YuNet - phát hiện khuôn mặt, dung lượng ~233 KB).
  2. `face_recognition_sface_2021dec.onnx` (SFace - trích xuất đặc trưng 128 số float32, dung lượng ~38.7 MB).
  Mỗi file sau khi tải đều được kiểm tra mã SHA-256 đối chiếu với hằng số kiểm tra toàn vẹn định sẵn nhằm đảm bảo an toàn, không bị sửa đổi.
- **Xử lý thiếu mô hình:** Nếu thư mục `backend/ai_models/` chưa có file mô hình, hệ thống trả về mã lỗi 500 (`INTERNAL_ERROR`) với thông báo: *"Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."* kèm ghi log cảnh báo.

- **Chọn mô hình trích đặc trưng (M7, 04/12/2026):** `FACE_RECOGNIZER=SFACE` (mặc định) hoặc `MOBILEFACENET` — mô hình
  MobileFaceNet tự train trên tập con CASIA-WebFace (thư mục `training/`, 98,60 % LFW, tệp 4 MB). Tệp
  `ai_models/mobilefacenet_dau.onnx` không tải bằng `tai_mo_hinh`, mà xuất từ checkpoint:
  ```bash
  python training/scripts/xuat_onnx_backend.py --mang training/runs/M5/mang_tot_nhat.pt --ra backend/ai_models/mobilefacenet_dau.onnx
  ```
  Bản ONNX đã gói sẵn bước chuẩn hóa ảnh và phép cộng ảnh lật, nên vẫn nạp bằng `cv2.FaceRecognizerSF` như SFace
  (cùng `alignCrop`, `feature`). Vector hai mô hình khác không gian: cột `face_profiles.embedding_model` ghi mô hình
  đã tạo hồ sơ; check-in, kiểm trùng, khóa đổi mặt chỉ so hồ sơ cùng mô hình đang chạy. Đổi mô hình thì hồ sơ cũ coi
  như chưa gửi khuôn mặt (người quản lý check-in thủ công) cho tới khi người đó gửi lại. Ngưỡng riêng:
  `MOBILEFACENET_MATCH_THRESHOLD` / `MOBILEFACENET_DUPLICATE_THRESHOLD` = 0.315 (tối ưu LFW 0,287 + khoảng an toàn
  0,028 như SFace).

### 18.2. Ý nghĩa từng ngưỡng cấu hình (config.py)
- `FACE_MODEL_DIR`: Đường dẫn thư mục lưu trữ 2 file ONNX (`backend/ai_models`).
- `FACE_DETECT_SCORE = 0.9`: Ngưỡng tin cậy phát hiện khuôn mặt của YuNet. Nếu không có khuôn mặt nào đạt độ tin cậy $\ge 0.9$, trả về lỗi `NO_FACE`. Nếu có từ 2 khuôn mặt trở lên đạt ngưỡng này, trả về `MULTIPLE_FACES`.
- `FACE_MIN_SIZE_PX = 80`: Kích thước cạnh ngắn tối thiểu của khung khuôn mặt (bounding box). Nếu nhỏ hơn 80 pixel, trả về lỗi `TOO_SMALL` (khuôn mặt quá xa hoặc độ phân giải quá thấp).
- `FACE_BLUR_MIN_VARIANCE = 60.0`: Ngưỡng độ nét (phương sai Laplacian của vùng khuôn mặt). Nếu phương sai $< 60.0$, ảnh bị coi là mờ nhòe và trả về lỗi `BLURRY`.
- `FACE_MATCH_THRESHOLD = 0.363`: Ngưỡng độ tương đồng cosine (từ ngưỡng trở lên là cùng người) do OpenCV công bố cho SFace trên tập LFW (tutorial OpenCV ghi 99.60%, OpenCV Zoo đo lại 99.40%). Đây là số của mô hình trên tập công khai, không phải của hệ thống này — xem `docs/THONG_SO_CHO_BAO_CAO.md`. Dùng khi check-in (so trong danh sách đăng ký của sự kiện), kiểm tra vé thử thách chống giả mạo, và khóa đổi mặt khi người dùng chụp trực tiếp lại.
- `FACE_DUPLICATE_THRESHOLD = 0.363`: Ngưỡng độ tương đồng cosine khi kiểm trùng hồ sơ (B8). Khi gửi khuôn mặt, vector đặc trưng được so 1:N với mọi hồ sơ `ACTIVE` và `PENDING_VERIFICATION` của tài khoản khác. Nếu độ tương đồng $\ge 0.363$, hệ thống xác định có trùng lặp (`DUPLICATE`) và đưa vào hàng chờ xác minh. Ngưỡng này tách riêng với `FACE_MATCH_THRESHOLD` và không được nhỏ hơn `FACE_MATCH_THRESHOLD`.
- `FACE_CONSENT_VERSION = "2026-10-v1"`: Phiên bản văn bản đồng ý thu thập dữ liệu khuôn mặt. Bắt buộc phải khớp với frontend (BR-23). Nếu khác phiên bản, trả về lỗi 422 yêu cầu tải lại trang.
- `UPLOAD_MAX_MB = 5`: Dung lượng ảnh tối đa khi giải mã base64 (5 MB).
- `IMAGE_MAX_EDGE_PX = 640`: Cạnh dài tối đa của ảnh. Máy chủ tự động co ảnh về kích thước này trước khi đưa vào mô hình AI.

### 18.3. Quy tắc riêng tư bắt buộc (Privacy Rules)
1. **Xử lý hoàn toàn trong bộ nhớ (In-memory Processing):** Ảnh khuôn mặt gửi lên chỉ được đọc từ bộ nhớ (qua `cv2.imdecode`), trích xuất vector đặc trưng và giải phóng ngay. Tuyệt đối không ghi file ảnh xuống đĩa cứng hoặc hệ thống file.
2. **Bảo mật đặc trưng khuôn mặt (Embedding Security):**
   - Vector đặc trưng (128 số float32 = 512 byte) chỉ lưu trữ trong cột `embedding` của bảng `face_profiles` với cơ chế `deferred()` của SQLAlchemy để không bao giờ bị kéo lên trong các truy vấn thông thường.
   - Đặc trưng khuôn mặt **không bao giờ** xuất hiện trong bất kỳ phản hồi API nào (kể cả với Quản trị viên), không ghi ra log và không ghi vào bảng nhật ký thao tác `audit_logs` (BR-27, BR-31).
3. **Quản lý phiên bản & Bảo vệ Git:**
   - Cả file ảnh mẫu lẫn các file mô hình ONNX đều được loại trừ trong `.gitignore`, không bao giờ được commit vào git.
4. **Quyền tự xóa & Chống lách luật (Self-Delete & Anti-Abuse):**
   - Người tham gia có quyền tự xóa hồ sơ khuôn mặt (`DELETE /api/me/face-profile` - BR-28), rút lại toàn bộ sự đồng ý (`has_consent = False`), đưa `version = 0`, xóa hoàn toàn `embedding` thành `null` trong cơ sở dữ liệu.
   - Nếu hồ sơ đang bị Quản trị viên vô hiệu hóa (`DISABLED`): Dữ liệu đặc trưng vẫn bị xóa triệt để để đảm bảo quyền riêng tư, nhưng trạng thái hồ sơ được **giữ nguyên `DISABLED`** (không chuyển về `NOT_ENROLLED`) nhằm ngăn người dùng tự xóa để gửi lại ảnh lách quyết định kỷ luật của Quản trị viên.

### 18.4. Cấu trúc Bảng dữ liệu & Migration
- `face_profiles`:
  - `user_id`: PK, FK `users.id` (mỗi người tham gia tối đa 1 dòng). Người chưa có dòng nào được xem là `NOT_ENROLLED` (đọc bằng LEFT JOIN + COALESCE).
  - `status`: `NOT_ENROLLED` | `ACTIVE` | `PENDING_VERIFICATION` | `DISABLED` (`REPLACED` dự phòng). Ảnh tải lên luôn ở trạng thái `PENDING_VERIFICATION` (không bao giờ tự động thành `ACTIVE`).
  - `method`: `UPLOAD` | `LIVE` | `null`.
  - `embedding`: `LargeBinary` (512 byte), `deferred()`, cho phép `null`.
  - `version`: `Integer`, mặc định 0. Tăng dần sau mỗi lần tải ảnh thành công.
  - `has_consent`: `Boolean`, cờ ghi nhận người dùng đã chấp thuận chính sách.
  - `updated_at`: `DateTime(timezone=True)`, thời điểm cập nhật mới nhất.
- `face_consents` (Chỉ thêm, không sửa - BR-23):
  - `id`: PK UUID.
  - `user_id`: FK `users.id`.
  - `version`: Chuỗi phiên bản đồng ý (`2026-10-v1`).
  - `method`: Phương thức (`UPLOAD`).
  - `accepted_at`: Thời điểm chấp thuận.
- `face_verifications` (Hàng chờ xác minh của Quản trị viên):
  - `user_id`: PK, FK `users.id`.
  - `reason`: `UPLOAD` (ảnh tải lên thông thường chờ duyệt) | `DUPLICATE` (nghi vấn trùng mặt với tài khoản khác).
  - `method`: `UPLOAD`.
  - `submitted_at`: Thời điểm nộp.
  - `matched_user_id`: FK `users.id` (chỉ có khi lý do `DUPLICATE`).
  - `similarity`: Điểm tương đồng Cosine (chỉ có khi lý do `DUPLICATE`).

### 18.5. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `GET /api/me/face-profile` | PARTICIPANT | Lấy thông tin hồ sơ khuôn mặt hiện tại của bản thân. Chưa có dòng nào thì trả về 200 với `status: "NOT_ENROLLED", version: 0, updatedAt: null, hasConsent: false`. Không bao giờ chứa trường nhạy cảm (`embedding`, `image`). |
| `POST /api/me/face-profile/upload` | PARTICIPANT | Tải ảnh khuôn mặt lên. Body: `{ imageBase64, consentAccepted, consentVersion }`. Kiểm tra tuần tự: (1) Email đã xác nhận (BR-03), (2) Hồ sơ không bị `DISABLED`, (3) Đã đồng ý và đúng phiên bản `FACE_CONSENT_VERSION` (BR-23), (4) Giải mã ảnh & kiểm tra định dạng/dung lượng $\le 5$ MB, (5) Kiểm tra 4 lỗi chất lượng khuôn mặt (`NO_FACE`, `MULTIPLE_FACES`, `TOO_SMALL`, `BLURRY`), (6) Kiểm tra trùng lặp với hồ sơ `ACTIVE` khác. Lưu trạng thái `PENDING_VERIFICATION` và tạo hàng chờ xác minh. |
| `DELETE /api/me/face-profile` | PARTICIPANT | Tự xóa dữ liệu khuôn mặt và rút quyền đồng ý (BR-28). Nếu đang `NOT_ENROLLED` $\rightarrow$ 409. Đưa `embedding = null`, `version = 0`, `has_consent = false`, xóa `face_verifications`. Nếu đang `DISABLED` thì giữ nguyên trạng thái `DISABLED`. |
| `GET /api/face-profiles` | ADMIN | Xem danh sách hồ sơ khuôn mặt của mọi người tham gia với phân trang (`page`, `pageSize`), tìm kiếm (`search` thoát ký tự đặc biệt), lọc trạng thái (`status`, kể cả `NOT_ENROLLED`) và sắp xếp (`sort` theo `fullName` hoặc `organization`, tie-breaker `User.id`). |
| `POST /api/face-profiles/{userId}/disable` | ADMIN | Vô hiệu hóa hồ sơ khuôn mặt (BR-27). Body: `{ reason }` (5–300 ký tự). Hồ sơ `NOT_ENROLLED` hoặc đã `DISABLED` $\rightarrow$ 409. Đưa `status = DISABLED`, giữ đặc trưng nhưng vô hiệu hóa sử dụng, xóa khỏi hàng chờ xác minh và ghi nhật ký thao tác `FACE_PROFILE_DISABLE`. |
| `DELETE /api/face-profiles/{userId}` | ADMIN | Xóa hồ sơ khuôn mặt của người dùng. Body: `{ reason }` (5–300 ký tự). Hồ sơ `NOT_ENROLLED` $\rightarrow$ 409. Đưa về `NOT_ENROLLED`, xóa đặc trưng, `version = 0`, `has_consent = false`, xóa hàng chờ xác minh và ghi nhật ký thao tác `FACE_PROFILE_DELETE`. |
| `GET /api/admin/face-verifications` | ADMIN | Lấy danh sách hồ sơ chờ xác minh (`PENDING_VERIFICATION`). Trả về danh sách chuẩn đúng 9 trường strict (`userId`, `fullName`, `email`, `organization`, `reason`, `method`, `submittedAt`, `similarity`, `matched`). Nếu lý do là `DUPLICATE` thì `matched` chứa `{ fullName, email, organization }`, nếu là `UPLOAD` thì `matched = null`. |

---

## 19. Thử thách chống giả mạo & Chụp trực tiếp khi gửi khuôn mặt (Chức năng 11 — BR-25)

Bộ máy thử thách chống giả mạo (Liveness Detection) phục vụ 2 mục đích cốt lõi:
1. Đăng ký hồ sơ khuôn mặt trực tiếp bằng camera: vượt qua thử thách và không trùng lặp sẽ trở thành `ACTIVE` ngay lập tức, không phải chờ Quản trị viên duyệt thủ công như ảnh tải lên.
2. Dùng chung nguyên vẹn cho Chức năng 12 (Nhận diện check-in tại sự kiện).

### 19.1. Cài đặt thư viện & Mô hình AI
- **Thư viện AI:**
  - Thay thế `opencv-python-headless` bằng `opencv-contrib-python>=4.10,<5` và `mediapipe>=1.1,<2`.
  - Quy trình cài đặt trong môi trường ảo `.venv`:
    ```bash
    pip uninstall -y opencv-python-headless
    pip install -r requirements.txt
    ```
- **Lệnh tải mô hình:**
  ```bash
  python -m app.commands.tai_mo_hinh
  ```
  Lệnh sẽ tải đủ 3 mô hình về thư mục `backend/ai_models/` và xác thực toàn vẹn bằng SHA-256:
  1. `face_detection_yunet_2023mar.onnx` (YuNet phát hiện mặt - OpenCV Zoo).
  2. `face_recognition_sface_2021dec.onnx` (SFace trích xuất đặc trưng - OpenCV Zoo).
  3. `face_landmarker.task` (MediaPipe Face Landmarker float16 bản `/1/`, dung lượng ~3.7 MB, SHA-256: `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`).
- **An toàn đa luồng:** Cả YuNet/SFace lẫn MediaPipe Face Landmarker đều được bọc bên trong `threading.Lock()` riêng biệt trong từng engine singleton (`FaceEngine`, `LivenessEngine`). Đã kiểm chứng khả năng chịu tải 8 luồng đồng thời $\times$ 300 lần gọi liên tục không phát sinh lỗi race-condition hay crash tiến trình.

### 19.2. Quy ước dấu góc quay & Các ngưỡng cấu hình
- **Quy ước dấu góc quay (Yaw Angle):**
  - Khung hình frontend gửi lên là khung video gốc chưa lật gương (chỉ phần giao diện xem trước phía người dùng mới áp dụng lật gương CSS).
  - Trục quay ngang (Yaw) được tính toán từ ma trận biến đổi khuôn mặt 4x4 của MediaPipe qua hàm giải phân rã ma trận quay Euler `cv2.RQDecomp3x3`:
    - **Quay đầu sang TRÁI của chính người dùng** (mặt/mũi hướng về bên phải khung hình ảnh gốc): góc Yaw có giá trị **dương** ($\ge +20.0^\circ$).
    - **Quay đầu sang PHẢI của chính người dùng** (mặt/mũi hướng về bên trái khung hình ảnh gốc): góc Yaw có giá trị **âm** ($\le -20.0^\circ$).
- **Các ngưỡng cấu hình (`app/core/config.py`):**
  - `LIVENESS_BLINK_SCORE = 0.5`: Ngưỡng nhận diện chớp mắt. Lấy giá trị lớn hơn giữa hai điểm biểu cảm `eyeBlinkLeft` và `eyeBlinkRight` (thang đo 0.0 – 1.0). Nếu $\ge 0.5$ $\rightarrow$ Đạt thử thách `BLINK`.
  - `LIVENESS_YAW_DEG = 20.0`: Ngưỡng biên độ góc quay đầu (độ). Quay trái $\ge +20.0^\circ$, quay phải $\le -20.0^\circ$.
  - `CHALLENGE_TTL_SECONDS = 5`: Thời gian sống của một thử thách (5 giây, khớp với `CHALLENGE_TTL_MS = 5000` của frontend).
  - `LIVENESS_TOKEN_TTL_SECONDS = 180`: Thời gian sống của vé `livenessToken` dùng một lần (180 giây / 3 phút) để gửi ảnh chụp sau khi đã vượt qua thử thách.

### 19.3. Giới hạn đã biết của giải pháp (Known Limitations)
- Thử thách ngẫu nhiên bằng cử động thực tế (chớp mắt, quay đầu trái/phải trong 5 giây) ngăn chặn hiệu quả 100% các hình thức giả mạo bằng ảnh in giấy hoặc ảnh tĩnh chụp trên màn hình điện thoại/máy tính bảng.
- **Giới hạn:** Phương pháp cử động phản hồi (Active Motion Challenge) chưa thể ngăn chặn hoàn toàn video quay sẵn của chính người đó nếu kẻ gian kịp phát đoạn video có đúng động tác được yêu cầu, hoặc kỹ thuật deepfake hoán đổi khuôn mặt thời gian thực (Real-time Deepfake). Đây là giới hạn lý thuyết đã biết của bài toán thử thách cử động cơ bản, cần nêu rõ khi bảo vệ đồ án và định hướng phát triển bổ sung phân tích kết cấu da/phản chiếu võng mạc (Passive Liveness) trong tương lai.

### 19.4. Thiết kế dữ liệu & Bảo mật vé dùng một lần
- **Bảng `face_challenges`:**
  - `id`: UUID (chuỗi 36 ký tự), cũng là `challengeId` gửi về cho frontend.
  - `purpose`: `ENROLL` (gửi khuôn mặt) | `CHECKIN` (điểm danh tại sự kiện).
  - `user_id`: FK `users.id`, người phải thực hiện thử thách.
  - `session_id`: FK `checkin_sessions.id` (cho phép `null`, chỉ dùng cho check-in sự kiện).
  - `type`: `BLINK` | `TURN_LEFT` | `TURN_RIGHT` (chọn ngẫu nhiên bảo mật bằng `secrets.choice`).
  - `sample_embedding`: `LargeBinary` (512 byte), `deferred()`, cho phép `null`. Lưu vector đặc trưng của khung hình đầu tiên để liên tục so khớp kiểm tra danh tính ở mọi khung hình sau. **Bắt buộc đưa về `null` ngay khi thử thách kết thúc** (dù đạt, trượt hay hết hạn) để đảm bảo quyền riêng tư.
  - `expires_at`, `used_at`, `created_at`: Timestamp có múi giờ.
- **Bảng `liveness_tokens`:**
  - `token_hash`: Khóa chính là chuỗi băm **SHA-256** của vé token. Tuyệt đối **không lưu vé token thô** trong cơ sở dữ liệu (tương tự như cơ chế lưu mã xác nhận OTP/email).
  - `user_id`: FK `users.id`.
  - `sample_embedding`: `LargeBinary` (512 byte), `deferred()`. Dùng để đối chiếu với ảnh chụp trực tiếp gửi lên, đảm bảo ảnh chụp đúng là người vừa vượt qua thử thách.
  - `expires_at`, `used_at`: Timestamp có múi giờ.

### 19.5. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `POST /api/me/face-profile/liveness` | PARTICIPANT | Quy trình thử thách chống giả mạo 2 pha. Body: `{ imageBase64, challengeId? }`. Phản hồi luôn đủ 5 trường strict: `{ outcome, challenge, livenessToken, latencyMs, message }`.<br>• **Pha 1 (không có `challengeId`):** Kiểm tra 1 khuôn mặt (0 mặt $\rightarrow$ `NO_FACE`, $>1$ mặt $\rightarrow$ `MULTIPLE_FACES`, chất lượng kém $\rightarrow$ `NO_FACE` kèm nhãn tiếng Việt). Trích xuất đặc trưng mẫu, tạo `face_challenges` ngẫu nhiên thời hạn 5 giây, trả về `outcome: "CHALLENGE_PENDING"` kèm `challenge`.<br>• **Pha 2 (có `challengeId`):** Kiểm tra mã hợp lệ, đúng người, chưa dùng (sai $\rightarrow$ 422). Nếu quá hạn $\rightarrow$ trả `outcome: "LIVENESS_FAILED"` ("Hết thời gian thử thách."). Khung $>1$ mặt $\rightarrow$ `LIVENESS_FAILED`; khung 0 mặt $\rightarrow$ giữ nguyên `CHALLENGE_PENDING`. Kiểm tra danh tính ở MỌI khung hình: so Cosine với `sample_embedding`, nếu $< 0.363 \rightarrow$ `LIVENESS_FAILED` ("Khuôn mặt đã đổi giữa thử thách."). Gọi `cham_thu_thach`: nếu `CHO` $\rightarrow$ giữ `CHALLENGE_PENDING`; nếu `DAT` $\rightarrow$ kết thúc thử thách, cấp vé `livenessToken` dùng 1 lần (thời hạn 180s) và trả về `outcome: "PASSED"`. |
| `POST /api/me/face-profile` | PARTICIPANT | Gửi ảnh chụp trực tiếp sau khi qua thử thách. Body: `{ imageBase64, livenessToken, consentAccepted, consentVersion }`. Kiểm tra tuần tự:<br>1. Khóa dòng `users` bằng `SELECT ... FOR UPDATE` tránh gửi đồng thời.<br>2. Kiểm tra email đã xác nhận (422) và hồ sơ không bị `DISABLED` (422).<br>3. Kiểm tra đồng ý chính sách và phiên bản `FACE_CONSENT_VERSION`.<br>4. Tìm vé theo hash SHA-256: không thấy / của người khác / đã dùng / hết hạn $\rightarrow$ 422 kèm `details.livenessToken`.<br>5. Đọc ảnh, kiểm tra chất lượng khuôn mặt.<br>6. So sánh đặc trưng ảnh với `sample_embedding` của vé: nếu $< 0.363 \rightarrow$ 422 ("Ảnh chụp không khớp với người vừa làm thử thách.").<br>7. Đánh dấu vé đã dùng (`used_at`) và xóa `sample_embedding` của vé.<br>8. So khớp với mọi hồ sơ `ACTIVE` khác: **Nếu trùng lặp** $\rightarrow$ lưu trạng thái `PENDING_VERIFICATION`, đẩy vào hàng chờ xác minh với `reason = DUPLICATE, method = LIVE`. **Nếu không trùng ai** $\rightarrow$ kích hoạt trạng thái **`ACTIVE`** ngay lập tức, tự động xóa bản ghi chờ xác minh cũ nếu có. Ghi nhận `face_consents` và cập nhật `face_profiles` (`method = LIVE`, `version + 1`). |




**Tư thế ban đầu (pha 1):** chỉ mở thử thách khi người đứng trước camera mở mắt
(`LIVENESS_OPEN_EYE_MAX`, mặc định 0,3) và nhìn thẳng (`LIVENESS_FRONTAL_MAX_DEG`, mặc định 10°). Nhờ vậy
động tác ở pha 2 phải là thay đổi thật: một tấm ảnh in chụp lúc đang nhắm mắt hay đang quay đầu không qua
được. Ở pha 2, khung bị nhòe / quá nhỏ được bỏ qua (chờ khung sau), chỉ đặc trưng hợp lệ mà không giống
mới bị coi là đổi người. Dòng thử thách được khóa khi chấm để một thử thách không cấp ra hai vé.

---

## 20. Nhận diện tại sự kiện (Chức năng 12 — POST /sessions/{id}/recognize, BR-12..BR-16, BR-36)

Mục tiêu cốt lõi: Màn hình check-in tự động (MH-23) gửi liên tục tối đa 3 khung hình/giây lên máy chủ. Máy chủ tự tìm kiếm người trong danh sách đăng ký của đúng sự kiện, áp dụng bộ máy thử thách chống giả mạo của Chức năng 11 và tự động ghi nhận điểm danh `FACE` khi đạt.

### 20.1. Nguyên tắc thiết kế & Bảo mật
1. **Danh tính hoàn toàn do máy chủ quyết định (CLAUDE.md mục 6):** Client không bao giờ gửi `participantId`. Bất kỳ trường định danh người nào gửi lên đều bị bỏ qua.
2. **Bảo mật nơi đông người (BR-16, SEC-02):** Màn hình check-in quay về phía đám đông người tham gia. Thông tin người dùng trả về chỉ có tối đa 3 trường công khai: `{ id, fullName, organization }`. Tuyệt đối không để lộ `email`, `studentCode` hay lý do chờ xác minh.
3. **So khớp trong danh sách đăng ký sự kiện (BR-12):** Chỉ so với những người có bản ghi điểm danh trong phiên hiện tại mà hồ sơ khuôn mặt đang ở trạng thái `ACTIVE` hoặc `PENDING_VERIFICATION`. Không quét toàn hệ thống ở bước tìm người ban đầu.
4. **Biên độ an toàn tránh nhận nhầm (`FACE_MATCH_MARGIN = 0.05`):** Nếu ứng viên giống nhất và giống nhì đều đạt ngưỡng `FACE_MATCH_THRESHOLD` (0.363) nhưng khoảng cách giữa 2 người nhỏ hơn 0.05, hệ thống từ chối đoán bừa và trả về `LOW_CONFIDENCE` (yêu cầu check-in thủ công).
5. **Người chưa đăng ký (BR-15, sửa 01/11/2026):** Không ai trong danh sách đăng ký đạt ngưỡng thì trả `LOW_CONFIDENCE` ("Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức."), không kèm danh tính. Không quét hồ sơ ngoài sự kiện, không còn kết quả `NOT_REGISTERED`.
6. **Chỗ duy nhất ghi bản ghi `FACE`:** Sau khi hoàn thành thử thách ở Pha 2 và có hồ sơ `ACTIVE`, bản ghi điểm danh mới được ghi nhận (`status = PRESENT, source = FACE`). Không ghi nhật ký thao tác `audit_logs` cho từng lần nhận diện tự động (nhật ký dành cho thao tác của con người).

### 20.2. Các cấu hình mới (config.py)
- `CENTER_ZONE_WIDTH_RATIO = 0.5`: Chiều rộng vùng trung tâm (50% khung hình).
- `CENTER_ZONE_HEIGHT_RATIO = 0.7`: Chiều cao vùng trung tâm (70% khung hình). Tâm khuôn mặt phải nằm trong vùng này ở Pha 1, khớp chính xác với `CENTER_ZONE` của frontend camera.
- `FACE_MATCH_MARGIN = 0.05`: Khoảng cách độ tương đồng tối thiểu giữa ứng viên số 1 và số 2.

### 20.3. Bảng dữ liệu: `identity_verifications` (BR-36)
- **Mục đích:** Hỗ trợ kết quả `NEEDS_VERIFICATION` khi người có hồ sơ `PENDING_VERIFICATION` (ảnh tải lên chờ duyệt) nhận diện thành công tại sự kiện. Hệ thống không tự động ghi nhận điểm danh mà sinh yêu cầu xuất trình giấy tờ cho ban tổ chức.
- **Cấu trúc bảng:**
  - `id`: UUID (chuỗi 36 ký tự) - chính là `verificationId`.
  - `session_id`: FK `checkin_sessions.id`, `ondelete="CASCADE"`.
  - `participant_id`: FK `users.id`, `ondelete="CASCADE"`.
  - `similarity`: Float, điểm tương đồng khuôn mặt lúc nhận diện.
  - `status`: `PENDING` | `MATCHED` | `MISMATCHED` (Chức năng 12 chỉ tạo `PENDING`).
  - `created_at`: DateTime có múi giờ (UTC).
  - `decided_at`, `decided_by_id`, `reason`: Cho phép null, dùng cho Chức năng 13.
- **Partial Unique Index:**
  - `CREATE UNIQUE INDEX uq_identity_verifications_session_participant_pending ON identity_verifications (session_id, participant_id) WHERE status = 'PENDING';`
  - Đảm bảo mỗi người chỉ có tối đa một lượt chờ xác minh trong một phiên check-in. Nếu người đó đứng lại trước camera, hệ thống tái sử dụng lượt đang chờ, không sinh thêm dòng mới.

### 20.4. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `POST /api/sessions/{id}/recognize` | ORGANIZER chủ sự kiện | Nhận diện check-in bằng khuôn mặt tại phiên. Tự động đóng phiên nếu hết hạn. Phiên không `OPEN` $\rightarrow$ 409 `SESSION_CLOSED`. Admin $\rightarrow$ 403. Người quản lý khác $\rightarrow$ 403.<br>Phản hồi luôn đủ 9 trường: `{ outcome, participant, similarityScore, livenessPassed, latencyMs, message, record, challenge, verificationId }`.<br>Tuân thủ 5 quy tắc chuẩn của frontend schema:<br>1. `participant = { id, fullName, organization }` (khác null khi và chỉ khi `ACCEPTED`, `ALREADY_RECORDED`, hoặc `NEEDS_VERIFICATION`).<br>2. `record` khác null khi và chỉ khi `ACCEPTED` hoặc `ALREADY_RECORDED`, và `record.participantId == participant.id`.<br>3. `challenge` khác null khi và chỉ khi `CHALLENGE_PENDING` (chỉ lộ `candidate: { fullName, organization }`).<br>4. `verificationId` khác null khi và chỉ khi `NEEDS_VERIFICATION`.<br>5. Không lộ email, MSSV trong bất kỳ trường hợp nào.<br>• **Pha 1 (không có `challengeId`):** Kiểm tra 1 mặt, tâm mặt trong vùng giữa, tư thế mở mắt nhìn thẳng. Phân tích khuôn mặt hợp lệ. So khớp trong danh sách đăng ký của phiên. Nếu cách biệt $< 0.05 \rightarrow$ `LOW_CONFIDENCE`. Nếu dưới ngưỡng $0.363 \rightarrow$ `LOW_CONFIDENCE`. Đã check-in $\rightarrow$ `ALREADY_RECORDED` (không mở thử thách). Đạt yêu cầu $\rightarrow$ tạo `face_challenges` ngẫu nhiên và trả về `CHALLENGE_PENDING`.<br>• **Pha 2 (có `challengeId`):** Khóa dòng thử thách `FOR UPDATE`. Kiểm tra hợp lệ phiên, mục đích `CHECKIN`, chưa dùng, chưa hết hạn (sai/hết hạn $\rightarrow$ 422 hoặc `LIVENESS_FAILED`). Bỏ qua khung mờ/nhỏ. Kiểm tra danh tính ở mọi khung so với hồ sơ. Chấm cử động. Đạt $\rightarrow$ khóa dòng điểm danh `FOR UPDATE`. Nếu hồ sơ `ACTIVE` $\rightarrow$ `ACCEPTED`, ghi bản ghi `source = 'FACE', status = 'PRESENT'`. Nếu hồ sơ `PENDING_VERIFICATION` $\rightarrow$ `NEEDS_VERIFICATION`, tạo hoặc tái sử dụng dòng `identity_verifications` (`PENDING`). |
| `GET /api/sessions/{id}/verifications` | ORGANIZER chủ sự kiện | Lấy danh sách người tham gia đang chờ xác minh giấy tờ (`PENDING`) của phiên, sắp xếp mới nhất trước (`created_at` giảm dần). Trả về mảng các đối tượng có đúng 6 trường strict: `{ id, sessionId, fullName, organization, createdAt, status }`. Tuyệt đối không chứa email, MSSV hay lý do chờ xác minh. |

---

## 21. Xác minh giấy tờ tại sự kiện (Chức năng 13 — BR-36, BR-18)

Mục tiêu cốt lõi: Khi người tham gia có hồ sơ khuôn mặt ở trạng thái "Chờ xác minh" (`PENDING_VERIFICATION`, do tải ảnh lên hoặc nghi vấn trùng mặt) vượt qua thử thách liveness trước camera, họ được chuyển vào khung "Chờ xác minh" của phiên (`NEEDS_VERIFICATION`). Người quản lý của đúng sự kiện trực tiếp đối chiếu giấy tờ tùy thân (thẻ sinh viên/CCCD) của người thật rồi đưa ra quyết định:
- **"Giấy tờ khớp" (`/match`):** Hồ sơ chuyển thành `ACTIVE`, ghi nhận bản ghi điểm danh `FACE` kèm đánh dấu `identity_verified = True`.
- **"Không khớp" (`/mismatch`, bắt buộc có lý do):** Không tạo bản ghi, hồ sơ khuôn mặt bị thu hồi về `NOT_ENROLLED` và xóa đặc trưng.

### 21.1. Nguyên tắc thiết kế & Phân quyền
1. **Phân quyền chặt chẽ:** Chỉ người quản lý (`ROLE_ORGANIZER`) là chủ sở hữu sự kiện của phiên mới có quyền thực hiện xác minh (`require_roles([ROLE_ORGANIZER])` + `lay_su_kien_trong_pham_vi(..., for_update=True)`). Quản trị viên (`ADMIN`) không can thiệp duyệt hay từ chối ở bước này nhằm đảm bảo nguyên tắc người thấy người thật và giấy tờ thật mới có quyền quyết định.
2. **Danh tính qua mã lượt (CLAUDE.md mục 6):** Client gửi mã lượt `vid` (`verificationId` do máy chủ cấp tại Chức năng 12), tuyệt đối không gửi `userId`.
3. **Thứ tự kiểm tra 6 bước chung:**
   - Bước 1: Kiểm tra quyền quản lý sự kiện.
   - Bước 2: Lấy lượt xác minh có khóa `FOR UPDATE` theo `id = vid` và `session_id = id` (không có $\rightarrow$ 404 *"Không tìm thấy lượt chờ xác minh."*).
   - Bước 3: Gọi `tu_dong_dong_phien`. Phiên không `OPEN` $\rightarrow$ 409 `SESSION_CLOSED` *"Phiên check-in đã đóng. Check-in thủ công ở màn hình kết quả."*.
   - Bước 4: Lượt không còn `PENDING` $\rightarrow$ 409 *"Lượt này đã được xác minh."*.
   - Bước 5 (BR-18): `participant_id` là người đang đăng nhập $\rightarrow$ 403 *"Bạn không tự xác minh cho chính mình ở sự kiện mình quản lý."*.
   - Bước 6: Lấy hồ sơ khuôn mặt có khóa `FOR UPDATE`. Không còn `PENDING_VERIFICATION` $\rightarrow$ 409 *"Hồ sơ khuôn mặt không còn ở trạng thái chờ xác minh."*.
4. **Chỗ duy nhất ghi nhận bản ghi `FACE` (`attendance_writer.py`):** Dùng chung hàm `ghi_nhan_khuon_mat` với Chức năng 12, bổ sung cờ `identity_verified = True`.
5. **Đóng lượt treo ở các phiên khác:** Khi một lượt được quyết định, các lượt `PENDING` khác của cùng một người ở những phiên khác tự động được đóng sang trạng thái `MATCHED` / `MISMATCHED` với `reason = "Đã xác minh ở phiên khác"`.
6. **Danh sách chờ tự động loại bỏ người đã xác minh:** `GET /sessions/{id}/verifications` chỉ trả các lượt `PENDING` mà hồ sơ của người đó vẫn đang ở trạng thái `PENDING_VERIFICATION`.

### 21.2. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `POST /api/sessions/{id}/verifications/{vid}/match` | ORGANIZER chủ sự kiện | Xác minh giấy tờ: Khớp. Body rỗng `{}`.<br>• Sau 6 bước chung: Khóa bản ghi điểm danh `AttendanceRecord` của người đó `FOR UPDATE`. Nếu đã có nguồn điểm danh (`source` khác null, vd đã check-in thủ công trong lúc chờ) $\rightarrow$ 409 *"Người này đã có bản ghi check-in."* (không ghi đè).<br>• Hồ sơ $\rightarrow$ `ACTIVE`, `updated_at`, xóa dòng `face_verifications` để biến khỏi danh sách chờ của admin.<br>• Ghi bản ghi điểm danh `source = 'FACE', status = 'PRESENT', identity_verified = True`.<br>• Lượt $\rightarrow$ `MATCHED`, `decided_at`, `decided_by_id`.<br>• Tự động đóng các lượt `PENDING` khác của người đó ở các phiên khác thành `MATCHED`.<br>• Ghi nhật ký thao tác `FACE_VERIFY_MATCH` (`target_type = "FaceProfile"`, `target_id = participant.id`, `target_label = "<họ tên> · <email>"`).<br>• Trả về 200 `{ verification, record }` với đúng 2 khóa strict. |
| `POST /api/sessions/{id}/verifications/{vid}/mismatch` | ORGANIZER chủ sự kiện | Xác minh giấy tờ: Không khớp. Body: `{ reason }` (cắt khoảng trắng, 5–300 ký tự; sai $\rightarrow$ 400 `""Không khớp" bắt buộc nhập lý do."`).<br>• Sau 6 bước chung: Không tạo bản ghi điểm danh (người đó vẫn có thể được check-in thủ công nếu ban tổ chức cho phép).<br>• Hồ sơ $\rightarrow$ `NOT_ENROLLED`, `embedding = null`, `version = 0`, `has_consent = false`, `method = null`, xóa dòng `face_verifications`.<br>• Lượt $\rightarrow$ `MISMATCHED`, `decided_at`, `decided_by_id`, `reason`.<br>• Tự động đóng các lượt `PENDING` khác của người đó ở các phiên khác thành `MISMATCHED`.<br>• Ghi nhật ký thao tác `FACE_VERIFY_MISMATCH` có kèm lý do.<br>• Trả về 200 `{ verification }` với đúng 1 khóa strict. |


**Ghi chú triển khai nhận diện:** điểm tương đồng (cosine, có thể âm) luôn được ép về `[0, 1]` trước khi trả
ra, vì frontend chỉ nhận khoảng này. Câu truy vấn ứng viên dùng `undefer(FaceProfile.embedding)` để lấy đặc
trưng của cả nhóm trong một câu (cột khai báo `deferred()`), nên số câu truy vấn mỗi khung không tăng theo
số hồ sơ. Ở pha 2, trạng thái hồ sơ được kiểm lại ở mỗi khung: hồ sơ bị vô hiệu hóa giữa thử thách thì
trượt, không được ghi nhận.

---

## 22. Báo cáo sự kiện và xuất danh sách (Chức năng 14 — UC-18, BR-20, BR-21)

Mục tiêu cốt lõi: Người quản lý (sự kiện của mình) và quản trị viên (mọi sự kiện) xem thống kê tổng hợp một sự kiện ở màn hình "Thống kê & xuất dữ liệu", sau đó tải danh sách người tham gia về máy dưới dạng tệp CSV mở được trực tiếp bằng Microsoft Excel mà không bị lỗi font tiếng Việt hoặc sai định dạng chuỗi số.

### 22.1. Một hàm tính duy nhất (`tinh_bao_cao`)
- **Tập trung tính toán:** Cả giao diện xem báo cáo và luồng xuất file CSV đều gọi chung hàm `tinh_bao_cao(db, event)` trong `app/services/report_service.py` để đảm bảo dữ liệu luôn đồng nhất tuyệt đối giữa hai nơi.
- **Tự động đóng phiên:** Nếu sự kiện đã có phiên check-in, tự động gọi `tu_dong_dong_phien` để chốt trạng thái phiên nếu thời điểm hiện tại đã quá giờ kết thúc sự kiện (`ends_at`).
- **Danh sách dòng:** Truy vấn danh sách bản ghi điểm danh `AttendanceRecord` join với bảng `User` trong một câu SQL duy nhất, sắp xếp theo họ tên (`full_name`) tăng dần (A–Z).
- **Quy tắc số liệu:**
  - `registeredCount`: Đếm số dòng đăng ký `Registration` của sự kiện.
  - `presentCount` / `absentCount`: Số bản ghi có trạng thái `PRESENT` / `ABSENT`.
  - `byFace` / `byManual`: Trong số bản ghi `PRESENT`, đếm số bản ghi có nguồn `FACE` / `MANUAL`.
  - **Tỷ lệ thủ công (BR-21):** Đơn vị tính là cặp (người, sự kiện), mỗi cặp đếm đúng một lần.
    - `totalParticipations = presentCount`, `manualParticipations = byManual`.
    - `manualRatePercent = round(manualParticipations / totalParticipations * 100, 2)` (nếu `totalParticipations == 0` thì trả về `0.0`).
    - Người đăng ký mà không đến (`ABSENT`) **không bao giờ** vào mẫu số; mẫu số bắt buộc là `presentCount`.
  - **Thống kê theo nguyên nhân (`manualByReason`):** Đếm các bản ghi `PRESENT` + `MANUAL` theo từng lý do trong `manual_reason`. Luôn trả về đủ cả 6 khóa của `MANUAL_REASON` (kể cả những khóa bằng 0) để frontend dựng biểu đồ phân bố nguyên nhân đầy đủ.
  - **Phát hiện nhận nhầm thực địa (`faceFalseAcceptCount` - BR-20):** Đếm số dòng `AttendanceChange` thuộc các bản ghi của phiên có `field = 'status'` và `face_correction_kind = 'MISIDENTIFIED'`. Đây là số lần người quản lý phát hiện AI nhận nhầm người và sửa lại ở Chức năng 9. Chỉ phản ánh số ca đã được phát hiện; các bản ghi thủ công hoặc đã sửa không được tính là AI nhận đúng, con số này chỉ dùng để đếm thống kê, không tính "tỷ lệ nhận đúng".
  - **Sự kiện chưa có phiên:** Trả về HTTP 200, `sessionStatus = null`, mọi số đếm bằng 0, `manualByReason` đủ 6 khóa mang giá trị 0, `rows = []`.

### 22.2. Xuất danh sách tham gia dạng file CSV
- **Header phản hồi:**
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="danh-sach-<mã sự kiện>.csv"`
- **Định dạng dữ liệu:**
  - Mở đầu tệp bằng BOM UTF-8 (`\ufeff`) giúp Excel tự động nhận diện bảng mã UTF-8 tiếng Việt có dấu.
  - Dòng tiêu đề 7 cột: `Họ tên,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc`.
  - Các giá trị trạng thái, nguồn, nguyên nhân được chuyển sang nhãn tiếng Việt (`Có mặt` / `Vắng`; `Khuôn mặt` / `Thủ công`; 6 nhãn nguyên nhân thủ công) khai báo một lần tại `app/core/constants.py`.
  - Cột "Ghi nhận lúc" được định dạng theo giờ Việt Nam (`UTC+7`), dạng `dd/MM/yyyy HH:mm`; để trống nếu chưa ghi nhận.
  - Cột MSSV được định dạng dạng `="2100000001"` để Excel giữ nguyên kiểu chuỗi (không bị tự động chuyển sang số mũ khoa học `2.1E+09`).
- **An toàn & Bảo mật:**
  - **Chống CSV Injection (Formula Injection):** Mọi ô dữ liệu do người dùng nhập (`full_name`, `organization`) nếu bắt đầu bằng các ký tự nguy hiểm (`=`, `+`, `-`, `@`, tab `\t`, xuống dòng `\r`) đều được tự động chèn thêm dấu nháy đơn `'` ở đầu (`sanitize_csv_cell`).
  - **Bảo mật dữ liệu:** File xuất tuyệt đối không chứa email hay số điện thoại của người tham gia.
  - **Xử lý bộ nhớ:** Sử dụng `io.StringIO` và thư viện chuẩn `csv.writer` để tự động xử lý dấu phẩy, dấu ngoặc kép, không lưu tệp tạm ra đĩa cứng.
  - **Nhật ký kiểm toán:** Thao tác xuất file được ghi lại trong `AuditLog` với `action = "REPORT_EXPORT"`, `target_type = "Event"`, `target_label = "<mã> · <tên>"`.

### 22.3. Danh sách Endpoint (`/api`)

| Endpoint | Quyền hạn | Mô tả & Quy tắc nghiệp vụ |
|---|---|---|
| `GET /api/reports/events/{id}` | ADMIN, ORGANIZER | Lấy báo cáo chi tiết sự kiện và danh sách điểm danh. Dùng lại `lay_su_kien_trong_pham_vi`: Admin xem mọi sự kiện; Người quản lý xem sự kiện của mình; Người quản lý xem sự kiện người khác $\rightarrow$ 403 (đã công bố) / 404 (bản nháp); Chỉ có vai trò PARTICIPANT $\rightarrow$ 403. Trả về đúng 15 trường summary và 8 trường mỗi dòng row (khớp `eventReportResponseSchema` của frontend). |
| `GET /api/reports/events/{id}/export` | ADMIN, ORGANIZER | Xuất danh sách tham gia sự kiện ra tệp CSV. Quyền hạn và phạm vi giống như xem báo cáo. Ghi nhật ký thao tác `REPORT_EXPORT`. |

---

## 23. Tự xóa dữ liệu khuôn mặt sau 12 tháng không tham gia (Chức năng 15 — BR-29, UC-24)

### 23.1. Quy tắc xóa dữ liệu (BR-29)
Hồ sơ khuôn mặt bị xóa khi thỏa mãn đồng thời cả 3 điều kiện:
1. `embedding IS NOT NULL` ở bất kỳ trạng thái nào (`ACTIVE`, `PENDING_VERIFICATION`, `DISABLED`).
2. Mốc hoạt động cuối `< now - FACE_RETENTION_MONTHS` (mặc định 12 tháng lịch). Mốc hoạt động cuối là giá trị lớn nhất trong:
   - `recorded_at` lớn nhất của các lượt điểm danh `PRESENT` (không tính `ABSENT`).
   - `accepted_at` lớn nhất trong lịch sử đồng ý `face_consents` (gửi lại ảnh tức là đồng ý lại).
   - Nếu cả hai đều không có (dữ liệu cũ), dùng `face_profiles.updated_at` (nếu null coi như quá hạn).
3. Không có đăng ký `Registration` nào tới các sự kiện chưa kết thúc (`ends_at > now` hoặc bản nháp).

Khi xóa: đặt `embedding = null`, `version = 0`, `has_consent = false`, `updated_at = now`. Nếu hồ sơ đang `DISABLED` thì giữ nguyên `DISABLED` (chống lách luật BR-28); trường hợp còn lại về `NOT_ENROLLED`, `method = null`. Đồng thời xóa dòng chờ xác minh `face_verifications`. Bản ghi điểm danh và tài khoản được giữ nguyên.
Dọn kèm: xóa các dòng `face_challenges` và `liveness_tokens` có `expires_at < now - 1 ngày`.

Cùng lệnh còn dọn theo `INVITATION_RETENTION_MONTHS` (mặc định 12 tháng kể từ giờ kết thúc sự kiện):
- danh sách khách mời `event_invitations` (BR-57);
- câu trả lời biểu mẫu đăng ký `registrations.form_answers` về `NULL` (BR-86, docs/09 mục 4.3). Lượt đăng ký vẫn giữ.

### 23.2. Câu lệnh chạy
Khuyên chạy kiểm tra thử với `--dry-run` trước khi xóa thật:

```powershell
# Chạy thử nghiệm (không thay đổi CSDL)
python -m app.commands.don_du_lieu_khuon_mat --dry-run

# Chạy thật
python -m app.commands.don_du_lieu_khuon_mat
```

### 23.3. Đặt lịch chạy định kỳ mỗi ngày
- **Windows (Task Scheduler):**
  ```cmd
  schtasks /create /tn "DAU_DonKhuonMat" /sc daily /st 02:00 /tr "cmd /c cd /d D:\TrungHuy\DOANTN\backend && .venv\Scripts\python.exe -m app.commands.don_du_lieu_khuon_mat >> logs\don_khuon_mat.log 2>&1"
  ```
  Phải `cd` vào thư mục `backend/` trước: Task Scheduler mặc định chạy ở `C:\Windows\System32`, khi đó
  `python -m app...` không tìm thấy module và không đọc được `.env` — tác vụ hỏng mà không ai thấy.
  Tạo sẵn thư mục `backend\logs\` (đã nằm trong `.gitignore`) để giữ kết quả mỗi lần chạy — đây là vết
  duy nhất, vì lệnh không ghi `audit_logs`.
- **Linux (Cron):**
  ```bash
  0 2 * * * cd /duong/dan/backend && .venv/bin/python -m app.commands.don_du_lieu_khuon_mat >> /var/log/dau_retention.log 2>&1
  ```

---

## 24. Đo số liệu (Giai đoạn 2)

Phục vụ thu thập số liệu thực nghiệm khoa học, tái lập được cho chương kiểm thử của khóa luận:
- Độ trễ nhận diện ($p50/p95$);
- Độ chính xác nhận diện (tỷ lệ nhận đúng, nhận nhầm, từ chối người thật, chặn người lạ);
- Tỷ lệ chặn các hình thức tấn công giả mạo (ảnh in, ảnh màn hình, video).

### 24.1. Cách bật ghi nhận số liệu
Mặc định hệ thống tắt hẳn ghi đo (`MEASURE_LOG_DIR=""`). Để bật, mở file `.env` ở thư mục `backend/` và cấu hình:

```env
MEASURE_LOG_DIR=../do_lieu
```

Khởi động lại backend. Khi có đường dẫn, máy chủ tự tạo thư mục nếu chưa có và tự động ghi các lượt nhận diện vào file `{MEASURE_LOG_DIR}/do_<YYYY-MM-DD>.csv` — ngày theo **giờ Việt Nam** (chia theo UTC sẽ cắt đôi buổi check-in sáng vì 0 giờ UTC là 7 giờ sáng VN); cột `thoi_diem` bên trong vẫn là UTC. Ghi lỗi (thư mục không ghi được, đĩa đầy) không làm hỏng request và chỉ cảnh báo một lần trong log. Khi để trống, module ghi đo thoát ngay ở dòng đầu, không mở file, không làm chậm request.

### 24.2. Ý nghĩa các cột trong file CSV đo tự động
File CSV gồm 11 cột (từ N7; file cũ 9 cột thiếu hai cột cuối vẫn tổng hợp được):
`thoi_diem,loai,session_id,outcome,challenge_type,latency_ms,server_ms,client_rtt_prev_ms,similarity_score,nguon,huong`

- `thoi_diem`: Thời điểm xử lý theo chuẩn ISO 8601 UTC.
- `loai`: Phân loại lượt đo (`RECOGNIZE` hoặc `LIVENESS`).
- `session_id`: ID phiên check-in (chỉ có ở `RECOGNIZE`, với `LIVENESS` để trống).
- `outcome`: Kết quả xử lý (`ACCEPTED`, `CHALLENGE_PENDING`, `LIVENESS_FAILED`, v.v.).
- `challenge_type`: Loại thử thách cử động nếu có (`BLINK`, `TURN_LEFT`, `TURN_RIGHT`).
- `latency_ms`: Thời gian xử lý thuần trong service (giải mã ảnh, chạy mô hình AI YuNet/SFace/MediaPipe, truy vấn cơ sở dữ liệu).
- `server_ms`: Tổng thời gian thực thi của cả hàm endpoint (từ lúc router FastAPI nhận request tới khi chuẩn bị trả response).
- `client_rtt_prev_ms`: Thời gian khứ hồi (Round-Trip Time) của **lượt trước** do trình duyệt đo bằng `performance.now()`. Trình duyệt gửi lên qua header `X-Client-Rtt-Ms` ở lượt kế tiếp; lượt đầu tiên hoặc khi có lỗi mạng sẽ để trống.
- `similarity_score`: Điểm tương đồng Cosine chuẩn hóa trong khoảng $[0, 1]$ (để trống nếu không có).
- `nguon`: Nơi gửi khung hình — `LAPTOP` (màn MH-23 của người quản lý) hoặc `TRAM:<tên trạm> (<6 ký tự đầu id trạm>)`; để trống ở `LIVENESS`.
- `huong`: `IN` / `OUT` — hướng của trạm (với trạm điện thoại lấy từ trạm, không lấy từ body).

Nếu file của ngày hôm đó đã có với tiêu đề 9 cột cũ, các dòng mới ghi sang `do_<YYYY-MM-DD>_v2.csv` để không lẫn hai kiểu dòng.

> **Cam kết bảo vệ quyền riêng tư:** File đo tự động **tuyệt đối không lưu ảnh, không chuỗi base64, không vector đặc trưng khuôn mặt, không họ tên, email hay id người dùng**. Thư mục `do_lieu/` đã được cấu hình trong `.gitignore` để không đưa lên git.

### 24.3. Các lệnh tổng hợp số liệu

#### 1. Lệnh tổng hợp độ trễ từ file CSV đo tự động:
```powershell
python -m app.commands.tong_hop_do_tre <duong_dan_file.csv> [--loai RECOGNIZE|LIVENESS]
```
Lệnh sẽ in:
- Tổng số lượt đo;
- Số lượt và tỷ lệ phần trăm theo từng `outcome`;
- Với mỗi chỉ số `latency_ms`, `server_ms`, `client_rtt_prev_ms`: số mẫu hợp lệ, phân vị $p50$, phân vị $p95$ (tính theo phương pháp nearest-rank) và giá trị lớn nhất ($max$).
- File có cột `nguon`: thêm bảng `server_ms` **theo nguồn** và **theo số nguồn gửi chồng thời gian** (1 / 2 / 3 nguồn). Backend chạy mô hình tuần tự nên bảng sau cho thấy nhiều trạm làm mỗi lượt chậm đi bao nhiêu (docs/09 mục 3.3).

Trước buổi tập dượt / sự kiện thật, chạy `python -m app.commands.kiem_tra_tap_duot` để kiểm CSDL, ghi số liệu, mô hình, địa chỉ mã QR (xem `docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md`).

#### 2. Lệnh tổng hợp từ bảng ghi tay thực địa:
Các file bảng ghi tay mẫu đặt tại `docs/do-so-lieu/`:
- `docs/do-so-lieu/mau_do_chinh_xac.csv` (các cột: `luot,nguoi_that,ket_qua,nhan_la,so_giay,ghi_chu`)
- `docs/do-so-lieu/mau_chong_gia_mao.csv` (các cột: `luot,loai_tan_cong,nguoi_bi_gia,ket_qua_cuoi,outcome_cuoi,ghi_chu`)

> **Lưu ý bảng ghi tay:** Chỉ dùng mã tình nguyện viên (ví dụ `TNV01`, `TNV02`...) hoặc `LA` (người lạ chưa đăng ký khuôn mặt), không ghi thông tin cá nhân.
>
> **Điền bằng Excel được:** chép file mẫu vào `do_lieu/` rồi mở bằng Excel. Lệnh đọc được cả file Excel lưu lại (có BOM, dấu phân cách `;`, số thập phân `1,25` của Windows tiếng Việt). Cột `ket_qua` phải là một outcome nhận diện (`ACCEPTED`, `LOW_CONFIDENCE`, `NO_FACE`…) hoặc `HET_GIO`; gõ sai sẽ bị báo kèm số dòng.

Tổng hợp độ chính xác:
```powershell
python -m app.commands.tong_hop_bang_tay chinh-xac <file_ghi_tay.csv>
```
Lệnh sẽ thống kê số lượt và tỷ lệ của 4 trường hợp:
- Nhận đúng (`nguoi_that != LA` và `nhan_la == nguoi_that`);
- Nhận nhầm người (`nhan_la != -` và `nhan_la != nguoi_that` - in danh sách cảnh báo chi tiết từng lượt);
- Người thật bị từ chối (`nguoi_that != LA` và `nhan_la == -`);
- Người lạ bị chặn (`nguoi_that == LA` và `nhan_la == -`);
- Phân vị $p50/p95$ của thời gian nhận diện (`so_giay`).

Tổng hợp tỷ lệ chặn giả mạo:
```powershell
python -m app.commands.tong_hop_bang_tay gia-mao <file_ghi_tay.csv>
```
Lệnh sẽ thống kê tỷ lệ bị chặn (`BI_CHAN`) theo từng hình thức tấn công (`ANH_IN`, `ANH_MAN_HINH`, `VIDEO`) và tổng chung toàn bộ các đợt thử nghiệm.
Dòng sai định dạng sẽ được cảnh báo số dòng cụ thể và tự động bỏ qua để lệnh chạy trọn vẹn.

#### 3. Lệnh đo độ giống giữa các hồ sơ:
```powershell
python -m app.commands.do_nguong_trung
```
Lệnh đo phân bố độ tương đồng cosine giữa mọi cặp hồ sơ khuôn mặt (`ACTIVE` và `PENDING_VERIFICATION`) của các tài khoản khác nhau trong cơ sở dữ liệu. Số liệu này dùng để chốt cấu hình ngưỡng kiểm trùng hồ sơ `FACE_DUPLICATE_THRESHOLD` sau buổi đo.
- **Ý nghĩa & Thống kê:** Số hồ sơ hợp lệ (bỏ qua hồ sơ lỗi), tổng số cặp so sánh, phân bố độ giống (`thấp nhất`, `p50`, `p95`, `p99`, `cao nhất`) và số cặp đạt các mốc ngưỡng thử nghiệm (0.363, 0.40, 0.45, 0.50, 0.55, 0.60).
- **Cách đọc số để chốt ngưỡng:** Chọn giá trị cao hơn `max` của các cặp khác người một khoảng an toàn, và không nhỏ hơn `FACE_MATCH_THRESHOLD` (nhỏ hơn thì ứng dụng không khởi động). Ngưỡng cao thì ít hồ sơ bị đưa oan về "Chờ xác minh", nhưng dễ bỏ sót một người gửi cùng khuôn mặt vào tài khoản thứ hai. Lệnh này chỉ đo cặp khác người, nên không cho biết mức bỏ sót đó.
- **Câu lưu ý:** *"Lưu ý: số này chỉ có nghĩa khi mỗi người chỉ có một hồ sơ. Một người có hai tài khoản sẽ làm lệch kết quả."*
- **Cam kết quyền riêng tư & An toàn:** Lệnh chỉ đọc dữ liệu (`SELECT`), tuyệt đối không sửa đổi CSDL, không ghi file, và không in bất kỳ thông tin định danh nào (ID, họ tên, email, MSSV hay vector đặc trưng).



---

## 25. Đăng ký sự kiện qua link / mã QR (docs/05 v0.3)

Người quản lý phát link `…/dk/<id sự kiện>` (kèm mã QR). **Không có mã email**:
- **Người của trường**: dùng chung biểu mẫu. Email trùng tài khoản trường và họ tên khớp thì ghi đăng ký vào tài khoản đó, không cấp phiên (không đăng nhập hộ). Đã đăng nhập thì bấm Đăng ký, không qua biểu mẫu.
- **Khách**: điền biểu mẫu là đăng ký xong; hệ thống tạo tài khoản khách (`is_guest`) và cấp phiên để gửi ảnh
  ngay. Ảnh của khách **luôn "Chờ xác minh"** (lý do `GUEST`), kể cả chụp trực tiếp — người quản lý đối chiếu
  giấy tờ ở lần check-in đầu (BR-36), thay cho mã email trong việc chặn "gửi mặt mình dưới tên người khác".

| Endpoint | Quyền | Mô tả |
|---|---|---|
| `POST /api/public/events/{id}/guest-registrations` | Công khai | Biểu mẫu khách (họ tên, email, đơn vị, SĐT không bắt buộc). Email mới → tạo tài khoản khách + đăng ký + phiên. Email khách đã có → ghi đăng ký, **không** cấp phiên. Email của tài khoản trường + họ tên khớp → ghi đăng ký vào tài khoản đó, **không** cấp phiên; họ tên không khớp → 422. Sự kiện nội bộ chỉ nhận tài khoản trường. Giới hạn `GUEST_REGISTRATION_IP_LIMIT` lượt / IP. |
| `POST /api/auth/set-password` | Đã đăng nhập | Đặt mật khẩu lần đầu (không hỏi mật khẩu cũ). Khách đặt mật khẩu rồi vẫn là khách. |

