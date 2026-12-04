"""Lệnh đo phân bố độ giống giữa mọi cặp hồ sơ khuôn mặt để chốt FACE_DUPLICATE_THRESHOLD.

Chạy bằng:
    python -m app.commands.do_nguong_trung
"""

import sys

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.do_so_lieu import phan_vi
from app.db.session import SessionLocal
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceProfile,
)

NGUONG_THU = (0.363, 0.40, 0.45, 0.50, 0.55, 0.60)
CAU_LUU_Y = "Lưu ý: số này chỉ có nghĩa khi mỗi người chỉ có một hồ sơ. Một người có hai tài khoản sẽ làm lệch kết quả."


def lay_embeddings(db: Session) -> list[bytes]:
    """Lấy danh sách embedding của các hồ sơ ACTIVE và PENDING_VERIFICATION có embedding khác rỗng.

    Chỉ query cột FaceProfile.embedding, không lấy user_id. Chỉ lấy hồ sơ của mô hình đang chạy (FACE_RECOGNIZER, M7):
    trộn vector hai mô hình thì phân bố vô nghĩa.
    """
    rows = (
        db.query(FaceProfile.embedding)
        .filter(
            FaceProfile.status.in_([FACE_PROFILE_ACTIVE, FACE_PROFILE_PENDING_VERIFICATION]),
            FaceProfile.embedding.isnot(None),
            FaceProfile.embedding != b"",
            FaceProfile.embedding_model == settings.FACE_RECOGNIZER,
        )
        .all()
    )
    return [r[0] for r in rows]


def tinh_phan_bo(embeddings: list[bytes]) -> dict:
    """Hàm thuần tính phân bố độ tương đồng cosine giữa mọi cặp hồ sơ khác nhau.

    Không đụng CSDL, không nạp mô hình AI.
    """
    so_bo_qua = 0
    vectors: list[np.ndarray] = []

    for emb in embeddings:
        if len(emb) != 512:
            so_bo_qua += 1
            continue
        vec = np.frombuffer(emb, dtype=np.float32).astype(np.float64)
        norm = np.linalg.norm(vec)
        # isfinite chứ không chỉ isnan: một vector chứa inf sẽ biến mọi chỉ số thành nan, và dat_nguong toàn 0 trông như
        # không có cặp nào trùng.
        if norm == 0 or not np.isfinite(norm):
            so_bo_qua += 1
            continue
        vec = vec / norm
        vectors.append(vec)

    so_ho_so = len(vectors)
    dat_nguong: dict[float, int] = {ng: 0 for ng in NGUONG_THU}

    if so_ho_so < 2:
        return {
            "so_ho_so": so_ho_so,
            "so_bo_qua": so_bo_qua,
            "so_cap": 0,
            "min": None,
            "p50": None,
            "p95": None,
            "p99": None,
            "max": None,
            "dat_nguong": dat_nguong,
        }

    mat = np.array(vectors, dtype=np.float64)  # shape (n, 128)
    sim_matrix = mat @ mat.T
    r_idx, c_idx = np.triu_indices(so_ho_so, k=1)
    cos_scores = sim_matrix[r_idx, c_idx]
    so_cap = len(cos_scores)

    scores_list = [float(x) for x in cos_scores]
    min_val = float(np.min(cos_scores))
    max_val = float(np.max(cos_scores))
    p50_val = phan_vi(scores_list, 50.0)
    p95_val = phan_vi(scores_list, 95.0)
    p99_val = phan_vi(scores_list, 99.0)

    for ng in NGUONG_THU:
        dat_nguong[ng] = int(np.sum(cos_scores >= ng))

    return {
        "so_ho_so": so_ho_so,
        "so_bo_qua": so_bo_qua,
        "so_cap": so_cap,
        "min": min_val,
        "p50": p50_val,
        "p95": p95_val,
        "p99": p99_val,
        "max": max_val,
        "dat_nguong": dat_nguong,
    }


def in_ket_qua(kq: dict) -> None:
    """In kết quả phân bố theo định dạng chuẩn."""
    print("Phân bố độ giống giữa các hồ sơ khuôn mặt")
    print(f"- Số hồ sơ: {kq['so_ho_so']} (bỏ qua {kq['so_bo_qua']})")
    if kq["so_ho_so"] < 2:
        print("Chưa đủ dữ liệu: cần ít nhất 2 hồ sơ.")
        return

    print(f"- Số cặp: {kq['so_cap']}")
    print(
        f"- Thấp nhất {kq['min']:.4f} | p50 {kq['p50']:.4f} | p95 {kq['p95']:.4f} "
        f"| p99 {kq['p99']:.4f} | cao nhất {kq['max']:.4f}"
    )
    print("- Số cặp đạt ngưỡng:")
    for ng, so_luong in kq["dat_nguong"].items():
        pct = so_luong / kq["so_cap"] * 100.0
        nhan = f"{ng:.3f}".removesuffix("0")  # 0.363, 0.40, 0.45...
        print(f"  {nhan}: {so_luong} ({pct:.2f}%)")
    print(CAU_LUU_Y)


def main() -> None:
    session = SessionLocal()
    try:
        embeddings = lay_embeddings(session)
        kq = tinh_phan_bo(embeddings)
        in_ket_qua(kq)
    except Exception as exc:
        print(f"LỖI: {type(exc).__name__}", file=sys.stderr)
        sys.exit(1)
    finally:
        session.close()


if __name__ == "__main__":
    main()
