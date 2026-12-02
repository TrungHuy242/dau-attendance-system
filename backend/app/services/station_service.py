"""Trạm camera ghép bằng mã QR (docs/09 mục 3, BR-70..BR-73).

Luồng: laptop (Trưởng ban / Nhóm Check-in) tạo trạm -> nhận MÃ GHÉP dùng một lần (10 phút) -> hiện thành QR ->
điện thoại quét, gửi mã lên `POST /stations/pair` -> nhận MÃ TRẠM. Mã trạm chỉ gọi được nhận diện của đúng phiên
đó, theo đúng hướng của trạm (BR-71). CSDL chỉ giữ BẢN BĂM SHA-256 của hai mã: lộ CSDL không lộ mã dùng được.

Mã trạm sai / đã gỡ trả 403 chứ không 401: frontend coi 401 là "phiên đăng nhập hết hạn" và đi làm mới token —
điện thoại không đăng nhập, không có gì để làm mới.
"""

import hashlib
import secrets
from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    ForbiddenException,
    NotFoundException,
    SessionClosedException,
    ValidationException,
)
from app.core.time import utcnow
from app.models.audit_log import ACTION_STATION_CREATE, ACTION_STATION_REVOKE, TARGET_TYPE_STATION
from app.models.event_member import EVENT_TEAM_OPERATIONS
from app.models.session import MOVEMENT_DIRECTION_OUT, SESSION_STATUS_CONFIRMED, SESSION_STATUS_OPEN, CheckinSession
from app.models.station import STATION_STATUS_ACTIVE, CheckinStation, trang_thai_tram
from app.models.user import User
from app.schemas.station import (
    StationCreateRequest,
    StationCreateResponse,
    StationLastResult,
    StationPairResponse,
    StationResponse,
    StationSelfResponse,
)
from app.services import khung_hinh_tram
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.ra_vao import MSG_CHI_CHECK_IN, tram_ra_con_mo
from app.services.session_service import tu_dong_dong_phien

MSG_MA_GHEP_SAI = "Mã ghép không hợp lệ hoặc đã được dùng — nhờ ban tổ chức tạo mã mới."
MSG_MA_GHEP_HET_HAN = "Mã ghép đã hết hạn — nhờ ban tổ chức tạo mã mới."
MSG_TRAM_SAI = "Trạm không hợp lệ — nhờ ban tổ chức tạo mã mới."
MSG_TRAM_DA_GO = "Trạm đã bị gỡ — nhờ ban tổ chức tạo mã mới."
MSG_PHIEN_XONG = "Phiên check-in đã xác nhận, không thêm trạm được nữa."


def _bam(ma: str) -> str:
    return hashlib.sha256(ma.encode("utf-8")).hexdigest()


def _ten_mac_dinh(db: Session, session_id: str, direction: str) -> str:
    da_co = db.query(CheckinStation).filter(CheckinStation.session_id == session_id).count()
    return f"{'Cửa ra' if direction == MOVEMENT_DIRECTION_OUT else 'Cửa vào'} · trạm {da_co + 1}"


def to_station_response(st: CheckinStation, now: Optional[datetime] = None) -> StationResponse:
    now = now or utcnow()
    trang_thai = trang_thai_tram(st, now)
    online = (
        trang_thai == STATION_STATUS_ACTIVE
        and st.last_seen_at is not None
        and (now - st.last_seen_at).total_seconds() <= settings.STATION_ONLINE_SECONDS
    )
    return StationResponse(
        id=st.id,
        session_id=st.session_id,
        direction=st.direction,
        label=st.label,
        status=trang_thai,
        online=online,
        created_by_name=st.created_by_name,
        created_at=st.created_at,
        pair_expires_at=st.pair_expires_at,
        paired_at=st.paired_at,
        last_seen_at=st.last_seen_at,
        revoked_at=st.revoked_at,
        last_result=_ket_qua_moi_nhat(st.id),
        has_frame=trang_thai == STATION_STATUS_ACTIVE and khung_hinh_tram.co_khung(st.id, now),
    )


def _ket_qua_moi_nhat(station_id: str) -> Optional[StationLastResult]:
    kq = khung_hinh_tram.lay_ket_qua(station_id)
    if kq is None:
        return None
    return StationLastResult(outcome=kq.outcome, full_name=kq.full_name, organization=kq.organization, at=kq.luc)


