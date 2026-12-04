"""Kiểm thử đơn vị cho mô-đun đọc dữ liệu, đóng gói memmap và LFW (`dau_train.du_lieu`).

Chỉ sử dụng ảnh giả sinh ngẫu nhiên / hình học trong `tmp_path`, không dùng ảnh khuôn mặt thật.
"""

from __future__ import annotations

import ast
import logging
import os
from pathlib import Path
import pickle
import subprocess
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402
from torch.utils.data import DataLoader  # noqa: E402

from dau_train.du_lieu import (  # noqa: E402
    CasiaDataset,
    doc_cap_lfw,
    dong_goi_casia,
    quet_casia,
    quet_casia_chi_tiet,
)


def _ghi_anh_gia(duong_dan: Path, anh: np.ndarray) -> None:
    duong_dan.parent.mkdir(parents=True, exist_ok=True)
    thanh_cong = cv2.imwrite(str(duong_dan), anh)
    assert thanh_cong, f"Không ghi được ảnh giả tại {duong_dan}"


def _tao_anh_bat_doi_xung() -> np.ndarray:
    """Ảnh 112x112 nửa trái đen (0), nửa phải trắng (255) để kiểm chứng lật ngang."""
    anh = np.zeros((112, 112, 3), dtype=np.uint8)
    anh[:, 56:, :] = 255
    return anh


