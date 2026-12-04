"""TR4 — vòng train: lịch lr, nhóm weight decay, lấy mẫu chạy tiếp, checkpoint, log, và chạy thật script trên CPU."""

from __future__ import annotations

import csv
from pathlib import Path
import sys

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
for _p in (THU_MUC_TRAINING, THU_MUC_TRAINING / "scripts"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import pytest  # noqa: E402
import torch  # noqa: E402

from dau_train.arcface import ArcFace  # noqa: E402
from dau_train.huan_luyen import (  # noqa: E402
    LayMauTiepTuc,
    bam_danh_sach,
    bien_tai_buoc,
    ghi_dong_log,
    luu_checkpoint,
    lr_tai_buoc,
    nap_checkpoint,
    nhom_tham_so,
    ve_bieu_do,
)
from dau_train.mo_hinh import MobileFaceNet  # noqa: E402
import train as kich_ban_train  # noqa: E402


def test_lich_lr_khoi_dong_roi_giam_o_40_70_90() -> None:
    tong, goc, kd = 1000, 0.1, 100
    assert lr_tai_buoc(0, tong, goc, kd) == pytest.approx(0.001)
    assert lr_tai_buoc(99, tong, goc, kd) == pytest.approx(0.1)
    assert lr_tai_buoc(399, tong, goc, kd) == pytest.approx(0.1)
    assert lr_tai_buoc(400, tong, goc, kd) == pytest.approx(0.01)
    assert lr_tai_buoc(700, tong, goc, kd) == pytest.approx(0.001)
    assert lr_tai_buoc(900, tong, goc, kd) == pytest.approx(0.0001)
    assert lr_tai_buoc(999, tong, goc, kd) == pytest.approx(0.0001)


def test_khong_weight_decay_cho_batchnorm_va_prelu() -> None:
    mang, dau = MobileFaceNet(), ArcFace(128, 10)
    co, khong = nhom_tham_so([mang, dau], 5e-4)
    assert co["weight_decay"] == 5e-4 and khong["weight_decay"] == 0.0
    id_khong = {id(p) for p in khong["params"]}
    prelu = [m.weight for m in mang.modules() if isinstance(m, torch.nn.PReLU)]
    bn = [p for m in mang.modules() if isinstance(m, torch.nn.BatchNorm2d) for p in (m.weight, m.bias)]
    assert all(id(p) in id_khong for p in prelu + bn)
    assert id(dau.trong_so) not in id_khong
    assert len(co["params"]) + len(khong["params"]) == len(list(mang.parameters())) + len(list(dau.parameters()))


def test_lay_mau_co_dinh_theo_epoch_va_chay_tiep_dung_phan_con_lai() -> None:
    lm = LayMauTiepTuc(50, seed=7)
    lm.dat_epoch(3)
    day_du = list(lm)
    assert sorted(day_du) == list(range(50))
    lm.dat_epoch(3, bat_dau=20)
    assert list(lm) == day_du[20:] and len(lm) == 30
    lm.dat_epoch(4)
    assert list(lm) != day_du
    lm2 = LayMauTiepTuc(50, seed=7)
    lm2.dat_epoch(3)
    assert list(lm2) == day_du  # cùng seed + epoch -> cùng thứ tự (chạy lại ở máy / phiên khác)


def test_bam_danh_sach_khong_phu_thuoc_thu_muc_goc() -> None:
    linux = [(Path("/kaggle/input/casia/000001/001.jpg"), 0), (Path("/kaggle/input/casia/000002/007.jpg"), 1)]
    win = [(Path("E:/train/data/casia/000001/001.jpg"), 0), (Path("E:/train/data/casia/000002/007.jpg"), 1)]
    assert bam_danh_sach(linux) == bam_danh_sach(win)
    assert bam_danh_sach(linux) != bam_danh_sach([(linux[0][0], 0), (linux[1][0], 0)])


def test_checkpoint_ghi_doc_lai_khong_de_tep_tam(tmp_path: Path) -> None:
    tep = tmp_path / "ck" / "ckpt.pt"
    mang = MobileFaceNet()
    luu_checkpoint(tep, {"mang": mang.state_dict(), "epoch": 3})
    ck = nap_checkpoint(tep)
    assert ck["epoch"] == 3
    moi = MobileFaceNet()
    moi.load_state_dict(ck["mang"])
    assert all(torch.equal(a, b) for a, b in zip(mang.state_dict().values(), moi.state_dict().values()))
    assert not list(tep.parent.glob("*.tam"))


def test_log_csv_mot_dong_tieu_de_va_ve_bieu_do(tmp_path: Path) -> None:
    tep = tmp_path / "log.csv"
    ghi_dong_log(tep, {"epoch": 1, "loss_tb": "30.1", "lfw_tb": "0.91"})
    ghi_dong_log(tep, {"epoch": 2, "loss_tb": "20.5", "lfw_tb": "0.95"})
    dong = list(csv.DictReader(tep.open(encoding="utf-8")))
    assert [d["epoch"] for d in dong] == ["1", "2"]
    ve_bieu_do(tep, tmp_path / "bieu_do.png")
    assert (tmp_path / "bieu_do.png").stat().st_size > 1000


def _casia_gia(goc: Path, so_nguoi: int = 3, moi_nguoi: int = 8) -> None:
    rng = np.random.default_rng(0)
    for i in range(so_nguoi):
        for j in range(moi_nguoi):
            p = goc / f"{i:06d}" / f"{j:08d}.jpg"
            p.parent.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(p), rng.integers(0, 255, (112, 112, 3), dtype=np.uint8))


