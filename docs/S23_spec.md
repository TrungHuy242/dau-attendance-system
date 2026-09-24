# S-23 — Phiên nhận diện — Đặc tả v1.0
> Màn hình khó nhất của hệ thống, màn hình chính khi demo trước Hội đồng.
> Ngày chốt: 23/09/2026. Căn cứ: BR-03, BR-04, BR-05, BR-06, BR-21, BR-22; CLAUDE.md §7, §8; Phụ lục A.8.

---

## 1. Bối cảnh vận hành `[CHỐT]`

- Laptop GV đặt sao cho **màn hình hướng về phía sinh viên**. SV phải thấy chính mình trên màn hình và thấy kết quả.
- GV đứng cạnh máy, quan sát và can thiệp khi cần.
- Nhận diện **chạy liên tục**, không ai bấm nút cho từng lượt.

**Hệ quả bắt buộc:** mọi thứ trên màn hình này **cả lớp đều đọc được**. Thiết kế phải coi toàn bộ màn hình là không gian công khai.

---

## 2. Quyền riêng tư trên màn hình công khai `[CHỐT]`

| Thông tin | S-23 (công khai) | Xem đầy đủ ở đâu |
|---|---|---|
| Họ tên | ✅ | |
| MSSV | **Che một phần:** `2100****81` | S-21, S-25 |
| Đã / chưa điểm danh | ✅ | |
| Trạng thái hồ sơ khuôn mặt | ❌ | S-21 |
| Đã đồng ý tham gia hay chưa | ❌ — lộ ra ai từ chối | S-21 |
| Số tiết vắng, cảnh báo ngưỡng | ❌ | S-25, S-31 |
| Điểm tương đồng | ❌ (chỉ hiện ở chế độ dev) | |

**Lý do che MSSV:** mật khẩu ban đầu của SV là MSSV (SEC-02). Hiện đầy đủ MSSV trước cả lớp thì ai chưa đăng nhập lần đầu có thể bị người khác đăng nhập thay. Ghi thành **SEC-03** trong TODO, mục nguyên liệu báo cáo: hai quyết định riêng lẻ hợp lý, ghép lại thành lỗ hổng.

Hàm che: giữ 4 ký tự đầu và 2 ký tự cuối, phần giữa thay bằng `*`. MSSV ngắn hơn 7 ký tự thì chỉ giữ 2 ký tự cuối. Viết thành hàm thuần trong `shared/utils/`, có test.

---

## 3. Bố cục

```
┌──────────────────────────────────────────┬────────────────────────┐
│                                          │  TTNT2026.01           │
│         KHUNG CAMERA (lật gương)         │  Đã điểm danh  23 / 40 │
│                                          │  ─────────────────────  │
│      ┌─────────────────────┐             │  Chưa điểm danh (17)   │
│      │   vùng trung tâm    │             │   Nguyễn ...2100****01 │
│      │   (khung hướng dẫn) │             │   Trần ...  2100****07 │
│      └─────────────────────┘             │   ...                  │
│                                          │  ─────────────────────  │
│  ┌────────────────────────────────────┐  │  Đã điểm danh (23)     │
│  │  BANNER TRẠNG THÁI (chữ lớn)       │  │   ...                  │
│  └────────────────────────────────────┘  │                        │
│  5 lượt gần nhất: ✓ A · ✓ B · ✓ C ...    │                        │
├──────────────────────────────────────────┴────────────────────────┤
│ [⏸ Tạm dừng]  [Điểm danh thủ công]  [🔊 Âm thanh]  [Kết thúc phiên] │
└────────────────────────────────────────────────────────────────────┘
```

- Khung camera **lật gương** như camera selfie, nếu không SV quay trái sẽ thấy mình quay phải.
- Vẽ một **khung hướng dẫn** ở giữa hình để SV biết đứng đâu. Khung này cũng chính là vùng trung tâm dùng ở luật chống nhận nhầm (mục 5).
- Banner trạng thái chữ lớn, đọc được từ khoảng cách 1,5–2 m.
- Thanh điều khiển của GV ở dưới cùng.

---

## 4. Máy trạng thái của vòng nhận diện

Viết thành **reducer thuần** (không phụ thuộc React, không phụ thuộc camera) để test được bằng Vitest.

