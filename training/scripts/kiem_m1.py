"""Script kiểm tra dữ liệu bước M1 (CASIA-WebFace 112x112 và cặp đánh giá LFW).

Chạy được trên cả Kaggle (Linux) và máy dự phòng GTX 1060 (Windows).
Toàn bộ thực thi đặt trong `if __name__ == "__main__":` để `DataLoader(num_workers > 0)`
hoạt động an toàn với cơ chế `spawn` của Windows.
"""

from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path
import platform
import random
import sys
import time

# Đảm bảo import được gói `dau_train` dù chạy từ gốc repo hay từ thư mục `training/`,
# kể cả trong tiến trình con do DataLoader spawn trên Windows.
THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import cv2  # noqa: E402
import matplotlib  # noqa: E402

# Chạy không cần giao diện cửa sổ (trên máy chủ Kaggle và phiên dòng lệnh).
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from torch.utils.data import DataLoader  # noqa: E402

from dau_train.du_lieu import (  # noqa: E402
    CasiaDataset,
    doc_cap_lfw,
    dong_goi_casia,
    quet_casia_chi_tiet,
)
from dau_train.tien_xu_ly import KICH_THUOC, THU_TU_MAU, tensor_sang_anh  # noqa: E402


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
        description="Kiểm tra dữ liệu huấn luyện CASIA-WebFace và đánh giá LFW (bước M1)."
    )
    parser.add_argument("--casia", type=Path, required=True, help="Thư mục gốc chứa các thư mục người của CASIA-WebFace")
    parser.add_argument("--lfw", type=Path, required=True, help="Thư mục gốc của bộ dữ liệu LFW")
    parser.add_argument("--out", type=Path, required=True, help="Thư mục lưu m1_tom_tat.json và luoi_16.png")
    parser.add_argument(
        "--tep-goi",
        type=Path,
        default=None,
        help="Đường dẫn tệp gói CASIA đọc bằng memmap (chưa có tệp sẽ tự động đóng gói trước)",
    )
    parser.add_argument("--batch", type=int, default=256, help="Kích thước batch khi đo tốc độ đọc (mặc định: 256)")
    parser.add_argument("--so-batch", type=int, default=100, help="Tổng số batch đọc thử cho mỗi cấu hình workers (mặc định: 100)")
    parser.add_argument("--workers", type=str, default="2,4", help="Danh sách num_workers cách nhau dấu phẩy (mặc định: 2,4)")
    parser.add_argument("--seed", type=int, default=42, help="Seed cố định để tái lập kết quả (mặc định: 42)")
    return parser.parse_args()


def _tach_workers(chuoi_workers: str) -> list[int]:
    ket_qua: list[int] = []
    for phan in chuoi_workers.split(","):
        phan = phan.strip()
        if not phan:
            continue
        gia_tri = int(phan)
        if gia_tri < 0:
            raise ValueError(f"Giá trị workers không được âm: {gia_tri}")
        ket_qua.append(gia_tri)
    if not ket_qua:
        raise ValueError("Tham số --workers phải có ít nhất một số nguyên không âm.")
    return ket_qua


def _dem_dong_casia_txt(casia_dir: Path) -> tuple[Path | None, int | None]:
    """Tìm `casia-webface.txt` ở thư mục cha của `--casia` (hoặc ngay trong `--casia`)."""
    cac_vi_tri = [
        casia_dir.resolve().parent / "casia-webface.txt",
        casia_dir.resolve() / "casia-webface.txt",
    ]
    for tep in cac_vi_tri:
        if tep.is_file():
            so_dong = 0
            with open(tep, mode="r", encoding="utf-8", errors="replace") as f:
                for dong in f:
                    if dong.strip():
                        so_dong += 1
            return tep, so_dong
    return None, None


