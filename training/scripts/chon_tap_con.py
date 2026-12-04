"""Script thống kê CASIA-WebFace, thử các mức cắt tập con, xuất danh sách TSV và đóng gói memmap.

Ví dụ:
  python training/scripts/chon_tap_con.py --goc <thu_muc_casia> --txt <casia-webface.txt> --thu
  python training/scripts/chon_tap_con.py --goc ... --txt ... --toi-thieu 10 --toi-da 40 --seed 42 --ra runs/tap_con.tsv --tep-goi runs/casia_con.bin
"""

from __future__ import annotations

import argparse
import logging
from pathlib import Path
import random
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import cv2  # noqa: E402
import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from dau_train.du_lieu import dong_goi_casia, quet_casia_chi_tiet  # noqa: E402
from dau_train.tap_con import (  # noqa: E402
    chon_tap_con,
    doc_danh_sach,
    doc_danh_sach_txt,
    ghi_danh_sach,
    so_sanh_quet_va_txt,
)

CAC_MUC_TOI_THIEU: tuple[int, ...] = (10, 15)
CAC_MUC_TOI_DA: tuple[int | None, ...] = (20, 30, 40, 60, None)


def _cau_hinh_utf8_va_logging() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass
    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s: %(message)s",
        stream=sys.stdout,
    )


def _phan_tich_tham_so() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Thống kê, đối chiếu và chọn tập con CASIA-WebFace vừa đủ cho huấn luyện."
    )
    parser.add_argument("--goc", type=Path, required=True, help="Thư mục gốc chứa các thư mục người của CASIA-WebFace")
    parser.add_argument("--txt", type=Path, default=None, help="Đường dẫn tệp casia-webface.txt")
    parser.add_argument(
        "--nguon",
        choices=("txt", "quet"),
        default="txt",
        help="Nguồn danh sách mẫu dùng để lọc tập con (mặc định: txt)",
    )
    parser.add_argument(
        "--thu",
        action="store_true",
        help="Chỉ in thống kê và bảng thử các mức cắt, không ghi tệp danh sách hay tệp gói",
    )
    parser.add_argument("--toi-thieu", type=int, default=10, help="Số ảnh tối thiểu mỗi người (mặc định: 10)")
    parser.add_argument(
        "--toi-da",
        type=int,
        default=None,
        help="Số ảnh tối đa mỗi người; bỏ trống nếu không cắt trần trên",
    )
    parser.add_argument("--seed", type=int, default=42, help="Seed cố định khi rút mẫu ngẫu nhiên (mặc định: 42)")
    parser.add_argument("--ra", type=Path, default=None, help="Đường dẫn tệp TSV đầu ra (bắt buộc khi không --thu)")
    parser.add_argument("--tep-goi", type=Path, default=None, help="Tùy chọn đóng gói ngay tập con vào tệp memmap")
    parser.add_argument(
        "--luoi-du",
        type=Path,
        default=None,
        help="Tùy chọn đường dẫn lưu lưới 4x4 của 16 ảnh chỉ có ở thư mục (ví dụ runs/luoi_16_chi_thu_muc.png)",
    )
    return parser.parse_args()


def _tim_tep_txt(goc: Path, txt_arg: Path | None) -> Path | None:
    if txt_arg is not None:
        if not txt_arg.is_file():
            raise FileNotFoundError(f"Không tìm thấy tệp --txt đã chỉ định: {txt_arg}")
        return txt_arg

    for ung_vien in (goc.resolve().parent / "casia-webface.txt", goc.resolve() / "casia-webface.txt"):
        if ung_vien.is_file():
            return ung_vien
    return None


def _ve_luoi_16_anh_chi_thu_muc(
    mau_du: list[tuple[Path, int]], seed: int, duong_dan_luu: Path
) -> int:
    if not mau_du:
        return 0
    duong_dan_luu.parent.mkdir(parents=True, exist_ok=True)

    rng = random.Random(seed)
    so_chon = min(16, len(mau_du))
    chon = rng.sample(mau_du, k=so_chon)

    fig, axes = plt.subplots(4, 4, figsize=(8, 8))
    for idx_o, ax in enumerate(axes.flatten()):
        ax.axis("off")
        if idx_o >= so_chon:
            continue
        duong_dan, nhan = chon[idx_o]
        anh_bgr = cv2.imread(str(duong_dan), cv2.IMREAD_COLOR)
        if anh_bgr is None:
            ax.set_title(f"Lỗi đọc ({duong_dan.name})", fontsize=8)
            continue
        anh_rgb = cv2.cvtColor(anh_bgr, cv2.COLOR_BGR2RGB)
        ax.imshow(anh_rgb)
        ax.set_title(f"{duong_dan.parent.name} (nhãn {nhan})", fontsize=8)

    fig.suptitle("16 ảnh ngẫu nhiên chỉ có ở thư mục (không có trong casia-webface.txt)", fontsize=10)
    fig.tight_layout()
    fig.savefig(duong_dan_luu, dpi=150)
    plt.close(fig)
    return so_chon


