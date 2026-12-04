"""Đọc dữ liệu huấn luyện CASIA-WebFace (112x112), đóng gói memmap và đọc cặp đánh giá LFW."""

from __future__ import annotations

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import json
import logging
import os
from pathlib import Path

import cv2
import numpy as np
import torch
from torch.utils.data import Dataset

from dau_train.tang_cuong import tang_cuong_camera
from dau_train.tap_con import duong_dan_tuong_doi_posix
from dau_train.tien_xu_ly import anh_sang_tensor

logger = logging.getLogger(__name__)

DUOI_ANH_HOP_LE: frozenset[str] = frozenset({".jpg", ".jpeg", ".png"})
_BUOC_LOG_DONG_GOI: int = 50_000


def quet_casia_chi_tiet(goc: str | Path) -> tuple[list[tuple[Path, int]], int, int]:
    """Quét thư mục CASIA-WebFace, trả `(danh_sách_mẫu, số_người, số_thư_mục_rỗng)`.

    - Dùng `os.scandir` thay cho `Path.rglob` vì tập CASIA có gần 500.000 tệp; `scandir` lấy
      luôn thông tin loại tệp từ hệ thống tệp mà không tốn thêm lời gọi `stat` riêng.
    - Tên thư mục người và tên tệp ảnh đều được sắp xếp từ điển để hai lần chạy trên bất kỳ
      hệ điều hành nào (Linux ext4 hay Windows NTFS) cũng sinh cùng nhãn `0..N-1` và thứ tự mẫu.
    - Thư mục con không chứa ảnh hợp lệ được bỏ qua và không cấp nhãn để tránh tạo lớp rỗng
      trong ma trận trọng số ArcFace ở bước sau.
    """
    goc_path = Path(goc)
    if not goc_path.exists():
        raise FileNotFoundError(f"Không tìm thấy thư mục dữ liệu CASIA: {goc_path}")
    if not goc_path.is_dir():
        raise NotADirectoryError(f"Đường dẫn CASIA không phải là thư mục: {goc_path}")

    with os.scandir(goc_path) as it_goc:
        cac_thu_muc = sorted(
            (entry.name for entry in it_goc if entry.is_dir(follow_symlinks=False)),
        )

    mau: list[tuple[Path, int]] = []
    nhan_hien_tai = 0
    so_thu_muc_rong = 0

    for ten_tm in cac_thu_muc:
        duong_dan_tm = goc_path / ten_tm
        ten_anh_hop_le: list[str] = []
        with os.scandir(duong_dan_tm) as it_tm:
            for entry in it_tm:
                if not entry.is_file(follow_symlinks=False):
                    continue
                if Path(entry.name).suffix.lower() in DUOI_ANH_HOP_LE:
                    ten_anh_hop_le.append(entry.name)

        if not ten_anh_hop_le:
            so_thu_muc_rong += 1
            continue

        ten_anh_hop_le.sort()
        for ten_file in ten_anh_hop_le:
            mau.append((duong_dan_tm / ten_file, nhan_hien_tai))
        nhan_hien_tai += 1

    if so_thu_muc_rong > 0:
        logger.warning("Bỏ qua %d thư mục người rỗng trong %s.", so_thu_muc_rong, goc_path)

    return mau, nhan_hien_tai, so_thu_muc_rong


def quet_casia(goc: str | Path) -> tuple[list[tuple[Path, int]], int]:
    """Quét thư mục CASIA-WebFace, trả `(danh_sách_mẫu, số_người)`."""
    mau, so_nguoi, _ = quet_casia_chi_tiet(goc)
    return mau, so_nguoi


def _duong_dan_phu_goi(tep_goi: Path) -> tuple[Path, Path]:
    """Trả đường dẫn `<tep_goi>.chi_so.npy` và `<tep_goi>.meta.json`."""
    chi_so_path = tep_goi.parent / f"{tep_goi.name}.chi_so.npy"
    meta_path = tep_goi.parent / f"{tep_goi.name}.meta.json"
    return chi_so_path, meta_path


