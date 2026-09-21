# Module theo dõi ra/vào & thời lượng có mặt — Draft v0.1
> Bổ sung cho hệ thống điểm danh khuôn mặt DAU · 18/09/2026
> Nhãn: `[HT]` hiện trạng · `[XM]` cần xác minh · `[ĐX]` đề xuất chờ duyệt · `[CHỐT]` đã quyết định
> Phạm vi đã chốt: **hướng (a)** — chỉ theo dõi SV **thuộc danh sách lớp** rời phòng và quay lại, để ước lượng thời lượng có mặt. Không phải bài toán an ninh.

---

## 1. Vì sao module này thuộc về đề tài, không phải tính năng gắn thêm

`[HT]` Điểm danh gọi tên (và cả điểm danh khuôn mặt đầu giờ) chỉ chứng minh SV **có mặt tại một thời điểm**. SV chấm xong rồi rời lớp thì hệ thống không biết.

`[ĐX]` Module này bổ sung dữ liệu **thời lượng có mặt ước tính** cho từng cặp (SV, buổi), để GV có căn cứ khi xác nhận số tiết vắng theo BR-08. Hệ thống **không** tự quy đổi thời lượng thành vắng.

Về mặt nghiên cứu, đây là bước chuyển từ **điều kiện hợp tác** (SV đứng yên, nhìn camera) sang **điều kiện không hợp tác** (người đi ngang, mặt nghiêng, xa, che khuất). Toàn bộ chương thực nghiệm có thêm một trục so sánh: cùng model, độ chính xác tụt bao nhiêu khi rời điều kiện lý tưởng.

---

## 2. Mục tiêu & phạm vi

### 2.1 Trong phạm vi (Must)
- Ghi nhận sự kiện `ENTER` / `EXIT` của SV **đã đăng ký khuôn mặt** và **thuộc danh sách lớp** của buổi đang mở.
- Tính thời lượng có mặt ước tính của từng SV trong buổi.
- GV xem timeline ra/vào của lớp; hiệu chỉnh sự kiện sai (có lý do + Audit Log).
- SV xem thời lượng có mặt của chính mình.

### 2.2 Should
- Cảnh báo mềm cho GV: SV rời phòng quá N phút (N cấu hình được).

### 2.3 Ngoài phạm vi (Won't v1.0) — nêu rõ trong báo cáo
- Nhận diện / đếm / thống kê **người lạ** không thuộc lớp. Track không định danh được chỉ ghi dạng số đếm ẩn danh, phục vụ đo chất lượng model.
- Giám sát an ninh, cảnh báo xâm nhập.
- Phân tích hành vi (đi lại, hướng nhìn, dùng điện thoại).
- Nhận diện qua nhiều camera, bám người xuyên phòng.
- **Module giám sát phòng thi:** đưa sang Phase 3, chỉ làm nếu Phase 2 xong trước 25/10. Cần thống nhất lại với GVHD.

---

## 3. Kiến trúc & thuật toán

### 3.1 Pipeline
```
Luồng camera hướng cửa
  → Lấy mẫu 3–5 fps (không xử lý mọi frame)
  → Detect mặt (SCRFD / YOLO-face)
  → Tracking đa đối tượng (ByteTrack hoặc IoU tracker) → track_id
  → Chọn frame chất lượng nhất trong track (kích thước, độ nét, góc mặt)
  → Embedding (dùng lại model đã chọn ở ADR điểm danh)
  → So khớp trong DS lớp → bỏ phiếu đa số qua nhiều frame → gán track_id ↔ student_id
  → Vạch ảo + chiều di chuyển centroid → ENTER / EXIT
  → Máy trạng thái theo SV → khoảng thời gian có mặt
```

