# Actors · Use Case · RBAC · Audit Log · Chỉ số vận hành — Draft v0.3
> Hệ thống điểm danh khuôn mặt DAU · 16/09/2026 · Tuần 1
> Nhãn: `[HT]` hiện trạng · `[XM]` cần xác minh · `[ĐX]` đề xuất chờ duyệt · `[CHỐT]` đã quyết định
> **Thay đổi so với v0.2:** UC-14 có GV giám sát; GV xem trạng thái hồ sơ `[CHỐT]`; đặc tả quyền CSDL cho Audit Log + TC; chỉ số Tỷ lệ thủ công; nguyên tắc đánh giá AI; BR-16 → BR-22.

---

## 1. Actors
| Mã | Actor | Loại | Ghi chú |
|---|---|---|---|
| ACT-01 | Admin | Chính, đăng nhập | Với dữ liệu khuôn mặt chỉ quản lý **trạng thái hồ sơ** |
| ACT-02 | Giảng viên | Chính, đăng nhập | Chỉ trên lớp **được phân công**; giám sát & xác nhận đăng ký khuôn mặt |
| ACT-03 | Sinh viên | Chính, đăng nhập web + tương tác trước camera | Khi điểm danh/đăng ký trên laptop GV, phiên thuộc về GV |
| — | Giáo vụ / Phòng Đào tạo | Stakeholder ngoài hệ thống | Nhận file xuất; không vẽ trong UCD |

---

## 2. Danh sách Use Case
| Mã | Use Case | Actor | MoSCoW |
|---|---|---|---|
| UC-01 | Đăng nhập / Đăng xuất / Đổi mật khẩu | Cả 3 | Must |
| UC-02 | Quản lý tài khoản | Admin | Must |
| UC-03 | Quản lý lớp học phần | Admin | Must |
| UC-04 | Import danh sách SV từ Excel theo mẫu | Admin | Must |
| UC-05 | Phân công GV cho lớp học phần | Admin | Must |
| UC-06 | Quản lý hồ sơ đăng ký khuôn mặt (xem trạng thái, vô hiệu hóa, xóa theo yêu cầu hợp lệ) | Admin | Must |
| UC-07 | Xem Audit Log (chỉ đọc) | Admin | Must |
| UC-08 | Mở buổi điểm danh | GV | Must |
| UC-09 | Vận hành phiên nhận diện | GV | Must |
| UC-10 | Điểm danh thủ công khi có ngoại lệ | GV | Must `[CHỐT]` |
| UC-11 | Đóng & xác nhận buổi điểm danh | GV | Must |
| UC-12 | Chỉnh sửa kết quả điểm danh | GV | Must |
| UC-13 | Thống kê chuyên cần & xuất báo cáo Excel | GV, Admin | Must |
| UC-14 | Đăng ký khuôn mặt lần đầu có GV giám sát | SV, GV | Must `[CHỐT]` |
| UC-15 | Điểm danh bằng khuôn mặt (kèm liveness) | SV | Must |
| UC-16 | Xem lịch sử điểm danh cá nhân | SV | Must |
| UC-17 | Yêu cầu xóa dữ liệu khuôn mặt | SV | Could |
| UC-18 | Đăng ký lại khuôn mặt có GV giám sát | SV, GV | Must `[CHỐT]` |
| UC-19 | Xem trạng thái đăng ký khuôn mặt của lớp | GV | Must `[CHỐT]` |

Quan hệ:
- UC-14, UC-18 **include** "Xác minh đúng người (đối chiếu thẻ SV)" và "Ghi Audit Log"
- UC-15 **include** "Kiểm tra liveness", "So khớp trong DS lớp"
- UC-10 **extend** UC-09 (không nhận diện được / chưa đăng ký / hồ sơ vô hiệu hóa / camera lỗi / chủ động chọn thủ công)
- UC-06, UC-10, UC-12 **include** "Ghi Audit Log"

