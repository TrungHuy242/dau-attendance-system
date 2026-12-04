"""Vòng train MobileFaceNet + ArcFace trên CASIA-WebFace (bước M4, TR4).

Chạy thử trước (kế hoạch M4: 200 bước, loss phải giảm, không nan) — in thời gian một bước và đề xuất số epoch:
    python training/scripts/train.py --goc <casia> --danh-sach runs/tap_con.tsv --tep-goi runs/casia_con.bin \\
        --lfw <lfw> --mo-hinh <thu_muc_yunet_sface> --ra runs/m4 --thu-buoc 200

Chạy thật (Kaggle: đặt --dung-sau-gio 11.5 để tự lưu và dừng trước khi phiên 12 giờ bị cắt; phiên sau thêm --tiep):
    python training/scripts/train.py ... --ra runs/m4 --epoch 20 --dung-sau-gio 11.5 [--tiep]

Lần 2 (03/12, sau khi lần 1 kẹt ở LFW 96,3 %, loss đứng ~15,8): thêm --bien-khoi-dong (tăng biên ArcFace dần từ 0),
--he-so-tang-cuong (bớt ảnh bị làm xấu), cột acc_khong_bien và ram_gb trong log.csv.

Không có --danh-sach thì quét cả thư mục CASIA (`quet_casia`). Không có --lfw thì không đo LFW mỗi epoch.
Toàn bộ thực thi nằm trong `if __name__ == "__main__":` (Windows + DataLoader nhiều worker bắt buộc).
"""

from __future__ import annotations

import argparse
import logging
import math
from pathlib import Path
import sys
import time

THU_MUC_TRAINING = Path(__file__).resolve().parents[1]
if str(THU_MUC_TRAINING) not in sys.path:
    sys.path.insert(0, str(THU_MUC_TRAINING))

import torch  # noqa: E402
import torch.nn.functional as F  # noqa: E402
from torch import nn  # noqa: E402
from torch.utils.data import DataLoader  # noqa: E402

from dau_train.arcface import ArcFace  # noqa: E402
from dau_train.du_lieu import CasiaDataset, quet_casia  # noqa: E402
from dau_train.huan_luyen import (  # noqa: E402
    LayMauTiepTuc,
    bam_danh_sach,
    bien_tai_buoc,
    dat_lr,
    ghi_dong_log,
    luu_checkpoint,
    lr_tai_buoc,
    nap_checkpoint,
    nhom_tham_so,
    ram_dang_dung_gb,
    ve_bieu_do,
)
from dau_train.lfw import chuan_bi_lfw, danh_gia_lfw  # noqa: E402
from dau_train.mo_hinh import SO_CHIEU_DAC_TRUNG, MobileFaceNet  # noqa: E402

log = logging.getLogger("train")