### 3.2 Xác định chiều
`[ĐX]` Dùng **vạch ảo** (virtual line) vẽ ngang khung cửa, GV kéo thả khi cấu hình phòng. Track cắt vạch từ vùng ngoài vào vùng trong → `ENTER`, ngược lại → `EXIT`. Cách này đơn giản, dễ giải thích và dễ vẽ hình minh họa trong báo cáo hơn so với ước lượng quỹ đạo.

### 3.3 Máy trạng thái
- Sau khi SV được điểm danh đầu giờ: trạng thái `INSIDE`, mốc bắt đầu = thời điểm ghi nhận điểm danh.
- `EXIT` → đóng khoảng, trạng thái `OUTSIDE`. `ENTER` → mở khoảng mới.
- Đóng buổi: mọi khoảng còn mở kết thúc tại thời điểm GV đóng buổi.
- Thời lượng có mặt = tổng các khoảng `INSIDE`.

### 3.4 Chống nhiễu
| Cơ chế | Giá trị khởi điểm (cấu hình được) |
|---|---|
| Track phải tồn tại tối thiểu | 5 frame liên tiếp |
| Số phiếu tối thiểu để gán danh tính | 3 frame khớp cùng một SV |
| Cooldown giữa 2 sự kiện của cùng SV | 15 giây |
| Ngưỡng tương đồng cho luồng ra/vào | Cao hơn ngưỡng điểm danh `[ĐX]` — điểm danh có GV giám sát, luồng ra/vào thì không |

---

## 4. Use Case bổ sung
| Mã | Use Case | Actor | MoSCoW |
|---|---|---|---|
| UC-20 | Cấu hình camera & vạch ảo cho phòng học | GV | Must |
| UC-21 | Bật/tắt theo dõi ra/vào cho buổi đang mở | GV | Must |
| UC-22 | Xem timeline ra/vào & thời lượng có mặt của lớp | GV | Must |
| UC-23 | Hiệu chỉnh/xóa sự kiện ra/vào sai (bắt buộc lý do) | GV | Must |
| UC-24 | Xem thời lượng có mặt của bản thân | SV | Must |
| UC-25 | Cảnh báo SV rời phòng quá N phút | GV | Should |

Quan hệ: UC-23 **include** "Ghi Audit Log". UC-21 **include** "Hiển thị thông báo đang theo dõi".

---

## 5. Quy tắc nghiệp vụ bổ sung
| Mã | Nhãn | Nội dung |
|---|---|---|
| BR-23 | [CHỐT] | Chỉ theo dõi SV thuộc DS lớp của buổi và có hồ sơ khuôn mặt `ACTIVE`. Track không định danh được → **không lưu định danh**, chỉ tăng bộ đếm ẩn danh phục vụ đo chất lượng |
| BR-24 | [CHỐT] | Hệ thống **không** tự quy đổi thời lượng có mặt thành số tiết vắng. GV là người xác nhận (giữ nguyên BR-08) |
| BR-25 | [ĐX] | Theo dõi ra/vào chỉ chạy khi GV bật cho buổi đó; mặc định tắt |
| BR-26 | [ĐX] | Không lưu frame/video luồng ra vào. Chỉ lưu sự kiện: SV, loại sự kiện, thời điểm, điểm tin cậy |
| BR-27 | [ĐX] | Phòng học có theo dõi phải có thông báo hiển thị (màn hình hoặc bảng dán tại cửa) |
| BR-28 | [ĐX] | Mọi hiệu chỉnh sự kiện lưu giá trị cũ → mới, lý do, người, thời gian |
| BR-29 | [ĐX] | Thời lượng có mặt luôn hiển thị kèm nhãn "ước tính" và số sự kiện đã được GV hiệu chỉnh |

---