### 2.1 Luồng chính UC-14 `[CHỐT]`
1. **Tiền điều kiện:** SV thuộc lớp GV phụ trách; đã có bản ghi đồng ý tham gia; SV chưa có hồ sơ `ACTIVE`.
2. GV đăng nhập, mở màn hình đăng ký, chọn SV trong lớp mình phụ trách.
3. GV đối chiếu người đang có mặt với họ tên/MSSV trên màn hình và thẻ SV.
4. SV đứng trước webcam; hệ thống chụp trực tiếp (không có chức năng tải ảnh lên).
5. Hệ thống kiểm tra chất lượng ảnh, tạo embedding, lưu hồ sơ trạng thái `PENDING`.
6. GV xác nhận → hồ sơ chuyển `ACTIVE`, lưu `verified_by`, ghi Audit Log.
- **Ngoại lệ:** GV hủy / chất lượng không đạt → không tạo hồ sơ `ACTIVE`; SV chưa đồng ý → chặn ở bước 2.
- UC-18 giống UC-14; khác ở chỗ hồ sơ cũ chỉ chuyển trạng thái (`REPLACED`) khi hồ sơ mới được xác nhận, không ghi đè im lặng.

---

## 3. Use Case Diagram (PlantUML)
```plantuml
@startuml UCD_DiemDanh_DAU_v0_3
left to right direction
skinparam packageStyle rectangle
skinparam actorStyle awesome

actor "Admin" as AD
actor "Giảng viên" as GV
actor "Sinh viên" as SV

rectangle "Hệ thống điểm danh khuôn mặt DAU" {
  usecase "UC-01 Đăng nhập" as UC01
  usecase "UC-02 Quản lý tài khoản" as UC02
  usecase "UC-03 Quản lý lớp học phần" as UC03
  usecase "UC-04 Import DS sinh viên" as UC04
  usecase "UC-05 Phân công giảng viên" as UC05
  usecase "UC-06 Quản lý hồ sơ\nkhuôn mặt" as UC06
  usecase "UC-07 Xem Audit Log" as UC07

  usecase "UC-08 Mở buổi điểm danh" as UC08
  usecase "UC-09 Vận hành phiên nhận diện" as UC09
  usecase "UC-10 Điểm danh thủ công" as UC10
  usecase "UC-11 Đóng & xác nhận buổi" as UC11
  usecase "UC-12 Chỉnh sửa kết quả" as UC12
  usecase "UC-13 Thống kê & xuất báo cáo" as UC13
  usecase "UC-19 Xem trạng thái\nđăng ký của lớp" as UC19

  usecase "UC-14 Đăng ký khuôn mặt\nlần đầu" as UC14
  usecase "UC-18 Đăng ký lại\nkhuôn mặt" as UC18
  usecase "UC-15 Điểm danh bằng khuôn mặt" as UC15
  usecase "UC-16 Xem lịch sử cá nhân" as UC16

  usecase "Xác minh đúng người" as VERIFY
  usecase "Kiểm tra liveness" as LIV
  usecase "So khớp trong DS lớp" as MATCH
  usecase "Ghi Audit Log" as LOG
}

AD --> UC01
GV --> UC01
SV --> UC01

AD --> UC02
AD --> UC03
AD --> UC04
AD --> UC05
AD --> UC06
AD --> UC07
AD --> UC13

GV --> UC08
GV --> UC09
GV --> UC10
GV --> UC11
GV --> UC12
GV --> UC13
GV --> UC19
GV --> UC14
GV --> UC18

SV --> UC14
SV --> UC18
SV --> UC15
SV --> UC16

UC14 .> VERIFY : <<include>>
UC18 .> VERIFY : <<include>>
UC15 .> LIV : <<include>>
UC15 .> MATCH : <<include>>
UC09 <.. UC10 : <<extend>>
UC06 .> LOG : <<include>>
UC10 .> LOG : <<include>>
UC12 .> LOG : <<include>>
UC14 .> LOG : <<include>>
UC18 .> LOG : <<include>>
@enduml
```

---

## 4. Ma trận RBAC (theo thao tác)
✅ được phép · 🔸 trong phạm vi · 📝 bắt buộc lý do + Audit Log · ❌ không cấp quyền

### 4.1 Tài khoản, lớp, phân công
| Thao tác | Admin | Giảng viên | Sinh viên |
|---|---|---|---|
| Tạo / khóa / reset mật khẩu tài khoản | ✅ 📝 | ❌ | ❌ |
| Xem hồ sơ & đổi mật khẩu của mình | ✅ | ✅ | ✅ |
| Tạo / sửa lớp học phần, import DS SV | ✅ | ❌ | ❌ |
| Xem danh sách SV của lớp | ✅ | 🔸 lớp được phân công | ❌ |
| Phân công GV | ✅ 📝 | ❌ | ❌ |
| Sửa ngưỡng vắng (BR-09) | ✅ 📝 | ❌ | ❌ |

