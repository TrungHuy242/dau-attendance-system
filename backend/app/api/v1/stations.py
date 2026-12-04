"""API trạm camera ghép bằng mã QR (docs/09 mục 3, BR-70..BR-73)."""

import time
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Response, status
from sqlalchemy.orm import Session

from app.ai.chong_gia_mao_thu_dong import BasePassiveLivenessEngine, get_passive_liveness_engine
from app.ai.face_engine import BaseFaceEngine, get_face_engine
from app.ai.liveness import BaseLivenessEngine, get_liveness_engine
from app.api.deps import require_ban_to_chuc
from app.api.v1.khung_nhan_dien import doc_yeu_cau_nhan_dien
from app.core.do_so_lieu import ghi_luot, parse_client_rtt
from app.db.session import get_db
from app.models.user import User
from app.schemas.recognition import RecognizeRequest, RecognizeResponse
from app.schemas.station import (
    StationCreateRequest,
    StationCreateResponse,
    StationPairRequest,
    StationPairResponse,
    StationResponse,
    StationSelfResponse,
)
from app.core.time import utcnow
from app.services import khung_hinh_tram, recognition_service, station_service

router = APIRouter(tags=["Trạm camera"])


# --- Người quản lý (Trưởng ban + Nhóm Check-in của đúng sự kiện, BR-73) ---


@router.post("/sessions/{id}/stations", response_model=StationCreateResponse, status_code=status.HTTP_201_CREATED)
def create_station_endpoint(
    id: str,
    data: StationCreateRequest,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Tạo trạm + mã ghép dùng một lần (hết hạn sau STATION_PAIR_TTL_MINUTES)."""
    return station_service.create_station(db=db, user=user, session_id=id, data=data)


@router.get("/sessions/{id}/stations", response_model=List[StationResponse])
def list_stations_endpoint(
    id: str,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    return station_service.list_stations(db=db, user=user, session_id=id)


@router.get("/sessions/{id}/stations/{station_id}/frame")
def station_frame_endpoint(
    id: str,
    station_id: str,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Khung hình mới nhất của trạm cho màn quản lý xem camera điện thoại (docs/09 BR-76).

    Chỉ trong bộ nhớ máy chủ, quá 15 giây coi như không có (404). Không cho trình duyệt lưu đệm.
    """
    anh = station_service.get_station_frame(db=db, user=user, session_id=id, station_id=station_id)
    loai = "image/png" if anh[1:4] == b"PNG" else "image/jpeg"
    return Response(content=anh, media_type=loai, headers={"Cache-Control": "no-store"})


@router.post("/sessions/{id}/stations/{station_id}/revoke", response_model=StationResponse)
def revoke_station_endpoint(
    id: str,
    station_id: str,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Gỡ trạm: mã ghép / mã trạm hết hiệu lực ngay (BR-72)."""
    return station_service.revoke_station(db=db, user=user, session_id=id, station_id=station_id)


# --- Thiết bị trạm (KHÔNG đăng nhập; danh tính = mã trạm ở header X-Station-Token) ---


@router.post("/stations/pair", response_model=StationPairResponse)
def pair_station_endpoint(data: StationPairRequest, db: Session = Depends(get_db)):
    """Đổi mã ghép (từ QR) lấy mã trạm. Mã ghép dùng một lần."""
    return station_service.pair_station(db=db, code=data.code)


@router.get("/stations/me", response_model=StationSelfResponse)
def station_self_endpoint(
    db: Session = Depends(get_db),
    x_station_token: Optional[str] = Header(default=None, alias="X-Station-Token"),
):
    return station_service.get_station_self(db=db, token=x_station_token)


@router.post("/stations/recognize", response_model=RecognizeResponse)
def station_recognize_endpoint(
    data: RecognizeRequest = Depends(doc_yeu_cau_nhan_dien),  # N13: nhị phân image/jpeg hoặc JSON
    db: Session = Depends(get_db),
    face_engine: BaseFaceEngine = Depends(get_face_engine),
    liveness_engine: BaseLivenessEngine = Depends(get_liveness_engine),
    passive_engine: BasePassiveLivenessEngine = Depends(get_passive_liveness_engine),
    x_station_token: Optional[str] = Header(default=None, alias="X-Station-Token"),
    x_client_rtt_ms: Optional[str] = Header(default=None, alias="X-Client-Rtt-Ms"),
):
    """Nhận diện từ trạm: phiên + hướng lấy từ trạm, không lấy từ body (BR-71)."""
    t0 = time.perf_counter()
    res, tram = recognition_service.recognize_by_station(
        db=db,
        station_token=x_station_token,
        data=data,
        face_engine=face_engine,
        liveness_engine=liveness_engine,
        passive_engine=passive_engine,
    )
    # BR-76: giữ khung + kết quả mới nhất trong bộ nhớ để màn quản lý thấy camera của cửa này (chỉ họ tên + đơn vị).
    now = utcnow()
    anh = khung_hinh_tram.giai_ma(data.image_base64)
    if anh is not None:
        khung_hinh_tram.ghi_khung(tram.id, anh, now)
    if res.outcome != "CHALLENGE_PENDING":
        khung_hinh_tram.ghi_ket_qua(
            tram.id,
            res.outcome,
            res.participant.full_name if res.participant else None,
            res.participant.organization if res.participant else None,
            now,
        )
    ghi_luot(
        loai="RECOGNIZE",  # chung loai voi man nguoi quan ly: so lieu do thuc dia tinh ca tram dien thoai
        outcome=res.outcome,
        latency_ms=res.latency_ms,
        server_ms=round((time.perf_counter() - t0) * 1000, 2),
        session_id=tram.session_id,
        challenge_type=res.challenge.type if res.challenge else None,
        client_rtt_prev_ms=parse_client_rtt(x_client_rtt_ms),
        similarity_score=res.diem_khung if res.diem_khung is not None else res.similarity_score,
        nguon=f"TRAM:{tram.label} ({tram.id[:6]})",
        huong=tram.direction,
        ly_do=recognition_service.ma_ly_do(res.outcome, res.message),
    )
    return res
