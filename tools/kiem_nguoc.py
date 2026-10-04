# -*- coding: utf-8 -*-
"""Kiem nguoc mot co che: pha code co y, chay test, roi KHOI PHUC.

Test xanh khong chung minh gi neu no cung xanh khi code sai. Cong cu nay pha
dung mot cho roi doi lai test phai do.

Hai chot an toan, chot thu hai quan trong hon:

1. Tu choi chay neu working tree con thay doi chua commit. Khong co no thi mot
   lan khoi phuc that bai se lan vao cong viec dang do ma khong ai phan biet
   duoc dau la ban va dau la bai.

2. Khoi phuc nam trong `finally`. Timeout, Ctrl+C, hay test tu chet giua chung
   deu khong the de lai file hong tren dia. Da tung bi dung mot lan: mot lan
   chay bi cat giua luc ban va dang ap, va file hong nam lai trong ma nguon.

Dung:
    python tools/kiem_nguoc.py <duong-dan-file> <chuoi-cu> <chuoi-moi> [-t <loc-test>]

Vi du:
    python tools/kiem_nguoc.py frontend/src/mocks/handlers/admin.ts \\
        "if (ban.usedAt !== null) {" "if (false) {" -t "xac nhan HAI LAN"

Kiem ngoai Vitest (vd. mot script Playwright chay tren dev server dang bat):
    python tools/kiem_nguoc.py <file> <cu> <moi> --lenh "node duong/dan/kiem.mjs" --doi 3

`--lenh` phai tra ma thoat khac 0 khi phat hien loi. `--doi` cho dev server nap
lai file vua pha (HMR) truoc khi chay lenh. Them 24/09/2026: mot lan kiem nguoc
viet tay bang `trap` cua bash da KHOI PHUC HONG vi `git checkout` chay sai thu muc
- cong cu nay khoi phuc bang cach ghi lai noi dung goc, khong phu thuoc thu muc.
"""

from __future__ import annotations

import argparse
import io
import shutil
import subprocess
import shlex
import sys
import time
from pathlib import Path

# Console Windows mac dinh la cp1252, khong in duoc ky tu Unicode cua vitest
# hay tieng Viet co dau. Dat lai truoc khi in bat cu thu gi.
for luong in (sys.stdout, sys.stderr):
    if hasattr(luong, "reconfigure"):
        luong.reconfigure(encoding="utf-8", errors="replace")

GOC = Path(__file__).resolve().parents[1]
FE = GOC / "frontend"


def chay(lenh: list[str], cwd: Path) -> subprocess.CompletedProcess[str]:
    # Tren Windows, `npx` va `git` la file .cmd/.exe — phai tra ve duong dan day
    # du, neu khong CreateProcess khong tim thay.
    duong = shutil.which(lenh[0])
    if duong is None:
        raise FileNotFoundError(f"Khong tim thay lenh: {lenh[0]}")
    # `encoding` tuong minh: dau ra cua vitest co ky tu Unicode (×, ✓, tieng Viet),
    # de mac dinh thi Windows dung cp1252 va giai ma hong.
    return subprocess.run(
        [duong, *lenh[1:]],
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def git_sach() -> bool:
    kq = chay(["git", "status", "--porcelain"], GOC)
    return kq.stdout.strip() == ""


def main() -> int:
    ap = argparse.ArgumentParser(description="Pha code co y de kiem test co thuc su bat duoc khong")
    ap.add_argument("file", help="duong dan file, tinh tu goc kho ma")
    ap.add_argument("cu", help="chuoi can thay (phai xuat hien dung 1 lan)")
    ap.add_argument("moi", help="chuoi thay the")
    ap.add_argument("-t", "--loc", default=None, help="loc ten test (vitest -t)")
    ap.add_argument("--lenh", default=None, help="lenh kiem thay cho vitest; ma thoat khac 0 = phat hien loi")
    ap.add_argument("--doi", type=float, default=0, help="so giay cho truoc khi chay lenh (cho HMR)")
    tham_so = ap.parse_args()

    duong_dan = GOC / tham_so.file
    if not duong_dan.is_file():
        print(f"Khong thay file: {duong_dan}")
        return 2

    # Chot an toan 1 — khong chay tren working tree ban.
    if not git_sach():
        print("Working tree con thay doi chua commit. Commit hoac stash truoc khi kiem nguoc.")
        print("Ly do: neu khoi phuc that bai, ban se khong phan biet duoc dau la bai va dau la ban.")
        return 2

    # `newline=""`: doc va ghi NGUYEN VAN ky tu xuong dong. Che do text mac dinh
    # doi LF thanh CRLF khi ghi tren Windows, nen file goc dung LF bi "khoi phuc"
    # thanh CRLF — noi dung dung ma git van bao doi. Da gap ngay 24/09/2026.
    goc_noi_dung = io.open(duong_dan, encoding="utf-8", newline="").read()

    so_lan = goc_noi_dung.count(tham_so.cu)
    if so_lan != 1:
        print(f"Chuoi can thay xuat hien {so_lan} lan, phai dung 1 lan.")
        return 2

    try:
        io.open(duong_dan, "w", encoding="utf-8", newline="").write(goc_noi_dung.replace(tham_so.cu, tham_so.moi))
        print(f"Da pha: {tham_so.file}")

        if tham_so.doi:
            time.sleep(tham_so.doi)

        if tham_so.lenh:
            kq = chay(shlex.split(tham_so.lenh, posix=True), GOC)
            dau_ra = (kq.stdout or "") + (kq.stderr or "")
            print("\n".join(dau_ra.strip().splitlines()[-15:]) or "(khong co dau ra)")
        else:
            # Chay vitest THANG bang node, KHONG qua `npx`: tren Windows `npx` la file
            # .cmd, chay qua cmd.exe, va dau `|` trong bo loc `-t "a|b"` (khong co
            # khoang trang nen khong duoc boc ngoac kep) bi hieu thanh ONG DAN.
            # Da gap 24/09/2026: bo loc "recognize|MH-23" chay lenh "MH-23".
            lenh = ["node", str(FE / "node_modules" / "vitest" / "vitest.mjs"), "run"]
            if tham_so.loc:
                lenh += ["-t", tham_so.loc]
            kq = chay(lenh, FE)

            dau_ra = (kq.stdout or "") + (kq.stderr or "")
            dong = [d for d in dau_ra.splitlines() if "Tests " in d or "×" in d]
            print("\n".join(dong[:12]) or "(khong doc duoc ket qua)")

            # Khong co dong tong ket = vitest KHONG chay xong (loi cu phap, loi nap
            # file...). Ma thoat khac 0 luc do KHONG chung minh test bat duoc loi.
            # Truoc 24/09/2026 cong cu tinh truong hop nay la "do dung nhu mong doi".
            if not any("Tests " in d for d in dong):
                print("\nKHONG KET LUAN DUOC — vitest khong in dong tong ket. Dau ra cuoi:")
                print("\n".join(dau_ra.strip().splitlines()[-25:]))
                return 3

        if kq.returncode == 0:
            print("\nTEST VAN XANH — test nay KHONG bat duoc loi vua tao ra.")
            return 1
        print("\nTest do dung nhu mong doi.")
        return 0

    finally:
        # Chot an toan 2 — luon khoi phuc, ke ca khi bi ngat giua chung.
        io.open(duong_dan, "w", encoding="utf-8", newline="").write(goc_noi_dung)
        print(f"Da khoi phuc: {tham_so.file}")
        if not git_sach():
            print("CANH BAO: working tree van con thay doi sau khi khoi phuc. Kiem lai bang git diff.")


if __name__ == "__main__":
    sys.exit(main())