def _bam_danh_sach_mau(mau: Sequence[tuple[str | Path, int]]) -> str:
    """Tính SHA-256 của danh sách đường dẫn tương đối (chuẩn POSIX) kèm nhãn.

    Vì sao không gọi `Path.resolve()`:
    Trên Windows, `resolve()` mở từng tệp trên đĩa nên 490.000 mẫu tốn hàng phút mỗi lần khởi tạo
    Dataset. Tính đường dẫn tương đối thuần chuỗi trên đường dẫn sẵn có vừa giữ tính di động giữa
    các thư mục gốc khác nhau, vừa chạy xong hàng trăm nghìn mẫu trong vài phần mười giây.
    """
    sha = hashlib.sha256()
    if not mau:
        return sha.hexdigest()

    ds_tuong_doi = duong_dan_tuong_doi_posix([p for p, _ in mau])

    noi_dung = "\n".join(
        f"{rel_str}\t{int(nhan)}"
        for rel_str, (_, nhan) in zip(ds_tuong_doi, mau, strict=True)
    ) + "\n"
    sha.update(noi_dung.encode("utf-8"))
    return sha.hexdigest()


def dong_goi_casia(mau: Sequence[tuple[Path, int]], tep_goi: str | Path, luong: int = 32) -> dict[str, object]:
    """Gộp byte nén của toàn bộ ảnh trong `mau` nối tiếp vào một tệp gói để đọc qua `memmap`.

    Vì sao dùng tệp gói + `np.memmap` thay cho giữ `list[bytes]` trong RAM của Dataset:
    - Khi đóng gói, các tệp ảnh được đọc nối tiếp một lần nên ổ HDD không bị nghẽn đầu đọc ngẫu nhiên.
    - Lúc huấn luyện, hệ điều hành (Windows / Linux, đặc biệt máy GTX 1060 có 64 GB RAM) tự giữ tệp gói
      trong bộ nhớ đệm trang (page cache) và chia sẻ chung vùng nhớ vật lý đó cho mọi tiến trình worker.
    - Trên Windows (`multiprocessing` dùng `spawn`), truyền `Dataset` sang worker chỉ pickle đường dẫn
      tệp gói và mảng chỉ số vài MB, không phải nhân bản hàng GB byte ảnh cho từng worker ở đầu epoch.

    `luong` tệp được ĐỌC song song (ghi vẫn tuần tự, đúng thứ tự `mau` -> tệp gói giống hệt bản đọc tuần tự). Vì sao:
    trên Kaggle (03/12) đọc tuần tự 249.255 ảnh mất hơn 4 giờ (~17 ảnh/giây, ~90 KB/giây) — nghẽn ở độ trễ mở từng tệp
    trên ổ dữ liệu gắn qua mạng, không phải băng thông; đọc nhiều tệp cùng lúc che được độ trễ đó.
    """
    tep_goi_path = Path(tep_goi)
    tep_goi_path.parent.mkdir(parents=True, exist_ok=True)
    chi_so_path, meta_path = _duong_dan_phu_goi(tep_goi_path)

    so_anh = len(mau)
    chi_so = np.zeros(so_anh + 1, dtype=np.int64)
    tong_byte = 0

    duong_dan_tat_ca = [Path(p) for p, _ in mau]
    # Đọc theo khối để không giữ cả gói trong RAM khi `Executor.map` đã nộp hết việc.
    khoi = max(1, luong) * 64
    with open(tep_goi_path, mode="wb") as f_out, ThreadPoolExecutor(max_workers=max(1, luong)) as nhom:
        for dau_khoi in range(0, so_anh, khoi):
            phan = duong_dan_tat_ca[dau_khoi : dau_khoi + khoi]
            for j, du_lieu in enumerate(nhom.map(Path.read_bytes, phan)):
                i = dau_khoi + j
                f_out.write(du_lieu)
                tong_byte += len(du_lieu)
                chi_so[i + 1] = tong_byte

                dem = i + 1
                if dem % _BUOC_LOG_DONG_GOI == 0:
                    logger.info(
                        "Đóng gói CASIA: %d/%d ảnh (%.1f MB)",
                        dem,
                        so_anh,
                        tong_byte / (1024 * 1024),
                    )

    np.save(chi_so_path, chi_so)
    sha256_mau = _bam_danh_sach_mau(mau)
    meta: dict[str, object] = {
        "so_anh": so_anh,
        "tong_byte": int(tong_byte),
        "sha256_mau": sha256_mau,
    }
    with open(meta_path, mode="w", encoding="utf-8") as f_meta:
        json.dump(meta, f_meta, ensure_ascii=False, indent=2)

    logger.info(
        "Hoàn tất đóng gói %d ảnh vào %s (%.2f MB).",
        so_anh,
        tep_goi_path,
        tong_byte / (1024 * 1024),
    )

    return {
        "tep_goi": str(tep_goi_path),
        "tep_chi_so": str(chi_so_path),
        "tep_meta": str(meta_path),
        "so_anh": so_anh,
        "tong_byte": int(tong_byte),
        "sha256_mau": sha256_mau,
    }