def tao_tham_so(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Train MobileFaceNet + ArcFace (M4).")
    p.add_argument("--goc", required=True, help="thư mục gốc CASIA-WebFace")
    p.add_argument("--danh-sach", help="tệp TSV tập con của TR2 (chon_tap_con.py); bỏ trống = quét cả thư mục")
    p.add_argument("--tep-goi", help="tệp gói memmap của đúng tập train (dong_goi_casia); bỏ trống = đọc ảnh lẻ")
    p.add_argument("--lfw", help="thư mục LFW (có pairs.csv); bỏ trống = không đo LFW")
    p.add_argument("--mo-hinh", help="thư mục chứa YuNet + SFace .onnx để căn chỉnh LFW như backend")
    p.add_argument("--ra", required=True, help="thư mục kết quả (checkpoint, log, biểu đồ) — trong runs/, không commit")
    p.add_argument("--epoch", type=int, default=20)
    p.add_argument("--batch", type=int, default=256)
    p.add_argument("--lr", type=float, default=0.1)
    p.add_argument("--weight-decay", type=float, default=5e-4)
    p.add_argument("--khoi-dong", type=int, default=1000, help="số bước khởi động lr (tối đa 1 epoch)")
    p.add_argument("--bien", type=float, default=0.5, help="biên góc m của ArcFace")
    p.add_argument("--bien-khoi-dong", type=float, default=0.0,
                   help="số epoch tăng biên tuyến tính từ 0 lên --bien (0 = dùng đủ biên từ đầu như lần 1)")
    p.add_argument("--he-so-tang-cuong", type=float, default=1.0,
                   help="nhân xác suất 4 kiểu làm xấu ảnh (1 = như TR2, 0,5 = một nửa, 0 = tắt)")
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--amp", choices=["tu-dong", "bat", "tat"], default="tu-dong",
                   help="tự động: bật khi GPU từ Volta (7.0) trở lên; GTX 1060 (6.1) không có lõi tensor nên tắt")
    p.add_argument("--nhieu-gpu", action="store_true", help="DataParallel khi có > 1 GPU (Kaggle T4 x2)")
    p.add_argument("--cat-dao-ham", type=float, default=0.0, help="cắt chuẩn đạo hàm (0 = không cắt)")
    p.add_argument("--tiep", action="store_true", help="chạy tiếp từ <ra>/ckpt_cuoi.pt nếu có")
    p.add_argument("--thu-buoc", type=int, default=0, help="> 0: chạy thử N bước, đo tốc độ, không lưu checkpoint")
    p.add_argument("--ngan-sach-gio", type=float, default=11.0, help="giờ GPU cho một lần train (để đề xuất số epoch)")
    p.add_argument("--dung-sau-gio", type=float, default=0.0, help="> 0: lưu checkpoint rồi dừng sau ngần này giờ")
    p.add_argument("--luu-moi-phut", type=float, default=30.0, help="lưu checkpoint giữa epoch mỗi ngần này phút")
    p.add_argument("--in-moi", type=int, default=100, help="in log mỗi ngần này bước")
    p.add_argument("--cpu", action="store_true", help="ép chạy CPU (test)")
    return p.parse_args(argv)


def doc_tap_train(a: argparse.Namespace) -> list[tuple[Path, int]]:
    if a.danh_sach:
        try:
            from dau_train.tap_con import doc_danh_sach  # TR2
        except ImportError as exc:
            raise SystemExit("Chưa có dau_train/tap_con.py (TR2) — bỏ --danh-sach để quét cả thư mục.") from exc
        return doc_danh_sach(a.danh_sach, a.goc)
    mau, _ = quet_casia(a.goc)
    return mau


def _bat_amp(a: argparse.Namespace, thiet_bi: torch.device) -> bool:
    if thiet_bi.type != "cuda" or a.amp == "tat":
        return False
    return a.amp == "bat" or torch.cuda.get_device_capability(thiet_bi) >= (7, 0)


