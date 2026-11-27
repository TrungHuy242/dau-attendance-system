"""Lệnh kiểm tra trước buổi tập dượt N7 — các phép kiểm thuần (không mạng, không CSDL)."""

from pathlib import Path

from app.commands.kiem_tra_tap_duot import (
    CHUA,
    DAT,
    LUU_Y,
    doc_bien_env,
    kiem_dia_chi_qr,
    kiem_ten_csdl,
    kiem_thu_muc_do,
)

URL = "postgresql+psycopg://chu:mat-khau-gia@localhost:5432/{}"


def test_ten_csdl_dung_sai_va_khong_lo_mat_khau() -> None:
    dung = kiem_ten_csdl(URL.format("dau_tapduot"), "dau_tapduot")
    assert dung.ket_qua == DAT
    sai = kiem_ten_csdl(URL.format("dau_attendance"), "dau_tapduot")
    assert sai.ket_qua == CHUA and "dau_attendance" in sai.chi_tiet
    for m in (dung, sai):
        assert "mat-khau-gia" not in m.chi_tiet and "chu:" not in m.chi_tiet


def test_thu_muc_do(tmp_path: Path) -> None:
    assert kiem_thu_muc_do("").ket_qua == CHUA
    m = kiem_thu_muc_do(str(tmp_path / "do_lieu" / "n7"))
    assert m.ket_qua == DAT and (tmp_path / "do_lieu" / "n7").is_dir()


def test_dia_chi_qr() -> None:
    ip = ["192.168.1.23"]
    assert kiem_dia_chi_qr(None, ip).ket_qua == CHUA
    assert kiem_dia_chi_qr("http://192.168.1.23:5173", ip).ket_qua == CHUA  # không HTTPS
    assert kiem_dia_chi_qr("https://localhost:5173", ip).ket_qua == CHUA
    assert kiem_dia_chi_qr("https://192.168.1.99:5173", ip).ket_qua == CHUA  # IP cũ sau khi đổi mạng
    assert kiem_dia_chi_qr("https://192.168.1.23:4000", ip).ket_qua == LUU_Y
    assert kiem_dia_chi_qr("https://192.168.1.23:5173", ip).ket_qua == DAT
    # Không dò được IP (máy không mạng) thì không chặn oan
    assert kiem_dia_chi_qr("https://192.168.1.23:5173", []).ket_qua == DAT


def test_doc_mot_bien_env(tmp_path: Path) -> None:
    f = tmp_path / ".env"
    f.write_text('VITE_KHAC=bi-mat\nVITE_PUBLIC_BASE_URL="https://10.0.0.5:5173"\n', encoding="utf-8")
    assert doc_bien_env(f, "VITE_PUBLIC_BASE_URL") == "https://10.0.0.5:5173"
    assert doc_bien_env(tmp_path / "khong-co", "VITE_PUBLIC_BASE_URL") is None
