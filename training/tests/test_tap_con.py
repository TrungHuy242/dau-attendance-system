"""Kiểm thử đơn vị cho `dau_train.tap_con` và hiệu năng `_bam_danh_sach_mau`."""

from __future__ import annotations

from pathlib import Path
import random
import sys
import time

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import pytest  # noqa: E402

from dau_train.du_lieu import _bam_danh_sach_mau  # noqa: E402
from dau_train.tap_con import (  # noqa: E402
    chon_tap_con,
    doc_danh_sach,
    doc_danh_sach_txt,
    ghi_danh_sach,
    so_sanh_quet_va_txt,
)


def test_doc_danh_sach_txt_dung_mau_va_thong_ke_hai_cot(tmp_path: Path) -> None:
    goc = tmp_path / "casia-webface"
    (goc / "000000").mkdir(parents=True)
    (goc / "000001").mkdir(parents=True)

    tep_txt = tmp_path / "casia-webface.txt"
    tep_txt.write_text(
        "0 casia-webface/000000/00000001.jpg 26.0 1\n"
        "0 casia-webface/000000/00000002.jpg 30.0 1\n"
        "1 casia-webface/000001/00000001.jpg 18.5 0\n",
        encoding="utf-8",
    )

    mau, thong_ke = doc_danh_sach_txt(tep_txt, goc)
    assert len(mau) == 3
    assert mau[0] == (goc / "000000" / "00000001.jpg", 0)
    assert mau[2] == (goc / "000001" / "00000001.jpg", 1)

    assert thong_ke["so_dong"] == 3
    assert thong_ke["cot_3_min"] == pytest.approx(18.5)
    assert thong_ke["cot_3_trung_vi"] == pytest.approx(26.0)
    assert thong_ke["cot_3_max"] == pytest.approx(30.0)
    assert thong_ke["cot_4_gia_tri_khac_nhau"] == [0, 1]


@pytest.mark.parametrize(
    "dong_sai,so_dong_ky_vong",
    [
        ("0 casia-webface/000000/00000001.jpg 26.0\n", "2"),
        ("0 casia-webface/000000/00000001.jpg 26.0 1 du_cot\n", "2"),
        ("khong_phai_so casia-webface/000000/00000001.jpg 26.0 1\n", "2"),
        ("0 casia-webface/000000/00000001.jpg chu_sai 1\n", "2"),
    ],
)
def test_doc_danh_sach_txt_dong_sai_bao_kem_so_dong(
    tmp_path: Path, dong_sai: str, so_dong_ky_vong: str
) -> None:
    goc = tmp_path / "casia-webface"
    goc.mkdir()
    tep_txt = tmp_path / "casia-webface.txt"
    tep_txt.write_text(
        "0 casia-webface/000000/00000001.jpg 26.0 1\n" + dong_sai,
        encoding="utf-8",
    )

    with pytest.raises(ValueError) as exc_info:
        doc_danh_sach_txt(tep_txt, goc)
    assert so_dong_ky_vong in str(exc_info.value)


def test_chon_tap_con_loc_cat_danh_lai_nhan_va_bat_bien_thu_tu(tmp_path: Path) -> None:
    goc = tmp_path / "casia"
    # Người 0: 3 ảnh (< toi_thieu=5 -> bị bỏ)
    # Người 2: 5 ảnh (giữ nguyên 5)
    # Người 7: 12 ảnh (> toi_da=6 -> cắt còn 6)
    # Người 9: 8 ảnh (> toi_da=6 -> cắt còn 6)
    cau_hinh = [(0, 3), (2, 5), (7, 12), (9, 8)]
    mau: list[tuple[Path, int]] = []
    for nhan_cu, so_luong in cau_hinh:
        for k in range(1, so_luong + 1):
            mau.append((goc / f"{nhan_cu:06d}" / f"{k:04d}.jpg", nhan_cu))

    mau_con, tk = chon_tap_con(mau, toi_thieu=5, toi_da=6, seed=123)

    assert tk["so_nguoi_truoc"] == 4
    assert tk["so_anh_truoc"] == 28
    assert tk["so_nguoi_bi_bo"] == 1
    assert tk["so_nguoi_sau"] == 3
    # Số ảnh bị cắt: (12 - 6) + (8 - 6) = 8; còn lại 5 + 6 + 6 = 17.
    assert tk["so_anh_bi_cat"] == 8
    assert tk["so_anh_sau"] == 17
    assert len(mau_con) == 17

    # Nhãn mới liên tục 0..K-1 và mỗi nhãn mới ứng duy nhất một nhãn cũ (thư mục người cũ).
    nhan_moi_set = {nhan for _, nhan in mau_con}
    assert nhan_moi_set == {0, 1, 2}

    dem_theo_nhan: dict[int, int] = {}
    anh_xa_moi_sang_cu: dict[int, set[str]] = {}
    for p, nhan_m in mau_con:
        dem_theo_nhan[nhan_m] = dem_theo_nhan.get(nhan_m, 0) + 1
        anh_xa_moi_sang_cu.setdefault(nhan_m, set()).add(p.parent.name)

    assert all(so_anh <= 6 for so_anh in dem_theo_nhan.values())
    assert anh_xa_moi_sang_cu == {
        0: {"000002"},
        1: {"000007"},
        2: {"000009"},
    }

    # Cùng seed + xáo trộn thứ tự đầu vào -> kết quả giống hệt nhau.
    mau_xao_tron = list(mau)
    random.Random(999).shuffle(mau_xao_tron)
    mau_con_xao, _ = chon_tap_con(mau_xao_tron, toi_thieu=5, toi_da=6, seed=123)
    assert mau_con_xao == mau_con

    # Khác seed -> tập ảnh được rút ra khác kết quả trước.
    mau_khac_seed, _ = chon_tap_con(mau, toi_thieu=5, toi_da=6, seed=456)
    assert mau_khac_seed != mau_con


