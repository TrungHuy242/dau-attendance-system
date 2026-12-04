"""MobileFaceNet — mạng trích đặc trưng khuôn mặt (bước M2, TR3).

Dựng theo Bảng 1 của bài báo: Chen, S., Liu, Y., Gao, X., Han, Z. (2018). "MobileFaceNets: Efficient CNNs for Accurate
Real-Time Face Verification on Mobile Devices". Đầu vào 112x112x3, đầu ra vector 128 chiều.

| Đầu vào     | Toán tử                 | t | c   | n | s |
|-------------|-------------------------|---|-----|---|---|
| 112²x3      | conv3x3                 | - | 64  | 1 | 2 |
| 56²x64      | depthwise conv3x3       | - | 64  | 1 | 1 |
| 56²x64      | bottleneck              | 2 | 64  | 5 | 2 |
| 28²x64      | bottleneck              | 4 | 128 | 1 | 2 |
| 14²x128     | bottleneck              | 2 | 128 | 6 | 1 |
| 14²x128     | bottleneck              | 4 | 128 | 1 | 2 |
| 7²x128      | bottleneck              | 2 | 128 | 2 | 1 |
| 7²x128      | conv1x1                 | - | 512 | 1 | 1 |
| 7²x512      | linear GDConv7x7        | - | 512 | 1 | 1 |
| 1²x512      | linear conv1x1          | - | 128 | 1 | 1 |

Vì sao 128 chiều: backend đang so cosine trên vector 128 chiều của SFace (`BaseFaceEngine.do_giong`); cùng số chiều thì
bước M7 chỉ thay engine, không đổi cột lưu đặc trưng.

Vì sao chỉ dùng Conv2d / BatchNorm / PReLU / cộng / Flatten: bước M6 xuất ONNX rồi đọc bằng `cv2.dnn` (backend không có
torch). Các phép này `cv2.dnn` đọc được; phép lạ (ví dụ chuẩn hóa L2 trong mạng) để ngoài mạng — backend tự chuẩn hóa.
"""

from __future__ import annotations

import torch
from torch import nn

SO_CHIEU_DAC_TRUNG: int = 128

# (t, c, n, s) của các nhóm bottleneck — đúng Bảng 1 của bài báo.
CAU_HINH_BOTTLENECK: tuple[tuple[int, int, int, int], ...] = (
    (2, 64, 5, 2),
    (4, 128, 1, 2),
    (2, 128, 6, 1),
    (4, 128, 1, 2),
    (2, 128, 2, 1),
)


class ConvBN(nn.Module):
    """Conv2d (không bias, vì BatchNorm ngay sau đã có dịch) + BatchNorm + PReLU tùy chọn.

    `kich_hoat=False` là lớp "linear" trong bảng: không phi tuyến sau BatchNorm (bài báo theo MobileNetV2 — bỏ phi tuyến ở
    lớp chiếu hẹp để không mất thông tin).
    """

    def __init__(
        self,
        vao: int,
        ra: int,
        nhan: int,
        buoc: int = 1,
        dem: int = 0,
        nhom: int = 1,
        kich_hoat: bool = True,
    ) -> None:
        super().__init__()
        self.conv = nn.Conv2d(vao, ra, nhan, stride=buoc, padding=dem, groups=nhom, bias=False)
        self.bn = nn.BatchNorm2d(ra)
        # PReLU theo từng kênh (bài báo dùng PReLU thay ReLU: tốt hơn cho nhận diện khuôn mặt).
        self.act: nn.Module = nn.PReLU(ra) if kich_hoat else nn.Identity()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.act(self.bn(self.conv(x)))


class Bottleneck(nn.Module):
    """Khối bottleneck đảo ngược (MobileNetV2): 1x1 mở rộng xt -> depthwise 3x3 -> 1x1 chiếu (linear).

    Có nối tắt (residual) khi bước = 1 và số kênh vào = ra.
    """

    def __init__(self, vao: int, ra: int, buoc: int, mo_rong: int) -> None:
        super().__init__()
        giua = vao * mo_rong
        self.noi_tat = buoc == 1 and vao == ra
        self.khoi = nn.Sequential(
            ConvBN(vao, giua, 1),
            ConvBN(giua, giua, 3, buoc=buoc, dem=1, nhom=giua),
            ConvBN(giua, ra, 1, kich_hoat=False),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        y = self.khoi(x)
        return x + y if self.noi_tat else y


class MobileFaceNet(nn.Module):
    """Ảnh (N, 3, 112, 112) đã chuẩn hóa bằng `tien_xu_ly.anh_sang_tensor` -> đặc trưng (N, 128) CHƯA chuẩn hóa L2.

    Vì sao không chuẩn hóa L2 trong mạng: ArcFace tự chuẩn hóa khi train; backend chuẩn hóa sau khi đọc ONNX (như đang
    làm với SFace). Để ngoài mạng thì ONNX gọn và `cv2.dnn` không phải hỗ trợ phép chia chuẩn.
    """

    def __init__(self, so_chieu: int = SO_CHIEU_DAC_TRUNG) -> None:
        super().__init__()
        self.dau = nn.Sequential(
            ConvBN(3, 64, 3, buoc=2, dem=1),
            ConvBN(64, 64, 3, buoc=1, dem=1, nhom=64),
        )
        khoi: list[nn.Module] = []
        vao = 64
        for t, c, n, s in CAU_HINH_BOTTLENECK:
            for i in range(n):
                # Chỉ khối đầu của mỗi nhóm có bước s (giảm kích thước), các khối sau bước 1.
                khoi.append(Bottleneck(vao, c, s if i == 0 else 1, t))
                vao = c
        self.than = nn.Sequential(*khoi)
        self.cuoi = nn.Sequential(
            ConvBN(vao, 512, 1),
            # GDConv: depthwise 7x7 phủ đúng bản đồ 7x7 -> 1x1. Bài báo thay average pooling bằng lớp này vì các vị
            # trí trên mặt KHÔNG quan trọng như nhau (vùng mắt / mũi quan trọng hơn góc ảnh) — học trọng số theo vị trí.
            ConvBN(512, 512, 7, nhom=512, kich_hoat=False),
            ConvBN(512, so_chieu, 1, kich_hoat=False),
        )
        self.flatten = nn.Flatten()
        self._khoi_tao()

    def _khoi_tao(self) -> None:
        for mod in self.modules():
            if isinstance(mod, nn.Conv2d):
                nn.init.kaiming_normal_(mod.weight, mode="fan_out", nonlinearity="relu")
            elif isinstance(mod, nn.BatchNorm2d):
                nn.init.ones_(mod.weight)
                nn.init.zeros_(mod.bias)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.flatten(self.cuoi(self.than(self.dau(x))))


def dem_tham_so(mo_hinh: nn.Module) -> int:
    """Số tham số học được (để so với 0,99 triệu của bài báo)."""
    return sum(p.numel() for p in mo_hinh.parameters() if p.requires_grad)
