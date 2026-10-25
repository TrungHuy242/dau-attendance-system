"""Lệnh tổng hợp độ trễ nhận diện và liveness từ file CSV đo số liệu (D5).

Cách dùng:
    python -m app.commands.tong_hop_do_tre <file.csv> [--loai RECOGNIZE|LIVENESS]
"""

import argparse
import os
import sys
from typing import Any, Dict, List, Optional

for _luong in (sys.stdout, sys.stderr):
    if hasattr(_luong, "reconfigure"):
        try:
            _luong.reconfigure(encoding="utf-8")
        except Exception:
            pass

from app.core.do_so_lieu import CSV_HEADER, doc_bang_csv, doc_so, phan_vi


def tinh_tong_hop_do_tre(file_path: str, loai: Optional[str] = None) -> Dict[str, Any]:
    """Đọc file CSV đo số liệu và tính toán các chỉ số thống kê độ trễ.

    Args:
        file_path: Đường dẫn tới file CSV đo số liệu.
        loai: Bộ lọc tuỳ chọn ('RECOGNIZE' hoặc 'LIVENESS').

    Returns:
        Dict chứa:
            - 'tong_so_luot': int
            - 'outcomes': Dict[str, Dict[str, float]] (so_luot, ty_le_phan_tram)
            - 'chi_so': Dict[str, Dict[str, Optional[float]]] (so_mau, p50, p95, max) cho latency_ms, server_ms, client_rtt_prev_ms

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
    header = cac_dong[0]
    reader = cac_dong[1:]

    if [c.strip() for c in header] != CSV_HEADER:
        raise ValueError(
            f"Tiêu đề file CSV không đúng định dạng đo số liệu.\n"
            f"Kỳ vọng: {CSV_HEADER}\n"
            f"Thực tế: {header}"
        )

    tong_so_luot = 0
    outcome_counts: Dict[str, int] = {}
    latency_vals: List[float] = []
    server_vals: List[float] = []
    client_rtt_vals: List[float] = []

    for row in reader:
        if not row or len(row) < len(CSV_HEADER):
            continue

        row_loai = row[1].strip()
        if loai and row_loai != loai:
            continue

        tong_so_luot += 1
        outcome = row[3].strip()
        if outcome:
            outcome_counts[outcome] = outcome_counts.get(outcome, 0) + 1

        # latency_ms (cột 5)
        raw_lat = row[5].strip()
        if raw_lat:
            try:
                latency_vals.append(doc_so(raw_lat))
            except ValueError:
                pass

        # server_ms (cột 6)
        raw_srv = row[6].strip()
        if raw_srv:
            try:
                server_vals.append(doc_so(raw_srv))
            except ValueError:
                pass

        # client_rtt_prev_ms (cột 7)
        raw_rtt = row[7].strip()
        if raw_rtt:
            try:
                client_rtt_vals.append(doc_so(raw_rtt))
            except ValueError:
                pass

    # Thống kê outcome
    outcomes: Dict[str, Dict[str, Any]] = {}
    for oct_name, cnt in outcome_counts.items():
        pct = round(cnt / tong_so_luot * 100, 2) if tong_so_luot > 0 else 0.0
        outcomes[oct_name] = {"so_luot": cnt, "ty_le_phan_tram": pct}

    def _thong_ke_cot(vals: List[float]) -> Dict[str, Any]:
        if not vals:
            return {"so_mau": 0, "p50": None, "p95": None, "max": None}
        return {
            "so_mau": len(vals),
            "p50": phan_vi(vals, 50),
            "p95": phan_vi(vals, 95),
            "max": max(vals),
        }

    return {
        "tong_so_luot": tong_so_luot,
        "outcomes": outcomes,
        "chi_so": {
            "latency_ms": _thong_ke_cot(latency_vals),
            "server_ms": _thong_ke_cot(server_vals),
            "client_rtt_prev_ms": _thong_ke_cot(client_rtt_vals),
        },
    }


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
        so_mau = cs.get("so_mau", 0)
        p50 = cs.get("p50")
        p95 = cs.get("p95")
        max_v = cs.get("max")
        p50_str = f"{p50:.2f} ms" if p50 is not None else "-"
        p95_str = f"{p95:.2f} ms" if p95 is not None else "-"
        max_str = f"{max_v:.2f} ms" if max_v is not None else "-"
        print(f"  • {ten}:")
        print(f"      Số mẫu: {so_mau} | p50: {p50_str} | p95: {p95_str} | max: {max_str}")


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