def main(argv: list[str] | None = None) -> dict[str, object]:
    a = tao_tham_so(argv)
    thu_muc = Path(a.ra)
    thu_muc.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=[logging.StreamHandler(sys.stdout), logging.FileHandler(thu_muc / "train.log", encoding="utf-8")],
        force=True,
    )
    torch.manual_seed(a.seed)
    thiet_bi = torch.device("cuda" if torch.cuda.is_available() and not a.cpu else "cpu")
    amp = _bat_amp(a, thiet_bi)

    mau = doc_tap_train(a)
    nhan = sorted({n for _, n in mau})
    if nhan != list(range(len(nhan))):
        raise SystemExit("Nhãn phải liên tục 0..K-1 (tập con của TR2 đã đánh lại nhãn).")
    so_lop = len(nhan)
    bam = bam_danh_sach(mau)
    buoc_moi_epoch = len(mau) // a.batch
    if buoc_moi_epoch == 0:
        raise SystemExit(f"Batch {a.batch} lớn hơn số ảnh {len(mau)}.")
    tong_buoc = a.epoch * buoc_moi_epoch
    khoi_dong = max(1, min(a.khoi_dong, buoc_moi_epoch))
    log.info("Tập train: %d ảnh, %d người, %d bước/epoch, thiết bị %s, AMP %s, seed %d",
             len(mau), so_lop, buoc_moi_epoch, thiet_bi, amp, a.seed)
    log.info("lr %.4g, biên %.2f (tăng dần trong %.1f epoch), hệ số tăng cường %.2f",
             a.lr, a.bien, a.bien_khoi_dong, a.he_so_tang_cuong)

    ds = CasiaDataset(mau, train=True, tep_goi=a.tep_goi, he_so_tang_cuong=a.he_so_tang_cuong)
    lay_mau = LayMauTiepTuc(len(mau), a.seed)
    loader = DataLoader(
        ds,
        batch_size=a.batch,
        sampler=lay_mau,
        num_workers=a.workers,
        pin_memory=thiet_bi.type == "cuda",
        drop_last=True,
        persistent_workers=a.workers > 0,
        prefetch_factor=4 if a.workers > 0 else None,
    )

    mang = MobileFaceNet().to(thiet_bi)
    dau = ArcFace(SO_CHIEU_DAC_TRUNG, so_lop, m=a.bien).to(thiet_bi)
    buoc_kd_bien = int(round(a.bien_khoi_dong * buoc_moi_epoch))
    mang_chay: nn.Module = mang
    if a.nhieu_gpu and thiet_bi.type == "cuda" and torch.cuda.device_count() > 1:
        # Chỉ chia MẠNG cho nhiều GPU; ArcFace (ma trận K x 128) để một GPU, tính float32.
        mang_chay = nn.DataParallel(mang)
        log.info("DataParallel trên %d GPU", torch.cuda.device_count())
    toi_uu = torch.optim.SGD(nhom_tham_so([mang, dau], a.weight_decay), lr=a.lr, momentum=0.9)
    scaler = torch.amp.GradScaler("cuda", enabled=amp)

    epoch_bd, vi_tri, buoc, tot_nhat = 0, 0, 0, -1.0
    tep_cuoi = thu_muc / "ckpt_cuoi.pt"
    if a.tiep and tep_cuoi.is_file() and not a.thu_buoc:
        ck = nap_checkpoint(tep_cuoi, thiet_bi)
        if ck["so_lop"] != so_lop or ck["bam_danh_sach"] != bam:
            raise SystemExit("Checkpoint thuộc tập train khác (số người / danh sách ảnh không khớp) — không chạy tiếp.")
        mang.load_state_dict(ck["mang"])
        dau.load_state_dict(ck["dau"])
        toi_uu.load_state_dict(ck["toi_uu"])
        scaler.load_state_dict(ck["scaler"])
        epoch_bd, vi_tri, buoc, tot_nhat = int(ck["epoch"]), int(ck["vi_tri"]), int(ck["buoc"]), float(ck["tot_nhat"])
        log.info("Chạy tiếp từ epoch %d, mẫu thứ %d, bước %d (LFW tốt nhất %.4f)", epoch_bd, vi_tri, buoc, tot_nhat)

    bo_lfw = None
    if a.lfw:
        if not a.mo_hinh:
            raise SystemExit("--lfw cần --mo-hinh (thư mục YuNet + SFace) để căn chỉnh như backend.")
        bo_lfw = chuan_bi_lfw(a.lfw, a.mo_hinh, thu_muc / "lfw_can_chinh.npy")
        log.info("LFW: %d ảnh, %d cặp, %d ảnh không thấy mặt (cắt giữa)",
                 len(bo_lfw.anh), len(bo_lfw.cung_nguoi), bo_lfw.so_du_phong)

    def trang_thai(epoch: int, vt: int) -> dict[str, object]:
        return {
            "mang": mang.state_dict(), "dau": dau.state_dict(), "toi_uu": toi_uu.state_dict(),
            "scaler": scaler.state_dict(), "epoch": epoch, "vi_tri": vt, "buoc": buoc, "tot_nhat": tot_nhat,
            "so_lop": so_lop, "bam_danh_sach": bam, "tham_so": vars(a),
        }

    bat_dau_chay = time.monotonic()
    lan_luu = bat_dau_chay
    lich_su_thu: list[float] = []
    moc_thu: list[float] = []
    for epoch in range(epoch_bd, a.epoch):
        lay_mau.dat_epoch(epoch, vi_tri if epoch == epoch_bd else 0)
        mang_chay.train()
        dau.train()
        t_epoch, tong_loss, dung, dung_tho, dem = time.monotonic(), 0.0, 0, 0, 0
        for x, y in loader:
            x = x.to(thiet_bi, non_blocking=True)
            y = y.to(thiet_bi, non_blocking=True)
            lr = lr_tai_buoc(buoc, tong_buoc, a.lr, khoi_dong)
            dat_lr(toi_uu, lr)
            dau.dat_bien(bien_tai_buoc(buoc, a.bien, buoc_kd_bien))
            with torch.autocast(device_type=thiet_bi.type, dtype=torch.float16, enabled=amp):
                dac_trung = mang_chay(x)
            # ArcFace ngoài vùng autocast: autocast sẽ ép F.linear về float16 dù đầu vào float32.
            logit = dau(dac_trung.float(), y)
            loss = F.cross_entropy(logit, y)
            if not torch.isfinite(loss):
                raise RuntimeError(f"Loss = {loss.item()} ở bước {buoc} (lr {lr:.4g}) — dừng, không lưu.")
            toi_uu.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            if a.cat_dao_ham > 0:
                scaler.unscale_(toi_uu)
                nn.utils.clip_grad_norm_(list(mang.parameters()) + list(dau.parameters()), a.cat_dao_ham)
            scaler.step(toi_uu)
            scaler.update()

            buoc += 1
            vi_tri += x.shape[0]
            tong_loss += loss.item() * x.shape[0]
            dung += int((logit.argmax(1) == y).sum().item())
            with torch.no_grad():
                # Độ chính xác KHÔNG biên: lớp đúng có cosine lớn nhất chưa. Cột có biên luôn 0 ở lần 1 nên không đủ
                # để biết mạng có đang học phân lớp hay không.
                dung_tho += int((dau.cos_theta(dac_trung.detach().float()).argmax(1) == y).sum().item())
            dem += x.shape[0]

            if a.thu_buoc:
                if thiet_bi.type == "cuda":
                    torch.cuda.synchronize()
                lich_su_thu.append(loss.item())
                moc_thu.append(time.monotonic())
                if len(lich_su_thu) >= a.thu_buoc:
                    return _bao_cao_thu(a, lich_su_thu, moc_thu, buoc_moi_epoch, bo_lfw is not None)
            elif buoc % a.in_moi == 0:
                giay = time.monotonic() - t_epoch
                log.info("epoch %d bước %d/%d loss %.3f acc %.3f (không biên %.3f) m %.3f lr %.4g %.0f ảnh/s",
                         epoch, buoc - epoch * buoc_moi_epoch, buoc_moi_epoch, tong_loss / dem, dung / dem,
                         dung_tho / dem, dau.m, lr, dem / max(giay, 1e-6))

            bay_gio = time.monotonic()
            if not a.thu_buoc and (bay_gio - lan_luu) / 60 >= a.luu_moi_phut:
                luu_checkpoint(tep_cuoi, trang_thai(epoch, vi_tri))
                lan_luu = bay_gio
            if a.dung_sau_gio > 0 and (bay_gio - bat_dau_chay) / 3600 >= a.dung_sau_gio:
                luu_checkpoint(tep_cuoi, trang_thai(epoch, vi_tri))
                log.info("Hết ngân sách %.1f giờ: đã lưu ở epoch %d mẫu %d — chạy lại với --tiep.", a.dung_sau_gio,
                         epoch, vi_tri)
                return {"dung_giua_chung": True, "epoch": epoch, "vi_tri": vi_tri, "buoc": buoc}

        if a.thu_buoc:
            # Chạy thử dài hơn một epoch: sang epoch sau luôn, KHÔNG lưu checkpoint / log (chạy thử không để lại gì).
            vi_tri = 0
            continue
        giay = time.monotonic() - t_epoch
        lfw_tb = lfw_lech = lfw_nguong = None
        if bo_lfw is not None:
            lfw_tb, lfw_lech, lfw_nguong = danh_gia_lfw(mang, bo_lfw, thiet_bi)
            if lfw_tb > tot_nhat:
                tot_nhat = lfw_tb
                # Sản phẩm cho M6: CHỈ mạng (ArcFace không dùng khi chạy thật).
                luu_checkpoint(thu_muc / "mang_tot_nhat.pt", {"mang": mang.state_dict(), "epoch": epoch + 1,
                                                               "lfw": lfw_tb, "nguong": lfw_nguong})
        vi_tri = 0
        ram = ram_dang_dung_gb()
        luu_checkpoint(tep_cuoi, trang_thai(epoch + 1, 0))
        luu_checkpoint(thu_muc / "mang_cuoi.pt", {"mang": mang.state_dict(), "epoch": epoch + 1})
        lan_luu = time.monotonic()
        ghi_dong_log(thu_muc / "log.csv", {
            "epoch": epoch + 1, "buoc": buoc, "lr": f"{lr_tai_buoc(buoc - 1, tong_buoc, a.lr, khoi_dong):.5g}",
            "loss_tb": f"{tong_loss / max(dem, 1):.4f}", "acc_train_tb": f"{dung / max(dem, 1):.4f}",
            "acc_khong_bien": f"{dung_tho / max(dem, 1):.4f}", "bien": f"{dau.m:.3f}",
            "lfw_tb": "" if lfw_tb is None else f"{lfw_tb:.4f}",
            "lfw_lech": "" if lfw_lech is None else f"{lfw_lech:.4f}",
            "lfw_nguong": "" if lfw_nguong is None else f"{lfw_nguong:.4f}",
            "giay": f"{giay:.0f}", "anh_moi_giay": f"{dem / max(giay, 1e-6):.0f}",
            "ram_gb": "" if ram is None else f"{ram:.2f}",
        })
        ve_bieu_do(thu_muc / "log.csv", thu_muc / "bieu_do.png")
        log.info("Hết epoch %d: loss %.4f, acc không biên %.3f, m %.3f, LFW %s, %.0f giây, RAM %s", epoch + 1,
                 tong_loss / max(dem, 1), dung_tho / max(dem, 1), dau.m,
                 "-" if lfw_tb is None else f"{lfw_tb * 100:.2f}% ± {lfw_lech * 100:.2f}", giay,
                 "-" if ram is None else f"{ram:.2f} GB")

    return {"dung_giua_chung": False, "epoch": a.epoch, "buoc": buoc, "tot_nhat": tot_nhat}


