"""Tổng hợp tệp đo THEO MỐC (`danh_dau`): mỗi tình huống một khối số liệu, cộng bảng hiệu chỉnh ngưỡng.

Cách dùng (trong backend/):
    python -m app.commands.tong_hop_theo_moc ..\\do_lieu\\do_<ngày>.csv ..\\do_lieu\\moc_<ngày>.csv \\
        --that TN-01,TN-02,TN-03 --la TN-04

Mỗi mốc in:
- số khung theo nguồn (laptop / từng trạm), khung/giây;
- số khung theo kết quả, và theo LÝ DO với khung không ra kết quả (KHONG_THAY_MAT, MAT_NHO, MO, GIA_MAO_THU_DONG...);
- độ tương đồng của các khung có điểm (min / trung vị / max), độ trễ máy chủ (trung vị / p95).

Bảng ngưỡng: `--that` = các mốc CHỈ có người ĐÃ đăng ký đứng trước camera (điểm = độ giống với người giống nhất trong
danh sách, gần như luôn là chính họ); `--la` = các mốc CHỈ có người CHƯA đăng ký (điểm = người trong danh sách giống họ
nhất). Với từng ngưỡng: % khung người thật đạt ngưỡng và % khung người lạ lọt ngưỡng. Số tính theo KHUNG, không theo
người — nhiều khung của cùng một người không độc lập, nên chỉ dùng để chọn vùng ngưỡng, ghi kèm số người.
"""

from __future__ import annotations

import argparse
import sys
from bisect import bisect_right
from dataclasses import dataclass, field
from datetime import datetime
from typing import Dict, List, Optional, Sequence, Tuple

from app.commands.danh_dau import COT_MOC, MOC_NGHI
from app.core.do_so_lieu import CSV_HEADER, CSV_HEADER_N7, doc_bang_csv, doc_so, phan_vi

KQ_GHI_NHAN = {"ACCEPTED", "CHECKED_OUT", "REENTERED", "NEEDS_VERIFICATION"}
NGUONG_THU = (0.30, 0.315, 0.33, 0.345, 0.363, 0.38, 0.40, 0.42, 0.45, 0.50)


@dataclass
class Khung:
    thoi_diem: datetime
    outcome: str
    server_ms: Optional[float]
    diem: Optional[float]
    nguon: str
    huong: str
    ly_do: str


@dataclass
class KhoiMoc:
    moc: str
    ghi_chu: str
    bat_dau: datetime
    ket_thuc: Optional[datetime]
    khung: List[Khung] = field(default_factory=list)


def _thoi_gian(s: str) -> datetime:
    return datetime.fromisoformat(s.strip().replace("Z", "+00:00"))


def _so(s: str) -> Optional[float]:
    s = s.strip()
    if not s:
        return None
    try:
        return doc_so(s)
    except ValueError:
        return None


def doc_khung(tep_do: str) -> List[Khung]:
    dong = doc_bang_csv(tep_do)
    if not dong:
        raise ValueError("Tệp đo rỗng.")
    tieu_de = [c.strip() for c in dong[0]]
    if tieu_de not in (CSV_HEADER, CSV_HEADER_N7):
        raise ValueError(f"Tệp đo phải có cột nguon/huong (từ N7). Tiêu đề: {dong[0]}")
    ra: List[Khung] = []
    for r in dong[1:]:
        if len(r) < 11 or r[1].strip() != "RECOGNIZE":
            continue
        try:
            t = _thoi_gian(r[0])
        except ValueError:
            continue
        ra.append(Khung(t, r[3].strip(), _so(r[6]), _so(r[8]), r[9].strip(), r[10].strip(),
                        r[11].strip() if len(r) > 11 else ""))
    return sorted(ra, key=lambda k: k.thoi_diem)


def doc_moc(tep_moc: str) -> List[Tuple[datetime, str, str]]:
    dong = doc_bang_csv(tep_moc)
    if not dong or [c.strip() for c in dong[0]] != COT_MOC:
        raise ValueError(f"Tệp mốc phải có tiêu đề {COT_MOC}.")
    ra = []
    for r in dong[1:]:
        if len(r) >= 2 and r[1].strip():
            ra.append((_thoi_gian(r[0]), r[1].strip(), r[2].strip() if len(r) > 2 else ""))
    return sorted(ra, key=lambda m: m[0])


def chia_theo_moc(khung: Sequence[Khung], moc: Sequence[Tuple[datetime, str, str]]) -> List[KhoiMoc]:
    """Khung thuộc mốc gần nhất TRƯỚC nó. Khung trước mốc đầu tiên và sau mốc NGHI bị bỏ."""
    khoi: List[KhoiMoc] = []
    for i, (t, ten, gc) in enumerate(moc):
        kt = moc[i + 1][0] if i + 1 < len(moc) else None
        if ten.upper() != MOC_NGHI:
            khoi.append(KhoiMoc(ten, gc, t, kt))
    moc_t = [m[0] for m in moc]
    for k in khung:
        i = bisect_right(moc_t, k.thoi_diem) - 1
        if i < 0 or moc[i][1].upper() == MOC_NGHI:
            continue
        for kh in khoi:
            if kh.bat_dau == moc[i][0] and kh.moc == moc[i][1]:
                kh.khung.append(k)
                break
    return khoi


def _dem(ds: Sequence[str]) -> Dict[str, int]:
    ra: Dict[str, int] = {}
    for x in ds:
        if x:
            ra[x] = ra.get(x, 0) + 1
    return dict(sorted(ra.items(), key=lambda kv: -kv[1]))


