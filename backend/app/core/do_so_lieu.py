"""Module ghi nhận và phân tích số liệu thực địa cho chương kiểm thử (Giai đoạn 2.2).

Không lưu ảnh, không lưu base64, không lưu đặc trưng khuôn mặt, không lưu PII
(họ tên, email, user_id).
"""

import csv
import logging
import math
import os
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional, Sequence

from app.core.config import settings
from app.core.time import iso_utc, utcnow

logger = logging.getLogger(__name__)

COT_TIEU_DE = [
    "thoi_diem",
    "loai",
    "session_id",
    "outcome",
    "challenge_type",
    "latency_ms",
    "server_ms",
    "client_rtt_prev_ms",
    "similarity_score",
    # N7 (docs/09 mục 3.3): đo độ trễ khi nhiều trạm cùng gửi. `nguon` = LAPTOP (màn người quản lý) hoặc
    # "TRAM:<tên trạm> (<6 ký tự đầu id>)"; `huong` = IN / OUT. Không phải danh tính người.
    "nguon",
    "huong",
    # Đo thực địa 04/12/2026: vì sao khung không ra kết quả (NO_FACE / LIVENESS_FAILED) — KHONG_THAY_MAT, MAT_NHO, MO,
    # CHO_DU_KHUNG_THAT, GIA_MAO_THU_DONG, THU_THACH_TRUOT... (recognition_service.ma_ly_do). Rỗng với kết quả khác.
    "ly_do",
]
CSV_HEADER = COT_TIEU_DE
# Tiêu đề N7 (11 cột, trước cột ly_do) và trước N7 (9 cột) — file đo cũ vẫn tổng hợp được.
CSV_HEADER_N7 = COT_TIEU_DE[:11]
CSV_HEADER_CU = COT_TIEU_DE[:9]

_ghi_lock = threading.Lock()
# Ghi lỗi chỉ cảnh báo MỘT lần: vòng nhận diện gửi tới 3 lượt/giây, thư mục hỏng thì log sẽ ngập.
_da_canh_bao = False

# Tên file chia theo ngày GIỜ VIỆT NAM: 0 giờ UTC là 7 giờ sáng ở VN, chia theo UTC sẽ cắt đôi một
# buổi check-in buổi sáng. Cột `thoi_diem` bên trong vẫn là UTC như quy ước chung của backend.
VN_TZ = timezone(timedelta(hours=7))


def phan_vi(gia_tri: Sequence[float | int], p: float) -> Optional[float | int]:
    """Tính phân vị thứ p (0 <= p <= 100) theo phương pháp nearest-rank.

    Phương pháp nearest-rank (thứ hạng gần nhất):
    1. Sắp xếp danh sách N phần tử theo thứ tự tăng dần: v_1 <= v_2 <= ... <= v_N.
    2. Tính thứ hạng n = ceil((p / 100) * N). Kẹp n trong khoảng [1, N].
    3. Phân vị là phần tử tại thứ hạng n (chỉ số 0-indexed là n - 1).

    Nếu danh sách rỗng, trả về None.
    """
    if not gia_tri:
        return None
    ds = sorted(gia_tri)
    n = math.ceil((p / 100.0) * len(ds))
    n = max(1, min(n, len(ds)))
    return ds[n - 1]


def parse_client_rtt(header_val: Optional[str | int]) -> Optional[int]:
    """Phân tích giá trị header X-Client-Rtt-Ms.

    Chỉ nhận số nguyên từ 0 đến 60000 (ms). Giá trị không hợp lệ trả về None.
    """
    if header_val is None:
        return None
    try:
        val = int(str(header_val).strip())
        if 0 <= val <= 60000:
            return val
    except (ValueError, TypeError):
        pass
    return None



def _file_cung_tieu_de(duong_dan: str) -> str:
    """File trong ngày đã có với tiêu đề KHÁC (ghi trước khi nâng cấp N7) thì ghi tiếp sang `<tên>_v2.csv`.

    Tránh một file lẫn hai kiểu dòng 9 và 11 cột — lệnh tổng hợp sẽ đọc sai.
    """
    if not (os.path.exists(duong_dan) and os.path.getsize(duong_dan) > 0):
        return duong_dan
    with open(duong_dan, "r", encoding="utf-8", newline="") as f:
        dau = next(csv.reader(f), [])
    if dau == COT_TIEU_DE:
        return duong_dan
    goc, duoi = os.path.splitext(duong_dan)
    return f"{goc}_v2{duoi}"


