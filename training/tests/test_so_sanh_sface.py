"""M5 — script so sánh MobileFaceNet với SFace: chạy thông trên LFW giả, đủ 3 mô hình x 3 điều kiện, TAR@FAR đúng."""

from __future__ import annotations

import json
from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
for _p in (THU_MUC_TRAINING, THU_MUC_TRAINING / "scripts", THU_MUC_TRAINING / "tests"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402

from dau_train.lfw import SFACE, YUNET  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402
import so_sanh_sface  # noqa: E402
from test_lfw import THU_MUC_MO_HINH, _lfw_gia  # noqa: E402


def test_tar_tai_far() -> None:
    khac = np.linspace(0.0, 0.5, 1000)  # FAR 0,1 % -> 1 cặp khác người lọt -> ngưỡng = cặp khác cao thứ hai (≈ 0,4995)
    cung = np.array([0.9, 0.6, 0.49, 0.3])  # 0,49 dưới ngưỡng -> 2/4
    diem = np.concatenate([cung, khac])
    nhan = np.concatenate([np.ones(4, bool), np.zeros(1000, bool)])
    assert so_sanh_sface.tar_tai_far(diem, nhan, 1e-3) == pytest.approx(0.5)


@pytest.mark.skipif(
    not (THU_MUC_MO_HINH / YUNET).is_file() or not (THU_MUC_MO_HINH / SFACE).is_file(),
    reason="Chưa có YuNet / SFace trong backend/ai_models",
)
def test_chay_thong_tren_lfw_gia(tmp_path: Path) -> None:
    goc = tmp_path / "lfw"
    _lfw_gia(goc)
    torch.manual_seed(0)
    torch.save({"mang": MobileFaceNet().state_dict(), "epoch": 1, "lfw": 0.5}, tmp_path / "mang.pt")
    ra = tmp_path / "so_sanh.json"
    kq = so_sanh_sface.main(["--lfw", str(goc), "--mo-hinh", str(THU_MUC_MO_HINH), "--mang", str(tmp_path / "mang.pt"),
                             "--cache", str(tmp_path / "lfw.npy"), "--ra", str(ra)])
    assert set(kq) == {"sface_mot_anh", "sface_co_lat", "mobilefacenet"}
    for theo_dk in kq.values():
        assert set(theo_dk) == {"goc", "camera_64px", "camera_48px"}
        for r in theo_dk.values():
            assert 0.0 <= r["acc"] <= 1.0 and 0.0 <= r["tar_far_0_1"] <= 1.0
    assert json.loads(ra.read_text(encoding="utf-8")) == kq