def _chung(goc: Path, ra: Path) -> list[str]:
    return ["--goc", str(goc), "--ra", str(ra), "--batch", "4", "--workers", "0", "--cpu", "--khoi-dong", "2",
            "--in-moi", "1"]


def test_train_that_tren_cpu_chay_tiep_giua_epoch_dung_tong_so_buoc(tmp_path: Path) -> None:
    """24 ảnh giả, batch 4 -> 6 bước/epoch, 2 epoch = 12 bước. Dừng ngay sau bước đầu (ngân sách ~0 giờ), chạy lại
    --tiep tới hết: tổng bước phải đúng 12, log 2 dòng, có mạng cuối cho M6 — không đọc lại batch đã train."""
    goc, ra = tmp_path / "casia", tmp_path / "runs"
    _casia_gia(goc)
    kq1 = kich_ban_train.main(_chung(goc, ra) + ["--epoch", "2", "--dung-sau-gio", "1e-9"])
    assert kq1["dung_giua_chung"] is True and kq1["buoc"] == 1 and kq1["vi_tri"] == 4
    kq2 = kich_ban_train.main(_chung(goc, ra) + ["--epoch", "2", "--tiep"])
    assert kq2["dung_giua_chung"] is False and kq2["buoc"] == 12
    ck = nap_checkpoint(ra / "ckpt_cuoi.pt")
    assert ck["epoch"] == 2 and ck["vi_tri"] == 0 and ck["buoc"] == 12 and ck["so_lop"] == 3
    dong = list(csv.DictReader((ra / "log.csv").open(encoding="utf-8")))
    assert [d["epoch"] for d in dong] == ["1", "2"]
    assert all(np.isfinite(float(d["loss_tb"])) for d in dong)
    assert (ra / "mang_cuoi.pt").is_file() and (ra / "bieu_do.png").is_file()


def test_chay_tiep_voi_tap_train_khac_bi_chan(tmp_path: Path) -> None:
    goc, ra = tmp_path / "casia", tmp_path / "runs"
    _casia_gia(goc)
    kich_ban_train.main(_chung(goc, ra) + ["--epoch", "1"])
    goc2 = tmp_path / "casia2"
    _casia_gia(goc2, so_nguoi=4)
    with pytest.raises(SystemExit):
        kich_ban_train.main(_chung(goc2, ra) + ["--epoch", "2", "--tiep"])


def test_chay_thu_bao_toc_do_va_de_xuat_epoch_khong_luu(tmp_path: Path) -> None:
    goc, ra = tmp_path / "casia", tmp_path / "runs"
    _casia_gia(goc)
    kq = kich_ban_train.main(_chung(goc, ra) + ["--thu-buoc", "8", "--epoch", "5"])
    assert kq["giay_moi_buoc"] > 0 and kq["epoch_de_xuat"] >= 1
    assert np.isfinite(kq["loss_dau"]) and np.isfinite(kq["loss_cuoi"])
    assert not (ra / "ckpt_cuoi.pt").exists()


def test_lich_bien_tang_tuyen_tinh_roi_giu() -> None:
    assert bien_tai_buoc(0, 0.5, 0) == 0.5  # không khởi động: đủ biên từ đầu (như lần 1)
    assert bien_tai_buoc(0, 0.5, 100) == 0.0
    assert bien_tai_buoc(50, 0.5, 100) == pytest.approx(0.25)
    assert bien_tai_buoc(100, 0.5, 100) == 0.5
    assert bien_tai_buoc(5000, 0.5, 100) == 0.5


def test_train_lan_2_bien_khoi_dong_ghi_cot_moi(tmp_path: Path) -> None:
    """Tham số lần 2 chạy thông; log có acc_khong_bien, biên đã lên đủ ở cuối, cột ram_gb (trống nếu không có psutil)."""
    goc, ra = tmp_path / "casia", tmp_path / "runs"
    _casia_gia(goc)
    kq = kich_ban_train.main(_chung(goc, ra) + ["--epoch", "2", "--bien-khoi-dong", "1", "--he-so-tang-cuong", "0.5",
                                                "--lr", "0.05"])
    assert kq["dung_giua_chung"] is False and kq["buoc"] == 12
    dong = list(csv.DictReader((ra / "log.csv").open(encoding="utf-8")))
    assert {"acc_khong_bien", "bien", "ram_gb"} <= set(dong[0])
    assert 0.0 <= float(dong[0]["acc_khong_bien"]) <= 1.0
    assert float(dong[0]["bien"]) == pytest.approx(0.5 * 5 / 6, abs=1e-3)  # bước cuối epoch 1 là bước 5 / 6
    assert float(dong[1]["bien"]) == pytest.approx(0.5)
    ck = nap_checkpoint(ra / "ckpt_cuoi.pt")
    assert ck["tham_so"]["bien_khoi_dong"] == 1.0 and ck["tham_so"]["he_so_tang_cuong"] == 0.5
