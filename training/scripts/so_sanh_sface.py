"""M5 — So sánh MobileFaceNet tự train với SFace trên CÙNG đường chạy của backend (YuNet + alignCrop).

Đo trên LFW 6.000 cặp, 10 phần liên tiếp, ở 3 điều kiện ảnh:
- gốc: ảnh LFW đã căn chỉnh 112 x 112;
- camera 64 px / 48 px: thu nhỏ còn 64 / 48 px rồi phóng lại + nén JPEG 70 (`suy_giam_co_dinh`) — giống mặt người đi qua
  cửa cách camera khoảng 1 m (buổi thử 29/11 đo được mặt 48–70 px).

Mỗi mô hình in: độ chính xác ± độ lệch 10 phần, ngưỡng cosine tốt nhất, TAR tại FAR = 0,1 % (3.000 cặp khác người nên
FAR 0,1 % ứng với 3 cặp — số này dao động, ghi kèm cảnh báo). SFace đo hai cách: một ảnh (như backend đang chạy) và
ảnh + ảnh lật (cùng cách đo với MobileFaceNet) để so công bằng.

Chạy trên Kaggle (CPU cũng được, vài phút):
    python training/scripts/so_sanh_sface.py --lfw <lfw> --mo-hinh <thu_muc_yunet_sface> \\
        --mang runs/m5/mang_tot_nhat.pt --cache runs/lfw_can_chinh.npy --ra runs/so_sanh.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Callable

import cv2
import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dau_train.lfw import BoLfw, chuan_bi_lfw, do_chinh_xac_10_phan, trich_dac_trung  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402
from dau_train.tang_cuong import suy_giam_co_dinh  # noqa: E402

DIEU_KIEN: dict[str, Callable[[np.ndarray], np.ndarray] | None] = {
    "goc": None,
    "camera_64px": lambda a: suy_giam_co_dinh(a, 64),
    "camera_48px": lambda a: suy_giam_co_dinh(a, 48),
}


def tar_tai_far(diem: np.ndarray, cung_nguoi: np.ndarray, far: float = 1e-3) -> float:
    """Tỷ lệ cặp CÙNG người được chấp nhận khi ngưỡng đặt sao cho tỷ lệ cặp KHÁC người lọt qua không quá `far`."""
    khac = np.sort(diem[~cung_nguoi])[::-1]
    so_lot = int(np.floor(far * len(khac)))
    nguong = khac[so_lot] if so_lot < len(khac) else khac[-1]
    return float((diem[cung_nguoi] > nguong).mean())


def diem_cap(dac_trung: np.ndarray, bo: BoLfw) -> np.ndarray:
    return (dac_trung[bo.chi_so_cap[:, 0]] * dac_trung[bo.chi_so_cap[:, 1]]).sum(axis=1)


def dac_trung_sface(sface: cv2.FaceRecognizerSF, anh: np.ndarray, lat: bool,
                    bien_doi: Callable[[np.ndarray], np.ndarray] | None) -> np.ndarray:
    ra = []
    for a in anh:
        if bien_doi is not None:
            a = bien_doi(a)
        f = sface.feature(a).reshape(-1).astype(np.float64)
        if lat:
            f = f + sface.feature(np.ascontiguousarray(a[:, ::-1])).reshape(-1)
        ra.append(f / np.linalg.norm(f))
    return np.stack(ra)


def ket_qua(diem: np.ndarray, bo: BoLfw) -> dict[str, float]:
    tb, lech, nguong = do_chinh_xac_10_phan(diem, bo.cung_nguoi)
    return {"acc": tb, "lech": lech, "nguong": nguong, "tar_far_0_1": tar_tai_far(diem, bo.cung_nguoi)}


def main(argv: list[str] | None = None) -> dict[str, dict[str, dict[str, float]]]:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--lfw", required=True)
    p.add_argument("--mo-hinh", required=True, help="thư mục chứa YuNet + SFace .onnx")
    p.add_argument("--mang", required=True, help="mang_tot_nhat.pt của MobileFaceNet")
    p.add_argument("--cache", required=True, help="tệp .npy ảnh LFW đã căn chỉnh (tạo nếu chưa có)")
    p.add_argument("--ra", required=True, help="tệp JSON kết quả")
    a = p.parse_args(argv)

    bo = chuan_bi_lfw(a.lfw, a.mo_hinh, a.cache)
    print(f"LFW: {len(bo.anh)} ảnh, {len(bo.cung_nguoi)} cặp, {bo.so_du_phong} ảnh không thấy mặt")
    tep_sface = sorted(Path(a.mo_hinh).glob("face_recognition_sface*.onnx"))[0]
    sface = cv2.FaceRecognizerSF.create(str(tep_sface), "")

    thiet_bi = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ck = torch.load(a.mang, map_location=thiet_bi, weights_only=False)
    mang = MobileFaceNet().to(thiet_bi)
    mang.load_state_dict(ck["mang"])
    print(f"MobileFaceNet: epoch {ck.get('epoch')}, LFW lúc train {ck.get('lfw')}")

    kq: dict[str, dict[str, dict[str, float]]] = {"sface_mot_anh": {}, "sface_co_lat": {}, "mobilefacenet": {}}
    for ten, bien_doi in DIEU_KIEN.items():
        kq["sface_mot_anh"][ten] = ket_qua(diem_cap(dac_trung_sface(sface, bo.anh, False, bien_doi), bo), bo)
        kq["sface_co_lat"][ten] = ket_qua(diem_cap(dac_trung_sface(sface, bo.anh, True, bien_doi), bo), bo)
        kq["mobilefacenet"][ten] = ket_qua(diem_cap(trich_dac_trung(mang, bo.anh, thiet_bi, bien_doi=bien_doi), bo), bo)

    print(f"\n{'Mô hình':<16}{'Điều kiện':<14}{'LFW (%)':>16}{'Ngưỡng':>9}{'TAR@FAR0,1%':>13}")
    for mo_hinh, theo_dk in kq.items():
        for dk, r in theo_dk.items():
            print(f"{mo_hinh:<16}{dk:<14}{r['acc'] * 100:>9.2f} ± {r['lech'] * 100:4.2f}{r['nguong']:>9.3f}"
                  f"{r['tar_far_0_1'] * 100:>12.2f}%")
    print("\nTAR@FAR 0,1 %: 3.000 cặp khác người -> ngưỡng do 3 cặp quyết định, chỉ để tham khảo.")
    Path(a.ra).write_text(json.dumps(kq, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã ghi {a.ra}")
    return kq


if __name__ == "__main__":
    main()
