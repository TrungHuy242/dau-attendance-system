"""Kiểm thử đơn vị cho `dau_train.tang_cuong` và tích hợp tăng cường trong `CasiaDataset`."""

from __future__ import annotations

from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402

from dau_train.du_lieu import CasiaDataset  # noqa: E402
from dau_train.tang_cuong import suy_giam_co_dinh, tang_cuong_camera  # noqa: E402
from dau_train.tien_xu_ly import anh_sang_tensor  # noqa: E402


def _tao_anh_nhieu_chi_tiet() -> np.ndarray:
    """Tạo ảnh giả 112x112 BGR có bàn cờ tần số cao + chữ/hình học sắc nét để đo độ sắc nét Laplacian."""
    y, x = np.indices((112, 112))
    ban_co = (((x // 2) + (y // 2)) % 2) * 180 + 30
    anh = np.stack(
        [
            ban_co.astype(np.uint8),
            np.clip(ban_co + 20, 0, 255).astype(np.uint8),
            np.clip(255 - ban_co, 0, 255).astype(np.uint8),
        ],
        axis=-1,
    )
    cv2.circle(anh, (56, 56), 36, (10, 240, 20), thickness=2)
    cv2.line(anh, (10, 10), (102, 102), (250, 20, 250), thickness=1)
    return anh


def _phuong_sai_laplacian(anh: np.ndarray) -> float:
    xam = cv2.cvtColor(anh, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(xam, cv2.CV_64F).var())


def test_tang_cuong_camera_kich_thuoc_va_tai_lap_theo_torch_seed() -> None:
    anh = _tao_anh_nhieu_chi_tiet()

    torch.manual_seed(20261201)
    ra_1 = [tang_cuong_camera(anh) for _ in range(8)]

    torch.manual_seed(20261201)
    ra_2 = [tang_cuong_camera(anh) for _ in range(8)]

    for a1, a2 in zip(ra_1, ra_2, strict=True):
        assert a1.dtype == np.uint8
        assert a1.shape == (112, 112, 3)
        assert np.array_equal(a1, a2)


def test_tang_cuong_buoc_thu_nho_lam_giam_ro_phuong_sai_laplacian() -> None:
    anh_goc = _tao_anh_nhieu_chi_tiet()
    var_goc = _phuong_sai_laplacian(anh_goc)

    torch.manual_seed(42)
    anh_thu_phong = tang_cuong_camera(
        anh_goc,
        xs_sang_tuong_phan=0.0,
        xs_nhoe_chuyen_dong=0.0,
        xs_thu_nho=1.0,
        xs_nen_jpeg=0.0,
    )
    var_sau = _phuong_sai_laplacian(anh_thu_phong)

    assert anh_thu_phong.shape == (112, 112, 3)
    assert anh_thu_phong.dtype == np.uint8
    # Bước thu về 24..64 px rồi phóng lại 112 px làm mất tần số cao -> phương sai Laplacian giảm mạnh.
    assert var_sau < var_goc * 0.5


def test_suy_giam_co_dinh_tat_dinh_va_canh_nho_hon_nhoe_hon() -> None:
    anh_goc = _tao_anh_nhieu_chi_tiet()

    anh_64_lan_1 = suy_giam_co_dinh(anh_goc, canh=64, chat_luong=70)
    anh_64_lan_2 = suy_giam_co_dinh(anh_goc, canh=64, chat_luong=70)
    assert np.array_equal(anh_64_lan_1, anh_64_lan_2)

    anh_48 = suy_giam_co_dinh(anh_goc, canh=48, chat_luong=70)
    var_goc = _phuong_sai_laplacian(anh_goc)
    var_64 = _phuong_sai_laplacian(anh_64_lan_1)
    var_48 = _phuong_sai_laplacian(anh_48)

    assert var_48 < var_64 < var_goc


def test_casia_dataset_train_false_tra_dung_anh_goc_khong_tang_cuong(
    tmp_path: Path,
) -> None:
    anh_goc = _tao_anh_nhieu_chi_tiet()
    duong_dan = tmp_path / "000" / "chi_tiet.png"
    duong_dan.parent.mkdir(parents=True, exist_ok=True)
    assert cv2.imwrite(str(duong_dan), anh_goc)

    tensor_ky_vong = anh_sang_tensor(anh_goc)
    ds_eval = CasiaDataset([(duong_dan, 0)], train=False, tang_cuong=True)

    for _ in range(10):
        t, nhan = ds_eval[0]
        assert nhan == 0
        assert torch.equal(t, tensor_ky_vong)


def test_he_so_0_tat_tang_cuong_he_so_1_nhu_mac_dinh() -> None:
    anh = _tao_anh_nhieu_chi_tiet()
    torch.manual_seed(3)
    assert np.array_equal(tang_cuong_camera(anh, he_so=0.0), anh)
    torch.manual_seed(5)
    a = tang_cuong_camera(anh)
    torch.manual_seed(5)
    b = tang_cuong_camera(anh, he_so=1.0)
    assert np.array_equal(a, b)