def _kiem_1000_anh(mau: list[tuple[Path, int]], seed: int) -> dict[str, object]:
    rng = random.Random(seed)
    so_luong_kiem = min(1000, len(mau))
    mau_kiem = rng.sample(mau, k=so_luong_kiem)

    so_dung_112 = 0
    so_khong_doc_duoc = 0
    so_sai_kich_thuoc = 0
    danh_sach_sai: list[dict[str, str]] = []

    for duong_dan, _ in mau_kiem:
        anh = cv2.imread(str(duong_dan), cv2.IMREAD_COLOR)
        if anh is None:
            so_khong_doc_duoc += 1
            if len(danh_sach_sai) < 10:
                danh_sach_sai.append({"duong_dan": str(duong_dan), "loi": "khong_doc_duoc"})
        elif anh.shape != (KICH_THUOC, KICH_THUOC, 3):
            so_sai_kich_thuoc += 1
            if len(danh_sach_sai) < 10:
                danh_sach_sai.append({"duong_dan": str(duong_dan), "loi": f"sai_kich_thuoc_{anh.shape}"})
        else:
            so_dung_112 += 1

    return {
        "so_anh_kiem": so_luong_kiem,
        "so_anh_dung_112x112": so_dung_112,
        "so_anh_khong_doc_duoc": so_khong_doc_duoc,
        "so_anh_sai_kich_thuoc": so_sai_kich_thuoc,
        "danh_sach_anh_sai_toi_da_10": danh_sach_sai,
    }


def _luu_luoi_16(mau: list[tuple[Path, int]], seed: int, duong_dan_luu: Path) -> int:
    rng = random.Random(seed)
    so_anh = min(16, len(mau))
    if so_anh == 0:
        return 0

    mau_chon = rng.sample(mau, k=so_anh)
    ds_kiem = CasiaDataset(mau_chon, train=False, tep_goi=None)

    fig, axes = plt.subplots(4, 4, figsize=(8, 8))
    axes_phang = axes.flatten()

    for idx_o, ax in enumerate(axes_phang):
        ax.axis("off")
        if idx_o >= so_anh:
            continue
        tensor, nhan = ds_kiem[idx_o]
        anh_bgr = tensor_sang_anh(tensor)
        # Chỉ đổi BGR sang RGB ngay lúc hiển thị bằng matplotlib; dữ liệu mô hình luôn giữ BGR.
        anh_rgb = cv2.cvtColor(anh_bgr, cv2.COLOR_BGR2RGB)
        ax.imshow(anh_rgb)
        ax.set_title(f"Nhãn: {nhan}", fontsize=9)

    fig.tight_layout()
    fig.savefig(duong_dan_luu, dpi=150)
    plt.close(fig)
    return so_anh


def _kiem_lfw(lfw_dir: Path) -> dict[str, object]:
    cap = doc_cap_lfw(lfw_dir)
    tong_cap = len(cap)
    so_cung_nguoi = sum(1 for _, _, cung in cap if cung)
    so_khac_nguoi = tong_cap - so_cung_nguoi

    da_kiem: dict[Path, bool] = {}
    file_thieu: list[str] = []
    so_file_thieu = 0

    for anh_1, anh_2, _ in cap:
        for duong_dan in (anh_1, anh_2):
            if duong_dan not in da_kiem:
                ton_tai = duong_dan.is_file()
                da_kiem[duong_dan] = ton_tai
                if not ton_tai:
                    so_file_thieu += 1
                    if len(file_thieu) < 10:
                        file_thieu.append(str(duong_dan))

    ba_cap_mau: list[dict[str, object]] = []
    lfw_resolved = lfw_dir.resolve()
    for anh_1, anh_2, cung in cap[:3]:
        try:
            p1 = str(anh_1.resolve().relative_to(lfw_resolved))
            p2 = str(anh_2.resolve().relative_to(lfw_resolved))
        except ValueError:
            p1 = str(anh_1)
            p2 = str(anh_2)
        ba_cap_mau.append({"anh_1": p1, "anh_2": p2, "cung_nguoi": cung})

    return {
        "tong_so_cap": tong_cap,
        "so_cap_cung_nguoi": so_cung_nguoi,
        "so_cap_khac_nguoi": so_khac_nguoi,
        "so_file_duy_nhat_kiem": len(da_kiem),
        "so_file_thieu": so_file_thieu,
        "danh_sach_file_thieu_toi_da_10": file_thieu,
        "ba_cap_mau": ba_cap_mau,
    }