def test_quet_casia_sap_xep_nhan_bo_file_la_va_dem_thu_muc_rong(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    goc = tmp_path / "casia_gia"
    goc.mkdir()

    anh_mau = np.full((112, 112, 3), 120, dtype=np.uint8)

    # Tạo thư mục theo thứ tự lộn xộn: c, a, rong_1, b, rong_chi_co_txt.
    for ten_tm in ("c", "a", "rong_1", "b", "rong_chi_co_txt"):
        (goc / ten_tm).mkdir()

    _ghi_anh_gia(goc / "b" / "002.JPG", anh_mau)
    _ghi_anh_gia(goc / "b" / "001.png", anh_mau)
    (goc / "b" / "ghi_chu.txt").write_text("bo qua", encoding="utf-8")

    _ghi_anh_gia(goc / "a" / "anh_duy_nhat.JPEG", anh_mau)
    (goc / "a" / "khong_phai_anh.bmp").write_bytes(b"12345")

    _ghi_anh_gia(goc / "c" / "img_1.jpg", anh_mau)

    # Thư mục chỉ có tệp .txt (không có ảnh hợp lệ) phải được tính là rỗng và không chiếm nhãn.
    (goc / "rong_chi_co_txt" / "readme.txt").write_text("khong co anh", encoding="utf-8")
    (goc / "casia-webface.txt").write_text("4 dong\n", encoding="utf-8")

    mau_ct, so_nguoi_ct, so_rong = quet_casia_chi_tiet(goc)
    assert so_nguoi_ct == 3
    assert so_rong == 2
    assert len(mau_ct) == 4

    nhan_theo_thu_muc = {duong_dan.parent.name: nhan for duong_dan, nhan in mau_ct}
    assert nhan_theo_thu_muc == {"a": 0, "b": 1, "c": 2}

    with caplog.at_level(logging.WARNING):
        mau_1, so_nguoi_1 = quet_casia(goc)
        mau_2, so_nguoi_2 = quet_casia(goc)
    assert so_nguoi_1 == 3
    assert mau_1 == mau_2 == mau_ct
    assert so_nguoi_1 == so_nguoi_2
    assert "2" in caplog.text


def test_casia_dataset_khong_lat_khi_eval_va_co_lat_khi_train(tmp_path: Path) -> None:
    duong_dan = tmp_path / "000" / "bat_doi_xung.png"
    _ghi_anh_gia(duong_dan, _tao_anh_bat_doi_xung())
    mau = [(duong_dan, 0)]

    ds_eval = CasiaDataset(mau, train=False, tep_goi=None)
    for _ in range(10):
        t, nhan = ds_eval[0]
        assert nhan == 0
        assert float(t[:, :, :56].mean().item()) == pytest.approx(-127.5 / 128.0)
        assert float(t[:, :, 56:].mean().item()) == pytest.approx(127.5 / 128.0)

    torch.manual_seed(2026)
    ds_train = CasiaDataset(mau, train=True, tep_goi=None)
    co_giu_nguyen = False
    co_lat_ngang = False
    for _ in range(50):
        t, _ = ds_train[0]
        trai = float(t[:, :, :56].mean().item())
        phai = float(t[:, :, 56:].mean().item())
        if trai < 0 and phai > 0:
            co_giu_nguyen = True
        elif trai > 0 and phai < 0:
            co_lat_ngang = True
    assert co_giu_nguyen and co_lat_ngang


def test_goi_memmap_va_doc_truc_tiep_cho_anh_giong_het_nhau(tmp_path: Path) -> None:
    rng = np.random.default_rng(99)
    mau: list[tuple[Path, int]] = []
    for idx, ten in enumerate(("z_person", "m_person", "a_person", "k_person")):
        anh = rng.integers(0, 256, size=(112, 112, 3), dtype=np.uint8)
        duong_dan = tmp_path / "casia" / ten / f"{idx:04d}.png"
        _ghi_anh_gia(duong_dan, anh)
        mau.append((duong_dan, idx))

    tep_goi = tmp_path / "goi" / "casia.bin"
    tom_tat = dong_goi_casia(mau, tep_goi)
    assert tom_tat["so_anh"] == 4
    assert int(tom_tat["tong_byte"]) > 0
    assert (tmp_path / "goi" / "casia.bin.chi_so.npy").is_file()
    assert (tmp_path / "goi" / "casia.bin.meta.json").is_file()

    ds_truc_tiep = CasiaDataset(mau, train=False, tep_goi=None)
    ds_goi = CasiaDataset(mau, train=False, tep_goi=tep_goi)
    # Không mở memmap ngay trong __init__.
    assert ds_goi._mmap is None

    for i in range(len(mau)):
        t1, n1 = ds_truc_tiep[i]
        t2, n2 = ds_goi[i]
        assert n1 == n2 == i
        assert torch.equal(t1, t2)

    assert ds_goi._mmap is not None


def test_pickle_dataset_co_tep_goi_nho_hon_tong_byte_anh_ke_ca_sau_getitem(
    tmp_path: Path,
) -> None:
    rng = np.random.default_rng(1234)
    mau: list[tuple[Path, int]] = []
    for i in range(12):
        # Ảnh nhiễu ngẫu nhiên lưu PNG sẽ có dung lượng ~35 KB/ảnh (tổng ~420 KB).
        anh = rng.integers(0, 256, size=(112, 112, 3), dtype=np.uint8)
        duong_dan = tmp_path / "casia" / f"p_{i:02d}" / "0001.png"
        _ghi_anh_gia(duong_dan, anh)
        mau.append((duong_dan, i))

    tep_goi = tmp_path / "goi" / "casia.bin"
    tom_tat = dong_goi_casia(mau, tep_goi)
    tong_byte_anh = int(tom_tat["tong_byte"])

    ds_goi = CasiaDataset(mau, train=False, tep_goi=tep_goi)
    bytes_truoc = pickle.dumps(ds_goi)
    assert len(bytes_truoc) < tong_byte_anh

    # Gọi __getitem__ để mở memmap trong tiến trình hiện tại, rồi pickle lại.
    t_goc, _ = ds_goi[0]
    assert ds_goi._mmap is not None
    bytes_sau = pickle.dumps(ds_goi)
    assert len(bytes_sau) < tong_byte_anh

    ds_khoi_phuc = pickle.loads(bytes_sau)
    assert ds_khoi_phuc._mmap is None
    t_moi, _ = ds_khoi_phuc[0]
    assert torch.equal(t_goc, t_moi)


def test_meta_khong_khop_khi_doi_nhan_thi_bao_loi(tmp_path: Path) -> None:
    anh = np.full((112, 112, 3), 80, dtype=np.uint8)
    p0 = tmp_path / "casia" / "000" / "1.jpg"
    p1 = tmp_path / "casia" / "001" / "1.jpg"
    _ghi_anh_gia(p0, anh)
    _ghi_anh_gia(p1, anh)

    mau_goc = [(p0, 0), (p1, 1)]
    tep_goi = tmp_path / "goi" / "casia.bin"
    dong_goi_casia(mau_goc, tep_goi)

    mau_lech_nhan = [(p0, 0), (p1, 99)]
    with pytest.raises(ValueError, match="đóng gói lại"):
        CasiaDataset(mau_lech_nhan, train=False, tep_goi=tep_goi)


def test_dataloader_two_workers_voi_goi_chay_het_mot_vong(tmp_path: Path) -> None:
    rng = np.random.default_rng(7)
    mau: list[tuple[Path, int]] = []
    for i in range(10):
        anh = rng.integers(0, 256, size=(112, 112, 3), dtype=np.uint8)
        duong_dan = tmp_path / "casia" / f"{i:03d}" / "0001.jpg"
        _ghi_anh_gia(duong_dan, anh)
        mau.append((duong_dan, i % 3))

    tep_goi = tmp_path / "goi" / "casia.bin"
    dong_goi_casia(mau, tep_goi)

    ds = CasiaDataset(mau, train=False, tep_goi=tep_goi)
    loader = DataLoader(ds, batch_size=4, shuffle=False, num_workers=2)

    cac_nhan: list[int] = []
    tong_mau = 0
    for batch_x, batch_y in loader:
        assert batch_x.dtype == torch.float32
        assert batch_x.shape[1:] == (3, 112, 112)
        tong_mau += int(batch_x.shape[0])
        cac_nhan.extend(int(v) for v in batch_y.tolist())

    assert tong_mau == 10
    assert cac_nhan == [i % 3 for i in range(10)]


def test_khong_co_print_trong_dau_train_va_an_toan_cp1252(tmp_path: Path) -> None:
    thu_muc_goi = THU_MUC_TRAINING / "dau_train"
    cac_tep_py = list(thu_muc_goi.rglob("*.py"))
    assert len(cac_tep_py) >= 3

    for tep in cac_tep_py:
        ma_nguon = tep.read_text(encoding="utf-8")
        cay = ast.parse(ma_nguon, filename=str(tep))
        for nut in ast.walk(cay):
            if isinstance(nut, ast.Call) and isinstance(nut.func, ast.Name):
                assert nut.func.id != "print", f"Phát hiện lời gọi print trong {tep}"

    # Kiểm chứng chạy thật trong tiến trình con ép console cp1252 không cấu hình UTF-8.
    anh = np.zeros((112, 112, 3), dtype=np.uint8)
    goc_casia = tmp_path / "casia_cp1252"
    _ghi_anh_gia(goc_casia / "000" / "a.jpg", anh)
    (goc_casia / "001_rong").mkdir(parents=True, exist_ok=True)
    tep_goi = tmp_path / "goi_cp1252" / "casia.bin"

    doan_kiem = (
        "import sys; "
        f"sys.path.insert(0, {str(THU_MUC_TRAINING)!r}); "
        "from dau_train import quet_casia, dong_goi_casia, CasiaDataset; "
        f"mau, n = quet_casia({str(goc_casia)!r}); "
        f"dong_goi_casia(mau, {str(tep_goi)!r}); "
        f"ds = CasiaDataset(mau, train=False, tep_goi={str(tep_goi)!r}); "
        "x, y = ds[0]; "
        "assert x.shape == (3, 112, 112) and n == 1"
    )
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "cp1252"
    ket_qua = subprocess.run(
        [sys.executable, "-c", doan_kiem],
        env=env,
        capture_output=True,
        text=True,
        encoding="cp1252",
        errors="replace",
        check=False,
    )
    assert ket_qua.returncode == 0, f"Lỗi khi chạy trên console cp1252: {ket_qua.stderr}"


def test_casia_dataset_anh_hong_bao_loi_kem_duong_dan(tmp_path: Path) -> None:
    tep_hong = tmp_path / "001" / "anh_bi_hong.jpg"
    tep_hong.parent.mkdir(parents=True, exist_ok=True)
    tep_hong.write_bytes(b"du lieu rac khong phai dinh dang anh hop le")

    ds_thuong = CasiaDataset([(tep_hong, 0)], train=False, tep_goi=None)
    with pytest.raises(ValueError) as exc_1:
        _ = ds_thuong[0]
    assert str(tep_hong) in str(exc_1.value)

    tep_goi = tmp_path / "goi" / "hong.bin"
    dong_goi_casia([(tep_hong, 0)], tep_goi)
    ds_goi = CasiaDataset([(tep_hong, 0)], train=False, tep_goi=tep_goi)
    with pytest.raises(ValueError) as exc_2:
        _ = ds_goi[0]
    assert str(tep_hong) in str(exc_2.value)


def test_doc_cap_lfw_xu_ly_dung_bay_so_cot_va_dem_4_chu_so(tmp_path: Path) -> None:
    goc_lfw = tmp_path / "lfw_gia"
    thu_muc_anh = goc_lfw / "lfw-deepfunneled" / "lfw-deepfunneled"
    thu_muc_anh.mkdir(parents=True)

    noi_dung_csv = (
        "name,imagenum1,imagenum2,\n"
        "Aaron_Peirsol,1,2,\n"
        "George_W_Bush,12,105\n"
        "Aaron_Peirsol,2,George_W_Bush,7\n"
        "Colin_Powell,3,Donald_Rumsfeld,42,\n"
    )
    (goc_lfw / "pairs.csv").write_text(noi_dung_csv, encoding="utf-8")

    cap = doc_cap_lfw(goc_lfw)
    assert len(cap) == 4

    assert cap[0] == (
        thu_muc_anh / "Aaron_Peirsol" / "Aaron_Peirsol_0001.jpg",
        thu_muc_anh / "Aaron_Peirsol" / "Aaron_Peirsol_0002.jpg",
        True,
    )
    assert cap[1] == (
        thu_muc_anh / "George_W_Bush" / "George_W_Bush_0012.jpg",
        thu_muc_anh / "George_W_Bush" / "George_W_Bush_0105.jpg",
        True,
    )
    assert cap[2] == (
        thu_muc_anh / "Aaron_Peirsol" / "Aaron_Peirsol_0002.jpg",
        thu_muc_anh / "George_W_Bush" / "George_W_Bush_0007.jpg",
        False,
    )
    assert cap[3] == (
        thu_muc_anh / "Colin_Powell" / "Colin_Powell_0003.jpg",
        thu_muc_anh / "Donald_Rumsfeld" / "Donald_Rumsfeld_0042.jpg",
        False,
    )


def test_doc_cap_lfw_dong_5_gia_tri_bao_loi_kem_so_dong(tmp_path: Path) -> None:
    goc_lfw = tmp_path / "lfw_loi"
    goc_lfw.mkdir()
    noi_dung_loi = (
        "name,imagenum1,imagenum2,\n"
        "Aaron_Peirsol,1,2,\n"
        "Nguoi_A,1,Nguoi_B,2,cot_thua_thu_5\n"
    )
    (goc_lfw / "pairs.csv").write_text(noi_dung_loi, encoding="utf-8")

    with pytest.raises(ValueError) as exc_info:
        doc_cap_lfw(goc_lfw)
    assert "3" in str(exc_info.value)


def test_dong_goi_doc_song_song_giong_het_doc_tuan_tu(tmp_path: Path) -> None:
    """03/12: đọc song song để đóng gói nhanh trên Kaggle. 300 tệp, luồng 2 -> khối 128 -> qua 3 khối: tệp gói, chỉ số và
    mã băm phải giống hệt từng byte bản 1 luồng (thứ tự mẫu giữ nguyên)."""
    rng = np.random.default_rng(1)
    mau = []
    for i in range(300):
        p = tmp_path / "anh" / f"{i // 10:03d}" / f"{i:05d}.jpg"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(rng.integers(0, 255, int(rng.integers(50, 400)), dtype=np.uint8).tobytes())
        mau.append((p, i // 10))
    a = dong_goi_casia(mau, tmp_path / "mot" / "goi.bin", luong=1)
    b = dong_goi_casia(mau, tmp_path / "nhieu" / "goi.bin", luong=2)
    assert (tmp_path / "mot" / "goi.bin").read_bytes() == (tmp_path / "nhieu" / "goi.bin").read_bytes()
    assert np.array_equal(np.load(a["tep_chi_so"]), np.load(b["tep_chi_so"]))
    assert a["sha256_mau"] == b["sha256_mau"] and a["tong_byte"] == b["tong_byte"]