```
PAUSED ──(GV bấm Tiếp tục / mở màn hình)──▶ SCANNING
SCANNING ──(frame gửi đi, 1 request tại 1 thời điểm)──▶ SCANNING
SCANNING ──(CHALLENGE_PENDING)──▶ CHALLENGE (mang challengeId, loại thử thách, hạn giờ, tên ứng viên)
CHALLENGE ──(ACCEPTED)──▶ SUCCESS
CHALLENGE ──(LIVENESS_FAILED / hết giờ / đổi người)──▶ FEEDBACK ──▶ SCANNING
SCANNING ──(NO_FACE, MULTIPLE_FACES, LOW_CONFIDENCE, NOT_IN_CLASS, ALREADY_RECORDED)──▶ FEEDBACK ──▶ SCANNING
SUCCESS ──(sau 3 giây khóa)──▶ SCANNING
Bất kỳ ──(GV Tạm dừng / tab bị ẩn / lỗi camera)──▶ PAUSED
Bất kỳ ──(buổi không còn OPEN)──▶ LOCKED
```

- **SUCCESS kéo dài đúng 3 giây** và trong 3 giây đó **không gửi frame nào**, để người vừa xong bước đi mà không bị nhận lại.
- **FEEDBACK** của `NO_FACE` không hiện banner lỗi — không ai đứng trước máy là trạng thái bình thường, hiện banner đỏ liên tục là sai. Banner chỉ hiện câu hướng dẫn trung tính "Mời bạn tiếp theo đứng vào khung".
- **Tab bị ẩn** (`document.visibilityState === 'hidden'`) → PAUSED, dừng gửi frame. Hiện lại thì GV phải bấm Tiếp tục, không tự chạy lại.

---

## 5. Ba luật chống nhận nhầm `[CHỐT]`

Chạy liên tục nghĩa là hệ thống tự quyết mà không ai bấm gì, nên phải tự biết lúc nào **không** được quyết.

| Luật | Nơi thực thi | Hành vi |
|---|---|---|
| **Nhiều hơn một khuôn mặt** trong khung | Server | Trả `MULTIPLE_FACES`, không so khớp, không quyết gì |
| **Chỉ xét khuôn mặt lớn nhất và nằm trong vùng trung tâm** | Server | Mặt nhỏ hoặc lệch tâm bị loại trước khi so khớp. Nếu sau khi loại không còn mặt nào → `NO_FACE` |
| **Khóa 3 giây sau mỗi lần thành công** | Client (trạng thái SUCCESS) | Không gửi frame. Server vẫn có BR-05 làm lớp chắn thứ hai (`ALREADY_RECORDED`) |

Luật 1 và 2 là việc của model ở backend. Mock phải **mô phỏng được** cả hai để giao diện có chỗ hiển thị.

---

## 6. Thứ tự liveness — thay đổi hợp đồng `[CHỐT]`

**So khớp trước → hiện tên và yêu cầu thử thách → ghi nhận sau cùng.**

Hợp đồng A.8 hiện trả `outcome` trong một lượt gọi, liveness và so khớp gộp chung. Thứ tự mới cần **hai pha trên cùng một endpoint** để giữ nguyên vòng lặp một-request-tại-một-thời-điểm.

### 6.1 Request
```ts
POST /sessions/:id/recognize
{ imageBase64: string, challengeId?: string }
```
- Không có `challengeId` → pha nhận diện.
- Có `challengeId` → frame này thuộc về thử thách đang diễn ra.

### 6.2 Response — bổ sung
```ts
outcome: ... | 'CHALLENGE_PENDING' | 'MULTIPLE_FACES'

// Khi outcome = CHALLENGE_PENDING:
challenge: {
  challengeId: string,
  type: 'BLINK' | 'TURN_LEFT' | 'TURN_RIGHT',   // server chọn ngẫu nhiên
  expiresAt: string,                             // ISO, mặc định 5 giây
  candidate: { fullName: string, maskedCode: string }
}
```

### 6.3 Ràng buộc bắt buộc
- `CHALLENGE_PENDING` **không tạo bản ghi**. Chỉ `ACCEPTED` mới ghi nhận (BR-04).
- `candidate` **chỉ có họ tên và MSSV đã che**. Không có `studentId`, không có `record`. Server là nơi duy nhất biết ứng viên là ai (CLAUDE.md §6).
- **Server phải kiểm tra danh tính liên tục trong suốt thử thách.** Mỗi frame gửi kèm `challengeId` đều được so khớp lại; nếu khuôn mặt không còn là ứng viên ban đầu → `LIVENESS_FAILED`, hủy thử thách.
  Lý do: nếu không kiểm, một người thật đứng chớp mắt thay cho tấm ảnh của người khác vừa được so khớp là qua được. Đây là kịch bản giả mạo cụ thể nhất của cách xếp thứ tự này.
