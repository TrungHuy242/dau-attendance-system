"""Lệnh tổng hợp độ trễ nhận diện và liveness từ file CSV đo số liệu (D5).

Cách dùng:
    python -m app.commands.tong_hop_do_tre <file.csv> [--loai RECOGNIZE|LIVENESS]

File có cột `nguon` (từ N7) thì in thêm hai bảng:
- theo từng nguồn (LAPTOP, từng trạm điện thoại);
- theo SỐ NGUỒN đang xử lý chồng thời gian với lượt đó (1 = chỉ mình nó, 2 = có một nguồn khác cùng lúc...).
  Backend chạy mô hình tuần tự, nên bảng này cho thấy nhiều trạm làm mỗi lượt chậm đi bao nhiêu (docs/09 mục 3.3).
"""

import argparse
import os
import sys
from datetime import datetime, timedelta
from typing import Any, Callable, Dict, List, Optional, Tuple

for _luong in (sys.stdout, sys.stderr):
    if hasattr(_luong, "reconfigure"):
        try:
            _luong.reconfigure(encoding="utf-8")
        except Exception:
            pass

from app.core.do_so_lieu import CSV_HEADER, CSV_HEADER_CU, CSV_HEADER_N7, doc_bang_csv, doc_so, phan_vi


def _thong_ke_cot(vals: List[float]) -> Dict[str, Any]:
    if not vals:
        return {"so_mau": 0, "p50": None, "p95": None, "max": None}
    return {
        "so_mau": len(vals),
        "p50": phan_vi(vals, 50),
        "p95": phan_vi(vals, 95),
        "max": max(vals),
    }


def _them_so(raw: str, dich: List[float]) -> None:
    raw = raw.strip()
    if raw:
        try:
            dich.append(doc_so(raw))
        except ValueError:
            pass


