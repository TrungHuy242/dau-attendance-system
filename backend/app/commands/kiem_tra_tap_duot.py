"""Kiểm tra máy trước buổi tập dượt N7 / sự kiện thật N8 (docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md mục 1).

Cách dùng (trong `backend/`, SAU khi đã sửa `.env` và chạy backend):

    .venv\\Scripts\\python -m app.commands.kiem_tra_tap_duot [--csdl dau_tapduot] [--frontend-env ..\\frontend\\.env]

In ĐẠT / CHƯA / LƯU Ý cho từng mục, kèm cách sửa. Thoát mã 1 nếu còn mục CHƯA.
KHÔNG in mật khẩu, khóa hay chuỗi kết nối: với CSDL chỉ in tên CSDL và máy chủ.
"""

import argparse
import ipaddress
import os
import socket
import sys
import tempfile
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, List, Optional
from urllib.parse import urlparse

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from sqlalchemy import create_engine, func, select, text
from sqlalchemy.engine import make_url

from app.ai.face_engine import YUNET_FILENAME, ten_tep_nhan_dien
from app.core.config import settings
from app.models.face_profile import FaceProfile

DAT, CHUA, LUU_Y = "ĐẠT", "CHƯA", "LƯU Ý"
CSDL_MAC_DINH = "dau_tapduot"
CONG_FE = 5173


@dataclass
class Muc:
    ten: str
    ket_qua: str
    chi_tiet: str


# ---------------------------------------------------------------------------
# Các phép kiểm thuần — không đụng mạng / CSDL, test được (tests/test_kiem_tra_tap_duot.py)
# ---------------------------------------------------------------------------

def kiem_ten_csdl(database_url: str, mong: str) -> Muc:
    url = make_url(database_url)
    ten, may = url.database or "?", url.host or "?"
    if ten == mong:
        return Muc("CSDL riêng cho buổi tập", DAT, f"`{ten}` trên {may}")
    return Muc(
        "CSDL riêng cho buổi tập",
        CHUA,
        f"đang dùng `{ten}` trên {may}, cần `{mong}`. Khuôn mặt thật không được vào CSDL dev — xem mục 1.1",
    )


def kiem_thu_muc_do(thu_muc: str) -> Muc:
    if not thu_muc:
        return Muc("Ghi số liệu (MEASURE_LOG_DIR)", CHUA, "chưa đặt. Thêm `MEASURE_LOG_DIR=../do_lieu/n7` vào backend/.env")
    try:
        os.makedirs(thu_muc, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=thu_muc, delete=True):
            pass
    except OSError as e:
        return Muc("Ghi số liệu (MEASURE_LOG_DIR)", CHUA, f"không ghi được vào `{thu_muc}`: {e.strerror}")
    return Muc("Ghi số liệu (MEASURE_LOG_DIR)", DAT, f"ghi được vào `{os.path.abspath(thu_muc)}`")


def doc_bien_env(duong: Path, ten: str) -> Optional[str]:
    """Đọc MỘT biến từ file .env của frontend (không đọc / in các dòng khác)."""
    if not duong.exists():
        return None
    for dong in duong.read_text(encoding="utf-8").splitlines():
        dong = dong.strip()
        if dong.startswith(f"{ten}="):
            return dong.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def kiem_dia_chi_qr(gia_tri: Optional[str], ip_lan: List[str]) -> Muc:
    ten = "Địa chỉ mã QR (VITE_PUBLIC_BASE_URL)"
    if not gia_tri:
        return Muc(ten, CHUA, "chưa đặt trong frontend/.env — điện thoại quét QR ghép trạm sẽ mở localhost. Xem mục 1.2")
    u = urlparse(gia_tri)
    if u.scheme != "https":
        return Muc(ten, CHUA, f"`{gia_tri}` phải bắt đầu bằng https:// (điện thoại cần HTTPS để mở camera)")
    if u.hostname in ("localhost", "127.0.0.1"):
        return Muc(ten, CHUA, f"`{gia_tri}` là localhost — điện thoại không vào được. Dùng IP Wi-Fi của laptop")
    if u.port != CONG_FE:
        return Muc(ten, LUU_Y, f"`{gia_tri}` không dùng cổng {CONG_FE} của Vite — kiểm tra lại nếu không cố ý")
    if ip_lan and u.hostname not in ip_lan:
        return Muc(ten, CHUA, f"`{u.hostname}` không phải IP hiện tại của laptop ({', '.join(ip_lan)}). Đổi mạng là đổi IP")
    return Muc(ten, DAT, gia_tri)


def ip_lan_cua_may() -> List[str]:
    """IPv4 riêng (192.168.x.x, 10.x.x.x, 172.16-31.x.x) của laptop. Bỏ loopback."""
    ds: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ds.add(str(info[4][0]))
    except OSError:
        pass
    # Cách dự phòng: địa chỉ nguồn khi "định tuyến" ra ngoài (không gửi gói nào với UDP connect).
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            ds.add(s.getsockname()[0])
    except OSError:
        pass
    return sorted(ip for ip in ds if ipaddress.ip_address(ip).is_private and not ipaddress.ip_address(ip).is_loopback)


# ---------------------------------------------------------------------------
# Các phép kiểm đụng hệ thống
# ---------------------------------------------------------------------------

