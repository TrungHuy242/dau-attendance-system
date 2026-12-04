"""Đánh giá LFW cho vòng train (TR4) và bước M5.

1. `chuan_bi_lfw`: căn chỉnh MỘT LẦN mọi ảnh trong `pairs.csv` về 112x112 bằng **YuNet + `FaceRecognizerSF.alignCrop`**
   — đúng đường của backend (`backend/app/ai/face_engine.py`), nên con số LFW là của đường chạy thật, không phải của
   ảnh đã cắt sẵn kiểu khác (kế hoạch M5 mục 3). Kết quả lưu cache `.npy` + `.json` trong `runs/` (không vào repo).
2. `danh_gia_lfw`: trích đặc trưng (ảnh gốc + ảnh lật, cộng lại rồi chuẩn hóa), so cosine, độ chính xác **10 phần**
   theo chuẩn LFW: chọn ngưỡng trên 9 phần, thử trên phần còn lại.

Tham số `bien_doi` của `danh_gia_lfw` để bước M5 truyền `suy_giam_co_dinh` (TR2) đo "LFW kiểu camera cửa".
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Sequence

import cv2
import numpy as np
import torch
from torch import nn

from .du_lieu import doc_cap_lfw
from .tien_xu_ly import KICH_THUOC, anh_sang_tensor

logger = logging.getLogger(__name__)

YUNET = "face_detection_yunet_2023mar.onnx"
SFACE = "face_recognition_sface_2021dec.onnx"
# Ngưỡng dò mặt cho LFW thấp hơn backend (0,9): ảnh LFW đã canh giữa mặt, hạ ngưỡng để ít ảnh phải dùng cách dự phòng.
NGUONG_DO_MAT_LFW = 0.6
SO_PHAN = 10


@dataclass
class BoLfw:
    anh: np.ndarray  # (N, 112, 112, 3) uint8 BGR đã căn chỉnh
    chi_so_cap: np.ndarray  # (P, 2) int: chỉ số ảnh của mỗi cặp trong `anh`
    cung_nguoi: np.ndarray  # (P,) bool
    so_du_phong: int  # số ảnh không dò được mặt, phải cắt giữa


def _cat_giua(anh: np.ndarray) -> np.ndarray:
    """Dự phòng khi YuNet không thấy mặt: LFW deep-funneled 250x250 có mặt ở giữa — cắt vuông 140 px giữa ảnh."""
    h, w = anh.shape[:2]
    c = min(140, h, w)
    y0, x0 = (h - c) // 2, (w - c) // 2
    return cv2.resize(anh[y0 : y0 + c, x0 : x0 + c], (KICH_THUOC, KICH_THUOC), interpolation=cv2.INTER_AREA)


def can_chinh_mot_anh(anh: np.ndarray, do_mat: cv2.FaceDetectorYN, sface: cv2.FaceRecognizerSF) -> np.ndarray | None:
    """Ảnh BGR bất kỳ -> mặt 112x112 căn chỉnh như backend, hoặc None nếu không thấy mặt.

    Nhiều mặt thì lấy mặt có TÂM GẦN GIỮA ẢNH nhất (LFW: người được gán nhãn đứng giữa; người nền hay lọt vào góc).
    """
    h, w = anh.shape[:2]
    do_mat.setInputSize((w, h))
    _, mat = do_mat.detect(anh)
    if mat is None or len(mat) == 0:
        return None
    tam = np.stack([mat[:, 0] + mat[:, 2] / 2, mat[:, 1] + mat[:, 3] / 2], axis=1)
    chon = mat[int(np.argmin(((tam - [w / 2, h / 2]) ** 2).sum(axis=1)))]
    return sface.alignCrop(anh, chon)


def chuan_bi_lfw(goc_lfw: str | Path, thu_muc_mo_hinh: str | Path, tep_cache: str | Path) -> BoLfw:
    """Căn chỉnh ảnh LFW một lần rồi lưu cache; lần sau đọc cache (kiểm khớp danh sách cặp)."""
    cap = doc_cap_lfw(goc_lfw)
    duy_nhat = sorted({str(p) for a, b, _ in cap for p in (a, b)})
    vi_tri = {p: i for i, p in enumerate(duy_nhat)}
    chi_so_cap = np.array([[vi_tri[str(a)], vi_tri[str(b)]] for a, b, _ in cap], dtype=np.int64)
    cung_nguoi = np.array([c for _, _, c in cap], dtype=bool)

    tep_cache = Path(tep_cache)
    tep_meta = tep_cache.with_suffix(".json")
    if tep_cache.is_file() and tep_meta.is_file():
        meta = json.loads(tep_meta.read_text(encoding="utf-8"))
        if meta.get("so_anh") == len(duy_nhat) and meta.get("so_cap") == len(cap):
            logger.info("Đọc cache LFW: %s (%d ảnh)", tep_cache, len(duy_nhat))
            return BoLfw(np.load(tep_cache), chi_so_cap, cung_nguoi, int(meta["so_du_phong"]))

    thu_muc_mo_hinh = Path(thu_muc_mo_hinh)
    for ten in (YUNET, SFACE):
        if not (thu_muc_mo_hinh / ten).is_file():
            raise FileNotFoundError(
                f"Thiếu {thu_muc_mo_hinh / ten}. Tải theo backend/app/commands/tai_mo_hinh.py (xem training/README.md)."
            )
    do_mat = cv2.FaceDetectorYN.create(str(thu_muc_mo_hinh / YUNET), "", (320, 320), NGUONG_DO_MAT_LFW, 0.3, 5000)
    sface = cv2.FaceRecognizerSF.create(str(thu_muc_mo_hinh / SFACE), "")

    anh_ra = np.empty((len(duy_nhat), KICH_THUOC, KICH_THUOC, 3), dtype=np.uint8)
    du_phong = 0
    for i, p in enumerate(duy_nhat):
        anh = cv2.imread(p, cv2.IMREAD_COLOR)
        if anh is None:
            raise ValueError(f"Không đọc được ảnh LFW: {p}")
        mat = can_chinh_mot_anh(anh, do_mat, sface)
        if mat is None:
            du_phong += 1
            mat = _cat_giua(anh)
        anh_ra[i] = mat
        if (i + 1) % 2000 == 0:
            logger.info("Căn chỉnh LFW: %d/%d ảnh (dự phòng %d)", i + 1, len(duy_nhat), du_phong)

    tep_cache.parent.mkdir(parents=True, exist_ok=True)
    np.save(tep_cache, anh_ra)
    tep_meta.write_text(
        json.dumps({"so_anh": len(duy_nhat), "so_cap": len(cap), "so_du_phong": du_phong}, ensure_ascii=False),
        encoding="utf-8",
    )
    logger.info("Đã căn chỉnh %d ảnh LFW, %d ảnh không thấy mặt (cắt giữa)", len(duy_nhat), du_phong)
    return BoLfw(anh_ra, chi_so_cap, cung_nguoi, du_phong)


@torch.no_grad()
def trich_dac_trung(
    mang: nn.Module,
    anh: np.ndarray,
    thiet_bi: torch.device,
    lo: int = 256,
    bien_doi: Callable[[np.ndarray], np.ndarray] | None = None,
) -> np.ndarray:
    """(N,112,112,3) BGR -> (N,128) đã chuẩn hóa L2. Đặc trưng = mạng(ảnh) + mạng(ảnh lật) (kế hoạch M5 mục 1)."""
    dang_train = mang.training
    mang.eval()
    ra = []
    for bat_dau in range(0, len(anh), lo):
        khoi = anh[bat_dau : bat_dau + lo]
        if bien_doi is not None:
            khoi = np.stack([bien_doi(a) for a in khoi])
        x = torch.stack([anh_sang_tensor(a) for a in khoi]).to(thiet_bi)
        f = mang(x).float() + mang(torch.flip(x, dims=[3])).float()
        ra.append(torch.nn.functional.normalize(f).cpu().numpy())
    mang.train(dang_train)
    return np.concatenate(ra)


def do_chinh_xac_10_phan(diem: np.ndarray, cung_nguoi: np.ndarray, so_phan: int = SO_PHAN) -> tuple[float, float, float]:
    """(độ chính xác trung bình, độ lệch chuẩn, ngưỡng trung bình). Ngưỡng của mỗi phần chọn CHỈ trên 9 phần còn lại.

    Chia phần LIÊN TIẾP theo thứ tự `pairs.csv`: tệp chuẩn của LFW xếp sẵn 10 tập, mỗi tập 300 cặp cùng người rồi
    300 cặp khác người — chia liên tiếp thì đúng 10 tập chuẩn. Không xáo trộn.
    """
    if len(diem) != len(cung_nguoi) or len(diem) < so_phan:
        raise ValueError("Số điểm phải bằng số cặp và không ít hơn số phần.")
    nguong_thu = np.arange(-1.0, 1.0, 0.0025)
    phan = np.array_split(np.arange(len(diem)), so_phan)
    dung, nguong = [], []
    for k in range(so_phan):
        thu = phan[k]
        hoc = np.concatenate([phan[j] for j in range(so_phan) if j != k])
        # Ma trận (số ngưỡng x số cặp học): đúng khi (điểm > ngưỡng) trùng nhãn cùng người.
        acc_hoc = ((diem[hoc][None, :] > nguong_thu[:, None]) == cung_nguoi[hoc][None, :]).mean(axis=1)
        t = float(nguong_thu[int(np.argmax(acc_hoc))])
        nguong.append(t)
        dung.append(float(((diem[thu] > t) == cung_nguoi[thu]).mean()))
    return float(np.mean(dung)), float(np.std(dung)), float(np.mean(nguong))


def danh_gia_lfw(
    mang: nn.Module,
    bo: BoLfw,
    thiet_bi: torch.device,
    lo: int = 256,
    bien_doi: Callable[[np.ndarray], np.ndarray] | None = None,
) -> tuple[float, float, float]:
    """Độ chính xác LFW 10 phần (trung bình, lệch chuẩn, ngưỡng cosine) của `mang` trên bộ đã căn chỉnh."""
    f = trich_dac_trung(mang, bo.anh, thiet_bi, lo, bien_doi)
    diem = (f[bo.chi_so_cap[:, 0]] * f[bo.chi_so_cap[:, 1]]).sum(axis=1)
    return do_chinh_xac_10_phan(diem, bo.cung_nguoi)


def tao_bo_tu_mang(anh: np.ndarray, cap: Sequence[tuple[int, int, bool]]) -> BoLfw:
    """Dựng `BoLfw` từ mảng ảnh có sẵn (dùng cho test / bộ đánh giá khác cùng định dạng cặp)."""
    return BoLfw(
        anh,
        np.array([[a, b] for a, b, _ in cap], dtype=np.int64),
        np.array([c for _, _, c in cap], dtype=bool),
        0,
    )
