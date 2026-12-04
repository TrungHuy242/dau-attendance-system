"""Đo thực địa 04/12/2026: cột ly_do, mốc tình huống (danh_dau) và tổng hợp theo mốc (tong_hop_theo_moc).

Hàm thuần + tệp tạm — không cần CSDL, không nạp mô hình.
"""

import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.ai.face_engine import ISSUE_BLURRY, ISSUE_TOO_SMALL, UPLOAD_QUALITY_ISSUE_LABELS
from app.commands.danh_dau import COT_MOC, ghi_moc
from app.commands.tong_hop_theo_moc import bang_nguong, chia_theo_moc, doc_khung, doc_moc, tom_tat_khoi
from app.core.config import settings
from app.core.do_so_lieu import CSV_HEADER, ghi_luot
from app.services.recognition_service import (
    MSG_DO_TUONG_DONG_THAP,
    MSG_GIU_YEN,
    MSG_KHONG_PHAI_NGUOI_THAT,
    ma_ly_do,
)

T0 = datetime(2026, 12, 4, 12, 0, 0, tzinfo=timezone.utc)  # 19:00 giờ VN


def test_ma_ly_do_tach_tung_nguyen_nhan() -> None:
    assert ma_ly_do("NO_FACE", "Không tìm thấy khuôn mặt trong khung hình.") == "KHONG_THAY_MAT"
    assert ma_ly_do("NO_FACE", UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_TOO_SMALL]) == "MAT_NHO"
    assert ma_ly_do("NO_FACE", UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_BLURRY]) == "MO"
    assert ma_ly_do("NO_FACE", MSG_GIU_YEN) == "CHO_DU_KHUNG_THAT"
    assert ma_ly_do("NO_FACE", "câu lạ") == "KHAC"
    assert ma_ly_do("LIVENESS_FAILED", MSG_KHONG_PHAI_NGUOI_THAT) == "GIA_MAO_THU_DONG"
    assert ma_ly_do("LIVENESS_FAILED", "Hết thời gian thử thách.") == "THU_THACH_TRUOT"
    assert ma_ly_do("LOW_CONFIDENCE", MSG_DO_TUONG_DONG_THAP) == ""
    assert ma_ly_do("ACCEPTED", "Đã check-in") == ""


def test_ghi_luot_co_cot_ly_do(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    ghi_luot(loai="RECOGNIZE", outcome="NO_FACE", latency_ms=40, server_ms=41, now=T0, nguon="LAPTOP", huong="IN",
             ly_do="MAT_NHO")
    with open(tmp_path / "do_2026-12-04.csv", encoding="utf-8", newline="") as f:
        dong = list(csv.reader(f))
    assert dong[0] == CSV_HEADER and dong[0][-1] == "ly_do"
    assert dong[1][-3:] == ["LAPTOP", "IN", "MAT_NHO"]


def test_ghi_moc_tao_tep_theo_ngay_vn(tmp_path: Path) -> None:
    tep = ghi_moc("TN-05", "ảnh in A4", thu_muc=str(tmp_path), now=T0)
    ghi_moc("NGHI", thu_muc=str(tmp_path), now=T0 + timedelta(minutes=1))
    assert Path(tep).name == "moc_2026-12-04.csv"
    moc = doc_moc(tep)
    assert [m[1] for m in moc] == ["TN-05", "NGHI"] and moc[0][2] == "ảnh in A4"
    with pytest.raises(ValueError):
        ghi_moc("TN-01", thu_muc="")
    with pytest.raises(ValueError):
        ghi_moc("  ", thu_muc=str(tmp_path))


def _tep_do(tmp_path: Path, dong: list[tuple[int, str, str, str, str]]) -> str:
    """(giây sau T0, outcome, điểm, nguồn, lý do)"""
    tep = tmp_path / "do.csv"
    with open(tep, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEADER)
        for giay, oc, diem, nguon, ly_do in dong:
            t = (T0 + timedelta(seconds=giay)).isoformat().replace("+00:00", "Z")
            w.writerow([t, "RECOGNIZE", "s1", oc, "", "50", "60", "", diem, nguon, "IN", ly_do])
        w.writerow([T0.isoformat(), "LIVENESS", "", "ACCEPTED", "", "1", "1", "", "", "", "", ""])  # không tính
    return str(tep)


def test_chia_theo_moc_va_tom_tat(tmp_path: Path) -> None:
    tep_do = _tep_do(tmp_path, [
        (-5, "NO_FACE", "", "LAPTOP", "KHONG_THAY_MAT"),        # trước mốc đầu -> bỏ
        (1, "NO_FACE", "", "LAPTOP", "MAT_NHO"),
        (2, "ACCEPTED", "0.62", "LAPTOP", ""),
        (3, "ALREADY_RECORDED", "0.58", "TRAM:Cua (abc123)", ""),
        (12, "LIVENESS_FAILED", "", "LAPTOP", "GIA_MAO_THU_DONG"),
        (13, "LOW_CONFIDENCE", "0.21", "LAPTOP", ""),
        (25, "ACCEPTED", "0.70", "LAPTOP", ""),                  # sau NGHI -> bỏ
    ])
    for giay, ten in ((0, "TN-01"), (10, "TN-05"), (20, "NGHI")):
        ghi_moc(ten, thu_muc=str(tmp_path), now=T0 + timedelta(seconds=giay))
    khoi = chia_theo_moc(doc_khung(tep_do), doc_moc(str(tmp_path / "moc_2026-12-04.csv")))
    assert [k.moc for k in khoi] == ["TN-01", "TN-05"]
    a, b = (tom_tat_khoi(k) for k in khoi)
    assert a["so_khung"] == 3 and a["ghi_nhan"] == 1 and a["ly_do"] == {"MAT_NHO": 1}
    assert a["diem"] == {"so": 2, "min": 0.58, "p50": 0.58, "max": 0.62}
    assert set(a["nguon"]) == {"LAPTOP IN", "TRAM:Cua (abc123) IN"}  # type: ignore[arg-type]
    assert b["ket_qua"] == {"LIVENESS_FAILED": 1, "LOW_CONFIDENCE": 1} and b["ghi_nhan"] == 0


def test_tep_do_kieu_n7_van_doc_duoc(tmp_path: Path) -> None:
    tep = tmp_path / "cu.csv"
    with open(tep, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEADER[:11])
        w.writerow([T0.isoformat(), "RECOGNIZE", "s1", "ACCEPTED", "", "5", "6", "", "0.5", "LAPTOP", "IN"])
    k = doc_khung(str(tep))
    assert len(k) == 1 and k[0].ly_do == "" and k[0].diem == 0.5
    with open(tmp_path / "sai.csv", "w", encoding="utf-8") as f:
        f.write(",".join(COT_MOC) + "\n")
    with pytest.raises(ValueError):
        doc_khung(str(tmp_path / "sai.csv"))


def test_bang_nguong() -> None:
    hang = {r["nguong"]: r for r in bang_nguong([0.30, 0.40, 0.60, 0.70], [0.10, 0.35], nguong=(0.30, 0.363, 0.50))}
    assert hang[0.30] == {"nguong": 0.30, "that_dat": 100.0, "la_lot": 50.0}
    assert hang[0.363] == {"nguong": 0.363, "that_dat": 75.0, "la_lot": 0.0}
    assert hang[0.50]["that_dat"] == 50.0
    assert bang_nguong([], [0.2], nguong=(0.3,))[0]["that_dat"] is None