def _in_phan_vi(thong_ke: dict[str, object], ten_nguon: str) -> None:
    pv = thong_ke["phan_vi_truoc"]
    assert isinstance(pv, dict)
    print(f"\n=== 3. PHÂN BỐ SỐ ẢNH / NGƯỜI TRƯỚC KHI CẮT (nguồn: {ten_nguon}) ===")
    print(f"Tổng số người: {thong_ke['so_nguoi_truoc']:,} | Tổng số ảnh: {thong_ke['so_anh_truoc']:,}")
    print(
        f"Số ảnh / người: min={pv['min']} | P10={pv['p10']} | P25={pv['p25']} | "
        f"P50(trung vị)={pv['p50']} | P75={pv['p75']} | P90={pv['p90']} | "
        f"P99={pv['p99']} | max={pv['max']}"
    )


def _in_bang_thu(mau_nguon: list[tuple[Path, int]], seed: int) -> None:
    print(f"\n=== 4. BẢNG THỬ CÁC MỨC CẮT (seed={seed}) ===")
    tieu_de = (
        f"{'toi_thieu':>9} | {'toi_da':>10} | {'Người giữ':>10} | {'% người':>8} | "
        f"{'Ảnh giữ':>11} | {'% ảnh':>7} | {'Gợi ý (>=90% người, <=60% ảnh)'}"
    )
    print(tieu_de)
    print("-" * len(tieu_de))

    for t_min in CAC_MUC_TOI_THIEU:
        for t_max in CAC_MUC_TOI_DA:
            _, tk = chon_tap_con(mau_nguon, toi_thieu=t_min, toi_da=t_max, seed=seed)
            nhan_max = "không cắt" if t_max is None else str(t_max)
            pt_nguoi = float(tk["phan_tram_nguoi_giu"])
            pt_anh = float(tk["phan_tram_anh_giu"])
            dat_tieu_chi = "ĐẠT" if (pt_nguoi >= 90.0 and pt_anh <= 60.0) else ""
            print(
                f"{t_min:>9} | {nhan_max:>10} | {int(tk['so_nguoi_sau']):>10,} | "
                f"{pt_nguoi:>7.2f}% | {int(tk['so_anh_sau']):>11,} | "
                f"{pt_anh:>6.2f}% | {dat_tieu_chi}"
            )


