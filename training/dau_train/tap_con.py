"""Đọc `casia-webface.txt`, đối chiếu với thư mục quét, chọn tập con vừa đủ và ghi/đọc danh sách TSV."""

from __future__ import annotations

from collections.abc import Sequence
import logging
import math
import os
from pathlib import Path, PurePosixPath

import numpy as np

logger = logging.getLogger(__name__)


def _chuan_hoa_posix(duong_dan: str | Path) -> str:
    s = duong_dan if isinstance(duong_dan, str) else os.fspath(duong_dan)
    if "\\" in s:
        s = s.replace("\\", "/")
    if "/." in s or "//" in s or s.startswith("./") or s.endswith("/"):
        return os.path.normpath(s).replace("\\", "/")
    return s


def _tim_goc_chung_tu_chuoi(ds_chuoi: Sequence[str]) -> str:
    """Tìm tiền tố thư mục chung bằng thao tác thuần chuỗi O(N) nhẹ (không gọi `resolve`)."""
    if not ds_chuoi:
        return ""
    s_min = min(ds_chuoi)
    s_max = max(ds_chuoi)
    cha_min = s_min.rpartition("/")[0]
    cha_max = s_max.rpartition("/")[0]
    if not cha_min or not cha_max:
        return ""

    if cha_min == cha_max:
        tien_to_cha = cha_min + "/"
        n_tien_to = len(tien_to_cha)
        cung_mot_thu_muc = all(
            s.startswith(tien_to_cha) and "/" not in s[n_tien_to:] for s in ds_chuoi
        )
        if cung_mot_thu_muc:
            cha_cua_goc = cha_min.rpartition("/")[0]
            if cha_cua_goc and cha_cua_goc != cha_min:
                return cha_cua_goc
        return cha_min

    try:
        return os.path.commonpath((cha_min, cha_max)).replace("\\", "/")
    except ValueError:
        return ""


def duong_dan_tuong_doi_posix(
    ds_duong_dan: Sequence[str | Path], goc: str | Path | None = None
) -> list[str]:
    """Đổi danh sách `str | Path` sang đường dẫn tương đối chuẩn POSIX mà không chạm hệ thống tệp."""
    if not ds_duong_dan:
        return []

    fspath = os.fspath
    ds_chuoi = [
        _chuan_hoa_posix(s)
        if ("/." in (s := (p if isinstance(p, str) else fspath(p)).replace("\\", "/")) or "//" in s or s.startswith("./") or s.endswith("/"))
        else s
        for p in ds_duong_dan
    ]
    goc_str = (
        _chuan_hoa_posix(goc).rstrip("/")
        if goc is not None
        else _tim_goc_chung_tu_chuoi(ds_chuoi).rstrip("/")
    )
    if not goc_str or goc_str == ".":
        return ds_chuoi

    tien_to = goc_str + "/"
    do_dai_tien_to = len(tien_to)
    return [
        s[do_dai_tien_to:]
        if s.startswith(tien_to)
        else os.path.relpath(s, goc_str).replace("\\", "/")
        for s in ds_chuoi
    ]


def _chuan_hoa_tien_to_txt(goc_path: Path, mau_duong_dan_dau: PurePosixPath) -> bool:
    """Kiểm tra xem đường dẫn trong `casia-webface.txt` có lặp tên thư mục `goc` ở đầu hay không.

    Trên Kaggle, dòng trong `casia-webface.txt` có dạng `casia-webface/000000/00000001.jpg`,
    trong khi `--goc` thường trỏ thẳng vào `.../casia-webface` (chứa trực tiếp `000000/`).
    Kiểm tra một lần ở dòng đầu giúp ghép đúng đường dẫn mà không cần `stat` từng tệp ảnh.
    """
    cac_phan = mau_duong_dan_dau.parts
    if len(cac_phan) >= 2 and cac_phan[0] == goc_path.name:
        if not (goc_path / cac_phan[0]).is_dir():
            return True
    return False