class CasiaDataset(Dataset[tuple[torch.Tensor, int]]):
    """Dataset đọc ảnh khuôn mặt 112x112 của CASIA-WebFace (trực tiếp hoặc qua tệp gói `memmap`).

    Vì sao mở `np.memmap` trễ trong `__getitem__` và xóa khỏi `__getstate__`:
    Mỗi tiến trình worker (cả `fork` trên Linux lẫn `spawn` trên Windows) tự mở ánh xạ bộ nhớ riêng
    ngay ở lần đọc mẫu đầu tiên của chính nó, trong khi đối tượng gửi qua hàng đợi khởi tạo worker
    vẫn gọn nhẹ và không kéo theo dữ liệu ảnh hay handle tệp đang mở.
    """

    def __init__(
        self,
        mau: Sequence[tuple[Path, int]],
        train: bool = True,
        tep_goi: str | Path | None = None,
        tang_cuong: bool = True,
        he_so_tang_cuong: float = 1.0,
    ) -> None:
        self.mau: list[tuple[Path, int]] = [(Path(p), int(nhan)) for p, nhan in mau]
        self.train: bool = train
        self.tep_goi: Path | None = Path(tep_goi) if tep_goi is not None else None
        self.tang_cuong: bool = bool(tang_cuong)
        self.he_so_tang_cuong: float = float(he_so_tang_cuong)
        self._chi_so: np.ndarray | None = None
        self._mmap: np.memmap | None = None

        if self.tep_goi is not None:
            self._kiem_tra_va_nap_chi_so(self.tep_goi)

    def _kiem_tra_va_nap_chi_so(self, tep_goi: Path) -> None:
        chi_so_path, meta_path = _duong_dan_phu_goi(tep_goi)
        for tep in (tep_goi, chi_so_path, meta_path):
            if not tep.is_file():
                raise FileNotFoundError(
                    f"Thiếu tệp thành phần của gói dữ liệu ({tep}). Hãy chạy dong_goi_casia để đóng gói lại."
                )

        with open(meta_path, mode="r", encoding="utf-8") as f_meta:
            meta = json.load(f_meta)

        so_anh_meta = meta.get("so_anh")
        tong_byte_meta = meta.get("tong_byte")
        sha256_meta = meta.get("sha256_mau")
        sha256_hien_tai = _bam_danh_sach_mau(self.mau)

        if (
            so_anh_meta != len(self.mau)
            or sha256_meta != sha256_hien_tai
            or tep_goi.stat().st_size != tong_byte_meta
        ):
            raise ValueError(
                "Tệp gói không khớp với danh sách mẫu hiện tại (sai số lượng, nhãn, đường dẫn hoặc kích thước tệp). "
                "Hãy chạy lại dong_goi_casia để đóng gói lại."
            )

        chi_so = np.load(chi_so_path)
        if (
            chi_so.dtype != np.int64
            or chi_so.shape != (len(self.mau) + 1,)
            or int(chi_so[-1]) != int(tong_byte_meta)
        ):
            raise ValueError(
                f"Mảng chỉ số {chi_so_path} không hợp lệ hoặc không khớp tổng byte. "
                "Hãy chạy lại dong_goi_casia để đóng gói lại."
            )

        self._chi_so = chi_so

    def __getstate__(self) -> dict[str, object]:
        state = self.__dict__.copy()
        # Bỏ memmap đã mở khi pickle sang worker; worker chỉ nhận đường dẫn gói và mảng chỉ số.
        state["_mmap"] = None
        return state

    def __len__(self) -> int:
        return len(self.mau)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        duong_dan, nhan = self.mau[idx]

        if self.tep_goi is not None:
            if self._chi_so is None:
                raise RuntimeError("Dataset có tep_goi nhưng chưa nạp mảng chỉ số.")
            bat_dau = int(self._chi_so[idx])
            ket_thuc = int(self._chi_so[idx + 1])
            if ket_thuc <= bat_dau:
                anh = None
            else:
                if self._mmap is None:
                    self._mmap = np.memmap(self.tep_goi, dtype=np.uint8, mode="r")
                doan_byte = self._mmap[bat_dau:ket_thuc]
                anh = cv2.imdecode(doan_byte, cv2.IMREAD_COLOR)
        else:
            anh = cv2.imread(str(duong_dan), cv2.IMREAD_COLOR)

        if anh is None:
            raise ValueError(f"Không đọc hoặc giải mã được ảnh (tệp hỏng): {duong_dan}")

        if self.train:
            # Vì sao dùng torch.rand thay vì np.random:
            # Khi DataLoader chạy nhiều worker (num_workers > 0), mỗi worker có thể kế thừa cùng
            # trạng thái ngẫu nhiên của np.random (nhất là trên Linux dùng fork), khiến các worker
            # lật ảnh giống hệt nhau. PyTorch tự cấp seed riêng cho torch ở từng worker.
            if float(torch.rand(1).item()) < 0.5:
                anh = cv2.flip(anh, 1)
            if self.tang_cuong:
                anh = tang_cuong_camera(anh, he_so=self.he_so_tang_cuong)

        try:
            tensor = anh_sang_tensor(anh)
        except ValueError as exc:
            raise ValueError(f"Lỗi tiền xử lý ảnh tại {duong_dan}: {exc}") from exc

        return tensor, nhan


