"""TR3 — ArcFace (M3): m = 0 trùng softmax trên s·cos θ, đúng công thức biên góc, xử lý θ + m > π, không nan."""

from __future__ import annotations

import math
from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import pytest  # noqa: E402
import torch  # noqa: E402
import torch.nn.functional as F  # noqa: E402

from dau_train.arcface import ArcFace  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402


def _dau(so_lop: int = 5, s: float = 64.0, m: float = 0.5) -> ArcFace:
    torch.manual_seed(0)
    return ArcFace(128, so_lop, s=s, m=m)


def test_m_bang_0_trung_softmax_tren_s_cos() -> None:
    """Đề kế hoạch M3: khi m = 0, kết quả phải bằng softmax trên s·cos θ."""
    dau = _dau(m=0.0)
    x = torch.randn(8, 128)
    y = torch.randint(0, 5, (8,))
    logit = dau(x, y)
    s_cos = dau.s * F.linear(F.normalize(x), F.normalize(dau.trong_so))
    assert torch.allclose(logit, s_cos, atol=1e-4)
    assert torch.allclose(F.cross_entropy(logit, y), F.cross_entropy(s_cos, y), atol=1e-5)


def test_cot_dung_la_s_cos_theta_cong_m_cac_cot_khac_giu_nguyen() -> None:
    dau = _dau()
    x = torch.randn(16, 128)
    y = torch.randint(0, 5, (16,))
    logit = dau(x, y)
    cos = dau.cos_theta(x)
    theta = torch.acos(cos.gather(1, y.view(-1, 1))).squeeze(1)
    mong = torch.where(
        theta + dau.m <= math.pi,
        dau.s * torch.cos(theta + dau.m),
        dau.s * (torch.cos(theta) - dau.bu),
    )
    assert torch.allclose(logit.gather(1, y.view(-1, 1)).squeeze(1), mong, atol=1e-3)
    mat_na = torch.ones_like(cos, dtype=torch.bool).scatter(1, y.view(-1, 1), False)
    assert torch.allclose(logit[mat_na], dau.s * cos[mat_na], atol=1e-4)


def _logit_dung_theo_goc(dau: ArcFace, theta: float) -> float:
    """Đặt tâm lớp 0 = e1, đặc trưng tạo góc θ với e1 trong mặt phẳng (e1, e2) -> logit cột đúng."""
    with torch.no_grad():
        dau.trong_so.zero_()
        dau.trong_so[0, 0] = 1.0
        dau.trong_so[1, 1] = 1.0  # lớp khác, không liên quan
    x = torch.zeros(1, 128)
    x[0, 0] = math.cos(theta)
    x[0, 1] = math.sin(theta)
    return float(dau(x, torch.tensor([0]))[0, 0])


def test_theta_cong_m_qua_pi_khong_thuong_khi_lech_xa() -> None:
    """Không xử lý thì cos(θ + m) TĂNG lại khi θ + m > π: mẫu càng lệch xa tâm đúng càng được logit cao. Kiểm logit cột
    đúng giảm ĐƠN ĐIỆU theo θ trên cả [0, π], và liên tục tại điểm nối θ = π − m."""
    dau = _dau(so_lop=2)
    goc = [i * math.pi / 60 for i in range(61)]
    gia_tri = [_logit_dung_theo_goc(dau, g) for g in goc]
    assert all(b <= a + 1e-3 for a, b in zip(gia_tri, gia_tri[1:])), gia_tri
    noi = math.pi - dau.m
    truoc, sau = _logit_dung_theo_goc(dau, noi - 1e-3), _logit_dung_theo_goc(dau, noi + 1e-3)
    assert abs(truoc - sau) < 0.2  # s = 64: lệch 1e-3 rad chỉ đổi logit ~0,06


