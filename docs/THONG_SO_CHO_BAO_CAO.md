# Thông số đúng để đưa vào báo cáo

> Đối chiếu với code ngày 04/11/2026. Bản báo cáo Word không nằm trong repo, nên chỗ nào trong báo cáo ghi khác
> tài liệu này thì sửa theo tài liệu này. Đổi giá trị trong `backend/app/core/config.py` thì sửa lại đây.

## 1. Các chỗ dễ viết sai

| Không viết | Viết | Căn cứ trong code |
|---|---|---|
| InsightFace / ArcFace, vector 512 chiều | YuNet phát hiện khuôn mặt, SFace trích đặc trưng (đều qua OpenCV). Vector **128 chiều** float32. "512" trong code là 512 **byte** | `app/ai/face_engine.py`: `FaceDetectorYN`, `FaceRecognizerSF` |
| Ngưỡng 0.45 | Ngưỡng độ tương đồng cosine **0.363**, từ ngưỡng trở lên là cùng người | `FACE_MATCH_THRESHOLD` |
| Liveness token hạn 5 phút | Vé `livenessToken` hạn **180 giây**, dùng một lần. Mỗi thử thách hạn 5 giây | `LIVENESS_TOKEN_TTL_SECONDS`, `CHALLENGE_TTL_SECONDS` |
| Khách được cấp "token ngắn hạn" | Khách mới được cấp một **phiên đăng nhập đầy đủ**: access token 15 phút, refresh cookie **7 ngày** | `app/api/v1/guest_registrations.py`, `REFRESH_TOKEN_EXPIRE_DAYS` |
| Audit log append-only (không nói rõ cơ chế) | Hai lớp: trigger chặn sửa, xóa; tài khoản ứng dụng chỉ có `SELECT`, `INSERT`. Lớp thứ hai chỉ có tác dụng khi máy đã chuyển sang tài khoản `dau_app` (R-04). `attendance_changes` có giới hạn riêng (GH-02) | Migration `e5b9c3d7a128`, `tests/test_quyen_csdl.py` |
| Check-in so với toàn bộ CSDL, kết quả `NOT_REGISTERED` | Check-in chỉ so trong danh sách đã đăng ký. Không khớp ai thì trả `LOW_CONFIDENCE`. Riêng lúc **gửi khuôn mặt** mới so toàn trường để kiểm trùng (ADR-04) | `recognition_service.py`: `_pha_1_tim_nguoi`; `face_profile_service.py`: `_luu_ho_so` |
| Người dùng tự đăng ký tài khoản, xác nhận email bằng mã | Tài khoản do nhà trường cấp, sinh viên đăng nhập bằng MSSV. Khách đăng ký qua link, không có mã email | `auth_service.py`, docs/06, docs/05 v0.3 |
| (không nhắc tới) | Có module ghi số liệu thực địa ra CSV (mục 4) | `app/core/do_so_lieu.py` |

## 2. Tham số

Tất cả nằm trong `backend/app/core/config.py`, đổi được qua `.env`.

| Nhóm | Tham số | Giá trị | Ý nghĩa |
|---|---|---|---|
| Phát hiện | `FACE_DETECT_SCORE` | 0.9 | Độ tin cậy tối thiểu của YuNet |
| | `FACE_MIN_SIZE_PX` | 80 | Cạnh ngắn tối thiểu của khung mặt |
| | `FACE_BLUR_MIN_VARIANCE` | 60.0 | Độ nét tối thiểu (phương sai Laplacian) |
| Nhận diện | `FACE_MATCH_THRESHOLD` | 0.363 | Ngưỡng cosine, dùng cho check-in, xác thực vé thử thách và khóa đổi mặt |
| | `FACE_DUPLICATE_THRESHOLD` | 0.363 | Ngưỡng kiểm trùng hồ sơ khi gửi khuôn mặt (B8), so 1:N với toàn bộ hồ sơ; không được nhỏ hơn `FACE_MATCH_THRESHOLD` |
| | `FACE_MATCH_MARGIN` | 0.05 | Người giống nhất và giống nhì đều đạt ngưỡng mà cách nhau dưới mức này thì không đoán, trả `LOW_CONFIDENCE` |
| | `CENTER_ZONE_WIDTH_RATIO`, `CENTER_ZONE_HEIGHT_RATIO` | 0.5, 0.7 | Vùng giữa khung hình khi check-in |
| Chống giả mạo | `LIVENESS_BLINK_SCORE` | 0.5 | Ngưỡng tính là chớp mắt |
| | `LIVENESS_OPEN_EYE_MAX` | 0.3 | Tư thế ban đầu phải mở mắt |
| | `LIVENESS_FRONTAL_MAX_DEG` | 10° | Tư thế ban đầu phải nhìn thẳng |
| | `LIVENESS_YAW_DEG` | 20° | Góc quay đầu tối thiểu |
| | `CHALLENGE_TTL_SECONDS` | 5 | Hạn một thử thách |
| | `LIVENESS_TOKEN_TTL_SECONDS` | 180 | Hạn vé dùng một lần để gửi ảnh sau thử thách |
| Ảnh | `UPLOAD_MAX_MB`, `IMAGE_MAX_EDGE_PX` | 5, 640 | Dung lượng và cạnh dài tối đa |
| Dữ liệu | `FACE_RETENTION_MONTHS` | 12 | Tự xóa đặc trưng sau chừng ấy tháng không tham gia (BR-29) |
| Phiên đăng nhập | `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS` | 15, 7 | |
| | `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES` | 5, 15 | Sai liên tiếp 5 lần thì khóa đăng nhập 15 phút (BR-49) |
| Sự kiện | `CHECKIN_OPEN_BEFORE_MINUTES` | 30 | Mở phiên sớm nhất trước giờ bắt đầu |
| Biểu mẫu công khai | `GUEST_REGISTRATION_IP_LIMIT`, `GUEST_REGISTRATION_IP_WINDOW_MINUTES` | 30, 10 | Tối đa 30 lượt mỗi IP trong 10 phút |