> **Bổ sung 22/09/2026 — "Sửa ngưỡng vắng" mang nhãn 📝 (bắt buộc lý do).**
> Ngưỡng không chỉ áp cho tương lai. Nó tính trên **tổng số tiết vắng đã tích lũy**,
> nên hạ ngưỡng giữa học kỳ làm một loạt sinh viên đang "an toàn" bỗng thành
> "vượt ngưỡng" cho **tất cả các buổi đã qua** — cảnh báo của cả học kỳ bị đảo
> ngược bởi một thao tác. Việc đó phải giải trình được.
>
> Hệ quả kỹ thuật: `PATCH /class-sections/:id` bắt buộc `reason` **khi và chỉ khi**
> `absenceThresholdPercent` thay đổi. Sửa tên lớp hay số tín chỉ thì không.
>
> **Bổ sung cùng ngày — không đổi được phân công khi lớp đang có buổi `OPEN`.**
> `PUT /class-sections/:id/lecturer` trả **409** nếu lớp còn buổi chưa đóng.
> Đổi giữa chừng là kéo ghế khỏi người đang ngồi: giảng viên cũ mất quyền gọi
> `/sessions/:id/recognize` giữa buổi, giảng viên mới thừa kế một buổi mình
> không mở. Kèm theo, `Session` nay **tự lưu** `lecturerId` + `lecturerName`
> chụp tại lúc mở buổi, nên buổi đã đóng/xác nhận giữ nguyên tên giảng viên cũ
> dù phân công có đổi về sau.

### 4.2 Hồ sơ khuôn mặt
| Thao tác | Admin | Giảng viên | Sinh viên |
|---|---|---|---|
| Xem trạng thái hồ sơ (chưa đăng ký / chờ xác nhận / hợp lệ / vô hiệu hóa), thời gian cập nhật | ✅ | 🔸 SV lớp phụ trách `[CHỐT]` | 🔸 của mình |
| Khởi tạo & giám sát đăng ký (lần đầu, đăng ký lại) | ❌ | 🔸 SV lớp phụ trách, đã đồng ý | ❌ (chỉ đứng trước camera) |
| Xác nhận kích hoạt hồ sơ | ❌ | 🔸 SV lớp phụ trách ✅ + Audit Log (không bắt buộc lý do, bắt buộc `identityVerified`) | ❌ |
| Vô hiệu hóa hồ sơ khi có sự cố | ✅ 📝 | ❌ | ❌ |
| Xóa dữ liệu theo yêu cầu hợp lệ | ✅ 📝 | ❌ | 🔸 gửi yêu cầu *(Could)* |
| Tải ảnh lên để tạo/kích hoạt/thay hồ sơ | ❌ | ❌ | ❌ |
| Xem / tải ảnh lưu trữ hoặc embedding | ❌ | ❌ | ❌ |
| Gán khuôn mặt sang SV khác | ❌ | ❌ | ❌ |

> **Sửa 19/09/2026 — "Xác nhận kích hoạt hồ sơ" bỏ nhãn 📝.** Đây là thao tác thường quy:
> một lớp 40 sinh viên là 40 lần xác nhận. Bắt gõ lý do mỗi lần thì GV sẽ gõ bừa, và log mất
> giá trị — đúng thứ mà Audit Log sinh ra để tránh. Thay bằng cờ `identityVerified` trong body
> `POST /enrollment/confirm`: GV khẳng định đã đối chiếu thẻ sinh viên (BR-14). `false` → 422.
> Audit Log vẫn ghi đầy đủ người, đối tượng, hành động, thời gian.

> Các thao tác ❌ ở 3 dòng cuối **không có endpoint**. Response schema của API trạng thái hồ sơ không chứa trường ảnh hay vector.

### 4.3 Điểm danh
| Thao tác | Admin | Giảng viên | Sinh viên |
|---|---|---|---|
| Mở / đóng / xác nhận buổi | ❌ | 🔸 lớp được phân công | ❌ |
| Gửi frame nhận diện | ❌ | 🔸 phiên của mình, OPEN | ❌ |
| Điểm danh thủ công | ❌ | 🔸 lớp phụ trách, sau xác minh, chọn nguyên nhân 📝 | ❌ |
| Sửa kết quả | ❌ | 🔸 lớp phụ trách 📝 (cũ → mới) | ❌ |
| Xem kết quả | ✅ | 🔸 lớp phụ trách | 🔸 của mình |
| Thống kê & xuất Excel | ✅ | 🔸 lớp phụ trách | ❌ |

