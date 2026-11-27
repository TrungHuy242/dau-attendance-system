"""Lệnh định kỳ tự động dọn dẹp dữ liệu khuôn mặt hết hạn lưu trữ (BR-29, UC-24).

Chạy bằng:
    python -m app.commands.don_du_lieu_khuon_mat
    python -m app.commands.don_du_lieu_khuon_mat --dry-run
"""

import argparse
import sys

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.core.time import iso_utc, utcnow
from app.db.session import SessionLocal
from app.services.face_retention_service import don_ho_so_het_han
from app.services.invitation_retention_service import don_cau_tra_loi_het_han, don_khach_moi_het_han


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Dọn dẹp dữ liệu khuôn mặt sau 12 tháng không tham gia (BR-29)."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Chạy thử nghiệm kiểm tra số lượng dữ liệu sẽ bị xóa mà không thay đổi CSDL.",
    )
    args = parser.parse_args()

    now = utcnow()
    session = SessionLocal()
    try:
        ket_qua = don_ho_so_het_han(db=session, now=now, dry_run=args.dry_run)
        kq_km = don_khach_moi_het_han(db=session, now=now, dry_run=args.dry_run)
        kq_tl = don_cau_tra_loi_het_han(db=session, now=now, dry_run=args.dry_run)

        che_do = "[DRY-RUN] " if ket_qua.dry_run else ""
        hanh_dong = "sẽ xóa" if ket_qua.dry_run else "đã xóa"

        print(f"{che_do}Dọn dẹp dữ liệu khuôn mặt hết hạn lưu trữ (BR-29):")
        print(f"- Mốc cắt thời gian: {iso_utc(ket_qua.moc_cat)}")
        print(f"- Số hồ sơ khuôn mặt {hanh_dong}: {ket_qua.so_ho_so}")
        if ket_qua.user_ids:
            print(f"  Danh sách User ID: {', '.join(ket_qua.user_ids)}")
        print(f"- Số thử thách (face_challenges) {hanh_dong}: {ket_qua.so_thu_thach}")
        print(f"- Số vé thử thách (liveness_tokens) {hanh_dong}: {ket_qua.so_ve}")
        print(f"- Số khách mời hết hạn (event_invitations) {hanh_dong}: {kq_km.so_dong}")
        print(f"- Số câu trả lời biểu mẫu đăng ký hết hạn (BR-86) {hanh_dong}: {kq_tl.so_luot}")
    except Exception as exc:
        print(f"LỖI dọn dẹp dữ liệu khuôn mặt: {exc}", file=sys.stderr)
        sys.exit(1)
    finally:
        session.close()


if __name__ == "__main__":
    main()
