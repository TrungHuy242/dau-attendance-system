"""Kiểm M2 (MobileFaceNet) + M3 (ArcFace) — in số liệu cho báo cáo. Không cần dữ liệu thật, chạy trên CPU được.

Cách dùng (thư mục gốc repo):
    python training/scripts/kiem_m2_m3.py [--so-lop 10572] [--lan-do 50]
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
import time

# Console Windows mặc định cp1252: in tiếng Việt sẽ lỗi UnicodeEncodeError.
for _luong in (sys.stdout, sys.stderr):
    if hasattr(_luong, "reconfigure"):
        _luong.reconfigure(encoding="utf-8")

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import torch  # noqa: E402
import torch.nn.functional as F  # noqa: E402

from dau_train.arcface import ArcFace  # noqa: E402
from dau_train.mo_hinh import MobileFaceNet, dem_tham_so  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser(description="Kiểm MobileFaceNet + ArcFace (M2, M3).")
    p.add_argument("--so-lop", type=int, default=10572, help="số người (lớp) cho ArcFace — mặc định bằng CASIA đầy đủ")
    p.add_argument("--lan-do", type=int, default=50, help="số lần đo thời gian trích một khuôn mặt")
    p.add_argument("--seed", type=int, default=42)
    a = p.parse_args()
    torch.manual_seed(a.seed)

    mang = MobileFaceNet().eval()
    dau = ArcFace(128, a.so_lop)
    so_mang, so_dau = dem_tham_so(mang), dem_tham_so(dau)
    with torch.no_grad():
        ra = mang(torch.randn(2, 3, 112, 112))
    print("=== M2 · MobileFaceNet ===")
    print(f"Đầu vào (2, 3, 112, 112) -> đầu ra {tuple(ra.shape)}")
    print(f"Số tham số mạng:          {so_mang:,} (bài báo 0,99 triệu, lệch {100 * (so_mang - 990_000) / 990_000:+.1f} %)")

    # Thời gian trích MỘT khuôn mặt trên CPU (luồng như backend: từng ảnh một). So với SFace ở bước M6.
    torch.set_num_threads(max(1, torch.get_num_threads()))
    x1 = torch.randn(1, 3, 112, 112)
    with torch.no_grad():
        for _ in range(5):
            mang(x1)
        t = time.perf_counter()
        for _ in range(a.lan_do):
            mang(x1)
    ms = (time.perf_counter() - t) * 1000 / a.lan_do
    print(f"Trích 1 khuôn mặt (CPU, PyTorch, {torch.get_num_threads()} luồng): {ms:.1f} ms (trung bình {a.lan_do} lần)")

    print("\n=== M3 · ArcFace ===")
    print(f"Số lớp {a.so_lop:,} x 128 chiều -> {so_dau:,} tham số tâm lớp (chỉ dùng lúc train)")
    dau0 = ArcFace(128, 5, m=0.0)
    x = torch.randn(8, 128)
    y = torch.randint(0, 5, (8,))
    s_cos = dau0.s * F.linear(F.normalize(x), F.normalize(dau0.trong_so))
    lech = (dau0(x, y) - s_cos).abs().max().item()
    print(f"m = 0: |logit - s·cos θ| lớn nhất = {lech:.2e} -> {'ĐẠT' if lech < 1e-4 else 'CHƯA'} (phải trùng softmax trên s·cos θ)")
    dau5 = ArcFace(128, 5)
    loss = F.cross_entropy(dau5(x, y), y).item()
    print(f"m = 0,5, s = 64: cross-entropy trên đặc trưng ngẫu nhiên = {loss:.2f} (hữu hạn: {torch.isfinite(torch.tensor(loss)).item()})")


if __name__ == "__main__":
    main()