def tinh_tong_hop_do_tre(file_path: str, loai: Optional[str] = None) -> Dict[str, Any]:
    """Đọc file CSV đo số liệu và tính toán các chỉ số thống kê độ trễ.

    Args:
        file_path: Đường dẫn tới file CSV đo số liệu (tiêu đề 11 cột từ N7, hoặc 9 cột kiểu cũ).
        loai: Bộ lọc tuỳ chọn ('RECOGNIZE' hoặc 'LIVENESS').

    Returns:
        Dict chứa:
            - 'tong_so_luot': int
            - 'outcomes': Dict[str, Dict[str, float]] (so_luot, ty_le_phan_tram)
            - 'chi_so': Dict[str, Dict[str, Optional[float]]] (so_mau, p50, p95, max) cho latency_ms, server_ms,
              client_rtt_prev_ms
            - 'theo_nguon', 'theo_dong_thoi': thống kê server_ms theo nguồn / theo số nguồn gửi cùng lúc
              (rỗng với file kiểu cũ)

    Raises:
        FileNotFoundError: Nếu file không tồn tại.
        ValueError: Nếu tiêu đề file CSV không đúng định dạng.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Không tìm thấy file: {file_path}")

    # File do may ghi, nhung co the da duoc mo roi luu lai bang Excel -> doc qua doc_bang_csv.
    cac_dong = doc_bang_csv(file_path)
    if not cac_dong:
        raise ValueError("File CSV rỗng, không có dòng tiêu đề.")
    tieu_de = [c.strip() for c in cac_dong[0]]
    if tieu_de not in (CSV_HEADER, CSV_HEADER_N7, CSV_HEADER_CU):
        raise ValueError(
            f"Tiêu đề file CSV không đúng định dạng đo số liệu.\n"
            f"Kỳ vọng: {CSV_HEADER}\n"
            f"Thực tế: {cac_dong[0]}"
        )
    co_nguon = tieu_de in (CSV_HEADER, CSV_HEADER_N7)
    # Dòng thiếu cột ly_do (cuối) vẫn đọc được: chỉ cần đủ đến cột huong.
    so_cot = min(len(tieu_de), len(CSV_HEADER_N7))

    tong_so_luot = 0
    outcome_counts: Dict[str, int] = {}
    latency_vals: List[float] = []
    server_vals: List[float] = []
    client_rtt_vals: List[float] = []
    # (nguon, bat_dau, ket_thuc, server_ms) để tính độ chồng thời gian giữa các nguồn
    luot_co_nguon: List[Tuple[str, datetime, datetime, float]] = []

    for row in cac_dong[1:]:
        if not row or len(row) < so_cot:
            continue
        if loai and row[1].strip() != loai:
            continue

        tong_so_luot += 1
        outcome = row[3].strip()
        if outcome:
            outcome_counts[outcome] = outcome_counts.get(outcome, 0) + 1
        _them_so(row[5], latency_vals)  # latency_ms
        _them_so(row[6], server_vals)  # server_ms
        _them_so(row[7], client_rtt_vals)  # client_rtt_prev_ms

        if co_nguon and row[9].strip() and row[6].strip():
            try:
                # `thoi_diem` ghi lúc endpoint xong; bắt đầu = thoi_diem - server_ms.
                ket_thuc = datetime.fromisoformat(row[0].strip().replace("Z", "+00:00"))
                srv = doc_so(row[6])
            except ValueError:
                continue
            luot_co_nguon.append((row[9].strip(), ket_thuc - timedelta(milliseconds=srv), ket_thuc, srv))

    outcomes: Dict[str, Dict[str, Any]] = {}
    for oct_name, cnt in outcome_counts.items():
        pct = round(cnt / tong_so_luot * 100, 2) if tong_so_luot > 0 else 0.0
        outcomes[oct_name] = {"so_luot": cnt, "ty_le_phan_tram": pct}

    theo_nguon: Dict[str, List[float]] = {}
    theo_dong_thoi: Dict[int, List[float]] = {}
    for nguon, bd, kt, srv in luot_co_nguon:
        theo_nguon.setdefault(nguon, []).append(srv)
        # Số NGUỒN khác có lượt chồng thời gian [bd, kt] với lượt này, cộng chính nó.
        khac = {n for n, bd2, kt2, _ in luot_co_nguon if n != nguon and bd2 < kt and kt2 > bd}
        theo_dong_thoi.setdefault(len(khac) + 1, []).append(srv)

    return {
        "tong_so_luot": tong_so_luot,
        "outcomes": outcomes,
        "chi_so": {
            "latency_ms": _thong_ke_cot(latency_vals),
            "server_ms": _thong_ke_cot(server_vals),
            "client_rtt_prev_ms": _thong_ke_cot(client_rtt_vals),
        },
        "theo_nguon": {k: _thong_ke_cot(v) for k, v in sorted(theo_nguon.items())},
        "theo_dong_thoi": {k: _thong_ke_cot(v) for k, v in sorted(theo_dong_thoi.items())},
    }


def _ms(v: Optional[float]) -> str:
    return f"{v:.2f} ms" if v is not None else "-"


def in_ket_qua(kq: Dict[str, Any], loai: Optional[str] = None) -> None:
    """In kết quả tổng hợp ra stdout theo định dạng rõ ràng."""
    tieu_de_loai = f" (Loại: {loai})" if loai else ""
    print(f"=== TỔNG HỢP ĐỘ TRỄ{tieu_de_loai} ===")
    print(f"Tổng số lượt: {kq['tong_so_luot']}")
    print("\n--- Phân bố kết quả (Outcome) ---")
    if not kq["outcomes"]:
        print("  (Không có dữ liệu)")
    else:
        for oct_name, info in sorted(kq["outcomes"].items()):
            print(f"  • {oct_name}: {info['so_luot']} lượt ({info['ty_le_phan_tram']}%)")

    print("\n--- Chỉ số độ trễ (mili-giây) ---")
    ten_hien_thi = {
        "latency_ms": "Độ trễ service (latency_ms)",
        "server_ms": "Thời gian endpoint (server_ms)",
        "client_rtt_prev_ms": "Khứ hồi trình duyệt lượt trước (client_rtt_prev_ms)",
    }
    for key, ten in ten_hien_thi.items():
        cs = kq["chi_so"].get(key, {})
        print(f"  • {ten}:")
        print(
            f"      Số mẫu: {cs.get('so_mau', 0)} | p50: {_ms(cs.get('p50'))} | p95: {_ms(cs.get('p95'))}"
            f" | max: {_ms(cs.get('max'))}"
        )

    _in_bang_nhom("Theo nguồn", kq.get("theo_nguon", {}), str)
    _in_bang_nhom("Theo số nguồn gửi cùng lúc", kq.get("theo_dong_thoi", {}), lambda k: f"{k} nguồn")


def _in_bang_nhom(tieu_de: str, nhom: Dict[Any, Dict[str, Any]], nhan: Callable[[Any], str]) -> None:
    if not nhom:
        return
    print(f"\n--- {tieu_de} (server_ms, gồm cả thời gian chờ mô hình) ---")
    for k, cs in nhom.items():
        print(
            f"  • {nhan(k)}: Số mẫu: {cs['so_mau']} | p50: {_ms(cs['p50'])} | p95: {_ms(cs['p95'])}"
            f" | max: {_ms(cs['max'])}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tổng hợp độ trễ nhận diện và liveness từ file CSV đo số liệu."
    )
    parser.add_argument("file_csv", help="Đường dẫn tới file CSV đo số liệu")
    parser.add_argument(
        "--loai",
        choices=["RECOGNIZE", "LIVENESS"],
        default=None,
        help="Lọc theo loại lượt đo (RECOGNIZE hoặc LIVENESS)",
    )
    args = parser.parse_args()

    try:
        kq = tinh_tong_hop_do_tre(args.file_csv, loai=args.loai)
    except FileNotFoundError as e:
        print(f"Lỗi: {e}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(f"Lỗi: {e}", file=sys.stderr)
        sys.exit(1)

    in_ket_qua(kq, loai=args.loai)


if __name__ == "__main__":
    main()
