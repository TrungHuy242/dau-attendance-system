"""WebSocket xem trực tiếp camera trạm điện thoại trên màn quản lý (docs/09 mục 3.6, N11, BR-78).

Hai đầu:
- `/ws/stations/preview`: ĐIỆN THOẠI gửi ảnh nhỏ (byte JPEG). Tin nhắn đầu: {"stationToken": "..."}. Mỗi khung nhận
  được (kể cả khung bị bỏ) máy chủ trả "k"; điện thoại chỉ gửi khung tiếp sau khi nhận "k" (N12 — không dồn khung).
- `/ws/sessions/{id}/preview`: MÀN QUẢN LÝ nhận ảnh của mọi trạm trong phiên. Tin nhắn đầu: {"accessToken": "..."}.
  Vẽ xong một khung thì gửi "k:<mã trạm>"; máy chủ chỉ gửi khung mới nhất của trạm đó sau khi nhận (N12).

Token gửi trong TIN NHẮN ĐẦU, không đặt trên URL (URL hay lọt vào log của proxy). Quyền như xem khung hình trạm
(BR-76): Trưởng ban + Nhóm Check-in của đúng sự kiện. Không lưu gì.
"""

import asyncio
import time
from typing import Callable, Optional, Tuple

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from app.core.errors import AppException
from app.core.security import decode_token
from app.db.session import SessionLocal
from app.models.user import User
from app.services import khung_hinh_tram, station_service
from app.services.luong_xem_truc_tiep import tram_chuyen_hinh

router = APIRouter(tags=["Xem trực tiếp camera trạm"])

# Mã đóng kết nối (ngoài dải chuẩn 1000-2999).
DONG_SAI_DU_LIEU = 4400
DONG_CHUA_DANG_NHAP = 4401
DONG_KHONG_CO_QUYEN = 4403
CHO_XAC_THUC_GIAY = 5
# Trần số khung / giây nhận từ một điện thoại; khung tới sớm hơn bị bỏ (không xếp hàng).
TRAN_HINH_GIAY = 15
# Ảnh xem trước nhỏ (~320 px): chặn trên để một điện thoại lỗi không gửi ảnh lớn.
TOI_DA_BYTE = 200_000
# Bao lâu kiểm lại trạm còn hiệu lực (bị gỡ thì đóng luồng).
KIEM_LAI_TRAM_GIAY = 5
# N12: xác nhận từng khung (xem luong_xem_truc_tiep). Màn quản lý gửi XAC_NHAN_MAN + mã trạm.
XAC_NHAN_DIEN_THOAI = "k"
XAC_NHAN_MAN = "k:"
# Người gửi kiểm lại hạn xác nhận ít nhất mỗi ngần này giây (màn không trả lời thì không kẹt mãi).
NHIP_KIEM_GIAY = 1.0


def lay_nha_may_phien() -> Callable:
    """Nhà máy phiên CSDL cho WebSocket (mỗi lần kiểm mở một phiên ngắn, không giữ kết nối suốt luồng). Test ghi đè."""
    return SessionLocal


def _tram_theo_ma(nha_may: Callable, token: Optional[str]) -> Optional[Tuple[str, str]]:
    """Mã trạm -> (station_id, session_id) nếu còn hiệu lực; sai / đã gỡ -> None."""
    with nha_may() as db:
        try:
            st = station_service.xac_thuc_tram(db, token)
        except AppException:
            return None
        return st.id, st.session_id


def _quan_ly_duoc_xem(nha_may: Callable, token: Optional[str], session_id: str) -> int:
    """0 = được xem; ngược lại là mã đóng kết nối. Cùng luật token như get_current_user."""
    payload = decode_token(token or "")
    if not payload or payload.get("type") != "access" or not payload.get("sub"):
        return DONG_CHUA_DANG_NHAP
    with nha_may() as db:
        user = db.query(User).filter(User.id == payload["sub"]).first()
        if not user or not user.is_active or user.token_version != payload.get("token_version"):
            return DONG_CHUA_DANG_NHAP
        if user.must_change_password:
            return DONG_KHONG_CO_QUYEN
        try:
            station_service.get_station_list_scope(db, user, session_id)
        except AppException:
            return DONG_KHONG_CO_QUYEN
    return 0


async def _tin_dau(ws: WebSocket, khoa: str) -> Optional[str]:
    try:
        msg = await asyncio.wait_for(ws.receive_json(), timeout=CHO_XAC_THUC_GIAY)
    except Exception:  # noqa: BLE001 — hết giờ / sai định dạng / ngắt
        return None
    gia_tri = msg.get(khoa) if isinstance(msg, dict) else None
    return gia_tri if isinstance(gia_tri, str) and gia_tri.strip() else None


@router.websocket("/ws/stations/preview")
async def dien_thoai_gui_hinh(ws: WebSocket, nha_may: Callable = Depends(lay_nha_may_phien)) -> None:
    await ws.accept()
    token = await _tin_dau(ws, "stationToken")
    tram = await run_in_threadpool(_tram_theo_ma, nha_may, token) if token else None
    if tram is None:
        await ws.close(code=DONG_KHONG_CO_QUYEN)
        return
    station_id, session_id = tram
    await ws.send_json({"ok": True})
    lan_cuoi, kiem_luc = 0.0, time.monotonic()
    try:
        while True:
            anh = await ws.receive_bytes()
            bay_gio = time.monotonic()
            if bay_gio - kiem_luc >= KIEM_LAI_TRAM_GIAY:
                kiem_luc = bay_gio
                if await run_in_threadpool(_tram_theo_ma, nha_may, token) is None:
                    await ws.close(code=DONG_KHONG_CO_QUYEN)  # trạm vừa bị gỡ
                    return
            hop_le = (
                bay_gio - lan_cuoi >= 1 / TRAN_HINH_GIAY
                and len(anh) <= TOI_DA_BYTE
                and khung_hinh_tram.la_anh_hop_le(anh)
            )
            if hop_le:
                lan_cuoi = bay_gio
                tram_chuyen_hinh.phat(session_id, station_id, anh)
            # Luôn xác nhận (kể cả khung bị bỏ): điện thoại chờ "k" mới gửi khung kế, không bao giờ dồn.
            await ws.send_text(XAC_NHAN_DIEN_THOAI)
    except WebSocketDisconnect:
        return


@router.websocket("/ws/sessions/{session_id}/preview")
async def man_quan_ly_xem(ws: WebSocket, session_id: str, nha_may: Callable = Depends(lay_nha_may_phien)) -> None:
    await ws.accept()
    token = await _tin_dau(ws, "accessToken")
    ma = await run_in_threadpool(_quan_ly_duoc_xem, nha_may, token, session_id) if token else DONG_CHUA_DANG_NHAP
    if ma:
        await ws.close(code=ma)
        return
    kn = tram_chuyen_hinh.dang_ky(session_id)
    await ws.send_json({"ok": True})

    async def gui() -> None:
        while True:
            try:
                await asyncio.wait_for(kn.co_moi.wait(), timeout=NHIP_KIEM_GIAY)
            except asyncio.TimeoutError:
                pass
            kn.co_moi.clear()
            for goi in kn.lay_de_gui():
                await ws.send_bytes(goi)

    nguoi_gui = asyncio.create_task(gui())
    try:
        while True:
            tin = await ws.receive_text()
            if tin.startswith(XAC_NHAN_MAN):
                kn.xac_nhan(tin[len(XAC_NHAN_MAN) :])
    except WebSocketDisconnect:
        pass
    finally:
        nguoi_gui.cancel()
        tram_chuyen_hinh.huy(session_id, kn)
