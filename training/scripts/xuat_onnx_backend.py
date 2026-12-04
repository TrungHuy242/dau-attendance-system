"""M7 — Xuất MobileFaceNet tự train thành ONNX mà backend nạp được bằng `cv2.FaceRecognizerSF` (thay chỗ SFace).

Vì sao phải gói thêm một lớp quanh mạng:
- `FaceRecognizerSF.feature()` đưa ảnh đã căn chỉnh vào mạng bằng `blobFromImage(ảnh, 1, (112, 112), 0, swapRB=True)`:
  ảnh RGB, giá trị 0..255, KHÔNG trừ trung bình. Mạng tự train học trên ảnh BGR chuẩn hóa (x - 127,5) / 128
  (`tien_xu_ly.anh_sang_tensor`). Lớp gói đảo kênh về BGR và chuẩn hóa NGAY TRONG ONNX — backend không phải nhớ
  bước tiền xử lý riêng nào, và không thể quên.
- Độ chính xác 98,60 % trên LFW (M5) đo bằng đặc trưng = mạng(ảnh) + mạng(ảnh lật). Lớp gói làm luôn phép cộng đó,
  nên backend chạy một lần `feature()` là ra ĐÚNG đặc trưng đã đo — ngưỡng chọn trên LFW dùng thẳng được.
- Lật ngang và đảo kênh viết bằng `index_select` (ONNX Gather) thay vì `torch.flip` (Slice bước âm) — `cv2.dnn`
  đọc Gather chắc chắn hơn.

Chạy:
    python training/scripts/xuat_onnx_backend.py --mang training/runs/M5/mang_tot_nhat.pt \\
        --ra backend/ai_models/mobilefacenet_dau.onnx
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

import numpy as np
import torch
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dau_train.mo_hinh import MobileFaceNet  # noqa: E402
from dau_train.tien_xu_ly import KICH_THUOC, anh_sang_tensor  # noqa: E402


class MangChoBackend(nn.Module):
    """(N, 3, 112, 112) RGB 0..255 như `FaceRecognizerSF` đưa vào -> (N, 128) = mạng(BGR) + mạng(BGR lật), chưa L2."""

    def __init__(self, mang: MobileFaceNet) -> None:
        super().__init__()
        self.mang = mang
        self.register_buffer("dao_kenh", torch.tensor([2, 1, 0]), persistent=False)
        self.register_buffer("lat", torch.arange(KICH_THUOC - 1, -1, -1), persistent=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = (torch.index_select(x, 1, self.dao_kenh) - 127.5) / 128.0
        return self.mang(x) + self.mang(torch.index_select(x, 3, self.lat))


def dac_trung_tham_chieu(mang: MobileFaceNet, anh_bgr: np.ndarray) -> np.ndarray:
    """Đặc trưng đúng như lúc đo LFW (`lfw.trich_dac_trung`) cho MỘT ảnh BGR 112x112 — dùng để kiểm bản ONNX."""
    x = anh_sang_tensor(anh_bgr).unsqueeze(0)
    with torch.no_grad():
        f = mang(x) + mang(torch.flip(x, dims=[3]))
    return f[0].numpy()


def xuat(tep_mang: str | Path, tep_ra: str | Path) -> MobileFaceNet:
    ck = torch.load(tep_mang, map_location="cpu", weights_only=False)
    mang = MobileFaceNet()
    mang.load_state_dict(ck["mang"])
    mang.eval()
    goi = MangChoBackend(mang).eval()
    Path(tep_ra).parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        goi,
        (torch.zeros(1, 3, KICH_THUOC, KICH_THUOC),),
        str(tep_ra),
        input_names=["anh_rgb"],
        output_names=["dac_trung"],
        opset_version=13,
        dynamo=False,
    )
    print(f"Đã xuất {tep_ra} ({Path(tep_ra).stat().st_size / 1e6:.2f} MB) — epoch {ck.get('epoch')}, LFW {ck.get('lfw')}")
    return mang


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--mang", required=True, help="mang_tot_nhat.pt")
    p.add_argument("--ra", required=True, help="tệp .onnx đầu ra")
    a = p.parse_args(argv)
    xuat(a.mang, a.ra)


if __name__ == "__main__":
    main()
