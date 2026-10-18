"""Module xử lý và chuẩn hóa ảnh khuôn mặt tải lên (Chức năng 10)."""

import base64
import re
from typing import Tuple

import cv2
import numpy as np

from app.core.config import settings
from app.core.errors import ValidationException

# Tiền tố MIME cho phép
_PATTERN_DATA_URL = re.compile(r"^data:image/(jpeg|png);base64,(.+)$", re.IGNORECASE | re.DOTALL)

# Magic bytes đầu file thật
_JPEG_MAGIC = b"\xff\xd8\xff"
_PNG_MAGIC = b"\x89PNG"  # 89 50 4E 47


def doc_anh_base64(image_base64: str) -> np.ndarray:
    """Giải mã và kiểm tra ảnh base64 gửi lên từ frontend.
    
    Quy tắc (Chức năng 10 - Mục 2):
    - Chuỗi phải có dạng data:image/(jpeg|png);base64,...; sai -> 400 details.imageBase64: "Chỉ nhận ảnh JPG hoặc PNG."
    - Giải mã base64. Quá UPLOAD_MAX_MB (5 MB) -> 400 details.imageBase64: "Tối đa 5 MB".
    - Kiểm byte đầu file thật sự là JPEG (FF D8 FF) hoặc PNG (89 50 4E 47) -> 400 details.imageBase64: "Chỉ nhận ảnh JPG hoặc PNG."
    - Đọc bằng cv2.imdecode; đọc không được -> 400 details.imageBase64.
    - Cạnh dài lớn hơn IMAGE_MAX_EDGE_PX (640) -> thu nhỏ lại giữ nguyên tỷ lệ.
    - Trả về mảng numpy dạng BGR.
    """
    if not isinstance(image_base64, str):
        raise ValidationException(details={"imageBase64": "Chỉ nhận ảnh JPG hoặc PNG."})

    image_str = image_base64.strip()
    match = _PATTERN_DATA_URL.match(image_str)
    if not match:
        raise ValidationException(details={"imageBase64": "Chỉ nhận ảnh JPG hoặc PNG."})

    base64_data = match.group(2)
    try:
        raw_bytes = base64.b64decode(base64_data, validate=True)
    except Exception:
        raise ValidationException(details={"imageBase64": "Chỉ nhận ảnh JPG hoặc PNG."})

    # Kiểm tra kích thước tối đa (5 MB)
    max_bytes = settings.UPLOAD_MAX_MB * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise ValidationException(details={"imageBase64": f"Tối đa {settings.UPLOAD_MAX_MB} MB"})

    # Kiểm tra magic bytes đầu file
    if not (raw_bytes.startswith(_JPEG_MAGIC) or raw_bytes.startswith(_PNG_MAGIC)):
        raise ValidationException(details={"imageBase64": "Chỉ nhận ảnh JPG hoặc PNG."})

    # Đọc ảnh sang numpy array BGR bằng cv2
    nparr = np.frombuffer(raw_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise ValidationException(details={"imageBase64": "Không thể giải mã hình ảnh."})

    # Thu nhỏ nếu cạnh dài lớn hơn IMAGE_MAX_EDGE_PX (640)
    h, w = img.shape[:2]
    max_edge = max(h, w)
    if max_edge > settings.IMAGE_MAX_EDGE_PX:
        scale = settings.IMAGE_MAX_EDGE_PX / max_edge
        new_w = int(round(w * scale))
        new_h = int(round(h * scale))
        img = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)

    return img