Vòng nhận diện ở frontend: tối đa 3 khung hình mỗi giây, một request một lúc, frame đến khi đang bận thì bỏ
(`frontend/src/shared/api/recognitionClient.ts`).

## 3. Cách viết về độ chính xác của mô hình

Hai nguồn của OpenCV cho hai con số khác nhau, nên ghi cả hai:

- Tutorial OpenCV: **99,60%** trên LFW, ngưỡng cosine 0.363.
- OpenCV Zoo đo lại bằng `tools/eval` trên LFW: **99,40%**.

Ba điều cần viết rõ:

1. Đây là số của **mô hình trên tập công khai**, không phải độ chính xác của hệ thống này. Số của hệ thống chỉ lấy từ
   buổi đo thực tế.
2. Ngưỡng phụ thuộc tập dữ liệu: cùng bảng đó, OpenCV ghi 0.363 cho LFW nhưng 0.212 cho CFP-FP. Hệ thống đang dùng
   ngưỡng của LFW, chưa hiệu chỉnh theo camera và ánh sáng thực tế.
3. Khi báo tỷ lệ nhận nhầm, ghi kèm **số người trong danh sách đăng ký (N)**, vì so 1:N thì tỷ lệ này tăng theo N.

Nguồn:
[tutorial OpenCV](https://github.com/opencv/opencv/blob/4.x/doc/tutorials/dnn/dnn_face/dnn_face.markdown) ·
[OpenCV Zoo, SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) ·
[OpenCV Zoo, tools/eval](https://github.com/opencv/opencv_zoo/tree/main/tools/eval)

## 4. Module đo số liệu

Bật bằng `MEASURE_LOG_DIR=../do_lieu` trong `.env` rồi khởi động lại backend; mặc định để trống là tắt. Chi tiết ở
`backend/README.md` mục 24.

- Mỗi ngày một file `do_<YYYY-MM-DD>.csv`, 9 cột: `thoi_diem`, `loai`, `session_id`, `outcome`, `challenge_type`,
  `latency_ms`, `server_ms`, `client_rtt_prev_ms`, `similarity_score`.
- Không ghi ảnh, đặc trưng, họ tên, email hay id người tham gia. Lỗi ghi file không làm hỏng request.
- Tổng hợp độ trễ: `python -m app.commands.tong_hop_do_tre <file.csv> [--loai RECOGNIZE|LIVENESS]`.
- Tổng hợp bảng ghi tay: `python -m app.commands.tong_hop_bang_tay chinh-xac|gia-mao <file.csv>`, mẫu ở `docs/do-so-lieu/`.
- Đo độ giống giữa các hồ sơ: `python -m app.commands.do_nguong_trung` (đo phân bố cosine giữa mọi cặp hồ sơ khác nhau để chốt `FACE_DUPLICATE_THRESHOLD`).

**File CSV tự động không có nhãn đúng / sai.** Nó chỉ cho độ trễ, thông lượng và tỷ lệ từng kết quả. Độ chính xác, tỷ lệ
nhận nhầm và tỷ lệ chặn giả mạo phải lấy từ bảng ghi tay có nhãn.

## 5. Căn cứ pháp lý

Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, thông qua 26/6/2025, hiệu lực từ 01/01/2026. Nghị định 356/2025/NĐ-CP
hướng dẫn thi hành, hiệu lực cùng ngày. Hai thông tin này mới đối chiếu qua nguồn thứ cấp: trước khi trích số điều
khoản vào báo cáo, cần xem văn bản gốc.
