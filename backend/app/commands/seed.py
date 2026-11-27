"""Lệnh tạo dữ liệu người dùng mẫu ban đầu (Seed Data).

Từ chối chạy khi ENVIRONMENT=production — trừ bản demo công khai (DEMO_DEPLOY=true), và khi đó bắt buộc
SEED_ADMIN_PASSWORD dài ít nhất 12 ký tự cho tài khoản Admin. Chạy lại nhiều lần an toàn không trùng lặp.
"""

import sys
from datetime import timedelta
from typing import List, Optional

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.core.config import settings
from app.core.security import hash_password
from app.core.time import utcnow
from app.db.session import SessionLocal
from app.models.event import (
    AUDIENCE_INTERNAL,
    AUDIENCE_PUBLIC,
    VENUE_TYPE_INDOOR,
    VENUE_TYPE_OUTDOOR,
    Event,
)
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.registration import Registration
from app.schemas.registration_form import RegistrationFormConfig
from app.services.bieu_mau_dang_ky import chuan_bi_cau_hinh_moi
from app.models.session import CheckinSession
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

# Dữ liệu GIẢ (CLAUDE.md mục 9): tên giả, không số điện thoại thật, đơn vị ngoài trường là tên giả.
MAU_USERS = [
    {
        "email": "admin@dau.edu.vn",
        "full_name": "Quản trị viên Hệ thống",
        "roles": [ROLE_ADMIN],
        "organization": "Trường Đại học Kiến trúc Đà Nẵng",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "quanly.nguyen@dau.edu.vn",
        "full_name": "Nguyễn Quản Lý",
        "roles": [ROLE_PARTICIPANT, ROLE_ORGANIZER],
        "organization": "Khoa Công nghệ thông tin",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    # Ban to chuc (docs/08, T7): hai can bo GIA lam thanh vien cua SK-<nam>-001 — xem MAU_THANH_VIEN.
    {
        "email": "quanly.vanhanh@dau.edu.vn",
        "full_name": "Trần Văn Vận Hành",
        "roles": [ROLE_PARTICIPANT, ROLE_ORGANIZER],
        "organization": "Khoa Công nghệ thông tin",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "quanly.moikhach@dau.edu.vn",
        "full_name": "Lê Thị Mời Khách",
        "roles": [ROLE_PARTICIPANT, ROLE_ORGANIZER],
        "organization": "Phòng Công tác sinh viên",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "sv.2100000001@dau.edu.vn",
        "full_name": "Trần Sinh Viên",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Kiến trúc",
        "student_code": "2100000001",
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "khach01@truong-ngoai.test",
        "full_name": "Lê Khách Mời",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Trường Đại học Giả lập (khách ngoài trường)",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
        # Khach ngoai truong THAT su: bi khoa o su kien noi bo (BR-06), anh gui len luon "Cho xac minh" (GUEST),
        # man Qua / Danh sach lien he ghi "Khach". Thieu co nay thi hien "Tai khoan truong" (T7, 15/11/2026).
        "is_guest": True,
    },
    {
        "email": "khoa.taikhoan@dau.edu.vn",
        "full_name": "Phạm Bị Khóa",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Xây dựng",
        "student_code": "2100000099",
        "phone": None,
        "email_verified": True,
        "is_active": False,  # Bị khóa tài khoản
        "must_change_password": False,
    },
    {
        "email": "tamthoi.doimatkhau@dau.edu.vn",
        "full_name": "Hoàng Mật Khẩu Tạm",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Đô thị",
        "student_code": "2100000088",
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": True,  # Bắt buộc đổi mật khẩu
    },
    {
        # Đúng dạng trường cấp (docs/06): đăng nhập bằng MSSV, mật khẩu ban đầu = MSSV, bắt đổi lần đầu.
        # Tên và MSSV GIẢ.
        "email": "an_2251220001@dau.edu.vn",
        "full_name": "Lê Văn An",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Kiến trúc",
        "student_code": "2251220001",
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": True,
        "password": "2251220001",
    },
]


ADMIN_PASSWORD_MIN_LEN = 12


# Bieu mau mau cho SK-<nam>-BM (docs/09 muc 4) — dang camelCase nhu FE gui len, qua dung ham luu cua may chu.
BIEU_MAU_MAU = {
    "fields": {"studentCode": "REQUIRED", "className": "REQUIRED", "faculty": "OPTIONAL", "major": "OFF",
               "position": "OFF", "club": "OFF"},
    "questions": [
        {"id": "q1", "type": "SINGLE", "label": "Bạn đã từng tham gia giao lưu quốc tế chưa?", "required": True,
         "options": ["Rồi", "Chưa"], "allowOther": False, "hidden": False},
        {"id": "q2", "type": "MULTI", "label": "Ngôn ngữ bạn có thể giao tiếp", "required": True,
         "options": ["Tiếng Anh", "Tiếng Hàn", "Tiếng Nhật"], "allowOther": True, "hidden": False},
        {"id": "q3", "type": "PARAGRAPH", "label": "Câu hỏi bạn muốn gửi tới chương trình", "required": False,
         "options": [], "allowOther": False, "hidden": False},
    ],
    "thankYou": "Kết quả tuyển chọn sẽ được thông báo qua email. Hẹn gặp bạn tại chương trình!",
}


def _bieu_mau(cu: Optional[dict], cau_hinh: Optional[dict]) -> Optional[dict]:
    """Dang luu cua bieu mau (dat version) — cung ham may chu dung khi tao / sua su kien."""
    if cau_hinh is None:
        return None
    return chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(cau_hinh), co_dang_ky=False)