def _bao_cao_thu(a: argparse.Namespace, loss: list[float], moc: list[float], buoc_moi_epoch: int,
                 co_lfw: bool) -> dict[str, object]:
    """Kết quả chạy thử: loss đầu / cuối, thời gian một bước (bỏ 10 bước đầu: khởi động worker, cuDNN tự dò thuật toán),
    ước thời gian một epoch và số epoch vừa ngân sách giờ."""
    bo = min(10, len(moc) - 2)
    giay_buoc = (moc[-1] - moc[bo]) / max(len(moc) - 1 - bo, 1)
    giay_epoch = giay_buoc * buoc_moi_epoch + (60 if co_lfw else 0)  # ~1 phút đo LFW mỗi epoch (ước tính)
    de_xuat = max(1, math.floor(a.ngan_sach_gio * 3600 * 0.95 / giay_epoch))
    n = max(1, len(loss) // 10)
    kq = {
        "loss_dau": sum(loss[:n]) / n, "loss_cuoi": sum(loss[-n:]) / n, "giay_moi_buoc": giay_buoc,
        "giay_moi_epoch": giay_epoch, "epoch_de_xuat": de_xuat,
    }
    log.info("CHẠY THỬ %d bước: loss %.3f -> %.3f | %.3f giây/bước | ~%.1f phút/epoch (%d bước) | "
             "ngân sách %.1f giờ -> đề xuất --epoch %d",
             len(loss), kq["loss_dau"], kq["loss_cuoi"], giay_buoc, giay_epoch / 60, buoc_moi_epoch,
             a.ngan_sach_gio, de_xuat)
    if not kq["loss_cuoi"] < kq["loss_dau"]:
        log.warning("Loss KHÔNG giảm sau %d bước — xem lại lr / dữ liệu trước khi chạy thật.", len(loss))
    return kq


if __name__ == "__main__":
    for _luong in (sys.stdout, sys.stderr):
        if hasattr(_luong, "reconfigure"):
            _luong.reconfigure(encoding="utf-8")
    main()