def _tim_pairs_csv(goc: Path) -> Path:
    """Tìm tệp `pairs.csv` trong thư mục gốc LFW."""
    truc_tiep = goc / "pairs.csv"
    if truc_tiep.is_file():
        return truc_tiep

    ung_vien = sorted(p for p in goc.rglob("pairs.csv") if p.is_file())
    if not ung_vien:
        raise FileNotFoundError(f"Không tìm thấy tệp pairs.csv trong: {goc}")
    return ung_vien[0]


def _tim_thu_muc_anh_lfw(goc: Path, duong_dan_pairs: Path) -> Path:
    """Xác định thư mục chứa các thư mục `<Tên>` của LFW mà không kiểm tồn tại từng ảnh.

    Bộ LFW trên Kaggle (`jessicali9530/lfw-dataset`) lồng hai cấp `lfw-deepfunneled/lfw-deepfunneled/<Tên>`,
    trong khi bản giải nén thủ công hoặc bộ dữ liệu giả có thể đặt một cấp hoặc đặt ngay cạnh `pairs.csv`.
    """
    cac_ung_vien = [
        goc / "lfw-deepfunneled" / "lfw-deepfunneled",
        goc / "lfw-deepfunneled",
        goc / "lfw_funneled",
        goc / "lfw" / "lfw",
        goc / "lfw",
        duong_dan_pairs.parent / "lfw-deepfunneled" / "lfw-deepfunneled",
        duong_dan_pairs.parent / "lfw-deepfunneled",
    ]
    for tm in cac_ung_vien:
        if tm.is_dir():
            return tm
    return duong_dan_pairs.parent