## 6. Dữ liệu
| Bảng | Trường chính |
|---|---|
| `room_camera_configs` | `room_id`, `camera_source`, `line_points`, `inside_side`, `away_alert_minutes` (nullable), `created_by` |
| `presence_events` | `session_id`, `student_id` (nullable), `event_type` ∈ {`ENTER`,`EXIT`}, `occurred_at`, `confidence`, `track_id` (nullable), `origin` ∈ {`AUTO`,`MANUAL`}, `corrected` |
| `presence_intervals` | `session_id`, `student_id`, `started_at`, `ended_at`, `duration_seconds`, `closed_by` ∈ {`EVENT`,`SESSION_CLOSE`} |
| `presence_event_changes` | lịch sử hiệu chỉnh (cũ → mới, lý do, người, thời gian) |

`presence_events` và `presence_event_changes` áp dụng cùng quy tắc append-only như `audit_logs` (mục 5, file 01).

---

## 7. Đo lường (bổ sung cho Chương thực nghiệm)
| Chỉ số | Cách đo |
|---|---|
| Precision/Recall của sự kiện ENTER/EXIT | So với ghi chép thủ công có mốc giờ trong buổi thử nghiệm |
| Sai số thời lượng có mặt (MAE, phút) | So thời lượng hệ thống tính với thời lượng ghi tay |
| Tỷ lệ gán nhầm danh tính (ID switch) | Số track bị gán sai / tổng track có định danh |
| Tỷ lệ track không định danh được | Bộ đếm ẩn danh / tổng track |
| Hiệu năng | fps xử lý thực tế, latency, RAM, VRAM, nhiệt độ sau 45 phút chạy liên tục |

**So sánh có kiểm soát:** cùng model, cùng ngưỡng, đo ở 2 điều kiện — hợp tác (điểm danh) và không hợp tác (ra/vào). Đây là bảng số liệu quan trọng nhất của bản mở rộng này.

**Sai số biết trước, phải nêu thẳng:** bỏ sót `EXIT` sẽ khiến thời lượng bị tính thừa; nhiều người ra cùng lúc, che khuất nhau, là ca thất bại điển hình. Không loại các buổi có kết quả xấu ra khỏi số liệu.

---

## 8. Rủi ro & câu hỏi công nghệ mới
| Mã | Câu hỏi | Xử lý |
|---|---|---|
| TECH-04 | Ryzen 5 5500U + GTX 1650 4 GB chạy được bao nhiêu fps với detect + track + embedding liên tục 45 phút? | Spike tuần 2, đo thật, hạ fps lấy mẫu tới khi ổn định |
| TECH-05 | Dùng nguồn camera thứ hai nào cho hướng cửa? | Xem mục 9 |
| TECH-06 | Đọc luồng camera bằng OpenCV trong tiến trình riêng hay chung với FastAPI? | `[ĐX]` tiến trình worker riêng, đẩy sự kiện qua hàng đợi — tránh chặn API |
| TECH-07 | Chạy song song điểm danh + theo dõi ra/vào trên cùng máy có vượt RAM 8 GB không? | Đo ở spike; phương án lùi: hai giai đoạn nối tiếp trong buổi |
| TECH-08 | Camera hướng cửa quay cả người không tham gia thử nghiệm | Xem mục 10 |

---

## 9. Nguồn camera thứ hai `[ĐX]` — cần bạn chọn
| Phương án | Ưu | Nhược |
|---|---|---|
| (1) Xoay webcam laptop: đầu buổi điểm danh, sau đó hướng ra cửa | Không tốn chi phí | Không chạy song song hai chức năng; laptop phải đặt gần cửa |
| (2) Webcam USB rời | Ổn định, đặt linh hoạt, demo chắc tay | Tốn chi phí, dây USB dài |
| (3) Điện thoại làm IP camera (RTSP/HTTP qua Wi-Fi) | Không tốn chi phí, độ phân giải tốt | Phụ thuộc Wi-Fi phòng học, độ trễ dao động, rủi ro khi demo |

Đề xuất: **(3) để phát triển và đo đạc, (2) cho buổi demo trước Hội đồng** nếu ngân sách cho phép.

---

