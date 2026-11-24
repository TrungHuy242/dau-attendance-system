# Don du lieu sot cua lan tap demo truoc o SK-<nam>-001, chay TRUOC seed. Chi dung: CSDL Docker cuc bo, hoac
# Neon cong khai KHI NGUOI DUNG DONG Y. Khong xoa tai khoan, khong dung ho so khuon mat.
#   docker compose -f deploy/docker-compose.local.yml exec -T app python - < backend/app/commands/don_demo.py
# (doc tu stdin de chay duoc ca tren container cu chua co tep nay), hoac python -m app.commands.don_demo.
# Xem docs/KICH_BAN_DEMO_BAN_TO_CHUC.md muc 0.1.
from sqlalchemy import delete, select, update

from app.core.time import utcnow
from app.db.session import SessionLocal
from app.models.event import Event
from app.models.event_invitation import EventInvitation
from app.models.registration import Registration
from app.models.user import User

# Hai luot dang ky seed tao san (seed.py mau_registrations) — giu lai; luot dang ky them trong luc tap thi xoa.
GIU = {"sv.2100000001@dau.edu.vn", "khach01@truong-ngoai.test"}


def don_demo() -> None:
    db = SessionLocal()
    try:
        # Cung cach tinh nam voi seed.py, de khop dung ma SK-<nam>-001.
        ma = f"SK-{utcnow().year}-001"
        ev = db.execute(select(Event).where(Event.code == ma)).scalar_one_or_none()
        if ev is None:
            print(f"Chua co {ma} — chay seed la du.")
            return
        id_giu = db.execute(select(User.id).where(User.email.in_(GIU))).scalars().all()
        km = db.execute(delete(EventInvitation).where(EventInvitation.event_id == ev.id)).rowcount
        dk = db.execute(
            delete(Registration).where(Registration.event_id == ev.id, Registration.participant_id.not_in(id_giu))
        ).rowcount
        dy = db.execute(
            update(Registration)
            .where(Registration.event_id == ev.id)
            .values(contact_consent=False, contact_consented_at=None)
        ).rowcount
        db.commit()
        print(f"Da don {ma}: {km} khach moi, {dk} luot dang ky them, bo dong y lien he o {dy} luot giu lai.")
        print("Phien check-in va bien nhan qua: seed xoa. Chay seed ngay sau lenh nay.")
    finally:
        db.close()


if __name__ == "__main__":
    don_demo()
