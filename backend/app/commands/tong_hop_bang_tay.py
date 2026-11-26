"""Lệnh tổng hợp số liệu đo bằng bảng tay (D6).

Cách dùng:
    python -m app.commands.tong_hop_bang_tay chinh-xac <file.csv>
    python -m app.commands.tong_hop_bang_tay gia-mao <file.csv>
"""

import argparse
import os
import sys
from typing import Any, Dict, List, Optional, Tuple

for _luong in (sys.stdout, sys.stderr):
    if hasattr(_luong, "reconfigure"):
        try:
            _luong.reconfigure(encoding="utf-8")
        except Exception:
            pass

from app.core.do_so_lieu import doc_bang_csv, doc_so, phan_vi

HEADER_CHINH_XAC = ["luot", "nguoi_that", "ket_qua", "nhan_la", "so_giay", "ghi_chu"]
HEADER_GIA_MAO = ["luot", "loai_tan_cong", "nguoi_bi_gia", "ket_qua_cuoi", "outcome_cuoi", "ghi_chu"]
LOAI_TAN_CONG_HOP_LE = {"ANH_IN", "ANH_MAN_HINH", "VIDEO"}
KET_QUA_CUOI_HOP_LE = {"BI_CHAN", "LOT"}
# Cot `ket_qua` cua bang chinh xac: dung chuoi outcome cua `recognition_service` (RECOGNIZE_*), cong
# `HET_GIO` khi qua 15 giay khong ra ket qua. Viet tay o day de lenh khong phai nap ca service nhan
# dien; test_do_so_lieu.py kiem tap nay khop voi hang so cua service.
KET_QUA_HOP_LE = {
    "ACCEPTED", "ALREADY_RECORDED", "NO_FACE", "LIVENESS_FAILED", "LOW_CONFIDENCE",
    "CHALLENGE_PENDING", "MULTIPLE_FACES", "NEEDS_VERIFICATION", "HET_GIO",
    # Ra / vào (docs/09): trạm RA và lượt vào lại
    "CHECKED_OUT", "ALREADY_CHECKED_OUT", "NOT_CHECKED_IN", "REENTERED",
}


