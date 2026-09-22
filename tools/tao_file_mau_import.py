# -*- coding: utf-8 -*-
"""Sinh file mau import danh sach sinh vien cho man hinh S-13.

Chay MOT LAN roi commit file .xlsx ket qua. Frontend KHONG doc va KHONG ghi
file Excel — doc file Excel la viec cua backend (STEP6 muc 2, CLAUDE.md muc 2:
khong them thu vien ngoai danh sach da chot).

    python tools/tao_file_mau_import.py

Ket qua: frontend/public/templates/mau-import-sinh-vien.xlsx
"""

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

# Phai trung IMPORT_COLUMNS trong src/shared/constants/imports.ts
COT = ["STT", "MSSV", "Họ và tên", "Email"]
DO_RONG = [6, 16, 32, 34]

# Vai dong vi du de nguoi dung thay dinh dang mong doi, khong phai du lieu that.
VI_DU = [
    (1, "2100000901", "Nguyễn Thị Hạ Vy", "sv.2100000901@dau.edu.vn"),
    (2, "2100000902", "Trương Đắc Lộc", "sv.2100000902@dau.edu.vn"),
    (3, "2100000903", "Đỗ Minh Khuê", "sv.2100000903@dau.edu.vn"),
]

MAU_TIEU_DE = "FFE3F0FF"   # PALETTE.accentBg
MAU_VIEN = "FFDADEE3"      # PALETTE.border
MAU_CHU_TIEU_DE = "FF192029"  # PALETTE.textPrimary


def main() -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "Danh sách sinh viên"

    vien = Side(style="thin", color=MAU_VIEN)
    khung = Border(left=vien, right=vien, top=vien, bottom=vien)

    for i, ten in enumerate(COT, start=1):
        o = ws.cell(row=1, column=i, value=ten)
        o.font = Font(bold=True, color=MAU_CHU_TIEU_DE)
        o.fill = PatternFill("solid", fgColor=MAU_TIEU_DE)
        o.alignment = Alignment(horizontal="center", vertical="center")
        o.border = khung
        ws.column_dimensions[get_column_letter(i)].width = DO_RONG[i - 1]

    for r, dong in enumerate(VI_DU, start=2):
        for c, gia_tri in enumerate(dong, start=1):
            o = ws.cell(row=r, column=c, value=gia_tri)
            o.border = khung
            if c == 1:
                o.alignment = Alignment(horizontal="center")

    # MSSV la chuoi so: de dinh dang So thi Excel cat mat so 0 dau va doi sang
    # ky hieu khoa hoc khi du dai. Ep dinh dang Text cho ca cot.
    for r in range(2, 502):
        ws.cell(row=r, column=2).number_format = "@"

    ws.freeze_panes = "A2"

    # Nhac ngay trong file, phong khi nguoi dung khong doc man hinh.
    nhac = DataValidation(type="textLength", operator="lessThanOrEqual", formula1="255")
    nhac.prompt = (
        "Giữ nguyên 4 cột và dòng tiêu đề. Tối đa 500 dòng.\n"
        "Import chỉ THÊM sinh viên vào lớp, không xóa sinh viên đang có."
    )
    nhac.promptTitle = "Cách điền"
    nhac.showInputMessage = True
    ws.add_data_validation(nhac)
    nhac.add(f"A2:D501")

    ra = Path(__file__).resolve().parents[1] / "frontend" / "public" / "templates"
    ra.mkdir(parents=True, exist_ok=True)
    duong_dan = ra / "mau-import-sinh-vien.xlsx"
    wb.save(duong_dan)
    print(f"Da tao: {duong_dan}")


if __name__ == "__main__":
    main()
