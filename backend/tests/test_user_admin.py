"""Bộ test tự động toàn diện cho Chức năng 4: Quản trị tài khoản và Nhật ký thao tác."""

from datetime import datetime, timedelta, timezone
from typing import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.models.audit_log import AuditLog
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

MUOI_MOT_TRUONG = {
    "id", "fullName", "email", "roles", "organization",
    "studentCode", "phone", "emailVerified", "isActive",
    "mustChangePassword", "createdAt",
}


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test.
    
    LƯU Ý QUAN TRỌNG:
    Bảng audit_logs có trigger PostgreSQL chặn DELETE, nên BẮT BUỘC dùng TRUNCATE!
    """
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


def tao_user(
    session_test: sessionmaker[Session],
    full_name: str = "Người Dùng Test",
    email: str = "user@dau.edu.vn",
    password: str = "password123",
    roles: list[str] | None = None,
    is_active: bool = True,
    must_change_password: bool = False,
) -> User:
    """Tạo người dùng mẫu trong database test."""
    with session_test() as s:
        user = User(
            full_name=full_name,
            email=email.strip().lower(),
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization="Khoa CNTT",
            student_code=None,
            phone=None,
            email_verified=True,
            is_active=is_active,
            must_change_password=must_change_password,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap_lay_token(client: TestClient, email: str, password: str = "password123") -> str:
    """Đăng nhập và lấy accessToken."""
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


# ===========================================================================
# 1. TEST LUỒNG CHUẨN MÀN HÌNH (CLAUDE.md mục 12)
# ===========================================================================
def test_luong_man_hinh_tim_kiem_khoa_va_kiem_tra_nhat_ky(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, full_name="Admin Hệ Thống", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user_target = tao_user(session_test, full_name="Trần Văn Cần Khóa", email="khoa@dau.edu.vn")
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. GET /users?search=...
    res_search = client.get("/api/users?search=Trần Văn Cần Khóa", headers=headers)
    assert res_search.status_code == 200
    items = res_search.json()["items"]
    assert len(items) == 1
    target_id = items[0]["id"]
    assert target_id == user_target.id

    # 2. Khóa tài khoản
    res_lock = client.post(
        f"/api/users/{target_id}/lock",
        headers=headers,
        json={"isActive": False, "reason": "Tài khoản có dấu hiệu vi phạm"},
    )
    assert res_lock.status_code == 200
    assert res_lock.json()["isActive"] is False

    # 3. GET /users thấy isActive: false
    res_check = client.get(f"/api/users/{target_id}", headers=headers)
    assert res_check.status_code == 200
    assert res_check.json()["isActive"] is False

    # 4. GET /audit-logs thấy đúng dòng nhật ký
    res_audit = client.get("/api/audit-logs?action=USER_LOCK", headers=headers)
    assert res_audit.status_code == 200
    logs = res_audit.json()["items"]
    assert len(logs) >= 1
    log = logs[0]
    assert log["action"] == "USER_LOCK"
    assert log["targetType"] == "User"
    assert log["targetId"] == target_id
    assert log["actorId"] == admin.id
    assert log["actorRole"] == "ADMIN"
    assert log["reason"] == "Tài khoản có dấu hiệu vi phạm"


# ===========================================================================
# 2. PHÂN QUYỀN TOÀN DIỆN CẢ 8 ENDPOINT
# ===========================================================================
def test_phan_quyen_tam_endpoint(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    organizer = tao_user(session_test, email="organizer@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, email="participant@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    target = tao_user(session_test, email="target@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org = dang_nhap_lay_token(client, organizer.email)
    token_part = dang_nhap_lay_token(client, participant.email)

    endpoints = [
        ("GET", "/api/users", None),
        ("POST", "/api/users", {"fullName": "Test Tạo", "email": "tao.moi@dau.edu.vn", "organization": "Khoa CNTT", "roles": ["PARTICIPANT"], "reason": "Tạo tài khoản thử"}),
        ("GET", f"/api/users/{target.id}", None),
        ("PATCH", f"/api/users/{target.id}", {"fullName": "Sửa Tên", "reason": "Cập nhật họ tên mới"}),
        ("POST", f"/api/users/{target.id}/lock", {"isActive": False, "reason": "Khóa tài khoản thử nghiệm"}),
        ("POST", f"/api/users/{target.id}/reset-password", {"reason": "Cấp lại mật khẩu thử nghiệm"}),
        ("POST", f"/api/users/{target.id}/organizer", {"grant": True, "reason": "Cấp quyền thử nghiệm"}),
        ("GET", "/api/audit-logs", None),
    ]

    for method, path, payload in endpoints:
        # A. Chưa đăng nhập -> 401
        res_no_auth = client.request(method, path, json=payload)
        assert res_no_auth.status_code == 401, f"Failed on {method} {path} (Expected 401)"

        # B. Người tham gia -> 403
        res_part = client.request(method, path, headers={"Authorization": f"Bearer {token_part}"}, json=payload)
        assert res_part.status_code == 403, f"Failed on {method} {path} (Expected 403)"

        # C. Người quản lý sự kiện -> 403
        res_org = client.request(method, path, headers={"Authorization": f"Bearer {token_org}"}, json=payload)
        assert res_org.status_code == 403, f"Failed on {method} {path} (Expected 403)"

        # D. Quản trị viên -> Thành công (200 hoặc 201)
        res_admin = client.request(method, path, headers={"Authorization": f"Bearer {token_admin}"}, json=payload)
        assert res_admin.status_code in (200, 201), f"Failed on {method} {path} for admin: {res_admin.text}"


# ===========================================================================
# 3. PHÂN TRANG VÀ SẮP XẾP AN TOÀN
# ===========================================================================
def test_phan_trang_va_sap_xep(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    # Tạo thêm 25 user
    for i in range(25):
        tao_user(session_test, full_name=f"Sinh Viên {i:02d}", email=f"sv{i:02d}@dau.edu.vn")

    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Trang 1 lấy 10 bản ghi
    res1 = client.get("/api/users?page=1&pageSize=10", headers=headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["total"] == 26  # 25 user + 1 admin
    assert len(data1["items"]) == 10
    ids_page_1 = {u["id"] for u in data1["items"]}

    # Trang 2 lấy 10 bản ghi tiếp theo
    res2 = client.get("/api/users?page=2&pageSize=10", headers=headers)
    assert res2.status_code == 200
    data2 = res2.json()
    assert len(data2["items"]) == 10
    ids_page_2 = {u["id"] for u in data2["items"]}

    # Không trùng nhau bất kỳ dòng nào
    assert ids_page_1.isdisjoint(ids_page_2)

    # pageSize 500 bị từ chối 400 (giới hạn 1-200)
    res_limit = client.get("/api/users?pageSize=500", headers=headers)
    assert res_limit.status_code == 400
    assert res_limit.json()["code"] == "VALIDATION_ERROR"

    # page < 1 bị từ chối 400
    res_page_0 = client.get("/api/users?page=0", headers=headers)
    assert res_page_0.status_code == 400

    # sort lạ bị chặn 400
    res_bad_sort = client.get("/api/users?sort=hack_column:asc", headers=headers)
    assert res_bad_sort.status_code == 400

    # sort sai chiều bị chặn 400
    res_bad_dir = client.get("/api/users?sort=fullName:sideways", headers=headers)
    assert res_bad_dir.status_code == 400


# ===========================================================================
# 4. TẠO HỘ VÀ MẬT KHẨU TẠM (BR-35)
# ===========================================================================
def test_tao_ho_va_mat_khau_tam(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Tạo tài khoản hộ
    res = client.post(
        "/api/users",
        headers=headers,
        json={
            "fullName": "Nguyễn Văn Tạo Hộ",
            # Cán bộ không có MSSV -> mật khẩu tạm ngẫu nhiên (BR-46). Có MSSV: xem test_tai_khoan_truong_cap.py.
            "email": "canbo.taoho@dau.edu.vn",
            "organization": "Khoa CNTT",
            "roles": ["PARTICIPANT"],
            "reason": "Tạo tài khoản cho sinh viên chuyển trường",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert MUOI_MOT_TRUONG.issubset(set(data.keys()))
    assert "temporaryPassword" in data
    temp_pass = data["temporaryPassword"]
    assert len(temp_pass) == 12
    # Không chứa ký tự dễ đọc nhầm (0/O, 1/l/I)
    assert not any(c in temp_pass for c in "0O1lI")
    assert data["studentCode"] is None
    assert data["emailVerified"] is True
    assert data["mustChangePassword"] is True

    # 2. Đăng nhập bằng mật khẩu tạm thành công
    res_login = client.post("/api/auth/login", json={"email": "canbo.taoho@dau.edu.vn", "password": temp_pass})
    assert res_login.status_code == 200
    user_token = res_login.json()["accessToken"]

    # 3. Dùng token này bị chặn PASSWORD_CHANGE_REQUIRED khi gọi route ngoài
    res_blocked = client.get("/api/users", headers={"Authorization": f"Bearer {user_token}"})
    assert res_blocked.status_code == 403
    assert res_blocked.json()["code"] == "PASSWORD_CHANGE_REQUIRED"

    # 4. GET /users và GET /audit-logs không chứa mật khẩu tạm
    res_users = client.get("/api/users", headers=headers)
    assert temp_pass not in str(res_users.json())
    res_audit = client.get("/api/audit-logs", headers=headers)
    assert temp_pass not in str(res_audit.json())

    # 5. Từ chối tạo hộ vai trò {PARTICIPANT, ORGANIZER} theo BR-35
    res_reject_org = client.post(
        "/api/users",
        headers=headers,
        json={
            "fullName": "Người Quản Lý Sai",
            "email": "org.sai@dau.edu.vn",
            "organization": "Đoàn trường",
            "roles": ["PARTICIPANT", "ORGANIZER"],
            "reason": "Tạo người quản lý trực tiếp",
        },
    )
    assert res_reject_org.status_code == 400
    assert res_reject_org.json()["details"]["roles"] == "Chọn vai trò"

    # 6. Email trùng trả 409
    res_dup = client.post(
        "/api/users",
        headers=headers,
        json={
            "fullName": "Trùng Email",
            "email": "canbo.taoho@dau.edu.vn",
            "organization": "Khoa CNTT",
            "roles": ["PARTICIPANT"],
            "reason": "Tạo trùng email sinh viên cũ",
        },
    )
    assert res_dup.status_code == 409
    assert res_dup.json()["code"] == "CONFLICT"


# ===========================================================================
# 5. CHẶN TỰ TÁC ĐỘNG LÊN CHÍNH MÌNH (422)
# ===========================================================================
def test_chan_tu_tac_dong_len_chinh_minh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # A. Tự khóa chính mình -> 422
    res_lock = client.post(
        f"/api/users/{admin.id}/lock",
        headers=headers,
        json={"isActive": False, "reason": "Tự khóa tài khoản của tôi"},
    )
    assert res_lock.status_code == 422
    assert res_lock.json()["code"] == "BUSINESS_RULE_VIOLATION"
    assert "Không khóa tài khoản của chính mình." in res_lock.json()["message"]

    # B. Tự cấp lại mật khẩu -> 422
    res_reset = client.post(
        f"/api/users/{admin.id}/reset-password",
        headers=headers,
        json={"reason": "Tự cấp lại mật khẩu"},
    )
    assert res_reset.status_code == 422
    assert "Không dùng chức năng cấp lại mật khẩu cho chính mình" in res_reset.json()["message"]

    # C. Tự đổi vai trò -> 422
    res_roles = client.patch(
        f"/api/users/{admin.id}",
        headers=headers,
        json={"roles": ["PARTICIPANT"], "reason": "Tự hạ vai trò thành viên"},
    )
    assert res_roles.status_code == 422
    assert "Không tự đổi vai trò của chính mình." in res_roles.json()["message"]

    # D. Tự đổi họ tên của mình thì được phép -> 200
    res_name = client.patch(
        f"/api/users/{admin.id}",
        headers=headers,
        json={"fullName": "Admin Mới Đổi Tên", "reason": "Đổi họ tên hiển thị"},
    )
    assert res_name.status_code == 200
    assert res_name.json()["fullName"] == "Admin Mới Đổi Tên"


# ===========================================================================
# 6. KHÓA TÀI KHOẢN VÀ CẤP LẠI MẬT KHẨU LÀM CHẾT PHIÊN CŨ NGAY LẬP TỨC
# ===========================================================================
def test_khoa_va_cap_lai_mat_khau_chet_phien_cu_ngay(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user_b = tao_user(session_test, email="user.b@dau.edu.vn", password="password123")

    token_admin = dang_nhap_lay_token(client, admin.email)
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    token_b = dang_nhap_lay_token(client, user_b.email, "password123")
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # B đang truy cập bình thường
    assert client.get("/api/auth/me", headers=headers_b).status_code == 200

    # 1. Admin khóa tài khoản B
    client.post(f"/api/users/{user_b.id}/lock", headers=headers_admin, json={"isActive": False, "reason": "Khóa tài khoản thử nghiệm"})

    # Phiên cũ của B chết ngay lập tức -> 401
    assert client.get("/api/auth/me", headers=headers_b).status_code == 401

    # 2. Mở khóa lại cho B
    client.post(f"/api/users/{user_b.id}/lock", headers=headers_admin, json={"isActive": True, "reason": "Mở khóa tài khoản"})

    # B đăng nhập lại lấy token mới
    token_b2 = dang_nhap_lay_token(client, user_b.email, "password123")
    headers_b2 = {"Authorization": f"Bearer {token_b2}"}
    assert client.get("/api/auth/me", headers=headers_b2).status_code == 200

    # 3. Admin cấp lại mật khẩu tạm cho B
    client.post(f"/api/users/{user_b.id}/reset-password", headers=headers_admin, json={"reason": "Cấp lại mật khẩu do quên"})

    # Token cũ token_b2 chết ngay lập tức do token_version đã tăng -> 401
    assert client.get("/api/auth/me", headers=headers_b2).status_code == 401


# ===========================================================================
# 7. CẤP VÀ THU QUYỀN NGƯỜI QUẢN LÝ SỰ KIỆN (ORGANIZER)
# ===========================================================================
def test_cap_va_thu_quyen_organizer(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user = tao_user(session_test, email="target.user@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # A. Thử cấp quyền cho ADMIN -> 422
    res_admin_target = client.post(
        f"/api/users/{admin.id}/organizer",
        headers=headers,
        json={"grant": True, "reason": "Thử cấp quyền cho admin"},
    )
    assert res_admin_target.status_code == 422
    assert "Tài khoản quản trị viên không kiêm vai trò khác." in res_admin_target.json()["message"]

    # B. Cấp quyền Organizer cho user thường -> 200
    res_grant = client.post(
        f"/api/users/{user.id}/organizer",
        headers=headers,
        json={"grant": True, "reason": "Cấp quyền quản lý sự kiện Khoa CNTT"},
    )
    assert res_grant.status_code == 200
    assert set(res_grant.json()["roles"]) == {"PARTICIPANT", "ORGANIZER"}

    # C. Đang có quyền mà cấp tiếp -> 409
    res_dup_grant = client.post(
        f"/api/users/{user.id}/organizer",
        headers=headers,
        json={"grant": True, "reason": "Cấp lại quyền đã có"},
    )
    assert res_dup_grant.status_code == 409
    assert "Tài khoản đã là người quản lý sự kiện." in res_dup_grant.json()["message"]

    # D. Thu quyền Organizer -> 200
    res_revoke = client.post(
        f"/api/users/{user.id}/organizer",
        headers=headers,
        json={"grant": False, "reason": "Thu quyền do hết nhiệm kỳ quản lý"},
    )
    assert res_revoke.status_code == 200
    assert res_revoke.json()["roles"] == ["PARTICIPANT"]

    # E. Chưa có quyền mà thu tiếp -> 409
    res_dup_revoke = client.post(
        f"/api/users/{user.id}/organizer",
        headers=headers,
        json={"grant": False, "reason": "Thu quyền khi chưa có"},
    )
    assert res_dup_revoke.status_code == 409
    assert "Tài khoản chưa có quyền người quản lý." in res_dup_revoke.json()["message"]


# ===========================================================================
# 8. KIỂM TRA LÝ DO THAO TÁC (REASON >= 5 KÝ TỰ)
# ===========================================================================
def test_kiem_tra_ly_do_thao_tac(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user = tao_user(session_test, email="user@dau.edu.vn", is_active=True)
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Lý do quá ngắn (dưới 5 ký tự)
    res_short = client.post(
        f"/api/users/{user.id}/lock",
        headers=headers,
        json={"isActive": False, "reason": " abc "},
    )
    assert res_short.status_code == 400
    assert res_short.json()["details"]["reason"] == "Nhập lý do, tối thiểu 5 ký tự"

    # Dữ liệu trong database không bị thay đổi
    with session_test() as s:
        u = s.get(User, user.id)
        assert u is not None and u.is_active is True


# ===========================================================================
# 9. TRIGGER POSTGRESQL VÀ TÍNH TOÀN VẸN GIAO DỊCH (APPEND-ONLY & ROLLBACK)
# ===========================================================================
def test_trigger_postgresql_append_only_va_atomic_transaction(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user = tao_user(session_test, email="user.target@dau.edu.vn")
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Tạo 1 hành động để sinh nhật ký
    res_lock = client.post(
        f"/api/users/{user.id}/lock",
        headers=headers,
        json={"isActive": False, "reason": "Khóa để kiểm tra trigger"},
    )
    assert res_lock.status_code == 200

    # 2. Thử chạy UPDATE trực tiếp bằng SQL trên database -> Trigger PostgreSQL phải chặn!
    with session_test() as s:
        with pytest.raises(Exception) as exc_update:
            s.execute(text("UPDATE audit_logs SET action = 'HACKED'"))
            s.commit()
        assert "append-only" in str(exc_update.value).lower()
        s.rollback()

    # 3. Thử chạy DELETE trực tiếp bằng SQL trên database -> Trigger PostgreSQL phải chặn!
    with session_test() as s:
        with pytest.raises(Exception) as exc_delete:
            s.execute(text("DELETE FROM audit_logs"))
            s.commit()
        assert "append-only" in str(exc_delete.value).lower()
        s.rollback()

    # 4. Kiểm tra tính toàn vẹn giao dịch: Nếu ghi nhật ký lỗi -> Thao tác rollback toàn bộ
    with patch("app.services.user_admin_service.log_action", side_effect=RuntimeError("Lỗi hệ thống ghi nhật ký")):
        with pytest.raises(RuntimeError):
            with session_test() as s:
                from app.schemas.admin import UserLockRequest
                from app.services.user_admin_service import lock_or_unlock_user
                lock_or_unlock_user(
                    db=s,
                    actor=admin,
                    user_id=user.id,
                    data=UserLockRequest(isActive=True, reason="Mở khóa thử nghiệm giao dịch"),
                )

    # Trạng thái user trong DB vẫn giữ nguyên giá trị cũ (vẫn là False, không bị đổi thành True)
    with session_test() as s:
        u = s.get(User, user.id)
        assert u is not None and u.is_active is False


# ===========================================================================
# 10. LỌC NHẬT KÝ THAO TÁC VÀ XỬ LÝ THỜI GIAN SAI ĐỊNH DẠNG
# ===========================================================================
def test_loc_nhat_ky_va_loi_dinh_dang_thoi_gian(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user = tao_user(session_test, email="user@dau.edu.vn")
    token = dang_nhap_lay_token(client, admin.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Tạo các hành động
    client.post(f"/api/users/{user.id}/lock", headers=headers, json={"isActive": False, "reason": "Lý do khóa tài khoản"})
    client.post(f"/api/users/{user.id}/lock", headers=headers, json={"isActive": True, "reason": "Lý do mở khóa tài khoản"})

    # Lọc action=USER_LOCK
    res_lock = client.get("/api/audit-logs?action=USER_LOCK", headers=headers)
    assert res_lock.status_code == 200
    for item in res_lock.json()["items"]:
        assert item["action"] == "USER_LOCK"

    # Lọc from sai định dạng -> 400
    res_bad_time = client.get("/api/audit-logs?from=khong-phai-ngay-gio", headers=headers)
    assert res_bad_time.status_code == 400
    assert res_bad_time.json()["code"] == "VALIDATION_ERROR"
    assert "from" in res_bad_time.json()["details"]


# ===========================================================================
# Sửa theo đánh giá chức năng 4
# ===========================================================================

def _admin_va_25_nguoi_trung_ten(session_test: sessionmaker[Session], client: TestClient) -> dict[str, str]:
    tao_user(session_test, full_name="Quản Trị", email="admin.pt@dau.edu.vn", roles=[ROLE_ADMIN])
    bam = hash_password("password123")
    with session_test() as s:
        for i in range(25):
            s.add(User(full_name="Trùng Tên", email=f"trung{i:02d}@vi-du.test", hashed_password=bam,
                       roles=[ROLE_PARTICIPANT], organization="K", email_verified=True))
        s.commit()
    return {"Authorization": f"Bearer {dang_nhap_lay_token(client, 'admin.pt@dau.edu.vn')}"}


def test_phan_trang_trung_gia_tri_sap_xep_khong_lap_khong_mat(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    for sort in ("fullName:asc", "fullName:desc", None):
        ids: list[str] = []
        for page in range(1, 6):
            params = {"search": "Trùng", "pageSize": 5, "page": page}
            if sort:
                params["sort"] = sort
            ids += [u["id"] for u in client.get("/api/users", headers=h, params=params).json()["items"]]
        assert len(ids) == 25 and len(set(ids)) == 25, sort


def test_tim_kiem_ky_tu_dai_dien_khop_nghia_den(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    assert client.get("/api/users", headers=h, params={"search": "%"}).json()["total"] == 0
    assert client.get("/api/users", headers=h, params={"search": "_"}).json()["total"] == 0
    assert client.get("/api/users", headers=h, params={"search": "trung0"}).json()["total"] == 10
    assert client.get("/api/audit-logs", headers=h, params={"search": "%"}).json()["total"] == 0


def test_loc_vai_tro_chi_nhan_3_vai_tro_va_kiem_co_chua(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    tao_user(session_test, email="ql.loc@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    for sai in ("KHONG_CO", "%", "participant"):
        res = client.get("/api/users", headers=h, params={"role": sai})
        assert res.status_code == 400, sai
        assert "role" in res.json()["details"]
    assert client.get("/api/users", headers=h, params={"role": "ORGANIZER"}).json()["total"] == 1
    assert client.get("/api/users", headers=h, params={"role": "PARTICIPANT"}).json()["total"] == 26
    assert client.get("/api/users", headers=h, params={"role": "ADMIN"}).json()["total"] == 1


def test_nhat_ky_ghi_nhan_la_email(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    nguoi = client.get("/api/users", headers=h, params={"search": "trung07"}).json()["items"][0]
    client.post(f"/api/users/{nguoi['id']}/lock", headers=h, json={"isActive": False, "reason": "Khoa thu nghiem"})
    log = client.get("/api/audit-logs", headers=h, params={"action": "USER_LOCK"}).json()["items"][0]
    assert log["targetId"] == nguoi["id"] and log["targetType"] == "User"
    assert log["targetLabel"] == "trung07@vi-du.test"


def test_tao_ho_trung_email_dong_thoi_ra_409_khong_500(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    body = {"fullName": "A", "email": "song.song@vi-du.test", "organization": "K", "roles": ["PARTICIPANT"], "reason": "tao ho thu"}
    # Giả lập yêu cầu kia chen vào giữa: bước kiểm trước không thấy trùng, nhưng database đã có email.
    tao_user(session_test, email="song.song@vi-du.test")
    with patch("app.services.user_admin_service.select") as gia_select:
        from sqlalchemy import select as that
        gia_select.side_effect = lambda *a, **k: that(User).where(User.id == "khong-ton-tai")
        res = client.post("/api/users", headers=h, json=body)
    assert res.status_code == 409
    assert res.json()["details"] == {"email": "Email đã tồn tại"}


def test_tu_sua_cung_tap_vai_tro_khac_thu_tu_khong_bi_chan(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="admin.ql@dau.edu.vn", roles=[ROLE_ADMIN])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, 'admin.ql@dau.edu.vn')}"}
    toi = client.get("/api/auth/me", headers=h).json()
    res = client.patch(f"/api/users/{toi['id']}", headers=h, json={"roles": ["ADMIN"], "fullName": "Tên Mới", "reason": "Đổi tên hiển thị"})
    assert res.status_code == 200
    assert res.json()["fullName"] == "Tên Mới"


def test_loc_nhat_ky_bat_buoc_mui_gio(client: TestClient, session_test: sessionmaker[Session]) -> None:
    h = _admin_va_25_nguoi_trung_ten(session_test, client)
    for sai in ("2026-10-01T00:00:00", "hom-qua"):
        res = client.get("/api/audit-logs", headers=h, params={"from": sai})
        assert res.status_code == 400 and res.json()["details"] == {"from": "Sai định dạng ngày giờ"}, sai
    assert client.get("/api/audit-logs", headers=h, params={"from": "2026-10-01T00:00:00+07:00"}).status_code == 200
    assert client.get("/api/audit-logs", headers=h, params={"to": "2026-10-01T00:00:00Z"}).status_code == 200