def tinh_tong_hop_chinh_xac(file_path: str) -> Dict[str, Any]:
    """Tổng hợp số liệu từ file CSV đo độ chính xác nhận diện.

    Quy tắc phân loại:
        - Nhận đúng: nguoi_that khác LA và nhan_la == nguoi_that
        - Nhận nhầm người: nhan_la khác - và khác nguoi_that
        - Người thật bị từ chối: nguoi_that khác LA và nhan_la == -
        - Người lạ bị chặn: nguoi_that == LA và nhan_la == -
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Không tìm thấy file: {file_path}")

    cac_dong = doc_bang_csv(file_path)
    if not cac_dong:
        raise ValueError("File CSV rỗng, không có dòng tiêu đề.")
    header = cac_dong[0]
    reader = cac_dong[1:]

    clean_header = [c.strip() for c in header]
    if clean_header != HEADER_CHINH_XAC:
        raise ValueError(
            f"Tiêu đề file không đúng định dạng đo chính xác.\n"
            f"Kỳ vọng: {HEADER_CHINH_XAC}\n"
            f"Thực tế: {header}"
        )

    nhan_dung = 0
    nhan_nham = 0
    nguoi_that_tu_choi = 0
    nguoi_la_chan = 0
    danh_sach_nhan_nham: List[Dict[str, Any]] = []
    danh_sach_so_giay: List[float] = []
    dong_loi: List[Tuple[int, str]] = []
    tong_hop_le = 0

    for idx, row in enumerate(reader, start=2):
        if not row or all(c.strip() == "" for c in row):
            continue

        if len(row) < 5:
            dong_loi.append((idx, f"Dòng thiếu cột (yêu cầu tối thiểu 5 cột, có {len(row)})"))
            continue

        luot_str = row[0].strip()
        nguoi_that = row[1].strip()
        ket_qua = row[2].strip()
        nhan_la = row[3].strip()
        so_giay_str = row[4].strip()

        if not nguoi_that:
            dong_loi.append((idx, "Cột 'nguoi_that' bị trống"))
            continue
        if ket_qua not in KET_QUA_HOP_LE:
            dong_loi.append((idx, f"Kết quả '{ket_qua}' không hợp lệ (cho phép: {sorted(KET_QUA_HOP_LE)})"))
            continue
        if not nhan_la:
            dong_loi.append((idx, "Cột 'nhan_la' bị trống"))
            continue

        try:
            so_giay = doc_so(so_giay_str)
            if so_giay < 0:
                dong_loi.append((idx, f"Số giây âm không hợp lệ: {so_giay_str}"))
                continue
        except ValueError:
            dong_loi.append((idx, f"Số giây không phải số thực: '{so_giay_str}'"))
            continue

        # Dòng hợp lệ
        tong_hop_le += 1
        danh_sach_so_giay.append(so_giay)

        # Phân loại
        if nhan_la != "-" and nhan_la != nguoi_that:
            nhan_nham += 1
            danh_sach_nhan_nham.append({
                "dong": idx,
                "luot": luot_str,
                "nguoi_that": nguoi_that,
                "nhan_la": nhan_la,
            })
        elif nguoi_that != "LA" and nhan_la == nguoi_that:
            nhan_dung += 1
        elif nguoi_that != "LA" and nhan_la == "-":
            nguoi_that_tu_choi += 1
        elif nguoi_that == "LA" and nhan_la == "-":
            nguoi_la_chan += 1
        else:
            dong_loi.append((idx, f"Kết hợp giá trị không hợp lệ: nguoi_that='{nguoi_that}', nhan_la='{nhan_la}'"))
            tong_hop_le -= 1
            danh_sach_so_giay.pop()

    ty_le = {
        "nhan_dung": round(nhan_dung / tong_hop_le * 100, 2) if tong_hop_le > 0 else 0.0,
        "nhan_nham": round(nhan_nham / tong_hop_le * 100, 2) if tong_hop_le > 0 else 0.0,
        "nguoi_that_tu_choi": round(nguoi_that_tu_choi / tong_hop_le * 100, 2) if tong_hop_le > 0 else 0.0,
        "nguoi_la_chan": round(nguoi_la_chan / tong_hop_le * 100, 2) if tong_hop_le > 0 else 0.0,
    }

    return {
        "tong_hop_le": tong_hop_le,
        "tong_dong_bo": len(dong_loi),
        "dong_loi": dong_loi,
        "nhan_dung": nhan_dung,
        "nhan_nham": nhan_nham,
        "nguoi_that_tu_choi": nguoi_that_tu_choi,
        "nguoi_la_chan": nguoi_la_chan,
        "cac_luot_nhan_nham": danh_sach_nhan_nham,
        "ty_le": ty_le,
        "so_giay": {
            "p50": phan_vi(danh_sach_so_giay, 50),
            "p95": phan_vi(danh_sach_so_giay, 95),
        },
    }


def tinh_tong_hop_gia_mao(file_path: str) -> Dict[str, Any]:
    """Tổng hợp số liệu từ file CSV đo chống giả mạo.

    Tính tỷ lệ BI_CHAN theo từng loại tấn công (ANH_IN | ANH_MAN_HINH | VIDEO) và tổng chung.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Không tìm thấy file: {file_path}")

    cac_dong = doc_bang_csv(file_path)
    if not cac_dong:
        raise ValueError("File CSV rỗng, không có dòng tiêu đề.")
    header = cac_dong[0]
    reader = cac_dong[1:]

    clean_header = [c.strip() for c in header]
    if clean_header != HEADER_GIA_MAO:
        raise ValueError(
            f"Tiêu đề file không đúng định dạng đo chống giả mạo.\n"
            f"Kỳ vọng: {HEADER_GIA_MAO}\n"
            f"Thực tế: {header}"
        )

    dong_loi: List[Tuple[int, str]] = []
    thong_ke_loai: Dict[str, Dict[str, int]] = {
        loai: {"tong": 0, "bi_chan": 0, "lot": 0} for loai in sorted(LOAI_TAN_CONG_HOP_LE)
    }
    tong_hop_le = 0

    for idx, row in enumerate(reader, start=2):
        if not row or all(c.strip() == "" for c in row):
            continue

        if len(row) < 5:
            dong_loi.append((idx, f"Dòng thiếu cột (yêu cầu tối thiểu 5 cột, có {len(row)})"))
            continue

        loai_tc = row[1].strip()
        ket_qua_cuoi = row[3].strip()

        if loai_tc not in LOAI_TAN_CONG_HOP_LE:
            dong_loi.append((idx, f"Loại tấn công '{loai_tc}' không hợp lệ (cho phép: {sorted(LOAI_TAN_CONG_HOP_LE)})"))
            continue

        if ket_qua_cuoi not in KET_QUA_CUOI_HOP_LE:
            dong_loi.append((idx, f"Kết quả cuối '{ket_qua_cuoi}' không hợp lệ (cho phép: {sorted(KET_QUA_CUOI_HOP_LE)})"))
            continue

        tong_hop_le += 1
        thong_ke_loai[loai_tc]["tong"] += 1
        if ket_qua_cuoi == "BI_CHAN":
            thong_ke_loai[loai_tc]["bi_chan"] += 1
        else:
            thong_ke_loai[loai_tc]["lot"] += 1

    theo_loai: Dict[str, Dict[str, Any]] = {}
    tong_bi_chan = 0
    tong_lot = 0

    for loai, d in thong_ke_loai.items():
        t = d["tong"]
        bc = d["bi_chan"]
        lt = d["lot"]
        tong_bi_chan += bc
        tong_lot += lt
        tl_chan = round(bc / t * 100, 2) if t > 0 else 0.0
        theo_loai[loai] = {
            "tong": t,
            "bi_chan": bc,
            "lot": lt,
            "ty_le_chan": tl_chan,
        }

    tl_chan_tong = round(tong_bi_chan / tong_hop_le * 100, 2) if tong_hop_le > 0 else 0.0

    return {
        "tong_hop_le": tong_hop_le,
        "tong_dong_bo": len(dong_loi),
        "dong_loi": dong_loi,
        "theo_loai": theo_loai,
        "tong_chung": {
            "tong": tong_hop_le,
            "bi_chan": tong_bi_chan,
            "lot": tong_lot,
            "ty_le_chan": tl_chan_tong,
        },
    }