def ghi_luot(
    loai: str,
    outcome: str,
    latency_ms: float | int,
    server_ms: float | int,
    session_id: Optional[str] = None,
    challenge_type: Optional[str] = None,
    client_rtt_prev_ms: Optional[int | float] = None,
    similarity_score: Optional[float] = None,
    now: Optional[datetime] = None,
    nguon: Optional[str] = None,
    huong: Optional[str] = None,
    ly_do: Optional[str] = None,
) -> None:
    """Ghi nhận một lượt gọi nhận diện hoặc liveness vào file CSV theo ngày.

    - Nếu MEASURE_LOG_DIR rỗng: hàm thoát ngay lập tức, không tốn tài nguyên.
    - An toàn đa luồng bằng threading.Lock.
    - Mọi ngoại lệ I/O (ổ đĩa đầy, lỗi phân quyền) đều được bắt lại và log cảnh báo,
      tuyệt đối không làm gián đoạn request của người dùng.
    """
    global _da_canh_bao
    log_dir = settings.MEASURE_LOG_DIR
    if not log_dir:
        return

    try:
        thoi_diem_dt = now or utcnow()
        thoi_diem_str = iso_utc(thoi_diem_dt)
        ten_file = f"do_{thoi_diem_dt.astimezone(VN_TZ).strftime('%Y-%m-%d')}.csv"
        duong_dan = os.path.join(log_dir, ten_file)

        dong = [
            thoi_diem_str,
            loai,
            session_id or "",
            outcome,
            challenge_type or "",
            str(latency_ms) if latency_ms is not None else "",
            str(server_ms) if server_ms is not None else "",
            str(client_rtt_prev_ms) if client_rtt_prev_ms is not None else "",
            str(similarity_score) if similarity_score is not None else "",
            nguon or "",
            huong or "",
            ly_do or "",
        ]

        with _ghi_lock:
            os.makedirs(log_dir, exist_ok=True)
            duong_dan = _file_cung_tieu_de(duong_dan)
            file_da_co = os.path.exists(duong_dan) and os.path.getsize(duong_dan) > 0
            with open(duong_dan, mode="a", encoding="utf-8", newline="") as f:
                writer = csv.writer(f)
                if not file_da_co:
                    writer.writerow(COT_TIEU_DE)
                writer.writerow(dong)
    except Exception as exc:
        if not _da_canh_bao:
            _da_canh_bao = True
            logger.warning("Không thể ghi log đo số liệu thực địa (chỉ báo một lần): %s", exc)


def doc_bang_csv(file_path: str) -> List[List[str]]:
    """Đọc một bảng CSV, chịu được file đã mở rồi lưu lại bằng Excel.

    - `utf-8-sig`: Excel lưu "CSV UTF-8" thêm ký tự BOM ở đầu; đọc bằng `utf-8` thì cột đầu dính BOM,
      tiêu đề không khớp.
    - Tự nhận dấu phân cách `,` / `;` / tab: Excel trên Windows tiếng Việt lưu CSV bằng `;`.
    Không đổi nội dung ô; số thập phân kiểu `1,25` do người gọi xử lý (`doc_so`).
    """
    with open(file_path, "r", encoding="utf-8-sig", newline="") as f:
        noi_dung = f.read()
    dong_dau = noi_dung.splitlines()[0] if noi_dung else ""
    try:
        dau_phan_cach = csv.Sniffer().sniff(dong_dau, delimiters=",;\t").delimiter
    except csv.Error:
        dau_phan_cach = ","
    return list(csv.reader(noi_dung.splitlines(), delimiter=dau_phan_cach))


def doc_so(chuoi: str) -> float:
    """Đọc số thực, nhận cả dấu phẩy thập phân (`1,25`) như Excel tiếng Việt ghi. Sai thì ValueError."""
    return float(chuoi.strip().replace(",", "."))