def test_khong_nan_o_cuc_tri_va_dao_ham_huu_han() -> None:
    dau = _dau(so_lop=3)
    with torch.no_grad():
        dau.trong_so.zero_()
        dau.trong_so[0, 0] = 1.0
        dau.trong_so[1, 1] = 1.0
        dau.trong_so[2, 2] = 1.0
    # cos = 1 (trùng tâm), cos = -1 (ngược tâm) và vector 0 (F.normalize trả 0).
    x = torch.zeros(3, 128)
    x[0, 0] = 5.0
    x[1, 0] = -5.0
    x.requires_grad_(True)
    y = torch.tensor([0, 0, 1])
    loss = F.cross_entropy(dau(x, y), y)
    loss.backward()
    assert torch.isfinite(loss)
    assert x.grad is not None and torch.isfinite(x.grad).all()
    assert dau.trong_so.grad is not None and torch.isfinite(dau.trong_so.grad).all()


def test_dau_vao_float16_van_tinh_float32() -> None:
    dau = _dau()
    logit = dau(torch.randn(4, 128).half(), torch.randint(0, 5, (4,)))
    assert logit.dtype == torch.float32 and torch.isfinite(logit).all()


def test_sai_kich_thuoc_bao_loi() -> None:
    dau = _dau()
    with pytest.raises(ValueError):
        dau(torch.randn(4, 64), torch.zeros(4, dtype=torch.long))
    with pytest.raises(ValueError):
        dau(torch.randn(4, 128), torch.zeros(3, dtype=torch.long))
    with pytest.raises(ValueError):
        ArcFace(128, 1)


def test_mang_va_arcface_hoc_duoc_tap_nho() -> None:
    """Chạy thử nhỏ (kế hoạch M4: 'loss phải giảm, không ra nan'): 4 người giả x 4 ảnh, mỗi người một màu nền + nhiễu.
    Đo 01/12 trên CPU (torch 2.7): lr 0,05 thì loss ~35 -> ~3 sau 8 bước -> ~0 sau 12 bước. Kiểm loss trung bình 5 bước
    cuối dưới một nửa 5 bước đầu sau 20 bước (giữ test dưới ~1 phút trên CPU)."""
    torch.manual_seed(0)
    so_nguoi, moi_nguoi = 4, 4
    mau = torch.randn(so_nguoi, 3, 1, 1) * 1.5
    x = (mau.repeat_interleave(moi_nguoi, 0) + 0.3 * torch.randn(so_nguoi * moi_nguoi, 3, 112, 112)).clamp(-1, 1)
    y = torch.arange(so_nguoi).repeat_interleave(moi_nguoi)

    torch.manual_seed(0)
    mang = MobileFaceNet().train()
    dau = ArcFace(128, so_nguoi)
    toi_uu = torch.optim.SGD(list(mang.parameters()) + list(dau.parameters()), lr=0.05, momentum=0.9, weight_decay=5e-4)
    lich_su = []
    for _ in range(20):
        loss = F.cross_entropy(dau(mang(x), y), y)
        toi_uu.zero_grad()
        loss.backward()
        toi_uu.step()
        assert torch.isfinite(loss), "loss ra nan / inf"
        lich_su.append(float(loss))
    dau_tb, cuoi_tb = sum(lich_su[:5]) / 5, sum(lich_su[-5:]) / 5
    assert cuoi_tb < 0.5 * dau_tb, lich_su


def test_dat_bien_giua_chung_trung_khoi_tao_moi() -> None:
    """Lần 2 (03/12): khởi động biên đổi m mỗi bước. Đổi m bằng dat_bien phải cho đúng logit như dựng mới với m đó."""
    dau = _dau(m=0.5)
    torch.manual_seed(1)
    f, y = torch.randn(6, 128), torch.randint(0, 5, (6,))
    for m in (0.0, 0.2, 0.5):
        dau.dat_bien(m)
        moi = _dau(m=m)
        moi.load_state_dict(dau.state_dict())
        assert torch.allclose(dau(f, y), moi(f, y)) and dau.m == m
    with pytest.raises(ValueError):
        dau.dat_bien(-0.1)
    with pytest.raises(ValueError):
        dau.dat_bien(math.pi / 2)
