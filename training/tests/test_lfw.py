"""TR4 — đánh giá LFW: 10 phần chọn ngưỡng không nhìn phần thử, căn chỉnh như backend có cache, chạy được với mạng."""

from __future__ import annotations

from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402

from dau_train.lfw import SFACE, YUNET, chuan_bi_lfw, danh_gia_lfw, do_chinh_xac_10_phan  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402

THU_MUC_MO_HINH = THU_MUC_TRAINING.parent / "backend" / "ai_models"


def test_tach_hoan_toan_thi_dung_100() -> None:
    cung = np.array([True, False] * 50)
    diem = np.where(cung, 0.8, 0.1)
    tb, lech, nguong = do_chinh_xac_10_phan(diem, cung)
    assert tb == 1.0 and lech == 0.0 and 0.1 < nguong < 0.8


def test_nguong_chon_tren_9_phan_khong_nhin_phan_thu() -> None:
    """9 phần đầu tách ở khoảng (0,3; 0,7). Phần cuối dịch xuống (cùng người 0,25 / khác 0,1): ngưỡng học từ 9 phần
    (> 0,3) đoán sai mọi cặp cùng người của phần cuối -> phần đó 50 %, trung bình 95 %. Nếu ngưỡng nhìn cả phần thử
    thì phần cuối được 100 % — test sẽ bắt."""
    cung = np.tile(np.array([True] * 10 + [False] * 10), 10)
    diem = np.where(cung, 0.7, 0.3).astype(float)
    diem[180:190], diem[190:200] = 0.25, 0.1
    tb, _, _ = do_chinh_xac_10_phan(diem, cung)
    assert tb == pytest.approx(0.95)


def test_sai_kich_thuoc_bao_loi() -> None:
    with pytest.raises(ValueError):
        do_chinh_xac_10_phan(np.zeros(5), np.zeros(4, dtype=bool))


def _lfw_gia(goc: Path) -> None:
    thu_muc = goc / "lfw-deepfunneled" / "lfw-deepfunneled"
    rng = np.random.default_rng(0)
    ten = ["Nguoi_A", "Nguoi_B", "Nguoi_C"]
    for t in ten:
        for k in (1, 2):
            p = thu_muc / t / f"{t}_{k:04d}.jpg"
            p.parent.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(p), rng.integers(0, 255, (250, 250, 3), dtype=np.uint8))
    dong = ["name,imagenum1,imagenum2,"]
    dong += [f"{t},1,2," for t in ten] * 4  # 12 cặp cùng người
    dong += [f"{a},1,{b},2" for a, b in (("Nguoi_A", "Nguoi_B"), ("Nguoi_B", "Nguoi_C"), ("Nguoi_C", "Nguoi_A"))] * 4
    (goc / "pairs.csv").write_text("\n".join(dong) + "\n", encoding="utf-8")


@pytest.mark.skipif(
    not (THU_MUC_MO_HINH / YUNET).is_file() or not (THU_MUC_MO_HINH / SFACE).is_file(),
    reason="Chưa có YuNet / SFace trong backend/ai_models",
)
def test_chuan_bi_lfw_can_chinh_co_cache_va_danh_gia_chay_duoc(tmp_path: Path) -> None:
    goc = tmp_path / "lfw"
    _lfw_gia(goc)
    tep = tmp_path / "runs" / "lfw.npy"
    bo = chuan_bi_lfw(goc, THU_MUC_MO_HINH, tep)
    assert bo.anh.shape == (6, 112, 112, 3) and bo.anh.dtype == np.uint8
    assert bo.chi_so_cap.shape == (24, 2) and bo.cung_nguoi.sum() == 12
    assert bo.so_du_phong == 6  # ảnh nhiễu: YuNet không thấy mặt -> cắt giữa, có đếm
    moc = tep.stat().st_mtime_ns
    bo2 = chuan_bi_lfw(goc, THU_MUC_MO_HINH, tep)  # lần hai đọc cache, không căn chỉnh lại
    assert tep.stat().st_mtime_ns == moc and np.array_equal(bo2.anh, bo.anh)

    torch.manual_seed(0)
    tb, lech, nguong = danh_gia_lfw(MobileFaceNet(), bo, torch.device("cpu"), lo=4)
    assert 0.0 <= tb <= 1.0 and lech >= 0.0 and -1.0 <= nguong <= 1.0