- Thử thách hết hạn → `LIVENESS_FAILED`.
- `challengeId` dùng một lần, gắn với một buổi. Dùng `challengeId` của buổi khác → 422.

### 6.4 Loại thử thách
Server chọn ngẫu nhiên giữa `BLINK`, `TURN_LEFT`, `TURN_RIGHT` — không để SV đoán trước (đúng kế hoạch liveness ban đầu: thử thách chớp mắt/quay đầu ngẫu nhiên). Banner hiện hướng dẫn tương ứng kèm một biểu tượng đơn giản.

Ghi toàn bộ mục 6 vào **Phụ lục A.13**, cập nhật `recognizeRequestSchema`, `recognizeResponseSchema`, và CLAUDE.md §5 (thêm 2 outcome, thêm enum `CHALLENGE_TYPE`).

---

## 7. Câu chữ trên banner

Nói với **sinh viên**, xưng "bạn". Ngắn, đọc được trong một cái liếc.

| Trạng thái | Tone | Câu hiển thị |
|---|---|---|
| SCANNING, không có ai | trung tính | Mời bạn tiếp theo đứng vào khung |
| `MULTIPLE_FACES` | cảnh báo | Mỗi lượt một bạn thôi nhé |
| `LOW_CONFIDENCE` | cảnh báo | Chưa nhận ra bạn — nhìn thẳng vào camera |
| `NOT_IN_CLASS` | lỗi | Bạn không có trong danh sách lớp này. Gặp giảng viên nhé |
| `CHALLENGE_PENDING` + BLINK | chính | Chào **{họ tên}** — hãy chớp mắt |
| `CHALLENGE_PENDING` + TURN_LEFT / RIGHT | chính | Chào **{họ tên}** — quay đầu sang trái / phải |
| `LIVENESS_FAILED` | cảnh báo | Chưa xác minh được. Thử lại nhé |
| `ACCEPTED` | thành công | ✓ **{họ tên}** · `{mã đã che}` · Đã điểm danh |
| `ALREADY_RECORDED` | info | **{họ tên}** đã điểm danh lúc HH:mm |
| PAUSED | trung tính | Đang tạm dừng |
| LOCKED | trung tính | Buổi điểm danh đã kết thúc |

- `ACCEPTED`: **dấu tích xanh lớn** đúng như yêu cầu, chiếm phần lớn banner, cùng tên SV.
- `NOT_IN_CLASS` không nói tên người được nhận ra ở lớp khác — nếu người đó thuộc lớp khác thì đây là rò thông tin chéo lớp (RBAC 4.2).

---

## 8. Hiển thị danh tính (BR-21)

Đã chốt ở CLAUDE.md §8, nhắc lại để đủ ngữ cảnh:
- Banner `ACCEPTED` xếp hàng, **mỗi người tối thiểu 3 giây**. Trùng với khóa 3 giây của trạng thái SUCCESS nên thực tế không có hàng đợi dài.
- Danh sách **"5 lượt gần nhất"** luôn hiện, không tự mất.

---

## 9. Âm thanh

- Tiếng "ting" ngắn khi `ACCEPTED`, tiếng trầm ngắn khi `NOT_IN_CLASS` và `LIVENESS_FAILED`.
- Sinh bằng **Web Audio API** (oscillator), không dùng file âm thanh, không thêm thư viện.
- Có nút bật/tắt, mặc định **bật**. Trạng thái bật/tắt lưu localStorage (quy ước giao diện, không phải dữ liệu).
- Lý do: SV đứng cách màn hình và không phải lúc nào cũng nhìn đúng chỗ. Âm thanh cho biết kết quả mà không cần nhìn.

---

## 10. Điều khiển của giảng viên

| Nút | Hành vi |
|---|---|
| Tạm dừng / Tiếp tục | Chuyển PAUSED ↔ SCANNING. Phím tắt: **Space** |
| Điểm danh thủ công | `ReasonModal`, chọn SV từ danh sách chưa điểm danh, bắt buộc 1 trong 6 `MANUAL_REASON` + lý do. Mở modal thì **tự tạm dừng** vòng nhận diện |
| Âm thanh | Bật/tắt |
| Kết thúc phiên | Chuyển sang S-25. Có `ConfirmDialog` vì đây là thao tác đóng buổi |

Bấm vào một SV trong danh sách "Chưa điểm danh" → mở luôn modal điểm danh thủ công với SV đó đã chọn sẵn.

**Tự tạm dừng và chạy lại khi mở/đóng hộp thoại của GV** (chốt 24/09/2026):
- Mở modal **điểm danh thủ công** hoặc hộp thoại **kết thúc phiên** → vòng nhận diện
  tự tạm dừng.
