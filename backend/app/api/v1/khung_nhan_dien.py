"""Đọc khung hình của vòng nhận diện (POST /sessions/{id}/recognize, POST /stations/recognize) — N13 (28/11/2026).

VÌ SAO NHẬN CẢ NHỊ PHÂN: đo 28/11 trên link công khai, mỗi khung ~100 KB (JPEG trong base64, trong JSON) mất 0,5–2,5 giây
chỉ để tải lên VPS (ping ~130 ms), điện thoại chỉ gửi được ~1,2 khung/giây. Gửi thẳng byte JPEG (`Content-Type:
image/jpeg`) nhỏ hơn ~25 % so với base64. Hướng và mã thử thách đi trên query (`?direction=OUT&challengeId=...`).

Body JSON {imageBase64, direction, challengeId} vẫn nhận như trước (test cũ, client cũ). Sau bước này mọi thứ đi chung
một đường: dựng `RecognizeRequest` với chuỗi data URL, `doc_anh_base64` vẫn là nơi DUY NHẤT kiểm ảnh (định dạng, 5 MB,
byte đầu tệp, thu về 640 px) — không viết bộ kiểm thứ hai.
"""

import base64
from typing import Any

from fastapi import Request
from pydantic import ValidationError

from app.core.config import settings
from app.core.errors import ValidationException
from app.schemas.recognition import RecognizeRequest

LOAI_ANH = {"image/jpeg", "image/png"}


def _loi_tu_pydantic(loi: ValidationError) -> ValidationException:
    chi_tiet: dict[str, str] = {}
    for e in loi.errors():
        truong = str(e["loc"][0]) if e.get("loc") else "body"
        chi_tiet[{"image_base64": "imageBase64", "challenge_id": "challengeId"}.get(truong, truong)] = "Giá trị không hợp lệ"
    return ValidationException(details=chi_tiet or {"body": "Dữ liệu không hợp lệ"})


async def doc_yeu_cau_nhan_dien(request: Request) -> RecognizeRequest:
    loai = request.headers.get("content-type", "").split(";")[0].strip().lower()
    toi_da = settings.UPLOAD_MAX_MB * 1024 * 1024

    if loai in LOAI_ANH:
        do_dai = request.headers.get("content-length")
        if do_dai and do_dai.isdigit() and int(do_dai) > toi_da:
            raise ValidationException(details={"imageBase64": f"Tối đa {settings.UPLOAD_MAX_MB} MB"})
        than = await request.body()
        if len(than) > toi_da:
            raise ValidationException(details={"imageBase64": f"Tối đa {settings.UPLOAD_MAX_MB} MB"})
        q = request.query_params
        du_lieu: dict[str, Any] = {
            # Loại thật của ảnh do byte đầu tệp quyết định (doc_anh_base64), tiền tố chỉ để khớp định dạng data URL.
            "imageBase64": f"data:{loai};base64,{base64.b64encode(than).decode('ascii')}" if than else "",
            "challengeId": q.get("challengeId") or None,
            "direction": q.get("direction") or "IN",
        }
    else:
        try:
            du_lieu = await request.json()
        except Exception:  # noqa: BLE001 — body rỗng / không phải JSON
            raise ValidationException(details={"body": "Gửi ảnh JPEG (image/jpeg) hoặc JSON có imageBase64"})
        if not isinstance(du_lieu, dict):
            raise ValidationException(details={"body": "Dữ liệu không hợp lệ"})

    try:
        return RecognizeRequest.model_validate(du_lieu)
    except ValidationError as loi:
        raise _loi_tu_pydantic(loi) from loi
