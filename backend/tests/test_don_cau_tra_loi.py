"""BR-86 (docs/09 mục 4.3): câu trả lời biểu mẫu đăng ký xóa cùng thời hạn lưu khách mời (INVITATION_RETENTION_MONTHS).

Sự kiện kết thúc quá hạn -> `form_answers` về NULL, lượt đăng ký vẫn còn; sự kiện còn trong hạn giữ nguyên; chạy thử
(dry-run) không đổi gì.
"""

from datetime import timedelta

from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.time import lui_thang, utcnow
from app.models.event import Event
from app.models.registration import Registration
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.invitation_retention_service import don_cau_tra_loi_het_han
from tests.test_ban_to_chuc import clean_db, tao_dang_ky, tao_su_kien, tao_user  # noqa: F401 — clean_db autouse

TRA_LOI = {"version": 1, "fields": {"studentCode": "2100000999"}, "answers": {"q1": "Rồi"}}


def _dat_ket_thuc(session_test: sessionmaker[Session], event_id: str, ket_thuc) -> None:
    with session_test() as s:
        e = s.get(Event, event_id)
        assert e is not None
        e.starts_at = ket_thuc - timedelta(hours=2)
        e.ends_at = ket_thuc
        e.registration_deadline = ket_thuc - timedelta(hours=3)
        s.commit()


def _gan_tra_loi(session_test: sessionmaker[Session], reg_id: str) -> None:
    with session_test() as s:
        r = s.get(Registration, reg_id)
        assert r is not None
        r.form_answers = TRA_LOI
        s.commit()


def test_don_cau_tra_loi_het_han(session_test: sessionmaker[Session]) -> None:
    now = utcnow()
    moc = lui_thang(now, settings.INVITATION_RETENTION_MONTHS)
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Giả", "sv@dau.edu.vn")
    cu = tao_su_kien(session_test, lead.id, name="Sự kiện cũ")
    moi = tao_su_kien(session_test, lead.id, name="Sự kiện còn hạn")
    _dat_ket_thuc(session_test, cu.id, moc - timedelta(days=1))
    _dat_ket_thuc(session_test, moi.id, moc + timedelta(days=1))
    r_cu = tao_dang_ky(session_test, cu.id, sv.id)
    r_moi = tao_dang_ky(session_test, moi.id, sv.id)
    _gan_tra_loi(session_test, r_cu.id)
    _gan_tra_loi(session_test, r_moi.id)

    with session_test() as s:
        thu = don_cau_tra_loi_het_han(s, now, dry_run=True)
    assert (thu.so_luot, thu.event_ids, thu.dry_run) == (1, [cu.id], True)
    with session_test() as s:
        assert s.get(Registration, r_cu.id).form_answers == TRA_LOI  # dry-run không đổi

    with session_test() as s:
        kq = don_cau_tra_loi_het_han(s, now)
    assert kq.so_luot == 1
    with session_test() as s:
        con_cu = s.get(Registration, r_cu.id)
        assert con_cu is not None and con_cu.form_answers is None  # lượt đăng ký còn, câu trả lời mất
        assert s.get(Registration, r_moi.id).form_answers == TRA_LOI
    # Chạy lại: không còn gì để dọn
    with session_test() as s:
        assert don_cau_tra_loi_het_han(s, now).so_luot == 0
