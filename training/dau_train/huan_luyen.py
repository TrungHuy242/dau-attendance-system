"""Thành phần của vòng train (bước M4, TR4) — tách khỏi script để test riêng từng phần trên CPU.

- `nhom_tham_so`: weight decay cho trọng số conv / tâm lớp ArcFace, KHÔNG cho BatchNorm và PReLU.
- `lr_tai_buoc`: khởi động tuyến tính rồi giảm x0,1 ở 40 %, 70 %, 90 % tổng số bước (kế hoạch M4).
- `LayMauTiepTuc`: thứ tự mẫu cố định theo (seed, epoch), bắt đầu được từ GIỮA epoch — Kaggle cắt phiên 12 giờ thì chạy
  tiếp đúng chỗ, không đọc lại các batch đã train.
- `luu_checkpoint` / `nap_checkpoint`: ghi tệp tạm rồi đổi tên (bị cắt giữa lúc ghi cũng không hỏng checkpoint cũ).
- `ghi_dong_log`, `ve_bieu_do`: log CSV mỗi epoch và biểu đồ loss / LFW.
"""

from __future__ import annotations

import csv
import hashlib
import logging
import os
from pathlib import Path
from typing import Iterator, Sequence

import torch
from torch import nn
from torch.utils.data import Sampler

logger = logging.getLogger(__name__)

MOC_GIAM_LR: tuple[float, ...] = (0.4, 0.7, 0.9)
COT_LOG: tuple[str, ...] = (
    "epoch",
    "buoc",
    "lr",
    "loss_tb",
    "acc_train_tb",
    "acc_khong_bien",
    "bien",
    "lfw_tb",
    "lfw_lech",
    "lfw_nguong",
    "giay",
    "anh_moi_giay",
    "ram_gb",
)


def bien_tai_buoc(buoc: int, bien: float, buoc_khoi_dong: int) -> float:
    """Biên ArcFace ở bước `buoc` (đếm từ 0): tăng tuyến tính từ 0 tới `bien` trong `buoc_khoi_dong` bước, sau đó giữ.

    Theo bước (không theo epoch) để chạy tiếp giữa epoch vẫn đúng lịch, như `lr_tai_buoc`.
    """
    if buoc_khoi_dong <= 0:
        return bien
    return bien * min(1.0, buoc / buoc_khoi_dong)


def ram_dang_dung_gb() -> float | None:
    """RAM (GB) của tiến trình train + mọi tiến trình con (worker DataLoader). None nếu không có psutil.

    Vì sao: lần train 02/12 trên Kaggle (Save Version) dừng ở epoch 29 mà log không có lỗi, epoch cuối chậm dần —
    dấu hiệu bị hệ điều hành giết vì hết RAM. Ghi số này mỗi epoch để lần sau biết chắc.
    """
    try:
        import psutil
    except ImportError:
        return None
    p = psutil.Process()
    tong = p.memory_info().rss
    for con in p.children(recursive=True):
        try:
            tong += con.memory_info().rss
        except psutil.Error:
            pass
    return tong / 1e9


def nhom_tham_so(cac_mo_dun: Sequence[nn.Module], weight_decay: float) -> list[dict[str, object]]:
    """Hai nhóm cho SGD. Tham số 1 chiều (BatchNorm weight/bias, PReLU) không weight decay.

    Vì sao: weight decay kéo hệ số PReLU về 0 (thành ReLU) và kéo hệ số co giãn của BatchNorm về 0 — làm hỏng chính thứ
    hai lớp này học. Đây là cách làm thường gặp khi train MobileFaceNet / ArcFace.
    """
    co, khong = [], []
    for mod in cac_mo_dun:
        for p in mod.parameters():
            if p.requires_grad:
                (khong if p.ndim <= 1 else co).append(p)
    return [{"params": co, "weight_decay": weight_decay}, {"params": khong, "weight_decay": 0.0}]


def lr_tai_buoc(buoc: int, tong_buoc: int, lr_goc: float, khoi_dong: int, moc: Sequence[float] = MOC_GIAM_LR) -> float:
    """Tốc độ học tại bước `buoc` (0-based).

    Khởi động tuyến tính `khoi_dong` bước đầu: ArcFace s = 64, m = 0,5 train từ đầu với lr 0,1 dễ loss vọt / kẹt ở đầu;
    tăng dần lr giúp ổn định. Mốc giảm tính theo BƯỚC (không theo epoch) để chạy tiếp giữa epoch vẫn đúng lịch.
    """
    if buoc < khoi_dong:
        return lr_goc * (buoc + 1) / khoi_dong
    so_lan_giam = sum(1 for m in moc if buoc >= int(m * tong_buoc))
    return lr_goc * (0.1**so_lan_giam)