def tom_tat_khoi(kh: KhoiMoc) -> Dict[str, object]:
    theo_nguon: Dict[str, List[Khung]] = {}
    for k in kh.khung:
        theo_nguon.setdefault(f"{k.nguon or '?'} {k.huong}".strip(), []).append(k)
    nguon = {}
    for ten, ds in theo_nguon.items():
        giay = (ds[-1].thoi_diem - ds[0].thoi_diem).total_seconds() if len(ds) > 1 else 0.0
        nguon[ten] = {"so_khung": len(ds), "khung_moi_giay": round(len(ds) / giay, 2) if giay > 0 else None}
    diem = [k.diem for k in kh.khung if k.diem is not None]
    srv = [k.server_ms for k in kh.khung if k.server_ms is not None]
    return {
        "so_khung": len(kh.khung),
        "nguon": nguon,
        "ket_qua": _dem([k.outcome for k in kh.khung]),
        "ly_do": _dem([k.ly_do for k in kh.khung]),
        "ghi_nhan": sum(1 for k in kh.khung if k.outcome in KQ_GHI_NHAN),
        "diem": {"so": len(diem), "min": min(diem) if diem else None, "p50": phan_vi(diem, 50),
                 "max": max(diem) if diem else None},
        "server_ms": {"p50": phan_vi(srv, 50), "p95": phan_vi(srv, 95)},
    }


def bang_nguong(diem_that: Sequence[float], diem_la: Sequence[float],
                nguong: Sequence[float] = NGUONG_THU) -> List[Dict[str, Optional[float]]]:
    """Mỗi ngưỡng: % khung người thật có điểm >= ngưỡng, % khung người lạ có điểm >= ngưỡng (None khi không có mẫu)."""
    ra = []
    for t in nguong:
        ra.append({
            "nguong": t,
            "that_dat": round(100 * sum(d >= t for d in diem_that) / len(diem_that), 1) if diem_that else None,
            "la_lot": round(100 * sum(d >= t for d in diem_la) / len(diem_la), 1) if diem_la else None,
        })
    return ra


def _f(x: Optional[float], nd: int = 3) -> str:
    return "-" if x is None else f"{x:.{nd}f}"


def main(argv: Optional[List[str]] = None) -> None:
    for luong in (sys.stdout, sys.stderr):
        if hasattr(luong, "reconfigure"):
            try:
                luong.reconfigure(encoding="utf-8")
            except Exception:
                pass
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("tep_do")
    p.add_argument("tep_moc")
    p.add_argument("--that", default="", help="các mốc chỉ có người đã đăng ký, cách nhau dấu phẩy")
    p.add_argument("--la", default="", help="các mốc chỉ có người chưa đăng ký, cách nhau dấu phẩy")
    a = p.parse_args(argv)

    khoi = chia_theo_moc(doc_khung(a.tep_do), doc_moc(a.tep_moc))
    for kh in khoi:
        tt = tom_tat_khoi(kh)
        print(f"\n=== {kh.moc}  {kh.ghi_chu}  ({kh.bat_dau:%H:%M:%S} UTC) — {tt['so_khung']} khung, "
              f"{tt['ghi_nhan']} lượt ghi nhận")
        for ten, n in tt["nguon"].items():  # type: ignore[union-attr]
            print(f"  nguồn {ten:<32} {n['so_khung']:>5} khung  {n['khung_moi_giay'] or '-'} khung/giây")
        print(f"  kết quả: {tt['ket_qua']}")
        if tt["ly_do"]:
            print(f"  lý do (khung không ra kết quả): {tt['ly_do']}")
        d = tt["diem"]
        print(f"  độ tương đồng: {d['so']} khung có điểm, min {_f(d['min'])}, trung vị {_f(d['p50'])}, "  # type: ignore[index]
              f"max {_f(d['max'])}")  # type: ignore[index]
        s = tt["server_ms"]
        print(f"  máy chủ: trung vị {_f(s['p50'], 0)} ms, p95 {_f(s['p95'], 0)} ms")  # type: ignore[index]

    nhom_that = {x.strip() for x in a.that.split(",") if x.strip()}
    nhom_la = {x.strip() for x in a.la.split(",") if x.strip()}
    if nhom_that or nhom_la:
        that = [k.diem for kh in khoi if kh.moc in nhom_that for k in kh.khung if k.diem is not None]
        la = [k.diem for kh in khoi if kh.moc in nhom_la for k in kh.khung if k.diem is not None]
        print(f"\n=== Bảng ngưỡng — người đã đăng ký: {len(that)} khung có điểm ({', '.join(sorted(nhom_that)) or '-'}); "
              f"người chưa đăng ký: {len(la)} khung ({', '.join(sorted(nhom_la)) or '-'})")
        if that:
            print(f"  người đã đăng ký: min {_f(min(that))}, trung vị {_f(phan_vi(that, 50))}")
        if la:
            print(f"  người chưa đăng ký: max {_f(max(la))}, trung vị {_f(phan_vi(la, 50))}")
        print(f"  {'ngưỡng':>7}  {'% khung người thật đạt':>23}  {'% khung người lạ lọt':>21}")
        for r in bang_nguong(that, la):
            print(f"  {r['nguong']:>7.3f}  {_f(r['that_dat'], 1):>23}  {_f(r['la_lot'], 1):>21}")
        print("  Tính theo khung, không theo người — ghi kèm số người khi đưa vào báo cáo.")


if __name__ == "__main__":
    main()
