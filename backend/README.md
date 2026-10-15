# Backend — Hệ thống điểm danh sự kiện bằng nhận diện khuôn mặt (DAU)

Backend xây dựng bằng FastAPI và PostgreSQL (SQLAlchemy 2 + Alembic, driver psycopg 3), phục vụ
frontend ở `../frontend`. Hợp đồng API (tên trường, mã lỗi, mã HTTP) phải khớp frontend:
`frontend/src/shared/schemas` và `frontend/src/mocks/handlers`.

## 1. Cài đặt môi trường

Cần Python 3.12 và PostgreSQL đang chạy trên máy.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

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
Không bao giờ commit `.env`.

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

Tạo các tài khoản mẫu ban đầu (admin, quản lý, sinh viên, khách ngoài trường, tài khoản bị khóa, mật khẩu tạm):
```powershell
python -m app.commands.seed
```

Lệnh từ chối chạy khi `ENVIRONMENT=production`; chạy lại nhiều lần không tạo trùng. Mật khẩu chung
`123456` (chỉ dùng khi phát triển). Tài khoản: `admin@dau.edu.vn` (quản trị viên),
`quanly.nguyen@dau.edu.vn` (người quản lý + người tham gia), `sv.2100000001@dau.edu.vn`,
`khach01@truong-ngoai.test`, `khoa.taikhoan@dau.edu.vn` (bị khóa),
`tamthoi.doimatkhau@dau.edu.vn` (bắt buộc đổi mật khẩu).

## 9. Xác thực (chức năng 2)

| Endpoint | Ghi chú |
|---|---|
| `POST /api/auth/login` | `{ email, password }` → `{ accessToken, user }` + cookie `refresh_token` (HttpOnly, Path=/api/auth) |
| `POST /api/auth/refresh` | Đọc cookie, cấp token + cookie mới; cookie hỏng → 401 và xóa cookie |
| `POST /api/auth/logout` | 204, xóa cookie |
| `GET /api/auth/me` | Người dùng đang đăng nhập |
| `POST /api/auth/change-password` | 204, tăng phiên bản token (mọi phiên cũ chết), xóa cookie |

Quy tắc nằm ở `app/services/auth_service.py`; dependency `get_current_user` / `require_roles` ở `app/api/deps.py`.

## 10. Tạo tài khoản & Xác nhận Email (Chức năng 3)

| Endpoint | Ghi chú |
|---|---|
| `POST /api/auth/register` | 201 `{ accessToken, user }` + cookie; vai trò luôn `PARTICIPANT` (trường `roles` gửi lên bị bỏ qua); MSSV tự suy từ `sv.<10 số>@<INTERNAL_EMAIL_DOMAIN>` |
| `POST /api/auth/verify-email/send` | 204; đã xác nhận → 409; trong thời gian chờ → 422 |
| `POST /api/auth/verify-email` | `{ code }` → 200 `user`; sai / hết hạn / quá số lần sai → 422 |

Quy tắc nằm ở `app/services/registration_service.py`. Mã được băm trước khi lưu, mỗi người tối đa
một mã (database có ràng buộc duy nhất). Thời hạn, độ dài, số lần sai, thời gian chờ nằm trong `.env`.

**Đọc mã xác nhận khi phát triển** (`MAILER_BACKEND=console`): mã được GHI LOG, tìm dòng này trong
cửa sổ đang chạy `uvicorn`:

```text
WARNING app.mailer: [DEV MAIL] Verification code for sv.2100000123@dau.edu.vn: 849201
```

- Dòng log chỉ gồm ký tự ASCII để luôn in được, kể cả khi đầu ra bị chuyển hướng (Windows cp1252).
- Gửi thư thất bại không làm hỏng việc tạo tài khoản (vẫn 201, lỗi ghi log); khi người dùng bấm
  "Gửi lại mã" mà thư hỏng thì báo lỗi 500 và không tính thời gian chờ.
- `MAILER_BACKEND=console` **bị chặn** khi `ENVIRONMENT=production` — server không khởi động, để mã
  xác nhận của người dùng thật không bao giờ nằm trong log. Gửi thư thật sẽ làm sau.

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
- **Bảng `audit_logs` Append-Only:** Có trigger PostgreSQL chặn hoàn toàn mọi lệnh `UPDATE` và `DELETE`. Dọn dẹp dữ liệu test bắt buộc dùng `TRUNCATE TABLE audit_logs CASCADE`.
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