def _do_toc_do(
    dataset: CasiaDataset,
    danh_sach_workers: list[int],
    batch_size: int,
    so_batch: int,
    seed: int,
) -> list[dict[str, object]]:
    """Đo tách biệt thời gian ra batch đầu (khởi động worker) và tốc độ ổn định (batch 2..cuối)."""
    ket_qua: list[dict[str, object]] = []
    if len(dataset) == 0 or so_batch <= 0:
        return ket_qua

    for w in danh_sach_workers:
        gen = torch.Generator()
        gen.manual_seed(seed)
        # Bật persistent_workers khi num_workers > 0 để giữ tiến trình worker sống qua các vòng lặp;
        # vòng huấn luyện thật (M4) cũng dùng thiết lập này để không tốn chi phí spawn lại mỗi epoch.
        loader = DataLoader(
            dataset,
            batch_size=batch_size,
            shuffle=True,
            num_workers=w,
            persistent_workers=(w > 0),
            generator=gen,
        )

        # 1. Thời gian ra batch đầu tiên (gồm chi phí khởi động worker và nạp module trên Windows).
        t_dau = time.perf_counter()
        it = iter(loader)
        batch_1, _ = next(it)
        thoi_gian_batch_dau = time.perf_counter() - t_dau
        so_anh_batch_dau = int(batch_1.shape[0])

        # 2. Tốc độ ổn định từ batch thứ 2 đến batch thứ `so_batch`.
        so_batch_can_them = max(0, so_batch - 1)
        so_batch_on_dinh = 0
        tong_anh_on_dinh = 0
        t_on_dinh = time.perf_counter()

        while so_batch_on_dinh < so_batch_can_them:
            try:
                batch_tiep, _ = next(it)
            except StopIteration:
                it = iter(loader)
                batch_tiep, _ = next(it)
            tong_anh_on_dinh += int(batch_tiep.shape[0])
            so_batch_on_dinh += 1

        thoi_gian_on_dinh = time.perf_counter() - t_on_dinh
        toc_do_on_dinh = (
            tong_anh_on_dinh / thoi_gian_on_dinh
            if so_batch_on_dinh > 0 and thoi_gian_on_dinh > 0
            else 0.0
        )

        # Đóng tường minh persistent workers trước khi đo cấu hình tiếp theo.
        del it
        del loader

        ket_qua.append(
            {
                "num_workers": w,
                "persistent_workers": w > 0,
                "so_anh_batch_dau": so_anh_batch_dau,
                "thoi_gian_batch_dau_giay": round(thoi_gian_batch_dau, 4),
                "so_batch_on_dinh": so_batch_on_dinh,
                "tong_so_anh_on_dinh": tong_anh_on_dinh,
                "thoi_gian_on_dinh_giay": round(thoi_gian_on_dinh, 4),
                "anh_moi_giay_on_dinh": round(toc_do_on_dinh, 2),
            }
        )
    return ket_qua


def _chuan_bi_goi_neu_can(
    mau: list[tuple[Path, int]], tep_goi: Path | None
) -> dict[str, object] | None:
    if tep_goi is None:
        return None

    chi_so_path = tep_goi.parent / f"{tep_goi.name}.chi_so.npy"
    meta_path = tep_goi.parent / f"{tep_goi.name}.meta.json"
    da_co_san = tep_goi.is_file() and chi_so_path.is_file() and meta_path.is_file()

    if not da_co_san:
        t0 = time.perf_counter()
        thong_tin = dong_goi_casia(mau, tep_goi)
        thoi_gian = round(time.perf_counter() - t0, 4)
        dung_luong_mb = round(int(thong_tin["tong_byte"]) / (1024 * 1024), 2)
        print(
            f"Đã đóng gói mới vào {tep_goi}: {dung_luong_mb} MB trong {thoi_gian} giây"
        )
        return {
            "tep_goi": str(tep_goi),
            "dong_goi_moi": True,
            "thoi_gian_dong_goi_giay": thoi_gian,
            "dung_luong_goi_mb": dung_luong_mb,
        }

    dung_luong_mb = round(tep_goi.stat().st_size / (1024 * 1024), 2)
    print(f"Sử dụng tệp gói đã có sẵn: {tep_goi} ({dung_luong_mb} MB)")
    return {
        "tep_goi": str(tep_goi),
        "dong_goi_moi": False,
        "thoi_gian_dong_goi_giay": 0.0,
        "dung_luong_goi_mb": dung_luong_mb,
    }