def doc_danh_sach_txt(
    tep_txt: str | Path, goc: str | Path
) -> tuple[list[tuple[Path, int]], dict[str, object]]:
    """Đọc tệp `casia-webface.txt` dạng `<nhãn> <đường_dẫn_tương_đối> <cột_3> <cột_4>`.

    Trả về `(danh_sách_mẫu, thống_kê_hai_cột_cuối)`:
    - `danh_sách_mẫu`: `list[tuple[Path, int]]` ghép với `goc`.
    - `thống_kê_hai_cột_cuối`: min / trung vị / max của cột 3 và các giá trị khác nhau (kèm tần suất)
      của cột 4 để phục vụ phân tích ý nghĩa hai cột này trên dữ liệu thật.
    - Mọi dòng sai định dạng đều ném `ValueError` kèm số dòng, không bỏ qua im lặng.
    """
    tep_path = Path(tep_txt)
    goc_path = Path(goc)
    if not tep_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy tệp danh sách CASIA: {tep_path}")

    mau: list[tuple[Path, int]] = []
    gia_tri_cot_3: list[float] = []
    phan_bo_cot_4: dict[int | float, int] = {}
    bo_phan_dau: bool | None = None

    with open(tep_path, mode="r", encoding="utf-8-sig") as f:
        for so_dong, dong in enumerate(f, start=1):
            noi_dung = dong.strip()
            if not noi_dung:
                continue

            phan = noi_dung.split()
            if len(phan) != 4:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path} sai định dạng "
                    f"(cần đúng 4 cột, nhận được {len(phan)}): {dong.rstrip()!r}"
                )

            nhan_str, duong_dan_str, cot_3_str, cot_4_str = phan

            try:
                nhan = int(nhan_str)
            except ValueError as exc:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: nhãn không phải số nguyên ({nhan_str!r})."
                ) from exc
            if nhan < 0:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: nhãn không được âm ({nhan})."
                )

            rel_posix = PurePosixPath(duong_dan_str.replace("\\", "/"))
            if not rel_posix.parts or ".." in rel_posix.parts or rel_posix.is_absolute():
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: đường dẫn tương đối không hợp lệ ({duong_dan_str!r})."
                )

            try:
                v3 = float(cot_3_str)
            except ValueError as exc:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: cột 3 không phải số thực ({cot_3_str!r})."
                ) from exc
            if not math.isfinite(v3):
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: cột 3 không hữu hạn ({cot_3_str!r})."
                )

            v4: int | float
            try:
                v4 = int(cot_4_str)
            except ValueError:
                try:
                    v4_float = float(cot_4_str)
                except ValueError as exc:
                    raise ValueError(
                        f"Dòng {so_dong} trong {tep_path}: cột 4 không phải số ({cot_4_str!r})."
                    ) from exc
                if not math.isfinite(v4_float):
                    raise ValueError(
                        f"Dòng {so_dong} trong {tep_path}: cột 4 không hữu hạn ({cot_4_str!r})."
                    )
                v4 = int(v4_float) if v4_float.is_integer() else v4_float

            if bo_phan_dau is None:
                bo_phan_dau = _chuan_hoa_tien_to_txt(goc_path, rel_posix)

            cac_phan_con = rel_posix.parts[1:] if bo_phan_dau else rel_posix.parts
            duong_dan_anh = goc_path.joinpath(*cac_phan_con)

            mau.append((duong_dan_anh, nhan))
            gia_tri_cot_3.append(v3)
            phan_bo_cot_4[v4] = phan_bo_cot_4.get(v4, 0) + 1

    if gia_tri_cot_3:
        mang_c3 = np.asarray(gia_tri_cot_3, dtype=np.float64)
        c3_min: float | None = float(np.min(mang_c3))
        c3_trung_vi: float | None = float(np.median(mang_c3))
        c3_max: float | None = float(np.max(mang_c3))
    else:
        c3_min = None
        c3_trung_vi = None
        c3_max = None

    cac_gia_tri_c4 = sorted(phan_bo_cot_4.keys())
    thong_ke: dict[str, object] = {
        "so_dong": len(mau),
        "cot_3_min": c3_min,
        "cot_3_trung_vi": c3_trung_vi,
        "cot_3_max": c3_max,
        "cot_4_gia_tri_khac_nhau": cac_gia_tri_c4,
        "cot_4_phan_bo": {str(k): phan_bo_cot_4[k] for k in cac_gia_tri_c4},
    }
    return mau, thong_ke