def test_ghi_va_doc_danh_sach_tsv_khu_hoi(tmp_path: Path) -> None:
    goc = tmp_path / "casia"
    mau = [
        (goc / "000000" / "0001.jpg", 0),
        (goc / "000000" / "0002.jpg", 0),
        (goc / "000001" / "0005.jpg", 1),
    ]
    tep_tsv = tmp_path / "runs" / "tap_con.tsv"
    ghi_danh_sach(
        mau, tep_tsv, goc=goc, toi_thieu=10, toi_da=40, seed=42, nguon="txt"
    )

    dong_dau = tep_tsv.read_text(encoding="utf-8").splitlines()[0]
    assert dong_dau.startswith("#")
    assert "toi_thieu=10" in dong_dau and "toi_da=40" in dong_dau and "seed=42" in dong_dau

    doc_lai = doc_danh_sach(tep_tsv, goc)
    assert doc_lai == mau


def test_so_sanh_quet_va_txt(tmp_path: Path) -> None:
    goc = tmp_path / "casia"
    mau_quet = [
        (goc / "000" / "1.jpg", 0),
        (goc / "000" / "2_nhieu.jpg", 0),
        (goc / "001" / "1.jpg", 1),
    ]
    mau_txt = [
        (goc / "000" / "1.jpg", 0),
        (goc / "001" / "1.jpg", 1),
        (goc / "002" / "thieu.jpg", 2),
    ]
    kq = so_sanh_quet_va_txt(mau_quet, mau_txt, goc)
    assert kq["so_anh_chung"] == 2
    assert kq["so_chi_o_thu_muc"] == 1
    assert kq["so_chi_o_txt"] == 1
    assert kq["nhan_khop_truc_tiep"] is True


def test_bam_danh_sach_mau_100k_mau_gia_duoi_2_giay() -> None:
    mau_chuoi = [
        (f"D:/gia_lap_khong_ton_tai/casia-webface/{i // 50:06d}/{i:08d}.jpg", i // 50)
        for i in range(100_000)
    ]

    t0 = time.perf_counter()
    ma_bam_1 = _bam_danh_sach_mau(mau_chuoi)
    thoi_gian = time.perf_counter() - t0

    assert len(ma_bam_1) == 64
    assert thoi_gian < 2.0, f"Băm 100.000 mẫu quá chậm: {thoi_gian:.3f}s (>= 2,0s)"

    # Đổi thư mục gốc và dùng đối tượng Path nhưng giữ nguyên cấu trúc con -> cùng mã băm và vẫn < 2 giây.
    mau_path = [
        (Path(f"/kaggle/input/casia-webface/casia-webface/{i // 50:06d}/{i:08d}.jpg"), i // 50)
        for i in range(100_000)
    ]
    t1 = time.perf_counter()
    ma_bam_2 = _bam_danh_sach_mau(mau_path)
    thoi_gian_path = time.perf_counter() - t1
    assert ma_bam_2 == ma_bam_1
    assert thoi_gian_path < 2.0, f"Băm 100.000 Path quá chậm: {thoi_gian_path:.3f}s (>= 2,0s)"