def _parse_chi_so_anh(chuoi: str, so_dong: int, duong_dan_pairs: Path) -> int:
    try:
        chi_so = int(chuoi)
    except ValueError as exc:
        raise ValueError(
            f"Dòng {so_dong} trong {duong_dan_pairs}: chỉ số ảnh không hợp lệ ({chuoi!r})."
        ) from exc
    if chi_so <= 0:
        raise ValueError(
            f"Dòng {so_dong} trong {duong_dan_pairs}: chỉ số ảnh phải dương ({chi_so})."
        )
    return chi_so


def doc_cap_lfw(goc_lfw: str | Path) -> list[tuple[Path, Path, bool]]:
    """Đọc `pairs.csv` của LFW thành danh sách `(ảnh_1, ảnh_2, cùng_người)`.

    Vì sao phải lọc ô rỗng trên từng dòng bằng module `csv`:
    Tệp `pairs.csv` trên Kaggle không đồng nhất số cột — dòng cùng người có 3 giá trị kèm dấu phẩy
    dư cuối dòng (`tên,số_1,số_2,`), còn dòng khác người có 4 giá trị (`tên_1,số_1,tên_2,số_2`).
    Đọc theo bảng cố định cột sẽ lệch dữ liệu âm thầm. Hàm này không kiểm tệp ảnh có tồn tại hay
    không; việc đối chiếu tệp thiếu được thực hiện ở script kiểm tra.
    """
    goc_path = Path(goc_lfw)
    if not goc_path.exists():
        raise FileNotFoundError(f"Không tìm thấy thư mục LFW: {goc_path}")

    duong_dan_pairs = _tim_pairs_csv(goc_path)
    thu_muc_anh = _tim_thu_muc_anh_lfw(goc_path, duong_dan_pairs)

    ket_qua: list[tuple[Path, Path, bool]] = []
    with open(duong_dan_pairs, mode="r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        for so_dong, dong in enumerate(reader, start=1):
            if so_dong == 1:
                # Bỏ dòng tiêu đề đầu tệp.
                continue

            gia_tri = [o.strip() for o in dong if o.strip() != ""]
            if not gia_tri:
                continue

            if len(gia_tri) == 3:
                ten, s1, s2 = gia_tri
                n1 = _parse_chi_so_anh(s1, so_dong, duong_dan_pairs)
                n2 = _parse_chi_so_anh(s2, so_dong, duong_dan_pairs)
                anh_1 = thu_muc_anh / ten / f"{ten}_{n1:04d}.jpg"
                anh_2 = thu_muc_anh / ten / f"{ten}_{n2:04d}.jpg"
                ket_qua.append((anh_1, anh_2, True))
            elif len(gia_tri) == 4:
                ten_1, s1, ten_2, s2 = gia_tri
                n1 = _parse_chi_so_anh(s1, so_dong, duong_dan_pairs)
                n2 = _parse_chi_so_anh(s2, so_dong, duong_dan_pairs)
                anh_1 = thu_muc_anh / ten_1 / f"{ten_1}_{n1:04d}.jpg"
                anh_2 = thu_muc_anh / ten_2 / f"{ten_2}_{n2:04d}.jpg"
                ket_qua.append((anh_1, anh_2, False))
            else:
                raise ValueError(
                    f"Dòng {so_dong} trong {duong_dan_pairs} có {len(gia_tri)} giá trị "
                    f"(chỉ chấp nhận 3 cho cùng người hoặc 4 cho khác người): {dong!r}"
                )

    return ket_qua