def so_sanh_quet_va_txt(
    mau_quet: Sequence[tuple[Path, int]],
    mau_txt: Sequence[tuple[Path, int]],
    goc: str | Path,
) -> dict[str, object]:
    """Đối chiếu danh sách quét thư mục (`quet_casia`) với danh sách từ `casia-webface.txt`."""
    rel_quet = duong_dan_tuong_doi_posix([Path(p) for p, _ in mau_quet], goc=goc)
    rel_txt = duong_dan_tuong_doi_posix([Path(p) for p, _ in mau_txt], goc=goc)

    ban_do_quet: dict[str, tuple[Path, int]] = {
        r: (Path(p), int(n)) for r, (p, n) in zip(rel_quet, mau_quet, strict=True)
    }
    ban_do_txt: dict[str, tuple[Path, int]] = {
        r: (Path(p), int(n)) for r, (p, n) in zip(rel_txt, mau_txt, strict=True)
    }

    khoa_quet = set(ban_do_quet.keys())
    khoa_txt = set(ban_do_txt.keys())

    khoa_chi_thu_muc = sorted(khoa_quet - khoa_txt)
    khoa_chi_txt = sorted(khoa_txt - khoa_quet)
    khoa_chung = sorted(khoa_quet & khoa_txt)

    so_khop_truc_tiep = 0
    so_lech_truc_tiep = 0
    anh_xa_quet_sang_txt: dict[int, set[int]] = {}
    anh_xa_txt_sang_quet: dict[int, set[int]] = {}

    for k in khoa_chung:
        _, n_q = ban_do_quet[k]
        _, n_t = ban_do_txt[k]
        if n_q == n_t:
            so_khop_truc_tiep += 1
        else:
            so_lech_truc_tiep += 1
        anh_xa_quet_sang_txt.setdefault(n_q, set()).add(n_t)
        anh_xa_txt_sang_quet.setdefault(n_t, set()).add(n_q)

    khop_mot_mot = all(len(v) == 1 for v in anh_xa_quet_sang_txt.values()) and all(
        len(v) == 1 for v in anh_xa_txt_sang_quet.values()
    )

    mau_chi_thu_muc = [ban_do_quet[k] for k in khoa_chi_thu_muc]
    mau_chi_txt = [ban_do_txt[k] for k in khoa_chi_txt]

    return {
        "so_anh_quet": len(mau_quet),
        "so_anh_txt": len(mau_txt),
        "so_anh_chung": len(khoa_chung),
        "so_chi_o_thu_muc": len(mau_chi_thu_muc),
        "so_chi_o_txt": len(mau_chi_txt),
        "nhan_khop_truc_tiep": so_lech_truc_tiep == 0,
        "so_mau_khop_nhan_truc_tiep": so_khop_truc_tiep,
        "so_mau_lech_nhan_truc_tiep": so_lech_truc_tiep,
        "nhan_khop_mot_mot": khop_mot_mot,
        "mau_chi_o_thu_muc": mau_chi_thu_muc,
        "mau_chi_o_txt": mau_chi_txt,
    }


