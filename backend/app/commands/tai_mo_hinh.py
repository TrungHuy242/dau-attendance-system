"""Lệnh tải các mô hình AI nhận diện khuôn mặt OpenCV (YuNet + SFace) vào thư mục ai_models/."""

import hashlib
import os
import sys
from pathlib import Path
import urllib.request

# Đảm bảo in tiếng Việt trên console Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

# Đường dẫn thư mục lưu mô hình
DIR_GOC = Path(__file__).resolve().parents[2]
DIR_MODELS = DIR_GOC / "ai_models"

# Danh sách mô hình cần tải và mã SHA-256 chuẩn
MODELS = {
    "face_detection_yunet_2023mar.onnx": {
        "url": "https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx",
        "sha256": "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    },
    "face_recognition_sface_2021dec.onnx": {
        "url": "https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx",
        "sha256": "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
    },
    "face_landmarker.task": {
        "url": "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        "sha256": "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    },
    # Chống giả mạo THỤ ĐỘNG (docs/09 mục 3.5, N11): MiniFASNetV2 của minivision-ai/Silent-Face-Anti-Spoofing
    # (Apache-2.0), bản ONNX từ kho mirror yakhyo/uniface-weights. Dùng tạm — chừa chỗ thay mô hình tự train.
    "minifasnet_v2.onnx": {
        "url": "https://huggingface.co/yakhyo/uniface-weights/resolve/main/minifasnet_v2.onnx",
        "sha256": "b32929adc2d9c34b9486f8c4c7bc97c1b69bc0ea9befefc380e4faae4e463907",
    },
}


def tinh_sha256(file_path: Path) -> str:
    """Tính mã băm SHA-256 của một file."""
    sha = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(8192):
            sha.update(chunk)
    return sha.hexdigest().lower()


def tai_file(url: str, dest_path: Path) -> None:
    """Tải một file với thanh tiến trình đơn giản."""
    print(f"Đang tải: {url} -> {dest_path.name}...")
    headers = {"User-Agent": "Mozilla/5.0"}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req) as resp, open(dest_path, "wb") as out:
        total = int(resp.headers.get("Content-Length", 0))
        downloaded = 0
        while chunk := resp.read(65536):
            out.write(chunk)
            downloaded += len(chunk)
            if total > 0:
                percent = (downloaded / total) * 100
                print(f"\r  Tiến độ: {downloaded / 1024 / 1024:.2f}/{total / 1024 / 1024:.2f} MB ({percent:.1f}%)", end="")
    print("\n  Tải hoàn tất.")


def main() -> None:
    """Hàm chạy chính."""
    DIR_MODELS.mkdir(parents=True, exist_ok=True)
    print(f"Thư mục lưu mô hình: {DIR_MODELS}")

    tat_ca_hop_le = True
    for filename, info in MODELS.items():
        file_path = DIR_MODELS / filename
        url = info["url"]
        expected_sha = info.get("sha256")

        can_tai = False
        if not file_path.exists():
            can_tai = True
        else:
            current_sha = tinh_sha256(file_path)
            print(f"File {filename} đã tồn tại: SHA-256 = {current_sha}")
            if expected_sha and current_sha != expected_sha:
                print(f"CẢNH BÁO: SHA-256 không khớp! Cần: {expected_sha}, Hiện tại: {current_sha}. Tải lại...")
                can_tai = True

        if can_tai:
            tai_file(url, file_path)
            sha = tinh_sha256(file_path)
            print(f"SHA-256 của {filename}: {sha}")
            if expected_sha and sha != expected_sha:
                print(f"LỖI: SHA-256 tải về không khớp! Dự kiến: {expected_sha}, Thực tế: {sha}")
                tat_ca_hop_le = False
            else:
                print(f"Xác nhận toàn vẹn SHA-256 thành công cho {filename}.")
        else:
            print(f"Xác nhận {filename} hợp lệ.")

    if not tat_ca_hop_le:
        sys.exit(1)
    print("Toàn bộ mô hình đã sẵn sàng.")


if __name__ == "__main__":
    main()