### 4.4 Audit Log
| Thao tác | Admin | Giảng viên | Sinh viên |
|---|---|---|---|
| Xem Audit Log | ✅ chỉ đọc | ❌ (xem lịch sử sửa của bản ghi lớp mình ở màn hình điểm danh) | ❌ |
| Sửa / xóa | ❌ | ❌ | ❌ |

**Nguyên tắc:** role check chưa đủ, mọi quyền 🔸 phải kiểm tra phạm vi ở backend/tầng truy vấn. GV gọi API với `class_id` không phụ trách → trả 403 (hoặc 404 để không lộ sự tồn tại của lớp).

---

## 5. Audit Log append-only tầng CSDL `[CHỐT]`

### 5.1 Tách tài khoản PostgreSQL
| Role | LOGIN | Vai trò | Quyền |
|---|---|---|---|
| `dau_migrator` | Có | Chạy Alembic migration, **owner** các bảng | DDL; chỉ dùng khi deploy, không nằm trong `.env` của app |
| `dau_app` | Có | FastAPI runtime | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`; không là thành viên của `dau_migrator` hay role quản trị nào |

### 5.2 Phác thảo SQL (chạy bằng `dau_migrator`)
```sql
-- Không cho app tạo đối tượng trong schema
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO dau_app;

-- Bảng nghiệp vụ: cấp theo nhu cầu từng bảng (ví dụ)
GRANT SELECT, INSERT, UPDATE ON attendance_records TO dau_app;

-- Audit log: chỉ ghi thêm và đọc
REVOKE ALL ON audit_logs FROM dau_app;
GRANT SELECT, INSERT ON audit_logs TO dau_app;
-- id dùng GENERATED ALWAYS AS IDENTITY (không cần grant sequence riêng)
```
- **Không** dùng `ALTER DEFAULT PRIVILEGES ... GRANT ALL` cho `dau_app`, vì bảng log tạo sau sẽ tự nhận `UPDATE/DELETE`.
- Bảng `attendance_record_changes` (lịch sử sửa) cũng áp dụng chỉ `SELECT, INSERT`.

### 5.3 Không có cascade làm thay đổi log
- ⚠️ Trong PostgreSQL, hành động khóa ngoại (`ON DELETE CASCADE / SET NULL`) chạy với quyền **owner bảng**, không phải quyền `dau_app`. Nếu `audit_logs.actor_id` có `FOREIGN KEY ... ON DELETE CASCADE` tới `users`, thì xóa user sẽ **xóa luôn log**, dù `dau_app` không có quyền `DELETE`.
- Thiết kế: `audit_logs` **không có FK có hành động cascade/set null**. Lưu `actor_id`, `actor_role`, `target_type`, `target_id` dạng giá trị, kèm snapshot tối thiểu (ví dụ MSSV).
- Tài khoản và SV dùng **soft delete / khóa**; riêng dữ liệu khuôn mặt thì xóa thật (embedding), còn bản ghi hành động xóa vẫn nằm lại trong log.

### 5.4 Cùng transaction
```python
async with session.begin():            # một transaction
    record.status = new_status          # thay đổi nghiệp vụ
    session.add(AttendanceRecordChange(...))
    session.add(AuditLog(...))