def main() -> None:
    _cau_hinh_utf8_va_logging()
    args = _phan_tich_tham_so()

    tep_txt = _tim_tep_txt(args.goc, args.txt)
    if args.nguon == "txt" and tep_txt is None:
        raise FileNotFoundError(
            "Chế độ --nguon txt cần tệp casia-webface.txt (truyền qua --txt hoặc đặt ở thư mục cha của --goc)."
        )

    mau_quet, so_nguoi_quet, so_rong_quet = quet_casia_chi_tiet(args.goc)

    mau_txt: list[tuple[Path, int]] | None = None
    if tep_txt is not None:
        print("=== 1. THỐNG KÊ TỆP CASIA-WEBFACE.TXT ===")
        mau_txt, tk_txt = doc_danh_sach_txt(tep_txt, args.goc)
        print(f"Tệp danh sách:               {tep_txt}")
        print(f"Số dòng hợp lệ:              {tk_txt['so_dong']:,}")
        print(
            f"Cột 3 (số thực):             min={tk_txt['cot_3_min']} | "
            f"trung vị={tk_txt['cot_3_trung_vi']} | max={tk_txt['cot_3_max']}"
        )
        print(f"Cột 4 (các giá trị khác nhau): {tk_txt['cot_4_gia_tri_khac_nhau']} -> phân bố {tk_txt['cot_4_phan_bo']}")

        print("\n=== 2. ĐỐI CHIẾU QUÉT THƯ MỤC VỚI CASIA-WEBFACE.TXT ===")
        doi_chieu = so_sanh_quet_va_txt(mau_quet, mau_txt, args.goc)
        print(
            f"Quét thư mục: {doi_chieu['so_anh_quet']:,} ảnh "
            f"({so_nguoi_quet:,} người, bỏ qua {so_rong_quet:,} thư mục rỗng)"
        )
        print(f"Chung cả hai bên:            {doi_chieu['so_anh_chung']:,} ảnh")
        print(f"Chỉ có ở thư mục:            {doi_chieu['so_chi_o_thu_muc']:,} ảnh")
        print(f"Chỉ có ở txt:                {doi_chieu['so_chi_o_txt']:,} ảnh")
        print(
            f"Nhãn phần giao khớp trực tiếp: {doi_chieu['nhan_khop_truc_tiep']} "
            f"(khớp {doi_chieu['so_mau_khop_nhan_truc_tiep']:,}, lệch {doi_chieu['so_mau_lech_nhan_truc_tiep']:,}) | "
            f"Khớp ánh xạ 1-1: {doi_chieu['nhan_khop_mot_mot']}"
        )

        mau_du = doi_chieu["mau_chi_o_thu_muc"]
        assert isinstance(mau_du, list)
        if args.luoi_du is not None and mau_du:
            so_ve = _ve_luoi_16_anh_chi_thu_muc(mau_du, args.seed, args.luoi_du)
            print(f"Đã lưu lưới {so_ve} ảnh chỉ có ở thư mục tại: {args.luoi_du}")
        elif not args.thu and args.ra is not None and mau_du:
            duong_dan_luoi_mac_dinh = args.ra.parent / "luoi_16_chi_thu_muc.png"
            so_ve = _ve_luoi_16_anh_chi_thu_muc(mau_du, args.seed, duong_dan_luoi_mac_dinh)
            print(f"Đã lưu lưới {so_ve} ảnh chỉ có ở thư mục tại: {duong_dan_luoi_mac_dinh}")
    else:
        print("=== 1 & 2. KHÔNG CÓ TỆP TXT — CHỈ DÙNG DANH SÁCH QUÉT THƯ MỤC ===")
        print(f"Quét thư mục: {len(mau_quet):,} ảnh ({so_nguoi_quet:,} người, {so_rong_quet:,} thư mục rỗng)")

    if args.nguon == "txt":
        assert mau_txt is not None
        mau_nguon = mau_txt
    else:
        mau_nguon = mau_quet

    # Lấy phân bố trước khi cắt thông qua một lần gọi không cắt.
    _, tk_goc = chon_tap_con(mau_nguon, toi_thieu=1, toi_da=None, seed=args.seed)
    _in_phan_vi(tk_goc, args.nguon)

    if args.thu:
        _in_bang_thu(mau_nguon, args.seed)
        return

    if args.ra is None:
        raise ValueError("Khi không dùng cờ --thu, bắt buộc chỉ định đường dẫn tệp đầu ra qua --ra.")

    mau_con, tk_con = chon_tap_con(
        mau_nguon, toi_thieu=args.toi_thieu, toi_da=args.toi_da, seed=args.seed
    )
    print("\n=== 4. KẾT QUẢ CHỌN TẬP CON ===")
    print(
        f"Tham số: nguồn={args.nguon}, toi_thieu={args.toi_thieu}, "
        f"toi_da={args.toi_da}, seed={args.seed}"
    )
    print(
        f"Giữ lại: {tk_con['so_nguoi_sau']:,}/{tk_con['so_nguoi_truoc']:,} người "
        f"({tk_con['phan_tram_nguoi_giu']}%) | "
        f"{tk_con['so_anh_sau']:,}/{tk_con['so_anh_truoc']:,} ảnh "
        f"({tk_con['phan_tram_anh_giu']}%)"
    )

    ghi_danh_sach(
        mau_con,
        args.ra,
        goc=args.goc,
        toi_thieu=args.toi_thieu,
        toi_da=args.toi_da,
        seed=args.seed,
        nguon=args.nguon,
    )
    print(f"Đã ghi danh sách tập con vào: {args.ra}")

    if args.tep_goi is not None:
        # Đọc lại từ chính tệp TSV vừa ghi để đảm bảo đóng gói và huấn luyện dùng đúng một nguồn.
        mau_tu_tsv = doc_danh_sach(args.ra, args.goc)
        thong_tin_goi = dong_goi_casia(mau_tu_tsv, args.tep_goi)
        dung_luong_mb = int(thong_tin_goi["tong_byte"]) / (1024 * 1024)
        print(
            f"Đã đóng gói {thong_tin_goi['so_anh']:,} ảnh vào: "
            f"{args.tep_goi} ({dung_luong_mb:.2f} MB)"
        )


if __name__ == "__main__":
    main()