def che_do_chong_gia_mao(phien: CheckinSession, huong: str) -> str:
    """Chế độ chống giả mạo của cửa này: PASSIVE | ACTION | OFF (BR-74, BR-77)."""
    return phien.liveness_mode_out if huong == MOVEMENT_DIRECTION_OUT else phien.liveness_mode_in


def _to_self(st: CheckinStation, now: datetime) -> StationSelfResponse:
    phien = st.session
    su_kien = phien.event
    return StationSelfResponse(
        id=st.id,
        direction=st.direction,
        label=st.label,
        status=trang_thai_tram(st, now),
        event_code=su_kien.code,
        event_name=su_kien.name,
        ends_at=su_kien.ends_at,
        session_status=phien.status,
        liveness_mode=che_do_chong_gia_mao(phien, st.direction),
    )


def _phien_trong_pham_vi(db: Session, user: User, session_id: str, for_update: bool) -> CheckinSession:
    phien = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not phien:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    tu_dong_dong_phien(db, phien)
    # BR-73: chỉ Trưởng ban + Nhóm Check-in của ĐÚNG sự kiện (Nhóm Mời khách không quản lý camera).
    lay_su_kien_trong_pham_vi(db, phien.event_id, user, for_update=for_update, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,))
    return phien


def get_station_list_scope(db: Session, user: User, session_id: str) -> CheckinSession:
    """Kiểm người này xem được camera / trạm của phiên (Trưởng ban + Nhóm Check-in, BR-73) — dùng cho WebSocket."""
    return _phien_trong_pham_vi(db, user, session_id, for_update=False)


def create_station(db: Session, user: User, session_id: str, data: StationCreateRequest) -> StationCreateResponse:
    """Tạo trạm + mã ghép dùng một lần (BR-70). Trạm VÀO chỉ khi phiên đang mở; trạm RA thêm khung gia hạn."""
    phien = _phien_trong_pham_vi(db, user, session_id, for_update=True)
    now = utcnow()
    if phien.status == SESSION_STATUS_CONFIRMED:
        raise SessionClosedException(message=MSG_PHIEN_XONG)
    if data.direction == MOVEMENT_DIRECTION_OUT and not phien.checkout_enabled:
        raise BusinessRuleException(message=MSG_CHI_CHECK_IN)  # BR-79
    con_mo = phien.status == SESSION_STATUS_OPEN or (
        data.direction == MOVEMENT_DIRECTION_OUT and tram_ra_con_mo(phien.status, phien.event, now)
    )
    if not con_mo:
        raise SessionClosedException(message="Phiên check-in đã đóng, không thêm trạm được nữa.")

    ma_ghep = secrets.token_urlsafe(16)
    st = CheckinStation(
        session_id=phien.id,
        direction=data.direction,
        label=data.label or _ten_mac_dinh(db, phien.id, data.direction),
        pair_code_hash=_bam(ma_ghep),
        pair_expires_at=now + timedelta(minutes=settings.STATION_PAIR_TTL_MINUTES),
        created_by_id=user.id,
        created_by_name=user.full_name,
        created_at=now,
    )
    db.add(st)
    db.flush()
    log_action(
        db=db,
        actor=user,
        action=ACTION_STATION_CREATE,
        target_type=TARGET_TYPE_STATION,
        target_id=st.id,
        target_label=f"{phien.event.code} · {st.label}",
    )
    db.commit()
    db.refresh(st)
    return StationCreateResponse(station=to_station_response(st, now), pair_code=ma_ghep)


def list_stations(db: Session, user: User, session_id: str) -> List[StationResponse]:
    phien = _phien_trong_pham_vi(db, user, session_id, for_update=False)
    now = utcnow()
    tram = (
        db.query(CheckinStation)
        .filter(CheckinStation.session_id == phien.id)
        .order_by(CheckinStation.created_at.desc(), CheckinStation.id.desc())
        .all()
    )
    return [to_station_response(t, now) for t in tram]


def revoke_station(db: Session, user: User, session_id: str, station_id: str) -> StationResponse:
    """Gỡ trạm (BR-72): mã ghép và mã trạm hết hiệu lực ngay. Gỡ lần hai không đổi gì."""
    phien = _phien_trong_pham_vi(db, user, session_id, for_update=True)
    st = (
        db.query(CheckinStation)
        .filter(CheckinStation.id == station_id, CheckinStation.session_id == phien.id)
        .with_for_update()
        .first()
    )
    if not st:
        raise NotFoundException(message="Không tìm thấy trạm.")
    khung_hinh_tram.xoa(st.id)  # BR-76: gỡ trạm là bỏ ngay khung hình đang giữ trong bộ nhớ
    if st.revoked_at is None:
        st.revoked_at = utcnow()
        st.pair_code_hash = None  # mã chưa quét cũng hết dùng được; giữ token_hash để điện thoại biết "đã gỡ"
        log_action(
            db=db,
            actor=user,
            action=ACTION_STATION_REVOKE,
            target_type=TARGET_TYPE_STATION,
            target_id=st.id,
            target_label=f"{phien.event.code} · {st.label}",
        )
        db.commit()
        db.refresh(st)
    return to_station_response(st)


