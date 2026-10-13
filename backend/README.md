# Backend — Hệ thống Quản lý sự kiện và Điểm danh Sự kiện khuôn mặt tại DAU

Backend xây dựng bằng FastAPI, PostgreSQL (SQLAlchemy 2.0 + Alembic) phục vụ hệ thống điểm danh người tham gia sự kiện bằng nhận diện khuôn mặt.

## 1. Cài đặt môi trường

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
## 2. Cấu hình CSDL
Sao chép .env.example thành .env và điền thông tin kết nối CSDL PostgreSQL:

powershell
cp .env.example .env    

## 3. Khởi chạy Server Dev

powershell
uvicorn app.main:app --reload --port 8000

API Docs (Swagger UI): http://localhost:8000/api/docs
Health check: http://localhost:8000/api/health

## 4. Quản lý Migration (Alembic)

powershell
# Xem phiên bản hiện tại
alembic current
# Tạo migration mới khi có thay đổi model
alembic revision --autogenerate -m "ten_migration"
# Nâng cấp database lên bản mới nhất
alembic upgrade head

## 5. Chạy Test

powershell
pytest -v

---

#### 2. Commit Git
Tại thư mục gốc `D:\TrungHuy\DOANTN`, bạn mở terminal và chạy:
```powershell
git status
git add backend/
git commit -m "feat(backend): khoi tao nen mong backend, ket noi csdl, chuan hoa loi va health check"
git rev-parse --short HEAD
