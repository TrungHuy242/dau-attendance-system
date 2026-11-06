"""Kiểm thử lệnh đo phân bố độ giống giữa các hồ sơ khuôn mặt (Việc A2)."""

import uuid
from datetime import datetime, timezone
from typing import Generator, List

import numpy as np
import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

import app.commands.do_nguong_trung as do_nguong_trung
from app.commands.do_nguong_trung import (
    CAU_LUU_Y,
    lay_embeddings,
    main,
    tinh_phan_bo,
)
from app.core.security import hash_password
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceProfile,
)
from app.models.user import ROLE_PARTICIPANT, User


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session]) -> Generator[None, None, None]:
    """Dọn dẹp database test trước và sau mỗi test case."""
    def _don() -> None:
        with session_test() as s:
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM users"))
            s.commit()

    _don()
    yield
    _don()


# -------------------------------------------------------------------------
# Helper tạo vector và dữ liệu mẫu
# -------------------------------------------------------------------------

def make_vector(values: List[float]) -> bytes:
    """Tạo vector 128 chiều float32 dưới dạng bytes (512 bytes)."""
    arr = np.zeros(128, dtype=np.float32)
    for i, v in enumerate(values):
        arr[i] = v
    return arr.tobytes()


# A = (1, 0, 0, ...) -> norm 1.0
VEC_A = make_vector([1.0])
# B = (0, 1, 0, ...) -> norm 1.0 (trực giao với A)
VEC_B = make_vector([0.0, 1.0])
# C = (0.5, 0.5, 0.5, 0.5, 0, ...) -> norm 1.0; A.C = 0.5, B.C = 0.5
VEC_C = make_vector([0.5, 0.5, 0.5, 0.5])
# V_CHUA_CHUAN_HOA = (2.0, 0, 0, ...) -> norm 2.0; nếu không chuẩn hóa sẽ ra kết quả > 1.0
VEC_UNNORMALIZED = make_vector([2.0])
# Vector 128 chiều toàn 0
VEC_ZERO = np.zeros(128, dtype=np.float32).tobytes()

# Đầu ra đúng từng dòng của [A, B, C]: 3 cặp, điểm 0, 0.5, 0.5. So nguyên văn nên in thêm bất cứ thứ gì cũng đỏ.
MAU_DAU_RA_ABC = [
    "Phân bố độ giống giữa các hồ sơ khuôn mặt",
    "- Số hồ sơ: 3 (bỏ qua 0)",
    "- Số cặp: 3",
    "- Thấp nhất 0.0000 | p50 0.5000 | p95 0.5000 | p99 0.5000 | cao nhất 0.5000",
    "- Số cặp đạt ngưỡng:",
    "  0.363: 2 (66.67%)",
    "  0.40: 2 (66.67%)",
    "  0.45: 2 (66.67%)",
    "  0.50: 2 (66.67%)",
    "  0.55: 0 (0.00%)",
    "  0.60: 0 (0.00%)",
    CAU_LUU_Y,
]