## 10. Dữ liệu cá nhân — nặng hơn module điểm danh
`[CHỐT]` Điểm danh là chụp một lượt có sự hiện diện của GV. Theo dõi ra/vào là **thu thập liên tục trong suốt buổi học**, nên mức độ can thiệp cao hơn hẳn:

1. **Phiếu đồng ý phải viết lại**, nêu rõ: thời gian theo dõi, dữ liệu sinh ra (sự kiện ra/vào, thời lượng), không lưu hình ảnh, ai xem được, thời hạn lưu, cách rút lui.
2. **Người không tham gia thử nghiệm** vẫn lọt vào khung hình. Xử lý: không định danh, không lưu ảnh, xóa frame ngay sau khi xử lý trong bộ nhớ, chỉ giữ lại bộ đếm ẩn danh (BR-23, BR-26).
3. **Thông báo tại chỗ** (BR-27): mọi người trong phòng phải biết đang có hệ thống hoạt động.
4. `[ĐX]` Làm **hồ sơ đánh giá tác động xử lý dữ liệu cá nhân** theo Luật 91/2025/QH15 và NĐ 356/2025/NĐ-CP. Tốn khoảng 1–2 ngày, làm báo cáo dày thêm một mục có giá trị và phòng trước câu hỏi đạo đức của Hội đồng.
5. Buổi thử nghiệm nên chạy ở **buổi học có chuẩn bị trước**, không gắn camera vào lớp bất kỳ.

---

## 11. Lộ trình điều chỉnh (giữ Code Freeze 01/11)
| Tuần | Thời gian | Thay đổi |
|---|---|---|
| 1 | 14/09–20/09 | Giữ nguyên + chuẩn bị nội dung trao đổi lại với GVHD về phạm vi mở rộng |
| 2 | 21/09–27/09 | Thêm **PoC-03: detect + tracking + đo fps** trên máy thật (TECH-04, TECH-06) |
| 3 | 28/09–04/10 | Giữ nguyên; PRD 1.0 gồm cả module ra/vào; phiếu đồng ý bản mở rộng |
| 4 | 05/10–11/10 | Giữ nguyên (đăng ký khuôn mặt, thu dữ liệu) |
| 5 | 12/10–18/10 | Core MVP điểm danh (không đổi) |
| 6 | 19/10–25/10 | **Module ra/vào**: worker camera, vạch ảo, sự kiện, thời lượng, màn hình timeline |
| 7 | 26/10–01/11 | Thực nghiệm **cả hai điều kiện**, tuning ngưỡng riêng cho từng luồng. **CODE FREEZE 01/11** |
| 8–10 | 02/11–22/11 | Không đổi |

**Phải cắt để lấy chỗ:**
- UC-17 (SV tự yêu cầu xóa qua ứng dụng) → xử lý ngoài hệ thống.
- Giao diện Audit Log rút gọn: bảng + bộ lọc cơ bản, bỏ biểu đồ/thống kê.
- Báo cáo thống kê giữ 2 mẫu Excel, bỏ các biến thể.
- Module giám sát phòng thi → Phase 3, có điều kiện.

---

## 12. Sua doi 19/09/2026 (dong bo voi STEP5 Phu luc A)

- `presence_events.source` **doi ten thanh `origin`** (enum `PRESENCE_EVENT_ORIGIN = AUTO | MANUAL`),
  de khong va voi `ATTENDANCE_SOURCE = FACE | MANUAL` cua bang diem danh. Cung mot ten truong
  `source` mang hai tap gia tri khac nhau la nguon gay nham lan.
- `presence_events.track_id` ghi ro **nullable**.
- `room_camera_configs` them `away_alert_minutes` (nullable) cho UC-25 — nguong canh bao SV roi phong.
- Enum `PRESENCE_EVENT` doi ten thanh `PRESENCE_EVENT_TYPE` trong CLAUDE.md muc 5.
- `student_id`, `student_code`, `full_name` cua `presence_events` deu nullable, dung theo BR-23.
