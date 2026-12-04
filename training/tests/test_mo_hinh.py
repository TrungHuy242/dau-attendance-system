"""TR3 — MobileFaceNet (M2): kích thước, số tham số, cấu trúc theo bài báo, xuất ONNX đọc được bằng cv2.dnn."""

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

from dau_train.mo_hinh import Bottleneck, MobileFaceNet, SO_CHIEU_DAC_TRUNG, dem_tham_so  # noqa: E402

THAM_SO_BAI_BAO = 990_000


def test_dau_ra_128_chieu_ca_train_va_eval() -> None:
    torch.manual_seed(0)
    mo_hinh = MobileFaceNet()
    x = torch.randn(2, 3, 112, 112)
    assert mo_hinh.train()(x).shape == (2, SO_CHIEU_DAC_TRUNG)
    assert mo_hinh.eval()(x).shape == (2, SO_CHIEU_DAC_TRUNG)


def test_so_tham_so_gan_bai_bao() -> None:
    so = dem_tham_so(MobileFaceNet())
    # Kế hoạch M2: lệch quá 10% so với 0,99 triệu thì xem lại bảng kiến trúc.
    assert abs(so - THAM_SO_BAI_BAO) / THAM_SO_BAI_BAO < 0.10, so


def test_kich_thuoc_tung_tang_dung_bang_1() -> None:
    mo_hinh = MobileFaceNet().eval()
    x = torch.randn(1, 3, 112, 112)
    dau = mo_hinh.dau(x)
    than = mo_hinh.than(dau)
    cuoi = mo_hinh.cuoi(than)
    assert dau.shape == (1, 64, 56, 56)
    assert than.shape == (1, 128, 7, 7)
    assert cuoi.shape == (1, SO_CHIEU_DAC_TRUNG, 1, 1)


def test_noi_tat_dung_cho() -> None:
    # Nối tắt khi bước 1 và vào = ra: nhóm 1 (5 khối, khối đầu bước 2) -> 4; nhóm 3 (6 khối 128->128 bước 1) -> 6;
    # nhóm 5 (2 khối) -> 2. Hai nhóm một khối bước 2 không có. Tổng 12 trên 15 khối.
    khoi = [m for m in MobileFaceNet().modules() if isinstance(m, Bottleneck)]
    assert len(khoi) == 15
    assert sum(k.noi_tat for k in khoi) == 12


def test_dao_ham_toi_lop_dau() -> None:
    torch.manual_seed(0)
    mo_hinh = MobileFaceNet().train()
    mo_hinh(torch.randn(4, 3, 112, 112)).pow(2).mean().backward()
    g = mo_hinh.dau[0].conv.weight.grad
    assert g is not None and torch.isfinite(g).all() and g.abs().sum() > 0


def test_xuat_onnx_doc_bang_cv2_dnn_khop_pytorch(tmp_path: Path) -> None:
    """Backend không có torch — bước M6 đọc ONNX bằng cv2.dnn. Kiểm sớm mọi phép trong mạng đều đọc được."""
    torch.manual_seed(0)
    mo_hinh = MobileFaceNet().eval()
    # BatchNorm khởi tạo trung bình 0 / phương sai 1 sẽ làm so sánh quá dễ: chạy vài batch ở chế độ train để có số
    # thống kê khác mặc định, giống mô hình đã train.
    with torch.no_grad():
        mo_hinh.train()
        for _ in range(3):
            mo_hinh(torch.randn(8, 3, 112, 112))
        mo_hinh.eval()

    tep = tmp_path / "mobilefacenet.onnx"
    x = torch.randn(1, 3, 112, 112)
    try:
        # dynamo=False: trình xuất kiểu cũ, không cần onnxscript (torch >= 2.9 mặc định dynamo=True cần onnxscript).
        # Trình xuất này vẫn cần gói `onnx` để ghi tệp.
        torch.onnx.export(mo_hinh, (x,), str(tep), input_names=["anh"], output_names=["dac_trung"], opset_version=13, dynamo=False)
    except Exception as exc:  # noqa: BLE001
        # Trình xuất của torch cần gói `onnx` để ghi tệp. Thiếu gói là thiếu MÔI TRƯỜNG, không phải lỗi mạng: bỏ qua có
        # ghi lý do (bước M6 cài `pip install onnx`). Lỗi khác (phép không xuất được) thì để test đỏ.
        if "onnx" in str(exc).lower() and "not installed" in str(exc).lower():
            pytest.skip(f"Chưa cài gói onnx (cần ở bước M6): {exc}")
        raise

    net = cv2.dnn.readNetFromONNX(str(tep))
    net.setInput(x.numpy())
    ra_cv2 = net.forward()
    with torch.no_grad():
        ra_torch = mo_hinh(x).numpy()
    assert ra_cv2.shape == (1, SO_CHIEU_DAC_TRUNG)
    assert np.abs(ra_cv2 - ra_torch).max() < 1e-4
