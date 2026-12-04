"""Kiểm thử đơn vị cho mô-đun tiền xử lý ảnh khuôn mặt (`dau_train.tien_xu_ly`)."""

from __future__ import annotations

from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402

from dau_train.tien_xu_ly import (  # noqa: E402
    KICH_THUOC,
    THU_TU_MAU,
    anh_sang_tensor,
    tensor_sang_anh,
)


def test_hang_so_quy_uoc() -> None:
    assert THU_TU_MAU == "BGR"
    assert KICH_THUOC == 112


def test_anh_sang_tensor_kich_thuoc_kieu_va_gia_tri_bien() -> None:
    anh = np.zeros((112, 112, 3), dtype=np.uint8)
    anh[:, :, 0] = 0
    anh[:, :, 1] = 255
    anh[10, 20, 2] = 128

    t = anh_sang_tensor(anh)
    assert isinstance(t, torch.Tensor)
    assert t.dtype == torch.float32
    assert tuple(t.shape) == (3, 112, 112)

    # Pixel 0 -> -127.5 / 128; pixel 255 -> 127.5 / 128; giữ đúng thứ tự kênh BGR (0, 1, 2).
    assert bool(torch.all(t[0] == -127.5 / 128.0))
    assert bool(torch.all(t[1] == 127.5 / 128.0))
    assert float(t[2, 10, 20].item()) == pytest.approx((128.0 - 127.5) / 128.0)


@pytest.mark.parametrize(
    "shape_sai",
    [
        (100, 112, 3),
        (112, 96, 3),
        (250, 250, 3),
        (112, 112, 1),
        (112, 112, 4),
        (112, 112),
        (3, 112, 112),
    ],
)
def test_anh_sang_tensor_sai_kich_thuoc_bao_loi(shape_sai: tuple[int, ...]) -> None:
    anh_sai = np.zeros(shape_sai, dtype=np.uint8)
    with pytest.raises(ValueError, match=r"112"):
        anh_sang_tensor(anh_sai)


def test_anh_sang_tensor_sai_dtype_bao_loi() -> None:
    anh_float = np.zeros((112, 112, 3), dtype=np.float32)
    with pytest.raises(ValueError, match=r"uint8"):
        anh_sang_tensor(anh_float)


def test_khu_hoi_anh_sang_tensor_va_tensor_sang_anh() -> None:
    rng = np.random.default_rng(2026)
    anh_goc = rng.integers(0, 256, size=(112, 112, 3), dtype=np.uint8)
    # Đảm bảo có đủ cả 256 mức xám 0..255 trong ảnh thử nghiệm.
    anh_goc[0, :, 0] = np.arange(112, dtype=np.uint8)
    anh_goc[1, :, 1] = np.arange(112, 224, dtype=np.uint8)
    anh_goc[2, :32, 2] = np.arange(224, 256, dtype=np.uint8)

    t = anh_sang_tensor(anh_goc)
    anh_khoi_phuc = tensor_sang_anh(t)

    assert anh_khoi_phuc.dtype == np.uint8
    assert anh_khoi_phuc.shape == (112, 112, 3)
    assert np.array_equal(anh_khoi_phuc, anh_goc)


def test_tensor_sang_anh_sai_kich_thuoc_bao_loi() -> None:
    t_sai = torch.zeros((112, 112, 3), dtype=torch.float32)
    with pytest.raises(ValueError, match=r"112"):
        tensor_sang_anh(t_sai)