def kiem_csdl_va_ho_so(database_url: str) -> List[Muc]:
    try:
        engine = create_engine(database_url, pool_pre_ping=True)
        with engine.connect() as c:
            phien_ban = c.execute(text("SELECT version_num FROM alembic_version")).scalar()
            so_ho_so = c.execute(select(func.count()).select_from(FaceProfile)).scalar() or 0
    except Exception as e:  # noqa: BLE001 — in tên lỗi, không in chuỗi kết nối
        return [Muc("Kết nối CSDL", CHUA, f"không kết nối / đọc được ({type(e).__name__}). Đã chạy `alembic upgrade head` chưa?")]
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    dau = ScriptDirectory.from_config(Config(str(Path(__file__).resolve().parents[2] / "alembic.ini"))).get_current_head()
    kq = [
        Muc("Migration", DAT if phien_ban == dau else CHUA,
            f"{phien_ban}" if phien_ban == dau else f"CSDL ở {phien_ban}, mới nhất {dau}. Chạy `alembic upgrade head`"),
    ]
    kq.append(Muc("Hồ sơ khuôn mặt trước buổi tập", DAT if so_ho_so == 0 else LUU_Y,
                  "0 hồ sơ" if so_ho_so == 0 else f"đã có {so_ho_so} hồ sơ — bình thường nếu các bạn đã gửi khuôn mặt"))
    return kq


def kiem_mo_hinh() -> Muc:
    thu_muc = Path(settings.FACE_MODEL_DIR)
    thieu = [f for f in (YUNET_FILENAME, ten_tep_nhan_dien(settings.FACE_RECOGNIZER), settings.LIVENESS_MODEL_FILENAME) if not (thu_muc / f).exists()]
    if thieu:
        return Muc("Mô hình nhận diện", CHUA, f"thiếu {', '.join(thieu)} trong `{thu_muc}`. Chạy `python -m app.commands.tai_mo_hinh`")
    return Muc("Mô hình nhận diện", DAT, f"đủ 3 tệp trong `{thu_muc}`")


def kiem_backend(cong: int = 8000) -> Muc:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{cong}{settings.API_PREFIX}/health", timeout=3) as r:
            ok = r.status == 200
    except Exception:  # noqa: BLE001
        ok = False
    if ok:
        return Muc("Backend đang chạy", DAT, f"127.0.0.1:{cong}")
    return Muc("Backend đang chạy", CHUA, f"không gọi được 127.0.0.1:{cong}{settings.API_PREFIX}/health — chạy uvicorn trước")


def kiem_chung_chi() -> Muc:
    goc = Path(os.path.expanduser("~")) / ".vite-plugin-mkcert" / "rootCA.pem"
    if goc.exists():
        return Muc("Chứng chỉ gốc mkcert", DAT, f"có `{goc}` — chép bản này (KHÔNG chép rootCA-key.pem) sang điện thoại")
    return Muc("Chứng chỉ gốc mkcert", CHUA, "chưa có — chạy `npm run dev -- --host` một lần để plugin tạo")


def chay(csdl: str, frontend_env: Path, kiem_mang: Callable[[], List[str]] = ip_lan_cua_may) -> List[Muc]:
    ip = kiem_mang()
    muc = [
        Muc("Môi trường", CHUA if settings.ENVIRONMENT == "production" else DAT, settings.ENVIRONMENT),
        kiem_ten_csdl(settings.DATABASE_URL, csdl),
        *kiem_csdl_va_ho_so(settings.DATABASE_URL),
        kiem_thu_muc_do(settings.MEASURE_LOG_DIR),
        kiem_mo_hinh(),
        kiem_backend(),
        kiem_dia_chi_qr(doc_bien_env(frontend_env, "VITE_PUBLIC_BASE_URL"), ip),
        kiem_chung_chi(),
        Muc("Tham số ra / vào", DAT,
            f"về sớm = ra trước giờ kết thúc > {settings.EARLY_LEAVE_MINUTES} phút; "
            f"trạm RA nhận thêm {settings.CHECKOUT_GRACE_MINUTES} phút sau giờ kết thúc"),
    ]
    return muc


def main() -> None:
    goc = Path(__file__).resolve().parents[3]
    p = argparse.ArgumentParser(description="Kiểm tra máy trước buổi tập dượt / sự kiện thật.")
    p.add_argument("--csdl", default=CSDL_MAC_DINH, help=f"tên CSDL phải dùng (mặc định {CSDL_MAC_DINH})")
    p.add_argument("--frontend-env", default=str(goc / "frontend" / ".env"), help="đường dẫn frontend/.env")
    a = p.parse_args()

    ds = chay(a.csdl, Path(a.frontend_env))
    rong = max(len(m.ten) for m in ds)
    print("=== KIỂM TRA TRƯỚC BUỔI TẬP DƯỢT ===")
    for m in ds:
        print(f"  [{m.ket_qua:^5}] {m.ten.ljust(rong)}  {m.chi_tiet}")
    con = [m for m in ds if m.ket_qua == CHUA]
    print(f"\n{'Sẵn sàng.' if not con else f'Còn {len(con)} mục CHƯA — sửa xong rồi chạy lại.'}")
    sys.exit(1 if con else 0)


if __name__ == "__main__":
    main()