def seed_data() -> None:
    """Tạo dữ liệu người dùng và sự kiện mẫu vào database."""
    if settings.ENVIRONMENT == "production" and not settings.DEMO_DEPLOY:
        print("LỖI: Tuyệt đối không chạy lệnh seed dữ liệu trong môi trường production!")
        sys.exit(1)
    mk_admin = settings.SEED_ADMIN_PASSWORD or ""
    if settings.DEMO_DEPLOY and len(mk_admin) < ADMIN_PASSWORD_MIN_LEN:
        print(f"LỖI: Bản demo công khai cần SEED_ADMIN_PASSWORD dài ít nhất {ADMIN_PASSWORD_MIN_LEN} ký tự cho Admin.")
        sys.exit(1)

    db: Session = SessionLocal()
    hashed_pwd = hash_password("123456")
    hashed_admin = hash_password(mk_admin) if mk_admin else hashed_pwd

    try:
        so_luong_moi = 0
        so_luong_cap_nhat = 0

        for item in MAU_USERS:
            if ROLE_ADMIN in item["roles"]:
                mat_khau = hashed_admin
            else:
                mat_khau = hash_password(item["password"]) if "password" in item else hashed_pwd
            user = db.query(User).filter(User.email == item["email"]).first()
            if not user:
                user = User(
                    email=item["email"],
                    full_name=item["full_name"],
                    hashed_password=mat_khau,
                    roles=item["roles"],
                    organization=item["organization"],
                    student_code=item["student_code"],
                    phone=item["phone"],
                    email_verified=item["email_verified"],
                    is_active=item["is_active"],
                    must_change_password=item["must_change_password"],
                    is_guest=item.get("is_guest", False),
                    token_version=1,
                )
                db.add(user)
                so_luong_moi += 1
            else:
                user.full_name = item["full_name"]
                user.roles = item["roles"]
                user.organization = item["organization"]
                user.student_code = item["student_code"]
                user.phone = item["phone"]
                user.email_verified = item["email_verified"]
                user.is_active = item["is_active"]
                user.must_change_password = item["must_change_password"]
                user.is_guest = item.get("is_guest", False)
                user.hashed_password = mat_khau
                so_luong_cap_nhat += 1

        db.commit()
        print(f"Seed User hoàn tất! Thêm mới: {so_luong_moi}, Cập nhật: {so_luong_cap_nhat} tài khoản.")

        # Seed Sự kiện mẫu gán cho quanly.nguyen@dau.edu.vn
        organizer = db.query(User).filter(User.email == "quanly.nguyen@dau.edu.vn").first()
        if not organizer:
            print("LỖI: Không tìm thấy tài khoản quanly.nguyen@dau.edu.vn để tạo sự kiện mẫu.")
            return

        now = utcnow()
        year = now.year

        mau_events = [
            {
                "code": f"SK-{year}-001",
                "name": "Hội thảo Kiến trúc sinh thái và Đô thị bền vững",
                "description": "Diễn đàn trao đổi học thuật về các giải pháp thiết kế kiến trúc xanh và vật liệu thân thiện môi trường.",
                "starts_at": now + timedelta(minutes=15),
                "ends_at": now + timedelta(minutes=15) + timedelta(hours=2),
                # Hạn đăng ký = giờ kết thúc: chạy seed xong vẫn đăng ký được để demo check-in.
                "registration_deadline": now + timedelta(minutes=15) + timedelta(hours=2),
                "venue_name": "Hội trường A - Cơ sở 1",
                "venue_type": VENUE_TYPE_INDOOR,
                "capacity": 50,
                "audience": AUDIENCE_PUBLIC,
                "published_at": now - timedelta(days=1),
                # Bat qua de demo ban qua (docs/07 muc 3, buoc 4). Su kien mau khac giu mac dinh khong qua.
                "has_gifts": True,
                "gift_quantity": 30,
            },
            {
                "code": f"SK-{year}-002",
                "name": "Giải chạy Marathon Kiến trúc Mở rộng",
                "description": "Giải chạy truyền thống chào mừng ngày thành lập trường dành cho cán bộ giảng viên và sinh viên.",
                "starts_at": now + timedelta(days=3),
                "ends_at": now + timedelta(days=3) + timedelta(hours=4),
                "registration_deadline": now + timedelta(days=2),
                "venue_name": "Sân vận động ngoài trời",
                "venue_type": VENUE_TYPE_OUTDOOR,
                "capacity": 2,
                "audience": AUDIENCE_INTERNAL,
                "published_at": now - timedelta(days=2),
            },
            {
                "code": f"SK-{year}-003",
                "name": "Workshop Nhiếp ảnh Kiến trúc và Di sản",
                "description": "Lớp tập huấn kỹ năng chụp ảnh công trình và ghi nhận tư liệu di sản đô thị.",
                "starts_at": now + timedelta(days=5),
                "ends_at": now + timedelta(days=5) + timedelta(hours=3),
                "registration_deadline": now - timedelta(days=1),  # Hạn đăng ký đã qua từ hôm qua
                "venue_name": "Phòng triển lãm B2",
                "venue_type": VENUE_TYPE_INDOOR,
                "capacity": 30,
                "audience": AUDIENCE_PUBLIC,
                "published_at": now - timedelta(days=3),
            },
            {
                "code": f"SK-{year}-004",
                "name": "Tọa đàm Hướng nghiệp Kỹ sư Cầu đường và Công trình",
                "description": "Gặp gỡ đại diện các doanh nghiệp xây dựng hàng đầu, định hướng nghề nghiệp cho sinh viên năm cuối.",
                "starts_at": now + timedelta(days=7),
                "ends_at": now + timedelta(days=7) + timedelta(hours=3),
                "registration_deadline": now + timedelta(days=6),
                "venue_name": "Hội trường C",
                "venue_type": VENUE_TYPE_INDOOR,
                "capacity": 100,
                "audience": AUDIENCE_PUBLIC,
                "published_at": None,  # Bản nháp
            },
            {
                "code": f"SK-{year}-005",
                "name": "Triển lãm Đồ án Tốt nghiệp Kiến trúc K20",
                "description": "Trưng bày các đồ án tốt nghiệp xuất sắc của sinh viên ngành Kiến trúc công trình khóa 20.",
                "starts_at": now - timedelta(days=1, hours=4),
                "ends_at": now - timedelta(days=1),  # Đã kết thúc từ hôm qua
                "registration_deadline": now - timedelta(days=2),
                "venue_name": "Sảnh tòa nhà chính",
                "venue_type": VENUE_TYPE_INDOOR,
                "capacity": 200,
                "audience": AUDIENCE_PUBLIC,
                "published_at": now - timedelta(days=10),
            },
            {
                # N5 (docs/09 muc 4): su kien mau CO bieu mau dang ky, phong theo bieu mau giao luu quoc te that cua
                # truong (26/11). Ten / noi dung gia. Ngung "du thoi luong" 80 % (BR-66) de demo bao cao ra / vao.
                # Ma CO CHU, khong phai so: generate_event_code chi sinh SK-<nam>-<so>, nen ma nay khong bao gio trung
                # su kien nguoi dung tao tren ban cong khai (27/11: ma "SK-<nam>-006" da de nham mot su kien that).
                "code": f"SK-{year}-BM",
                "name": "Giao lưu sinh viên quốc tế — Robotics và Kiến trúc thông minh",
                "description": (
                    "Chương trình giao lưu với đoàn sinh viên trường đối tác.\n"
                    "**Quyền lợi:**\n"
                    "- Giấy chứng nhận tham gia\n"
                    "- Cộng điểm rèn luyện\n"
                    "**Lưu ý:** tham gia đủ thời lượng chương trình."
                ),
                "starts_at": now + timedelta(days=2),
                "ends_at": now + timedelta(days=2) + timedelta(hours=3),
                "registration_deadline": now + timedelta(days=1),
                "venue_name": "Phòng hội thảo quốc tế - Cơ sở 1",
                "venue_type": VENUE_TYPE_INDOOR,
                "capacity": 60,
                "audience": AUDIENCE_PUBLIC,
                "published_at": now - timedelta(hours=6),
                "min_presence_percent": 80,
                "registration_form": BIEU_MAU_MAU,
            },
        ]

        sk_moi = 0
        sk_cap_nhat = 0
        for ev_data in mau_events:
            event = db.query(Event).filter(Event.code == ev_data["code"]).first()
            if not event:
                event = Event(
                    code=ev_data["code"],
                    name=ev_data["name"],
                    description=ev_data["description"],
                    starts_at=ev_data["starts_at"],
                    ends_at=ev_data["ends_at"],
                    registration_deadline=ev_data["registration_deadline"],
                    venue_name=ev_data["venue_name"],
                    venue_type=ev_data["venue_type"],
                    capacity=ev_data["capacity"],
                    audience=ev_data["audience"],
                    published_at=ev_data["published_at"],
                    organizer_id=organizer.id,
                    has_gifts=ev_data.get("has_gifts", False),
                    gift_quantity=ev_data.get("gift_quantity"),
                    min_presence_percent=ev_data.get("min_presence_percent"),
                    registration_form=_bieu_mau(None, ev_data.get("registration_form")),
                )
                db.add(event)
                sk_moi += 1
            else:
                event.name = ev_data["name"]
                event.description = ev_data["description"]
                event.starts_at = ev_data["starts_at"]
                event.ends_at = ev_data["ends_at"]
                event.registration_deadline = ev_data["registration_deadline"]
                event.venue_name = ev_data["venue_name"]
                event.venue_type = ev_data["venue_type"]
                event.capacity = ev_data["capacity"]
                event.audience = ev_data["audience"]
                event.published_at = ev_data["published_at"]
                event.organizer_id = organizer.id
                event.has_gifts = ev_data.get("has_gifts", False)
                event.gift_quantity = ev_data.get("gift_quantity")
                event.min_presence_percent = ev_data.get("min_presence_percent")
                event.registration_form = _bieu_mau(event.registration_form, ev_data.get("registration_form"))
                sk_cap_nhat += 1

        db.commit()
        print(f"Seed Event hoàn tất! Thêm mới: {sk_moi}, Cập nhật: {sk_cap_nhat} sự kiện mẫu.")

        # Xóa phiên check-in cũ của các sự kiện mẫu (bản ghi điểm danh xóa theo CASCADE): chạy seed
        # ngay trước khi demo là quay về trạng thái "chưa mở phiên", kể cả sau nhiều lần chạy thử.
        ma_mau = [ev["code"] for ev in mau_events]
        id_mau = select(Event.id).where(Event.code.in_(ma_mau))
        so_phien = db.execute(delete(CheckinSession).where(CheckinSession.event_id.in_(id_mau))).rowcount
        # Bien nhan qua gan voi lan check-in vua xoa: giu lai thi demo ban qua bao "da nhan" cho nguoi chua den.
        so_qua = db.execute(delete(EventGiftReceipt).where(EventGiftReceipt.event_id.in_(id_mau))).rowcount
        db.commit()
        print(f"Đã xóa {so_phien} phiên check-in cũ và {so_qua} biên nhận quà của sự kiện mẫu.")

        # Seed thanh vien ban to chuc cua SK-<nam>-001 (Truong ban la quanly.nguyen, khong co dong thanh vien).
        mau_thanh_vien = [
            ("quanly.vanhanh@dau.edu.vn", EVENT_TEAM_OPERATIONS),
            ("quanly.moikhach@dau.edu.vn", EVENT_TEAM_GUESTS),
        ]
        sk_001 = db.query(Event).filter(Event.code == f"SK-{year}-001").first()
        tv_moi = 0
        for email_tv, nhom in mau_thanh_vien:
            tv = db.query(User).filter(User.email == email_tv).first()
            if not sk_001 or not tv:
                continue
            dong = (
                db.query(EventMember)
                .filter(EventMember.event_id == sk_001.id, EventMember.user_id == tv.id)
                .first()
            )
            if dong:
                dong.team = nhom
            else:
                db.add(EventMember(event_id=sk_001.id, user_id=tv.id, team=nhom, added_by_id=organizer.id, added_at=now))
                tv_moi += 1
        db.commit()
        print(f"Seed ban tổ chức hoàn tất! Thêm mới: {tv_moi} thành viên cho SK-{year}-001.")

        # Seed Registrations (Chức năng 6)
        mau_registrations = [
            (f"SK-{year}-001", "sv.2100000001@dau.edu.vn"),
            (f"SK-{year}-001", "khach01@truong-ngoai.test"),
            (f"SK-{year}-002", "sv.2100000001@dau.edu.vn"),
            (f"SK-{year}-002", "quanly.nguyen@dau.edu.vn"),
        ]
        reg_moi = 0
        for event_code, user_email in mau_registrations:
            ev = db.query(Event).filter(Event.code == event_code).first()
            usr = db.query(User).filter(User.email == user_email).first()
            if ev and usr:
                existing_reg = (
                    db.query(Registration)
                    .filter(
                        Registration.event_id == ev.id,
                        Registration.participant_id == usr.id,
                    )
                    .first()
                )
                if not existing_reg:
                    new_reg = Registration(
                        event_id=ev.id,
                        participant_id=usr.id,
                        registered_at=now,
                    )
                    db.add(new_reg)
                    reg_moi += 1
        db.commit()
        print(f"Seed Registration hoàn tất! Thêm mới: {reg_moi} lượt đăng ký mẫu.")
        print("Mật khẩu chung cho tài khoản mẫu là: 123456 — sinh viên đăng nhập bằng MSSV (vd. 2100000001); riêng 2251220001: mật khẩu là MSSV, bắt đổi lần đầu")
        if mk_admin:
            # Không in mật khẩu Admin ra log.
            print("Riêng Admin: mật khẩu lấy từ SEED_ADMIN_PASSWORD (không in ra đây).")
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()
