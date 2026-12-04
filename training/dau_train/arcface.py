"""Lớp ArcFace — hàm mất mát biên góc cộng (bước M3, TR3).

Theo: Deng, J., Guo, J., Xue, N., Zafeiriou, S. (2019). "ArcFace: Additive Angular Margin Loss for Deep Face
Recognition". logit của lớp đúng là s·cos(θ + m), các lớp khác s·cos θ; θ là góc giữa đặc trưng và tâm lớp (cả hai đã
chuẩn hóa L2). Cộng biên m vào GÓC buộc các mặt cùng người gom chặt quanh tâm và cách người khác ít nhất một góc m.

Chỉ dùng lúc train. Khi chạy thật (backend) chỉ cần mạng `MobileFaceNet` + so cosine; ma trận tâm lớp bị bỏ.
"""

from __future__ import annotations

import math

import torch
import torch.nn.functional as F
from torch import nn

# Kẹp cos trong (-1, 1): sqrt(1 - cos²) có đạo hàm vô cùng tại ±1 -> nan khi train.
_EPS: float = 1e-7


class ArcFace(nn.Module):
    """Trả logit (N, so_lop) để đưa vào `F.cross_entropy(logit, nhan)`.

    Xử lý θ + m > π (đề kế hoạch M3 yêu cầu chọn một cách): cos(θ + m) KHÔNG còn giảm khi θ + m vượt π, nên lớp đúng
    lại được logit cao hơn — mô hình bị "thưởng" khi lệch xa. Khi θ > π − m (tức cos θ < cos(π − m)) thay cos(θ + m)
    bằng cos θ − (1 − cos m): vẫn giảm theo θ, và bằng đúng −1 tại θ = π − m nên LIÊN TỤC với nhánh chính.
    Không chép nguyên cách của mã InsightFace (cos θ − m·sin m): cách đó nhảy 0,117 đơn vị cos (≈ 7,5 logit với s = 64)
    tại điểm nối — test của TR3 bắt được. Không dùng "easy margin" (chỉ cộng biên khi cos θ > 0) vì nó bỏ biên ở đúng
    những mẫu khó.

    Tính ở float32 kể cả khi train trộn độ chính xác (AMP): logit nhân s = 64 dễ tràn / mất chính xác ở float16.
    """

    def __init__(self, so_chieu: int, so_lop: int, s: float = 64.0, m: float = 0.5) -> None:
        super().__init__()
        if so_lop < 2:
            raise ValueError(f"ArcFace cần ít nhất 2 lớp (người), nhận {so_lop}.")
        self.so_chieu = so_chieu
        self.so_lop = so_lop
        self.s = s
        self.trong_so = nn.Parameter(torch.empty(so_lop, so_chieu))
        nn.init.xavier_uniform_(self.trong_so)
        self.dat_bien(m)

    def dat_bien(self, m: float) -> None:
        """Đổi biên góc m (gọi được giữa lúc train).

        Vì sao: lần train đầu (02/12) với m = 0,5 ngay từ bước 1 bị kẹt — loss đứng ~15,8 suốt 16 epoch, độ chính xác
        train có biên luôn 0, mọi khuôn mặt cho cosine > 0,9 với nhau. Tăng m dần từ 0 (khởi động biên) cho mạng tách
        được các lớp trước rồi mới siết biên. m = 0 là NormFace (softmax trên cosine).
        """
        if not 0.0 <= m < math.pi / 2:
            raise ValueError(f"Biên m phải trong [0, π/2), nhận {m}.")
        self.m = m
        self.cos_m = math.cos(m)
        self.sin_m = math.sin(m)
        # Ngưỡng cos(π − m) và đoạn bù cho nhánh θ + m > π (1 − cos m: nối liên tục tại θ = π − m).
        self.nguong = math.cos(math.pi - m)
        self.bu = 1.0 - math.cos(m)

    def cos_theta(self, dac_trung: torch.Tensor) -> torch.Tensor:
        """cos θ giữa từng đặc trưng và từng tâm lớp, (N, so_lop)."""
        return F.linear(F.normalize(dac_trung.float()), F.normalize(self.trong_so.float())).clamp(-1 + _EPS, 1 - _EPS)

    def forward(self, dac_trung: torch.Tensor, nhan: torch.Tensor) -> torch.Tensor:
        if dac_trung.dim() != 2 or dac_trung.shape[1] != self.so_chieu:
            raise ValueError(f"Đặc trưng phải có dạng (N, {self.so_chieu}), nhận {tuple(dac_trung.shape)}.")
        if nhan.dim() != 1 or nhan.shape[0] != dac_trung.shape[0]:
            raise ValueError(f"Nhãn phải có dạng ({dac_trung.shape[0]},), nhận {tuple(nhan.shape)}.")

        cos = self.cos_theta(dac_trung)
        nhan = nhan.long().view(-1, 1)
        # Chỉ tính cos(θ + m) cho CỘT ĐÚNG của mỗi mẫu (N giá trị), không cho cả ma trận N x so_lop: đỡ bộ nhớ khi
        # có ~10.000 người.
        cos_dung = cos.gather(1, nhan)
        sin_dung = torch.sqrt((1.0 - cos_dung * cos_dung).clamp_min(0.0))
        cos_cong_bien = cos_dung * self.cos_m - sin_dung * self.sin_m
        cos_cong_bien = torch.where(cos_dung > self.nguong, cos_cong_bien, cos_dung - self.bu)
        logit = cos.scatter(1, nhan, cos_cong_bien)
        return logit * self.s