def in_ket_qua_chinh_xac(kq: Dict[str, Any]) -> None:
    """In kết quả tổng hợp độ chính xác."""
    print("=== TỔNG HỢP ĐỘ CHÍNH XÁC NHẬN DIỆN (BẢNG TAY) ===")
    print(f"Tổng số lượt hợp lệ: {kq['tong_hop_le']}")
    print("\n--- Phân loại lượt đo ---")
    print(f"  • Nhận đúng:             {kq['nhan_dung']} lượt ({kq['ty_le']['nhan_dung']}%)")
    print(f"  • Nhận nhầm người:       {kq['nhan_nham']} lượt ({kq['ty_le']['nhan_nham']}%)")
    print(f"  • Người thật bị từ chối: {kq['nguoi_that_tu_choi']} lượt ({kq['ty_le']['nguoi_that_tu_choi']}%)")
    print(f"  • Người lạ bị chặn:      {kq['nguoi_la_chan']} lượt ({kq['ty_le']['nguoi_la_chan']}%)")

    if kq["cac_luot_nhan_nham"]:
        print("\n  [CẢNH BÁO] Danh sách các lượt nhận nhầm người:")
        for ca in kq["cac_luot_nhan_nham"]:
            print(f"    - Dòng {ca['dong']} (Lượt {ca['luot']}): người thật '{ca['nguoi_that']}' bị nhận nhầm thành '{ca['nhan_la']}'")

    print("\n--- Thời gian hoàn thành (so_giay) ---")
    p50 = kq["so_giay"]["p50"]
    p95 = kq["so_giay"]["p95"]
    p50_s = f"{p50:.2f} s" if p50 is not None else "-"
    p95_s = f"{p95:.2f} s" if p95 is not None else "-"
    print(f"  • p50: {p50_s} | p95: {p95_s}")

    if kq["dong_loi"]:
        print("\n--- Dòng sai giá trị bị bỏ qua ---")
        for so_dong, ly_do in kq["dong_loi"]:
            print(f"  [Dòng {so_dong}] {ly_do}")
        print(f"Tổng số dòng bị bỏ: {kq['tong_dong_bo']}")


def in_ket_qua_gia_mao(kq: Dict[str, Any]) -> None:
    """In kết quả tổng hợp chống giả mạo."""
    print("=== TỔNG HỢP TỶ LỆ CHẶN GIẢ MẠO (BẢNG TAY) ===")
    print(f"Tổng số lượt hợp lệ: {kq['tong_hop_le']}")
    print("\n--- Tỷ lệ chặn theo loại tấn công ---")
    for loai, d in sorted(kq["theo_loai"].items()):
        print(f"  • {loai:12}: {d['bi_chan']}/{d['tong']} bị chặn ({d['ty_le_chan']}%)")

    tc = kq["tong_chung"]
    print(f"\n  • TỔNG CHUNG  : {tc['bi_chan']}/{tc['tong']} bị chặn ({tc['ty_le_chan']}%)")

    if kq["dong_loi"]:
        print("\n--- Dòng sai giá trị bị bỏ qua ---")
        for so_dong, ly_do in kq["dong_loi"]:
            print(f"  [Dòng {so_dong}] {ly_do}")
        print(f"Tổng số dòng bị bỏ: {kq['tong_dong_bo']}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tổng hợp số liệu từ các bảng ghi tay đo chính xác và chống giả mạo."
    )
    parser.add_argument(
        "che_do",
        choices=["chinh-xac", "gia-mao"],
        help="Chế độ tổng hợp: 'chinh-xac' hoặc 'gia-mao'",
    )
    parser.add_argument("file_csv", help="Đường dẫn tới file CSV bảng ghi tay")
    args = parser.parse_args()

    try:
        if args.che_do == "chinh-xac":
            kq = tinh_tong_hop_chinh_xac(args.file_csv)
            in_ket_qua_chinh_xac(kq)
        else:
            kq = tinh_tong_hop_gia_mao(args.file_csv)
            in_ket_qua_gia_mao(kq)
    except FileNotFoundError as e:
        print(f"Lỗi: {e}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(f"Lỗi: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