def tao_user(
    db: Session,
    full_name: str = "Người Dùng Test",
    email: str | None = None,
    student_code: str | None = None,
) -> User:
    if email is None:
        email = f"user_{uuid.uuid4().hex[:8]}@dau.edu.vn"
    user = User(
        full_name=full_name,
        email=email.strip().lower(),
        hashed_password=hash_password("password123"),
        roles=[ROLE_PARTICIPANT],
        organization="Khoa Công nghệ Thông tin",
        student_code=student_code,
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def tao_ho_so(
    db: Session,
    user_id: str,
    status: str = FACE_PROFILE_ACTIVE,
    embedding: bytes | None = VEC_A,
    updated_at: datetime | None = None,
) -> FaceProfile:
    profile = FaceProfile(
        user_id=user_id,
        status=status,
        method="UPLOAD",
        embedding=embedding,
        version=1,
        has_consent=True,
        updated_at=updated_at,
    )
    db.add(profile)
    db.flush()
    return profile


# -------------------------------------------------------------------------
# 9 Test cases bắt buộc theo docs/KE_HOACH_ANTIGRAVITY.md
# -------------------------------------------------------------------------

def test_01_tinh_phan_bo_co_ban() -> None:
    """Tình huống 1: tinh_phan_bo([A, B, C]).

    Kỳ vọng: so_ho_so 3, so_cap 3, min 0.0, max 0.5, p50 0.5.
    Bắt lỗi nếu đổi k=1 thành k=0.
    """
    kq = tinh_phan_bo([VEC_A, VEC_B, VEC_C])
    assert kq["so_ho_so"] == 3
    assert kq["so_cap"] == 3
    assert kq["min"] == pytest.approx(0.0)
    assert kq["max"] == pytest.approx(0.5)
    assert kq["p50"] == pytest.approx(0.5)


def test_02_tinh_phan_bo_chuan_nguong() -> None:
    """Tình huống 2: tinh_phan_bo([A, C]), độ giống đúng bằng 0.5.

    Kỳ vọng: dat_nguong[0.50] là 1, dat_nguong[0.55] là 0.
    Bắt lỗi nếu đổi >= thành >.
    """
    kq = tinh_phan_bo([VEC_A, VEC_C])
    assert kq["so_cap"] == 1
    assert kq["dat_nguong"][0.50] == 1
    assert kq["dat_nguong"][0.55] == 0


def test_03_hai_vector_giong_het_va_chuan_hoa_do_dai() -> None:
    """Tình huống 3: Hai vector giống hệt nhau.

    Kỳ vọng: so_cap 1, max xấp xỉ 1.0, không có cặp một hồ sơ với chính nó.
    Dùng vector chưa chuẩn hóa (norm != 1) để bắt lỗi nếu bỏ phần chuẩn hóa độ dài.
    """
    kq = tinh_phan_bo([VEC_UNNORMALIZED, VEC_UNNORMALIZED])
    assert kq["so_cap"] == 1
    assert kq["max"] == pytest.approx(1.0, abs=1e-4)
    assert kq["min"] == pytest.approx(1.0, abs=1e-4)


def test_04_duoi_hai_ho_so() -> None:
    """Tình huống 4: [] và [A].

    Kỳ vọng: Không lỗi, so_cap 0, các chỉ số None, dat_nguong toàn 0.
    """
    for ds in ([], [VEC_A]):
        kq = tinh_phan_bo(ds)
        assert kq["so_cap"] == 0
        assert kq["min"] is None
        assert kq["p50"] is None
        assert kq["p95"] is None
        assert kq["p99"] is None
        assert kq["max"] is None
        assert all(so_luong == 0 for so_luong in kq["dat_nguong"].values())


def test_05_du_lieu_sai_dinh_dang_va_vector_zero() -> None:
    """Tình huống 5: [A, b'sai', vector toan 0].

    Kỳ vọng: so_ho_so 1, so_bo_qua 2, so_cap 0.
    """
    kq = tinh_phan_bo([VEC_A, b"sai_khong_du_512_bytes", VEC_ZERO])
    assert kq["so_ho_so"] == 1
    assert kq["so_bo_qua"] == 2
    assert kq["so_cap"] == 0
    assert kq["min"] is None
    assert kq["max"] is None


def test_06_lay_embeddings_loc_trang_thai(session_test: sessionmaker[Session]) -> None:
    """Tình huống 6: CSDL có đủ ACTIVE, PENDING_VERIFICATION, DISABLED, NOT_ENROLLED,

    và một ACTIVE có embedding rỗng.
    Kỳ vọng: lay_embeddings trả đúng 2 phần tử (bắt lỗi nếu bỏ lọc trạng thái).
    """
    with session_test() as db:
        u1 = tao_user(db, full_name="User 1")
        tao_ho_so(db, u1.id, status=FACE_PROFILE_ACTIVE, embedding=VEC_A)

        u2 = tao_user(db, full_name="User 2")
        tao_ho_so(db, u2.id, status=FACE_PROFILE_PENDING_VERIFICATION, embedding=VEC_B)

        u3 = tao_user(db, full_name="User 3")
        tao_ho_so(db, u3.id, status=FACE_PROFILE_DISABLED, embedding=VEC_C)

        u4 = tao_user(db, full_name="User 4")
        tao_ho_so(db, u4.id, status=FACE_PROFILE_NOT_ENROLLED, embedding=VEC_A)

        u5 = tao_user(db, full_name="User 5")
        tao_ho_so(db, u5.id, status=FACE_PROFILE_ACTIVE, embedding=b"")

        db.commit()

        embs = lay_embeddings(db)
        assert len(embs) == 2
        assert set(embs) == {VEC_A, VEC_B}


def test_07_main_khong_lo_thong_tin_nhay_cam(
    session_test: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Tình huống 7: main() với dữ liệu có họ tên, email giả, đọc qua capsys.

    Kỳ vọng: Đầu ra không chứa id, email, họ tên, MSSV; đúng từng dòng của mẫu, nên cũng không có vector.
    BẮT BUỘC: monkeypatch SessionLocal -> session_test.
    """
    secret_name_1 = "Nguyen Van Bi Mat 01"
    secret_email_1 = "bimat01@dau.edu.vn"
    secret_mssv_1 = "2251229901"

    secret_name_2 = "Tran Thi Rieng Tu 02"
    secret_email_2 = "riengtu02@dau.edu.vn"
    secret_mssv_2 = "2251229902"

    with session_test() as db:
        u1 = tao_user(db, full_name=secret_name_1, email=secret_email_1, student_code=secret_mssv_1)
        tao_ho_so(db, u1.id, status=FACE_PROFILE_ACTIVE, embedding=VEC_A)

        u2 = tao_user(db, full_name=secret_name_2, email=secret_email_2, student_code=secret_mssv_2)
        tao_ho_so(db, u2.id, status=FACE_PROFILE_ACTIVE, embedding=VEC_B)

        u3 = tao_user(db, full_name="Le Van Bi Mat 03")
        tao_ho_so(db, u3.id, status=FACE_PROFILE_ACTIVE, embedding=VEC_C)

        db.commit()
        u1_id = u1.id
        u2_id = u2.id

    monkeypatch.setattr(do_nguong_trung, "SessionLocal", session_test)
    main()

    out, _ = capsys.readouterr()

    # Kiểm tra không lộ danh tính
    assert u1_id not in out
    assert u2_id not in out
    assert secret_name_1 not in out
    assert secret_name_2 not in out
    assert secret_email_1 not in out
    assert secret_email_2 not in out
    assert secret_mssv_1 not in out
    assert secret_mssv_2 not in out

    # Đúng từng dòng của mẫu, câu lưu ý ở cuối
    assert out.splitlines() == MAU_DAU_RA_ABC


def test_08_main_duoi_hai_ho_so(
    session_test: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Tình huống 8: main() khi dưới 2 hồ sơ.

    Kỳ vọng: In câu chưa đủ dữ liệu, không ném lỗi, không in câu lưu ý.
    BẮT BUỘC: monkeypatch SessionLocal -> session_test.
    """
    monkeypatch.setattr(do_nguong_trung, "SessionLocal", session_test)
    main()

    out, _ = capsys.readouterr()
    assert "Chưa đủ dữ liệu: cần ít nhất 2 hồ sơ." in out
    assert CAU_LUU_Y not in out


def test_09_main_chi_doc_khong_doi_du_lieu(
    session_test: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Tình huống 9: Đọc user_id, status, updated_at, embedding trước và sau khi chạy main().

    Kỳ vọng: Không đổi gì.
    BẮT BUỘC: monkeypatch SessionLocal -> session_test.
    """
    fixed_time = datetime(2026, 10, 20, 10, 0, 0, tzinfo=timezone.utc)
    with session_test() as db:
        u1 = tao_user(db, full_name="User Alpha")
        tao_ho_so(db, u1.id, status=FACE_PROFILE_ACTIVE, embedding=VEC_A, updated_at=fixed_time)

        u2 = tao_user(db, full_name="User Beta")
        tao_ho_so(db, u2.id, status=FACE_PROFILE_PENDING_VERIFICATION, embedding=VEC_B, updated_at=fixed_time)

        db.commit()

        truoc = [
            (p.user_id, p.status, p.updated_at, p.embedding)
            for p in db.query(FaceProfile).order_by(FaceProfile.user_id).all()
        ]

    monkeypatch.setattr(do_nguong_trung, "SessionLocal", session_test)
    main()

    with session_test() as db:
        sau = [
            (p.user_id, p.status, p.updated_at, p.embedding)
            for p in db.query(FaceProfile).order_by(FaceProfile.user_id).all()
        ]

    assert truoc == sau


# -------------------------------------------------------------------------
# Test thêm khi chấm A2: các đường 9 test trên chưa bắt được
# -------------------------------------------------------------------------

def test_10_phan_vi_dung_thu_hang() -> None:
    """21 cặp thì nearest-rank cho p50 hạng 11, p95 hạng 20, p99 hạng 21, ba hạng khác nhau."""
    vectors = np.random.default_rng(7).normal(size=(7, 128)).astype(np.float32)
    kq = tinh_phan_bo([v.tobytes() for v in vectors])

    chuan = vectors.astype(np.float64)
    chuan /= np.linalg.norm(chuan, axis=1, keepdims=True)
    diem = sorted(float(chuan[i] @ chuan[j]) for i in range(7) for j in range(i + 1, 7))

    assert kq["so_cap"] == 21
    assert kq["p50"] == pytest.approx(diem[10])
    assert kq["p95"] == pytest.approx(diem[19])
    assert kq["p99"] == pytest.approx(diem[20])


def test_11_vector_hong_bi_bo_qua() -> None:
    """Vector sai độ dài (vẫn là bội của 4), chứa inf hoặc nan không được làm hỏng số của các cặp còn lại."""
    sai_do_dai = np.ones(127, dtype=np.float32).tobytes()
    co_inf = make_vector([float("inf")])
    co_nan = make_vector([float("nan")])

    kq = tinh_phan_bo([VEC_A, VEC_C, sai_do_dai, co_inf, co_nan])

    assert kq["so_ho_so"] == 2
    assert kq["so_bo_qua"] == 3
    assert kq["so_cap"] == 1
    assert kq["max"] == pytest.approx(0.5)


def test_12_main_loi_chi_in_ten_kieu_loi(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Nội dung lỗi CSDL có thể chứa chuỗi kết nối, nên chỉ được in tên kiểu lỗi và thoát mã 1."""

    class PhienHong:
        da_dong = False

        def query(self, *_cot: object) -> None:
            raise RuntimeError("noi-dung-bi-mat")

        def close(self) -> None:
            PhienHong.da_dong = True

    monkeypatch.setattr(do_nguong_trung, "SessionLocal", PhienHong)

    with pytest.raises(SystemExit) as thoat:
        main()

    out, err = capsys.readouterr()
    assert thoat.value.code == 1
    assert out == ""
    assert err.strip() == "LỖI: RuntimeError"
    assert PhienHong.da_dong