def main() -> None:
    _cau_hinh_utf8_va_logging()
    args = _phan_tich_tham_so()
    danh_sach_workers = _tach_workers(args.workers)

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    args.out.mkdir(parents=True, exist_ok=True)

    print("=== 1. QUÉT CASIA-WEBFACE ===")
    t_quet = time.perf_counter()
    mau, so_nguoi, so_thu_muc_rong = quet_casia_chi_tiet(args.casia)
    thoi_gian_quet = time.perf_counter() - t_quet
    so_anh = len(mau)
    print(f"Số người (thư mục có ảnh): {so_nguoi:,}")
    print(f"Tổng số ảnh hợp lệ:        {so_anh:,}")
    print(f"Số thư mục rỗng bỏ qua:    {so_thu_muc_rong:,}")
    print(f"Thời gian quét thư mục:    {thoi_gian_quet:.2f} giây")

    duong_dan_txt, so_dong_txt = _dem_dong_casia_txt(args.casia)
    do_chenh_txt: int | None = None
    if duong_dan_txt is not None and so_dong_txt is not None:
        do_chenh_txt = so_anh - so_dong_txt
        print(f"Tệp {duong_dan_txt.name}: {so_dong_txt:,} dòng (chênh lệch quét - txt = {do_chenh_txt:+d})")
    else:
        print("Không tìm thấy casia-webface.txt ở thư mục cha (bỏ qua đối chiếu dòng).")

    print("\n=== 2. KIỂM TRA MẪU NGẪU NHIÊN (TỐI ĐA 1.000 ẢNH) ===")
    ket_qua_1000 = _kiem_1000_anh(mau, args.seed)
    print(f"Đã kiểm tra:          {ket_qua_1000['so_anh_kiem']:,} ảnh (seed={args.seed})")
    print(f"Đúng 112x112x3:       {ket_qua_1000['so_anh_dung_112x112']:,}")
    print(f"Không đọc được:       {ket_qua_1000['so_anh_khong_doc_duoc']:,}")
    print(f"Sai kích thước:       {ket_qua_1000['so_anh_sai_kich_thuoc']:,}")
    ds_sai = ket_qua_1000["danh_sach_anh_sai_toi_da_10"]
    if isinstance(ds_sai, list) and ds_sai:
        print("Danh sách ảnh lỗi (tối đa 10):")
        for muc in ds_sai:
            print(f"  - {muc['duong_dan']} ({muc['loi']})")

    print("\n=== 3. VẼ LƯỚI KIỂM TRA 4x4 ===")
    duong_dan_luoi = args.out / "luoi_16.png"
    so_anh_luoi = _luu_luoi_16(mau, args.seed, duong_dan_luoi)
    print(f"Đã lưu lưới {so_anh_luoi} ảnh tại: {duong_dan_luoi} (mô hình giữ {THU_TU_MAU}, đổi sang RGB chỉ khi vẽ)")

    print("\n=== 4. KIỂM TRA CẶP ĐÁNH GIÁ LFW ===")
    ket_qua_lfw = _kiem_lfw(args.lfw)
    print(f"Tổng số cặp:          {ket_qua_lfw['tong_so_cap']:,}")
    print(f"Số cặp cùng người:    {ket_qua_lfw['so_cap_cung_nguoi']:,}")
    print(f"Số cặp khác người:    {ket_qua_lfw['so_cap_khac_nguoi']:,}")
    print(f"Số tệp ảnh bị thiếu:  {ket_qua_lfw['so_file_thieu']:,}")
    ds_thieu = ket_qua_lfw["danh_sach_file_thieu_toi_da_10"]
    if isinstance(ds_thieu, list) and ds_thieu:
        print("Danh sách tệp thiếu (tối đa 10):")
        for p in ds_thieu:
            print(f"  - {p}")
    print("3 cặp mẫu đầu tiên:")
    ba_mau = ket_qua_lfw["ba_cap_mau"]
    if isinstance(ba_mau, list):
        for i, c in enumerate(ba_mau, start=1):
            nhan_cap = "cùng người" if c["cung_nguoi"] else "khác người"
            print(f"  [{i}] ({nhan_cap}) {c['anh_1']}  <->  {c['anh_2']}")

    print("\n=== 5. ĐO TỐC ĐỘ ĐỌC DATALOADER ===")
    thong_tin_goi = _chuan_bi_goi_neu_can(mau, args.tep_goi)
    dataset = CasiaDataset(mau, train=True, tep_goi=args.tep_goi)

    ket_qua_toc_do = _do_toc_do(
        dataset=dataset,
        danh_sach_workers=danh_sach_workers,
        batch_size=args.batch,
        so_batch=args.so_batch,
        seed=args.seed,
    )
    for muc in ket_qua_toc_do:
        print(
            f"  num_workers={muc['num_workers']}: "
            f"batch đầu = {muc['thoi_gian_batch_dau_giay']:.4f} giây ({muc['so_anh_batch_dau']} ảnh) | "
            f"tốc độ ổn định = {muc['anh_moi_giay_on_dinh']:,.2f} ảnh/giây "
            f"({muc['tong_so_anh_on_dinh']:,} ảnh / {muc['so_batch_on_dinh']} batch "
            f"trong {muc['thoi_gian_on_dinh_giay']:.4f} giây)"
        )

    danh_sach_gpu = (
        [torch.cuda.get_device_name(i) for i in range(torch.cuda.device_count())]
        if torch.cuda.is_available()
        else []
    )

    tom_tat = {
        "moi_truong": {
            "python": sys.version,
            "he_dieu_hanh": platform.platform(),
            "torch": torch.__version__,
            "opencv": cv2.__version__,
            "cuda_kha_dung": torch.cuda.is_available(),
            "gpu": danh_sach_gpu,
            "thu_tu_mau": THU_TU_MAU,
            "kich_thuoc_anh": KICH_THUOC,
        },
        "tham_so": {
            "casia": str(args.casia),
            "lfw": str(args.lfw),
            "out": str(args.out),
            "tep_goi": str(args.tep_goi) if args.tep_goi is not None else None,
            "batch": args.batch,
            "so_batch": args.so_batch,
            "workers": danh_sach_workers,
            "seed": args.seed,
        },
        "casia": {
            "so_nguoi": so_nguoi,
            "so_anh": so_anh,
            "so_thu_muc_rong": so_thu_muc_rong,
            "thoi_gian_quet_giay": round(thoi_gian_quet, 4),
            "casia_webface_txt": str(duong_dan_txt) if duong_dan_txt is not None else None,
            "so_dong_casia_txt": so_dong_txt,
            "do_chenh_so_voi_txt": do_chenh_txt,
            "kiem_ngau_nhien": ket_qua_1000,
            "luoi_16_anh": str(duong_dan_luoi),
        },
        "lfw": ket_qua_lfw,
        "toc_do_doc": {
            "goi_memmap": thong_tin_goi,
            "theo_workers": ket_qua_toc_do,
        },
    }

    duong_dan_json = args.out / "m1_tom_tat.json"
    with open(duong_dan_json, mode="w", encoding="utf-8") as f:
        json.dump(tom_tat, f, ensure_ascii=False, indent=2)
    print(f"\nĐã ghi tóm tắt kết quả vào: {duong_dan_json}")


if __name__ == "__main__":
    main()