def chon_tap_con(
    mau: Sequence[tuple[Path, int]],
    toi_thieu: int,
    toi_da: int | None,
    seed: int = 42,
) -> tuple[list[tuple[Path, int]], dict[str, object]]:
    """Lọc người quá ít ảnh, cắt trần số ảnh mỗi người và đánh lại nhãn liên tục `0..K-1`.

    Vì sao sắp xếp đường dẫn của từng người trước khi rút ngẫu nhiên bằng `default_rng(seed)`:
    Thứ tự quét tệp từ hệ thống tệp khác nhau giữa Linux (Kaggle) và Windows (máy 1060), hoặc khi
    danh sách đầu vào bị xáo trộn. Chuẩn hóa về đường dẫn tương đối POSIX rồi sắp xếp trước đảm bảo
    cùng một `seed` sẽ chọn ra đúng cùng một tập con ở mọi máy.
    """
    if toi_thieu < 1:
        raise ValueError(f"toi_thieu phải >= 1, nhận được {toi_thieu}.")
    if toi_da is not None and toi_da < toi_thieu:
        raise ValueError(
            f"toi_da ({toi_da}) không được nhỏ hơn toi_thieu ({toi_thieu})."
        )

    so_anh_truoc = len(mau)
    if so_anh_truoc == 0:
        thong_ke_rong: dict[str, object] = {
            "so_nguoi_truoc": 0,
            "so_anh_truoc": 0,
            "so_nguoi_sau": 0,
            "so_anh_sau": 0,
            "so_nguoi_bi_bo": 0,
            "so_anh_bi_cat": 0,
            "phan_tram_nguoi_giu": 0.0,
            "phan_tram_anh_giu": 0.0,
            "phan_vi_truoc": {
                "min": 0.0,
                "p10": 0.0,
                "p25": 0.0,
                "p50": 0.0,
                "p75": 0.0,
                "p90": 0.0,
                "p99": 0.0,
                "max": 0.0,
            },
            "tham_so": {"toi_thieu": toi_thieu, "toi_da": toi_da, "seed": seed},
        }
        return [], thong_ke_rong

    ds_path = [Path(p) for p, _ in mau]
    ds_rel = duong_dan_tuong_doi_posix(ds_path)

    nhom: dict[int, list[tuple[str, Path]]] = {}
    for rel, p, (_, nhan) in zip(ds_rel, ds_path, mau, strict=True):
        nhom.setdefault(int(nhan), []).append((rel, p))

    cac_nhan_cu = sorted(nhom.keys())
    so_nguoi_truoc = len(cac_nhan_cu)

    do_dai_moi_nguoi = np.asarray([len(nhom[n]) for n in cac_nhan_cu], dtype=np.int64)
    p10, p25, p50, p75, p90, p99 = np.percentile(
        do_dai_moi_nguoi, [10, 25, 50, 75, 90, 99]
    ).tolist()

    rng = np.random.default_rng(seed)
    mau_moi: list[tuple[Path, int]] = []
    nhan_moi = 0
    so_nguoi_bi_bo = 0
    so_anh_bi_cat = 0

    for nhan_cu in cac_nhan_cu:
        ds_cua_nguoi = nhom[nhan_cu]
        if len(ds_cua_nguoi) < toi_thieu:
            so_nguoi_bi_bo += 1
            continue

        # Sắp theo khóa đường dẫn tương đối chuẩn POSIX trước khi lấy mẫu ngẫu nhiên.
        ds_cua_nguoi.sort(key=lambda item: item[0])

        if toi_da is not None and len(ds_cua_nguoi) > toi_da:
            chi_so_chon = np.sort(
                rng.choice(len(ds_cua_nguoi), size=toi_da, replace=False)
            )
            so_anh_bi_cat += len(ds_cua_nguoi) - toi_da
            ds_giu = [ds_cua_nguoi[int(i)][1] for i in chi_so_chon]
        else:
            ds_giu = [p for _, p in ds_cua_nguoi]

        for p in ds_giu:
            mau_moi.append((p, nhan_moi))
        nhan_moi += 1

    so_anh_sau = len(mau_moi)
    thong_ke: dict[str, object] = {
        "so_nguoi_truoc": so_nguoi_truoc,
        "so_anh_truoc": so_anh_truoc,
        "so_nguoi_sau": nhan_moi,
        "so_anh_sau": so_anh_sau,
        "so_nguoi_bi_bo": so_nguoi_bi_bo,
        "so_anh_bi_cat": so_anh_bi_cat,
        "phan_tram_nguoi_giu": round(100.0 * nhan_moi / so_nguoi_truoc, 2),
        "phan_tram_anh_giu": round(100.0 * so_anh_sau / so_anh_truoc, 2),
        "phan_vi_truoc": {
            "min": int(np.min(do_dai_moi_nguoi)),
            "p10": round(float(p10), 1),
            "p25": round(float(p25), 1),
            "p50": round(float(p50), 1),
            "p75": round(float(p75), 1),
            "p90": round(float(p90), 1),
            "p99": round(float(p99), 1),
            "max": int(np.max(do_dai_moi_nguoi)),
        },
        "tham_so": {"toi_thieu": toi_thieu, "toi_da": toi_da, "seed": seed},
    }
    return mau_moi, thong_ke


