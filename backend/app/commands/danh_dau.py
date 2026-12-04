"""Ghi một MỐC vào tệp mốc của buổi đo — mọi khung nhận diện từ mốc này tới mốc kế tiếp thuộc về tình huống đó.

Buổi thử 29/11 không tách được đâu là ảnh giả, đâu là mặt thật bị loại nhầm, vì tệp đo không biết khung nào thuộc lượt
thử nào. Gõ mốc ngay TRƯỚC mỗi tình huống, `tong_hop_theo_moc` sẽ chia tệp đo theo mốc.

Chạy trong backend/ (cùng MEASURE_LOG_DIR với máy chủ):
    python -m app.commands.danh_dau TN-05 "ảnh in A4 của TNV01"
    python -m app.commands.danh_dau NGHI            # tạm nghỉ: khung sau mốc này không tính vào tình huống nào

Tệp: <MEASURE_LOG_DIR>/moc_<ngày giờ VN>.csv, cột thoi_diem (UTC), moc, ghi_chu. Không ghi tên thật vào ghi chú.
"""

from __future__ import annotations

import argparse
import csv
import os
import sys
from datetime import datetime
from typing import Optional

from app.core.config import settings
from app.core.do_so_lieu import VN_TZ
from app.core.time import iso_utc, utcnow

COT_MOC = ["thoi_diem", "moc", "ghi_chu"]
MOC_NGHI = "NGHI"


def ghi_moc(moc: str, ghi_chu: str = "", thu_muc: Optional[str] = None, now: Optional[datetime] = None) -> str:
    """Ghi một dòng mốc, trả về đường dẫn tệp. Thiếu thư mục đo -> ValueError (máy chủ cũng không ghi tệp đo)."""
    thu_muc = thu_muc if thu_muc is not None else settings.MEASURE_LOG_DIR
    if not thu_muc:
        raise ValueError("Chưa đặt MEASURE_LOG_DIR trong backend/.env — máy chủ không ghi tệp đo nên mốc vô nghĩa.")
    moc = moc.strip()
    if not moc:
        raise ValueError("Tên mốc rỗng.")
    t = now or utcnow()
    os.makedirs(thu_muc, exist_ok=True)
    duong_dan = os.path.join(thu_muc, f"moc_{t.astimezone(VN_TZ).strftime('%Y-%m-%d')}.csv")
    co_san = os.path.exists(duong_dan) and os.path.getsize(duong_dan) > 0
    with open(duong_dan, "a", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        if not co_san:
            w.writerow(COT_MOC)
        w.writerow([iso_utc(t), moc, ghi_chu.strip()])
    return duong_dan


def main(argv: Optional[list[str]] = None) -> None:
    for luong in (sys.stdout, sys.stderr):
        if hasattr(luong, "reconfigure"):
            try:
                luong.reconfigure(encoding="utf-8")
            except Exception:
                pass
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("moc", help="mã tình huống, ví dụ TN-03; NGHI = tạm nghỉ")
    p.add_argument("ghi_chu", nargs="?", default="", help="ghi chú ngắn, không ghi tên thật")
    a = p.parse_args(argv)
    try:
        tep = ghi_moc(a.moc, a.ghi_chu)
    except ValueError as exc:
        print(f"Lỗi: {exc}")
        sys.exit(2)
    print(f"Đã ghi mốc {a.moc} lúc {datetime.now(VN_TZ).strftime('%H:%M:%S')} vào {tep}")


if __name__ == "__main__":
    main()