def dat_lr(toi_uu: torch.optim.Optimizer, lr: float) -> None:
    for nhom in toi_uu.param_groups:
        nhom["lr"] = lr


class LayMauTiepTuc(Sampler[int]):
    """Hoán vị ngẫu nhiên các chỉ số, cố định theo (seed, epoch); bỏ qua `bat_dau` mẫu đầu (chạy tiếp giữa epoch)."""

    def __init__(self, so_mau: int, seed: int) -> None:
        self.so_mau = so_mau
        self.seed = seed
        self.epoch = 0
        self.bat_dau = 0

    def dat_epoch(self, epoch: int, bat_dau: int = 0) -> None:
        self.epoch = epoch
        self.bat_dau = bat_dau

    def thu_tu(self) -> list[int]:
        g = torch.Generator()
        g.manual_seed(self.seed * 1000 + self.epoch)
        return torch.randperm(self.so_mau, generator=g).tolist()

    def __iter__(self) -> Iterator[int]:
        return iter(self.thu_tu()[self.bat_dau :])

    def __len__(self) -> int:
        return self.so_mau - self.bat_dau


def bam_danh_sach(mau: Sequence[tuple[Path, int]]) -> str:
    """Dấu vân tay của tập train (tên thư mục người / tên ảnh / nhãn) — chạy tiếp với tập khác thì báo lỗi.

    Chỉ dùng hai thành phần cuối của đường dẫn: cùng tập ở Kaggle (Linux) và máy 1060 (Windows) ra cùng giá trị.
    """
    h = hashlib.sha256()
    for p, nhan in mau:
        p = Path(p)
        h.update(f"{p.parent.name}/{p.name}\t{int(nhan)}\n".encode("utf-8"))
    return h.hexdigest()


def luu_checkpoint(tep: str | Path, trang_thai: dict[str, object]) -> None:
    tep = Path(tep)
    tep.parent.mkdir(parents=True, exist_ok=True)
    tam = tep.with_suffix(tep.suffix + ".tam")
    torch.save(trang_thai, tam)
    os.replace(tam, tep)  # đổi tên nguyên tử: không bao giờ còn checkpoint ghi dở


def nap_checkpoint(tep: str | Path, thiet_bi: torch.device | str = "cpu") -> dict[str, object]:
    # weights_only=False: checkpoint của chính mình, có kèm dict tham số và trạng thái bộ tối ưu.
    return torch.load(Path(tep), map_location=thiet_bi, weights_only=False)


def ghi_dong_log(tep: str | Path, dong: dict[str, object]) -> None:
    tep = Path(tep)
    moi = not tep.is_file()
    tep.parent.mkdir(parents=True, exist_ok=True)
    with open(tep, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(COT_LOG))
        if moi:
            w.writeheader()
        w.writerow({k: dong.get(k, "") for k in COT_LOG})


def ve_bieu_do(tep_log: str | Path, tep_anh: str | Path) -> None:
    """Biểu đồ loss trung bình và độ chính xác LFW theo epoch (sản phẩm M4)."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    with open(tep_log, newline="", encoding="utf-8") as f:
        dong = list(csv.DictReader(f))
    if not dong:
        return
    ep = [int(d["epoch"]) for d in dong]
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(10, 4))
    a1.plot(ep, [float(d["loss_tb"]) for d in dong], marker="o")
    a1.set_xlabel("epoch")
    a1.set_ylabel("loss ArcFace trung bình")
    a1.grid(alpha=0.3)
    lfw = [(e, float(d["lfw_tb"]) * 100) for e, d in zip(ep, dong) if d.get("lfw_tb")]
    if lfw:
        a2.plot([e for e, _ in lfw], [v for _, v in lfw], marker="o", color="tab:green")
    a2.set_xlabel("epoch")
    a2.set_ylabel("độ chính xác LFW (%)")
    a2.grid(alpha=0.3)
    fig.tight_layout()
    Path(tep_anh).parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(tep_anh, dpi=120)
    plt.close(fig)