def ghi_danh_sach(
    mau: Sequence[tuple[Path, int]],
    tep: str | Path,
    *,
    goc: str | Path | None = None,
    toi_thieu: int | None = None,
    toi_da: int | None = None,
    seed: int | None = None,
    nguon: str = "txt",
) -> Path:
    """Ghi danh sách tập con ra tệp TSV `duong_dan_tuong_doi<TAB>nhan` kèm dòng chú thích đầu tệp.

    Vòng huấn luyện và bước đóng gói `memmap` đều đọc lại cùng một tệp TSV này để đảm bảo tập con
    chỉ được xác định một lần duy nhất, không bao giờ tính lại ngầm ở hai nơi khác nhau.
    """
    tep_path = Path(tep)
    tep_path.parent.mkdir(parents=True, exist_ok=True)

    ds_path = [Path(p) for p, _ in mau]
    ds_rel = duong_dan_tuong_doi_posix(ds_path, goc=goc)

    dong_chu_thich = (
        f"# tap_con_casia\tnguon={nguon}\t"
        f"toi_thieu={toi_thieu}\ttoi_da={toi_da}\tseed={seed}\tso_anh={len(mau)}\n"
    )

    with open(tep_path, mode="w", encoding="utf-8", newline="\n") as f:
        f.write(dong_chu_thich)
        for rel, (_, nhan) in zip(ds_rel, mau, strict=True):
            f.write(f"{rel}\t{int(nhan)}\n")

    logger.info("Đã ghi %d mẫu vào danh sách TSV: %s", len(mau), tep_path)
    return tep_path


def doc_danh_sach(tep: str | Path, goc: str | Path) -> list[tuple[Path, int]]:
    """Đọc tệp TSV tạo bởi `ghi_danh_sach`, ghép đường dẫn tương đối với `goc`."""
    tep_path = Path(tep)
    goc_path = Path(goc)
    if not tep_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy tệp danh sách tập con: {tep_path}")

    ket_qua: list[tuple[Path, int]] = []
    with open(tep_path, mode="r", encoding="utf-8-sig") as f:
        for so_dong, dong in enumerate(f, start=1):
            noi_dung = dong.strip()
            if not noi_dung or noi_dung.startswith("#"):
                continue

            phan = noi_dung.split("\t")
            if len(phan) != 2:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path} sai định dạng TSV "
                    f"(cần 2 cột cách nhau bởi TAB): {dong.rstrip()!r}"
                )

            rel_str, nhan_str = phan
            rel_posix = PurePosixPath(rel_str.replace("\\", "/"))
            if not rel_posix.parts or ".." in rel_posix.parts or rel_posix.is_absolute():
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: đường dẫn không hợp lệ ({rel_str!r})."
                )
            try:
                nhan = int(nhan_str)
            except ValueError as exc:
                raise ValueError(
                    f"Dòng {so_dong} trong {tep_path}: nhãn không hợp lệ ({nhan_str!r})."
                ) from exc

            ket_qua.append((goc_path.joinpath(*rel_posix.parts), nhan))

    return ket_qua