- Đóng hộp thoại (xong hoặc hủy) → chạy lại, **chỉ khi chính hộp thoại đó đã làm nó
  dừng**. GV đã bấm Tạm dừng từ trước thì vẫn giữ dừng.
- Lý do riêng cho hộp thoại kết thúc: nếu vòng lặp còn chạy trong lúc request đóng buổi
  đang bay, một khung gửi tới đúng lúc máy chủ vừa đóng sẽ nhận 409.
- Buổi đã khóa: danh sách "Chưa điểm danh" bị khóa hẳn, không còn dòng gợi ý bấm vào tên
  — điểm danh bù chuyển sang S-25.

---

## 11. Lỗi và ngoại lệ

| Tình huống | Xử lý |
|---|---|
| Lỗi camera | Dùng lại 5 trạng thái của `CameraView` từ S-29. Vòng nhận diện ở PAUSED |
| Mất mạng / request lỗi | Không bắn banner lỗi mỗi frame. Sau **3 lỗi liên tiếp** mới hiện "Mất kết nối, đang thử lại", giãn nhịp gửi (1 giây → 2 → 4, trần 8 giây). Kết nối lại thì tự về nhịp thường |
| Token hết hạn giữa chừng | Interceptor xếp hàng đã xử lý. Kiểm tra: vòng nhận diện không bị đá ra `/login` khi refresh thành công |
| Buổi bị đóng từ nơi khác | Request trả `SESSION_CLOSED` → LOCKED, dừng camera |
| Mở S-23 cho buổi không phải OPEN | Không bật camera, hiện trạng thái LOCKED kèm nút sang S-25 |
| GV rời trang | Dừng camera, hủy request đang bay (`AbortController`) |

---

## 12. Test

**Logic — Vitest:**
- Reducer máy trạng thái: đủ mọi cạnh chuyển ở mục 4, gồm cả ca đổi người giữa thử thách
- Hàm che MSSV: độ dài chuẩn, ngắn, rỗng
- Vòng gửi frame: một request tại một thời điểm, frame đến lúc bận thì bỏ, trần 3 lần/giây
- Khóa 3 giây: không gửi frame trong lúc SUCCESS
- Giãn nhịp khi lỗi liên tiếp và phục hồi
- Handler mock: `CHALLENGE_PENDING` không tạo bản ghi; `candidate` không có `studentId`; đổi người giữa thử thách → `LIVENESS_FAILED`; `challengeId` hết hạn; `challengeId` của buổi khác → 422; `MULTIPLE_FACES` không so khớp
- **Test đi đúng đường** (CLAUDE.md §12): mở buổi → recognize → ACCEPTED → `GET /sessions/:id/attendance` bằng chính sessionId đó thấy bản ghi mới, với `source = FACE`

**Kiểm ngược bắt buộc** (dùng `tools/kiem_nguoc.py`):
- Bỏ kiểm tra danh tính liên tục trong thử thách
- Cho `CHALLENGE_PENDING` tạo bản ghi
- Bỏ khóa 3 giây
- Để `candidate` lộ `studentId`

**Giao diện — Playwright (ảnh chụp):** mỗi dòng ở bảng mục 7 một ảnh, cộng thêm: lỗi camera, mất kết nối, danh sách thủ công đang mở, LOCKED.
**Giới hạn phải ghi trong báo cáo:** camera giả của Chromium không có khuôn mặt, kết quả nhận diện được ép bằng bộ chuyển kịch bản. Ảnh chứng minh giao diện phản ứng đúng với từng kết quả, **không** chứng minh nhận diện hoạt động. Phần đó chỉ kiểm được bằng webcam thật ở tuần 7.

---

## 13. Bộ chuyển kịch bản dev — mở rộng

Thêm vào widget dev:
- Ép `MULTIPLE_FACES`
- Ép một chuỗi: `CHALLENGE_PENDING` → `ACCEPTED` (luồng đầy đủ)
- Ép một chuỗi: `CHALLENGE_PENDING` → đổi người → `LIVENESS_FAILED`
- Ép hết giờ thử thách
- Chế độ RANDOM cập nhật tỷ lệ: các lượt nhận diện được thì đi qua `CHALLENGE_PENDING` trước khi `ACCEPTED`

---

## 14. Ngoài phạm vi S-23

- Theo dõi ra/vào (module 02) — đó là S-27, dùng luồng camera khác
- Chỉnh sửa kết quả sau khi ghi nhận — đó là S-25
- Xem hồ sơ khuôn mặt — đó là S-21
