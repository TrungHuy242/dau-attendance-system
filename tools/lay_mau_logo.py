# -*- coding: utf-8 -*-
"""Lay mau mau do chu dao tu logo DAU bang cach DOC PIXEL, khong doan.

Dung:
    python tools/lay_mau_logo.py [duong-dan-logo]

In ra: kich thuoc, che do mau, ti le pixel trong suot, mau nen (goc anh), va
mau do chu dao. "Do" = pixel dac (alpha >= 200) co R troi han G va B. Mau chu
dao lay theo NHOM pixel nhieu nhat sau khi luong tu hoa 8 muc/kenh, roi tinh
TRUNG VI trong nhom do — tranh bi keo lech boi pixel vien khu rang cua.
"""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path
from statistics import median

from PIL import Image

MAC_DINH = Path(__file__).resolve().parent.parent / 'frontend' / 'src' / 'assets' / 'logo-dau.png'


def hex_(rgb: tuple[int, int, int]) -> str:
    return '#{:02x}{:02x}{:02x}'.format(*rgb)


def la_do(r: int, g: int, b: int) -> bool:
    return r >= 120 and r - g >= 60 and r - b >= 60


def main() -> None:
    duong = Path(sys.argv[1]) if len(sys.argv) > 1 else MAC_DINH
    goc = Image.open(duong)
    print(f'File      : {duong.name}')
    print(f'Kich thuoc: {goc.size[0]} x {goc.size[1]} px, che do {goc.mode}')
    anh = goc.convert('RGBA')
    px = list(anh.get_flattened_data()) if hasattr(anh, 'get_flattened_data') else list(anh.getdata())
    trong = sum(1 for p in px if p[3] < 20)
    print(f'Trong suot: {trong / len(px):.1%} pixel (alpha < 20)')
    w, h = anh.size
    goc_anh = [anh.getpixel(xy) for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]]
    print('Mau 4 goc :', ', '.join(f'{hex_(p[:3])} a={p[3]}' for p in goc_anh))

    dac = [p for p in px if p[3] >= 200]
    trang = [p for p in dac if min(p[:3]) >= 230]
    print(f'Pixel dac : {len(dac)} ({len(dac) / len(px):.1%} anh)')
    print(f'Trong do TRANG (R,G,B >= 230): {len(trang)} ({len(trang) / max(1, len(dac)):.0%} so pixel dac)')
    if dac:
        nen = Counter((p[0] >> 5, p[1] >> 5, p[2] >> 5) for p in dac).most_common(1)[0][0]
        vd = [p[:3] for p in dac if (p[0] >> 5, p[1] >> 5, p[2] >> 5) == nen]
        print(f'Mau dac pho bien nhat: {hex_(tuple(int(median(c)) for c in zip(*vd)))}')

    do = [p[:3] for p in px if p[3] >= 200 and la_do(*p[:3])]
    print(f'Pixel do  : {len(do)} ({len(do) / len(px):.1%} anh)')
    if not do:
        print('Khong tim thay pixel do.')
        return
    nhom = Counter((r >> 5, g >> 5, b >> 5) for r, g, b in do)
    top, so = nhom.most_common(1)[0]
    trong_nhom = [p for p in do if (p[0] >> 5, p[1] >> 5, p[2] >> 5) == top]
    chu_dao = tuple(int(median(k)) for k in zip(*trong_nhom))
    print(f'Nhom lon nhat: {so} pixel ({so / len(do):.0%} so pixel do)')
    print(f'DO CHU DAO: {hex_(chu_dao)}  rgb{chu_dao}')
    print('5 nhom do lon nhat (trung vi moi nhom):')
    for k, n in nhom.most_common(5):
        ds = [p for p in do if (p[0] >> 5, p[1] >> 5, p[2] >> 5) == k]
        print(f'  {hex_(tuple(int(median(c)) for c in zip(*ds)))}  {n} pixel')


if __name__ == '__main__':
    main()