def get_station_frame(db: Session, user: User, session_id: str, station_id: str) -> bytes:
    """Khung hình mới nhất của trạm cho màn quản lý (BR-76). Trưởng ban + Nhóm Check-in; không có khung -> 404."""
    phien = _phien_trong_pham_vi(db, user, session_id, for_update=False)
    st = (
        db.query(CheckinStation)
        .filter(CheckinStation.id == station_id, CheckinStation.session_id == phien.id)
        .first()
    )
    if not st:
        raise NotFoundException(message="Không tìm thấy trạm.")
    anh = khung_hinh_tram.lay_khung(st.id, utcnow()) if st.revoked_at is None else None
    if anh is None:
        raise NotFoundException(message="Trạm chưa gửi hình nào gần đây.")
    return anh


def pair_station(db: Session, code: str) -> StationPairResponse:
    """Điện thoại đổi mã ghép lấy mã trạm (BR-70). Công khai, không đăng nhập — mã 128 bit, dùng một lần."""
    code = (code or "").strip()
    if not code:
        raise ValidationException(details={"code": "Thiếu mã ghép"})
    st = (
        db.query(CheckinStation)
        .options(joinedload(CheckinStation.session).joinedload(CheckinSession.event))
        .filter(CheckinStation.pair_code_hash == _bam(code))
        .with_for_update(of=CheckinStation)
        .first()
    )
    if not st or st.revoked_at is not None or st.paired_at is not None:
        raise ForbiddenException(message=MSG_MA_GHEP_SAI)
    now = utcnow()
    if now > st.pair_expires_at:
        raise ForbiddenException(message=MSG_MA_GHEP_HET_HAN)
    tu_dong_dong_phien(db, st.session)
    if st.session.status == SESSION_STATUS_CONFIRMED:
        raise SessionClosedException(message="Phiên check-in đã xác nhận, trạm không chạy được nữa.")

    ma_tram = secrets.token_urlsafe(32)
    st.token_hash = _bam(ma_tram)
    st.pair_code_hash = None
    st.paired_at = now
    st.last_seen_at = now
    db.commit()
    db.refresh(st)
    return StationPairResponse(station_token=ma_tram, station=_to_self(st, now))


def _tim_tram_theo_ma(db: Session, token: Optional[str]) -> CheckinStation:
    if not token or not token.strip():
        raise ForbiddenException(message=MSG_TRAM_SAI)
    st = (
        db.query(CheckinStation)
        .options(joinedload(CheckinStation.session).joinedload(CheckinSession.event))
        .filter(CheckinStation.token_hash == _bam(token.strip()))
        .first()
    )
    if not st:
        raise ForbiddenException(message=MSG_TRAM_SAI)
    return st


def xac_thuc_tram(db: Session, token: Optional[str]) -> CheckinStation:
    """Mã trạm -> trạm còn hiệu lực. Sai / đã gỡ -> 403. Trạng thái phiên do nơi gọi kiểm (luật trạm VÀO / RA)."""
    st = _tim_tram_theo_ma(db, token)
    if st.revoked_at is not None:
        raise ForbiddenException(message=MSG_TRAM_DA_GO)
    return st


def cham_tin_hieu(db: Session, st: CheckinStation) -> None:
    """Ghi last_seen_at, tối đa một lần mỗi STATION_SEEN_WRITE_SECONDS (trạm gửi tới 3 khung / giây)."""
    now = utcnow()
    if st.last_seen_at is None or (now - st.last_seen_at).total_seconds() >= settings.STATION_SEEN_WRITE_SECONDS:
        st.last_seen_at = now
        db.commit()


def get_station_self(db: Session, token: Optional[str]) -> StationSelfResponse:
    """GET /stations/me — trạm đã gỡ vẫn trả 200 với status REVOKED, để điện thoại hiện đúng lý do dừng."""
    st = _tim_tram_theo_ma(db, token)
    tu_dong_dong_phien(db, st.session)
    return _to_self(st, utcnow())