# Lỗi ở bất kỳ bước nào → rollback toàn bộ; không có trạng thái "đã sửa mà không có log"
```

### 5.5 Ca kiểm thử (chạy bằng đúng kết nối `dau_app`)
| Mã | Kịch bản | Kết quả mong đợi |
|---|---|---|
| TC-01 | `UPDATE audit_logs SET reason='x' WHERE id=1` | Lỗi `permission denied` (SQLSTATE 42501) |
| TC-02 | `DELETE FROM audit_logs WHERE id=1` | 42501 |
| TC-03 | `TRUNCATE audit_logs` | 42501 |
| TC-04 | `ALTER TABLE audit_logs DISABLE TRIGGER ALL` / `DROP TABLE audit_logs` | Lỗi "must be owner" (42501) |
| TC-05 | `SET ROLE dau_migrator` | Lỗi `permission denied to set role` |
| TC-06 | Kiểm tra `rolsuper`, `rolcreaterole`, `rolbypassrls` của `dau_app` trong `pg_roles` | Tất cả `false` |
| TC-07 | Sửa kết quả điểm danh, giả lập lỗi khi ghi log | Rollback: kết quả điểm danh **không đổi**, không có log |
| TC-08 | Khóa/soft delete tài khoản có log liên quan | Số dòng `audit_logs` không đổi |
| TC-09 | GV gọi API trạng thái hồ sơ khuôn mặt của lớp không phụ trách | 403/404 |
| TC-10 | Gọi API trạng thái hồ sơ khuôn mặt với mọi role | Response không chứa trường ảnh/embedding |
| TC-11 | Gửi request tải ảnh lên endpoint đăng ký | Không tồn tại endpoint (404/405) |

**Giới hạn (ghi trong báo cáo):** người có quyền owner/superuser CSDL vẫn có thể sửa hoặc xóa log. Hệ thống **không** tuyên bố log bất biến tuyệt đối. Hướng mở rộng (ngoài MVP): hash-chain giữa các dòng log, sao lưu log sang nơi lưu trữ độc lập.

---

## 6. Đánh giá AI và chỉ số vận hành `[CHỐT]`

### 6.1 Hai lớp số liệu, không trộn lẫn
| Lớp | Dữ liệu | Chỉ số | Mục đích |
|---|---|---|---|
| **A. Thực nghiệm có kiểm soát** (Tuần 7) | Tập test đã gán nhãn, tách tập đăng ký/test, có người không đăng ký | Accuracy, Precision, Recall, F1, FAR, FRR, Latency | So sánh FaceNet vs ArcFace, chọn ngưỡng |
| **B. Vận hành thử tại lớp** | Log lượt nhận diện + kết quả GV xác nhận | Tỷ lệ thủ công, phân loại nguyên nhân, lỗi AI ngoài thực tế, thời gian/lượt | Đánh giá khả năng dùng thật |

### 6.2 Log lượt nhận diện (không lưu ảnh)
`recognition_attempts`: `session_id`, `attempt_at`, `face_detected`, `liveness_result`, `predicted_student_id` (nullable), `top1_score`, `decision` ∈ {`ACCEPT`,`REJECT`,`NO_FACE`,`LIVENESS_FAILED`,`CAMERA_ERROR`}, `model_name`, `threshold`, `latency_ms`.
- Ghi **mọi** lượt, kể cả thất bại. Bảng này cũng chỉ cho phép `SELECT, INSERT`.
- Nhãn đúng (ground truth) của lớp B lấy từ kết quả GV xác nhận cuối buổi.

### 6.3 Tỷ lệ thủ công — NFR-01 (ngưỡng chờ chốt)
```
Tỷ lệ thủ công = Số lượt SV–buổi cần xác nhận thủ công
                 / Tổng số lượt SV–buổi tham gia điểm danh × 100%
