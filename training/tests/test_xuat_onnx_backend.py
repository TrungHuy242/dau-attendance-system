"""M7 — lớp gói ONNX cho backend: nhận ảnh RGB 0..255 như FaceRecognizerSF đưa vào, ra ĐÚNG đặc trưng đã đo trên LFW."""

from __future__ import annotations

from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
for _p in (THU_MUC_TRAINING, THU_MUC_TRAINING / "scripts"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402

from dau_train.lfw import trich_dac_trung  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402
from xuat_onnx_backend import MangChoBackend, dac_trung_tham_chieu  # noqa: E402


def _anh(seed: int) -> np.ndarray:
    return np.random.default_rng(seed).integers(0, 256, (112, 112, 3), dtype=np.uint8)


def _cos(a: np.ndarray, b: np.ndarray) -> float:
    """Mạng khởi tạo ngẫu nhiên ra số rất nhỏ (~1e-6) — so HƯỚNG vector (như backend sau chuẩn hóa L2), không so trị."""
    return float(a @ b / np.linalg.norm(a) / np.linalg.norm(b))


def _nhu_face_recognizer_sf(anh_bgr: np.ndarray) -> torch.Tensor:
    """blobFromImage(ảnh, 1, (112, 112), 0, swapRB=True): RGB, 0..255, NCHW, không trừ trung bình."""
    return torch.from_numpy(np.ascontiguousarray(anh_bgr[:, :, ::-1].transpose(2, 0, 1))).float().unsqueeze(0)


def test_lop_goi_khop_dac_trung_luc_do_lfw() -> None:
    torch.manual_seed(0)
    mang = MobileFaceNet().eval()
    goi = MangChoBackend(mang).eval()
    anh = np.stack([_anh(i) for i in range(3)])
    with torch.no_grad():
        ra = torch.cat([goi(_nhu_face_recognizer_sf(a)) for a in anh]).numpy()
    ra = ra / np.linalg.norm(ra, axis=1, keepdims=True)
    mong_doi = trich_dac_trung(mang, anh, torch.device("cpu"))
    assert np.abs(ra - mong_doi).max() < 1e-5


def test_lop_goi_co_cong_anh_lat() -> None:
    """Bỏ phần lật thì đặc trưng phải khác — chứng tỏ lớp gói thật sự cộng mạng(ảnh lật), không chỉ mạng(ảnh)."""
    torch.manual_seed(0)
    mang = MobileFaceNet().eval()
    a = _anh(7)
    with torch.no_grad():
        chi_mot = mang((_nhu_face_recognizer_sf(a)[:, [2, 1, 0]] - 127.5) / 128.0)[0].numpy()
        goi = MangChoBackend(mang).eval()(_nhu_face_recognizer_sf(a))[0].numpy()
    assert _cos(goi, dac_trung_tham_chieu(mang, a)) > 0.99999
    assert _cos(goi, chi_mot) < 0.999


def test_dao_kenh_sai_thi_lech() -> None:
    """Đưa ảnh BGR thẳng (quên swapRB) thì đặc trưng lệch — lớp gói phụ thuộc đúng thứ tự kênh của FaceRecognizerSF."""
    torch.manual_seed(0)
    mang = MobileFaceNet().eval()
    goi = MangChoBackend(mang).eval()
    a = _anh(3)
    sai = torch.from_numpy(np.ascontiguousarray(a.transpose(2, 0, 1))).float().unsqueeze(0)
    with torch.no_grad():
        assert _cos(goi(sai)[0].numpy(), dac_trung_tham_chieu(mang, a)) < 0.999


@pytest.mark.parametrize("seed", [11])
def test_onnx_xuat_va_doc_bang_opencv(tmp_path: Path, seed: int) -> None:
    """Xuất thật rồi đọc bằng cv2.FaceRecognizerSF như backend. Cần gói `onnx` (torch 2.7 đòi khi xuất) — thiếu thì bỏ qua."""
    pytest.importorskip("onnx")
    cv2 = pytest.importorskip("cv2")
    import xuat_onnx_backend

    torch.manual_seed(seed)
    mang = MobileFaceNet().eval()
    tep_pt = tmp_path / "mang.pt"
    torch.save({"mang": mang.state_dict(), "epoch": 0, "lfw": 0.0}, tep_pt)
    tep_onnx = tmp_path / "m.onnx"
    xuat_onnx_backend.xuat(tep_pt, tep_onnx)
    rec = cv2.FaceRecognizerSF.create(str(tep_onnx), "")
    a = _anh(seed)
    f = rec.feature(a).reshape(-1)
    g = dac_trung_tham_chieu(mang, a)
    assert _cos(f, g) > 0.99999
