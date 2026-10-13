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

```powershell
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