```
- Đơn vị: **cặp (sinh viên, buổi)**, nhiều lần thử chỉ tính một.
- SV thực sự vắng và không tham gia điểm danh: **không** vào mẫu số.
- Nguyên nhân (bắt buộc chọn khi điểm danh thủ công) — `[CHỐT]` 19/09/2026, **6 giá trị**:
  `RECOGNITION_FAILED` (model không khớp được) · `LIVENESS_FAILED` (không qua kiểm tra người thật) ·
  `CAMERA_ERROR` (lỗi camera) · `NOT_ENROLLED` (chưa đăng ký khuôn mặt) ·
  `PROFILE_DISABLED` (hồ sơ bị vô hiệu hóa) · `MANUAL_CHOICE` (chủ động chọn thủ công).
  - Tách `LIVENESS_FAILED` khỏi `RECOGNITION_FAILED` là **dữ liệu cần cho chương thực nghiệm**:
    biết được thất bại do liveness hay do model, hai nguyên nhân cần hai hướng cải thiện khác nhau.
- Tỷ lệ 20% là **tín hiệu cần phân tích**, không tự kết luận. Ngưỡng nghiệm thu NFR-01 chốt **sau thử nghiệm sơ bộ, trước đánh giá chính thức**.

### 6.4 Quy tắc tính lỗi AI
- Bản ghi cuối `source = MANUAL` hoặc GV đã sửa đúng → **không** tính AI nhận đúng.
- Các lượt `ACCEPT` sai người hoặc `REJECT` người đã đăng ký hợp lệ trước đó **vẫn tính** là FA/FR.
- Không loại ca thất bại, không loại "lượt xấu", để làm đẹp Accuracy/F1. Nếu có loại dữ liệu (ví dụ ảnh không có mặt người do lỗi camera), phải nêu tiêu chí loại **trước** khi xem kết quả và báo cáo số lượng đã loại.
- ⚠️ **Ca nguy hiểm nhất:** AI chấp nhận nhầm A thành B. Khi đó B, dù vắng, vẫn bị ghi có mặt. Mẫu số tỷ lệ thủ công không bắt được ca này. Nó phải hiện ra ở số liệu FA, và GV phải có cơ hội phát hiện ngay trên màn hình (BR-21).

---

## 7. Quy tắc nghiệp vụ v0.3
| Mã | Nhãn | Nội dung |
|---|---|---|
| BR-01 | [ĐX] | Chỉ GV được phân công mới mở được buổi của lớp đó |
| BR-02 | [ĐX] | Mỗi buổi lưu số tiết; tối đa 1 buổi OPEN/lớp |
| BR-03 | [ĐX] | Chỉ so khớp với SV thuộc DS lớp và có hồ sơ `ACTIVE` |
| BR-04 | [ĐX] | Ghi nhận nguồn FACE khi liveness đạt **và** độ tương đồng vượt ngưỡng |
| BR-05 | [ĐX] | Mỗi SV tối đa 1 bản ghi/buổi |
| BR-06 | [CHỐT] | Điểm danh thủ công: GV lớp phụ trách, sau xác minh; bắt buộc lý do + nguyên nhân; `source = MANUAL` |
| BR-07 | [CHỐT] | Mọi lần sửa kết quả lưu lịch sử (cũ → mới, lý do, người, thời gian) |
| BR-08 | [HT→ĐX] | Không tự quy trễ thành vắng; GV nhập số tiết vắng thực tế |
| BR-09 | [XM] | Ngưỡng vắng 20%: tham số cấu hình, chỉ cảnh báo |
| BR-10 | [XM] | Nghỉ có phép: cờ `excused`, chờ văn bản |
| BR-11 | [CHỐT] | Chỉ đăng ký khuôn mặt khi có bản ghi đồng ý; rút đồng ý → xóa embedding, chuyển sang thủ công |
| BR-12 | [CHỐT] | Kết quả thủ công/GV sửa không tính là AI nhận đúng; lượt AI thất bại trước đó vẫn tính vào đánh giá |
| BR-13 | [CHỐT] | Admin chỉ quản lý trạng thái hồ sơ; vô hiệu hóa/xóa có lý do + log; không xem/tải ảnh, embedding; không thay/gán khuôn mặt |
| BR-14 | [CHỐT] | Mọi lần đăng ký (lần đầu và lại) có GV giám sát, đối chiếu thẻ SV, chụp trực tiếp qua webcam; hồ sơ chỉ `ACTIVE` sau khi GV xác nhận |
| BR-15 | [CHỐT] | Audit Log ghi người, đối tượng, hành động, thời gian, lý do; không ảnh/embedding; append-only tầng CSDL |
| BR-16 | [CHỐT] | GV xem trạng thái hồ sơ khuôn mặt chỉ của SV lớp phụ trách; không xem ảnh/embedding |
| BR-17 | [CHỐT] | Thay đổi nghiệp vụ và ghi log trong cùng một transaction |
| BR-18 | [CHỐT] | SV không được tải ảnh lên để tạo/kích hoạt hồ sơ khuôn mặt |
| BR-19 | [CHỐT] | Mỗi lượt SV–buổi được tính tối đa một lần trong Tỷ lệ thủ công; điểm danh thủ công bắt buộc chọn nguyên nhân |
| BR-20 | [ĐX] | Khi đăng ký, nếu embedding mới quá giống hồ sơ `ACTIVE` của SV khác → cảnh báo GV, không tự kích hoạt |
| BR-21 | [ĐX] | Mỗi lượt ACCEPT hiển thị họ tên + MSSV **đã che** (`2100****81`) trong vài giây để GV đối chiếu người đang đứng trước camera. MSSV đầy đủ chỉ ở S-21, S-25 — màn hình nhận diện quay về phía cả lớp (sửa 24/09/2026, SEC-03) |
| BR-22 | [ĐX] | Chạy liveness cả lúc đăng ký, không chỉ lúc điểm danh |
