# BƯỚC 5 — Kiểu dữ liệu, hợp đồng API & lớp mock (MSW)

Mục tiêu: frontend chạy đầy đủ mọi luồng **không cần backend**. Khi backend xong, chỉ tắt MSW, không sửa màn hình.

---

## 1. Nguyên tắc

- Hợp đồng API ở file này là **bản cam kết** giữa FE và BE. Backend sau này phải theo, không phải FE chạy theo backend.
- Mỗi endpoint định nghĩa bằng **Zod schema**, kiểu TS suy ra bằng `z.infer`. Không khai báo hai lần.
- Mock dùng **MSW**, chỉ bật khi `import.meta.env.DEV` và cờ `VITE_USE_MOCK=true`.
- Mock phải trả cả **ca thất bại**, không chỉ ca đẹp. Màn hình nào cũng phải xem được trạng thái lỗi và rỗng.

---

## 2. Mô hình dữ liệu

Đặt trong `src/shared/types/` hoặc schema theo feature. Tên trường dùng `camelCase` ở FE; nếu backend trả `snake_case` thì đổi tại lớp API, không để lẫn lộn trong component.

```ts
// Người dùng
User { id, fullName, email, role: Role, isActive: boolean, createdAt }
Student { id, studentCode, fullName, email }
Lecturer { id, fullName, email }

// Lớp học phần
ClassSection {
  id, code,            // VD: "CNTT2024.01"
  name,                // "Nhập môn Trí tuệ nhân tạo"
  credits: number,
  lecturerId | null, lecturerName | null,
  studentCount: number,
  totalPeriods: number,        // tổng số tiết học phần
  absenceThresholdPercent: number  // BR-09, tham số cấu hình, mặc định 20
}

// Buổi học
Session {
  id, classSectionId, classSectionCode, classSectionName,
  periods: number,             // số tiết buổi này (3-5)
  status: SessionStatus,       // OPEN | CLOSED | CONFIRMED
  presenceTrackingEnabled: boolean,  // BR-25, mặc định false
  openedAt, closedAt | null, confirmedAt | null,
  stats: { total, present, absent, byFace, byManual }
}

// Kết quả điểm danh
AttendanceRecord {
  id, sessionId, studentId, studentCode, fullName,
  status: 'PRESENT' | 'ABSENT',
  source: AttendanceSource | null,     // FACE | MANUAL, null khi chưa điểm danh
  manualReason: ManualReason | null,   // bắt buộc khi source = MANUAL
  reasonNote: string | null,
  absentPeriods: number,               // 0..session.periods, BR-08
  excused: boolean,                    // BR-10
  similarityScore: number | null,      // null khi MANUAL
  livenessPassed: boolean | null,
  recordedAt | null,
  hasCorrections: boolean,             // để hiện icon lịch sử sửa
  presenceMinutes: number | null       // thời lượng có mặt ước tính
}

AttendanceChange {
  id, recordId, field, oldValue, newValue, reason, changedByName, changedAt
}

// Hồ sơ khuôn mặt — KHÔNG có ảnh, KHÔNG có embedding
FaceProfile {
  studentId, studentCode, fullName,
  status: FaceProfileStatus,   // NOT_ENROLLED | PENDING | ACTIVE | DISABLED | REPLACED
  version: number,
  updatedAt | null,
  verifiedByName: string | null,
  hasConsent: boolean          // BR-11
}

// Module ra/vào
PresenceEvent {
  id, sessionId, studentId, studentCode, fullName,
  eventType: 'ENTER' | 'EXIT',
  occurredAt, confidence: number | null,
  source: 'AUTO' | 'MANUAL', corrected: boolean
}
PresenceInterval { studentId, startedAt, endedAt, durationSeconds, closedBy: 'EVENT' | 'SESSION_CLOSE' }
RoomCameraConfig { roomId, cameraSource, linePoints: [{x,y},{x,y}], insideSide: 'ABOVE'|'BELOW' }

// Nhật ký
AuditLog {
  id, actorName, actorRole, action, targetType, targetId, targetLabel,
  reason: string | null, createdAt
}
```

---

## 3. Quy ước chung của API

**Phân trang** — mọi endpoint danh sách:
```ts
{ items: T[], total: number, page: number, pageSize: number }
```
Tham số: `?page=1&pageSize=20&search=&sort=field:asc`

**Lỗi** — mọi mã 4xx/5xx:
```ts
{ code: 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION_ERROR' | 'SESSION_CLOSED' | ...,
  message: string,          // tiếng Việt, hiện thẳng cho người dùng
  details?: Record<string, string> }  // lỗi theo từng trường của form
```
Mã HTTP: 400 sai dữ liệu · 401 hết phiên · 403 sai quyền · 404 không thấy · 409 xung đột trạng thái · 422 vi phạm quy tắc nghiệp vụ.

**Thời gian**: ISO 8601 có múi giờ. FE hiển thị bằng Day.js, không tự cộng trừ giờ.

---

## 4. Hợp đồng endpoint

### Xác thực
| Method | Path | Ghi chú |
|---|---|---|
| POST | `/auth/login` | `{email, password}` → `{accessToken, user}`, refresh token đặt ở cookie |
| POST | `/auth/refresh` | Không body, đọc cookie → `{accessToken, user}` |
| POST | `/auth/logout` | Xóa cookie |
| GET | `/auth/me` | → `User` |
| POST | `/auth/change-password` | `{currentPassword, newPassword}` |

### Admin
| Method | Path |
|---|---|
| GET/POST/PATCH | `/users`, `/users/:id` |
| POST | `/users/:id/lock`, `/users/:id/reset-password` |
| GET/POST/PATCH | `/class-sections`, `/class-sections/:id` |
| GET | `/class-sections/:id/students` |
| POST | `/imports/students/preview` → `{rows, errors: [{row, column, message}]}` |
| POST | `/imports/students/commit` |
| PUT | `/class-sections/:id/lecturer` |
| GET | `/face-profiles?classSectionId=&status=` |
| POST | `/face-profiles/:studentId/disable` — bắt buộc `{reason}` |
| DELETE | `/face-profiles/:studentId` — bắt buộc `{reason}` |
| GET | `/audit-logs?actorRole=&action=&from=&to=` |

### Giảng viên
| Method | Path | Ghi chú |
|---|---|---|
| GET | `/lecturer/class-sections` | Chỉ lớp được phân công |
| POST | `/sessions` | `{classSectionId, periods, presenceTrackingEnabled}` → `Session` |
| GET | `/sessions/:id` | |
| GET | `/sessions/:id/attendance` | → `AttendanceRecord[]` |
| POST | `/sessions/:id/recognize` | `{imageBase64}` → kết quả nhận diện, xem mục 5 |
| POST | `/sessions/:id/attendance/manual` | `{studentId, manualReason, reasonNote}` |
| POST | `/sessions/:id/close` | |
| POST | `/sessions/:id/confirm` | `{records: [{studentId, absentPeriods, excused}]}` |
| PATCH | `/attendance/:recordId` | `{...thay đổi, reason}` — thiếu `reason` thì 422 |
| GET | `/attendance/:recordId/changes` | → `AttendanceChange[]` |
| GET | `/sessions/:id/presence` | → `{events, intervals}` |
| PATCH/DELETE | `/presence-events/:id` | bắt buộc `{reason}` |
| GET | `/face-profiles?classSectionId=` | Chỉ trạng thái |
| POST | `/enrollment/capture` | `{studentId, imageBase64}` → `{quality, message}` |
| POST | `/enrollment/confirm` | `{studentId}` → kích hoạt hồ sơ |
| GET/PUT | `/rooms/:roomId/camera-config` |
| GET | `/reports/attendance?classSectionId=` |
| GET | `/reports/attendance/export?classSectionId=` → file |

### Sinh viên
| Method | Path |
|---|---|
| GET | `/me/attendance?classSectionId=` |
| GET | `/me/sessions/:id` |
| GET | `/me/face-profile` |

---

## 5. Endpoint nhận diện — thiết kế quan trọng nhất

`POST /sessions/:id/recognize` trả về:
```ts
{
  outcome: 'ACCEPTED' | 'ALREADY_RECORDED' | 'NO_FACE' | 'LIVENESS_FAILED'
         | 'LOW_CONFIDENCE' | 'NOT_IN_CLASS',
  student: { id, studentCode, fullName } | null,   // chỉ khi ACCEPTED hoặc ALREADY_RECORDED
  similarityScore: number | null,
  livenessPassed: boolean | null,
  latencyMs: number,
  message: string   // tiếng Việt, hiện lên màn hình cho GV đọc
}
```

**FE không bao giờ gửi `studentId` lên endpoint này.** Danh tính chỉ do backend quyết định (CLAUDE.md mục 6).

### Bộ chuyển kịch bản (chỉ có ở môi trường dev)
Màn hình S-23 cần thử đủ 6 `outcome` mà chưa có model AI nào. Mock đặt một `<Select>` nhỏ ở góc màn hình (chỉ hiện khi `import.meta.env.DEV`) để ép mock trả về đúng outcome mong muốn, cộng thêm chế độ `RANDOM` mô phỏng thực tế: 70% ACCEPTED, 10% LOW_CONFIDENCE, 10% NO_FACE, 5% LIVENESS_FAILED, 5% NOT_IN_CLASS.

Mock trả về sau độ trễ **400–900ms ngẫu nhiên**, để thấy được trạng thái chờ đúng như thật.

---

## 6. Thay phần vá tạm của bước 3

Trong `main.tsx`, thay `setBootstrapped()` vô điều kiện bằng:
```
hadSession() === false  → setBootstrapped()
hadSession() === true   → gọi POST /auth/refresh
                          thành công → setSession(user, accessToken)
                          thất bại   → clearSession()
```

Interceptor 401 trong `axiosClient.ts`:
- Gọi `/auth/refresh` **một lần duy nhất**, các request 401 khác trong lúc đó xếp hàng chờ kết quả (tránh gọi refresh 5 lần song song).
- Refresh thành công → phát lại request cũ. Thất bại → `clearSession()` + chuyển về `/login`.
- Riêng chính `/auth/refresh` bị 401 thì **không** gọi refresh tiếp, tránh lặp vô hạn.

Xóa 3 nút đăng nhập giả lập ở `LoginPage`, thay bằng form email + mật khẩu thật (bước 6). Tài khoản mock in sẵn ngay dưới form, chỉ hiện ở môi trường dev.

---

## 7. Dữ liệu mẫu (`src/mocks/data/`)

Tên giả, MSSV giả. **Không dùng dữ liệu sinh viên thật.**
- 3 tài khoản: `admin@dau.edu.vn`, `gv.nguyen@dau.edu.vn`, `sv.2100000001@dau.edu.vn`, mật khẩu chung `123456`
- 2 giảng viên, 4 lớp học phần (2 lớp của GV đang đăng nhập), sĩ số 12, 40, 63, 88 — để kiểm tra bảng với lớp đông
- 45 sinh viên, trạng thái hồ sơ khuôn mặt trộn đủ 5 loại, trong đó có vài SV `hasConsent: false`
- 6 buổi: 1 OPEN, 3 CONFIRMED, 1 CLOSED chưa xác nhận, 1 buổi bật theo dõi ra/vào có sẵn sự kiện
- Kết quả điểm danh trộn nguồn FACE và MANUAL, có ít nhất 2 bản ghi đã bị sửa (để hiện lịch sử thay đổi)
- 1 lớp có SV vượt ngưỡng vắng 20%, để thử cảnh báo
- 30 dòng audit log
- **1 lớp không có sinh viên nào và 1 lớp chưa có buổi nào** — để kiểm tra trạng thái rỗng

---

## 8. Cấu trúc & quy ước TanStack Query

```
src/mocks/
  browser.ts          setupWorker
  handlers/           auth.ts, admin.ts, lecturer.ts, student.ts
  data/               users.ts, classSections.ts, students.ts, sessions.ts, ...
  utils.ts            delay(), paginate(), errorResponse()
```

Khóa cache đặt theo cấp bậc, khai tập trung trong mỗi feature:
```ts
export const sessionKeys = {
  all: ['sessions'] as const,
  detail: (id: string) => ['sessions', id] as const,
  attendance: (id: string) => ['sessions', id, 'attendance'] as const,
};
```
Sau mutation, `invalidateQueries` đúng khóa liên quan, không `invalidateQueries()` trống.

Khởi động MSW trong `main.tsx`, **phải `await` trước khi render**, nếu không request đầu tiên lọt ra ngoài.

---

## 9. Checklist nghiệm thu bước 5

- [ ] `VITE_USE_MOCK=true` → app chạy đủ, không có request nào ra mạng thật
- [ ] Đăng nhập bằng 3 tài khoản mock, vào đúng khu vực của từng role
- [ ] F5 khi đang đăng nhập → gọi `/auth/refresh`, giữ nguyên phiên, không về `/login`
- [ ] Ép mock trả 401 → tự refresh một lần, phát lại request, không lặp vô hạn
- [ ] Tắt handler của một endpoint → màn hình hiện `ErrorState` kèm nút thử lại, không trắng màn
- [ ] Mở lớp không có sinh viên → hiện `EmptyState`
- [ ] Bộ chuyển kịch bản ép được cả 6 `outcome` của endpoint nhận diện
- [ ] Mọi kiểu dữ liệu suy từ Zod, không khai báo tay, `npm run build` sạch
- [ ] Không file mock nào chứa tên hoặc MSSV thật
- [ ] Commit + push, báo mã commit

---

# Phụ lục A — Quyết định bổ sung 19/09/2026

Chốt sau khi đối chiếu `01_Actors_UseCase_RBAC_v0.3.md` và `02_Module_RaVao_v0.1.md`.
Phụ lục này **ghi đè** phần tương ứng ở mục 2, 4, 7 phía trên.

## A.1 Làm rõ 4 quy tắc nghiệp vụ

| BR | Quyết định |
|---|---|
| **BR-08** `absentPeriods` | Số **nguyên**, `0 <= absentPeriods <= session.periods`. Không có nửa tiết. |
| **BR-09** `absenceThresholdPercent` | Tính trên **tổng tiết học phần** (`classSection.totalPeriods`), **không** phải tổng tiết đã diễn ra. Chỉ **ADMIN** sửa được, nằm trong màn hình quản lý lớp học phần. Hệ thống **chỉ cảnh báo**, không tự kết luận cấm thi. |
| **BR-10** `excused` | Vắng có phép **vẫn tính** vào tổng tiết vắng và **vẫn tính** vào ngưỡng. Không có trường đính kèm minh chứng — duyệt giấy phép làm ngoài hệ thống. Màn hình thống kê hiện **2 số**: tổng tiết vắng, trong đó có phép bao nhiêu. |
| **BR-11** `hasConsent` | `hasConsent = false` thì **không được** `ACTIVE`. `POST /enrollment/confirm` trả **422 `BUSINESS_RULE_VIOLATION`**. Rút đồng ý → xóa embedding → `status` về `NOT_ENROLLED`. |

> ⚠️ **BR-09 và BR-10 mang nhãn `[XM]`** (chưa đối chiếu văn bản của trường).
> Bắt buộc để dạng **tham số cấu hình**, không hard-code trong logic.

## A.2 Bốn mâu thuẫn đã xử lý

**1. `PresenceEvent` — STEP5 mục 2 sai, file 02 đúng.**
`studentId`, `studentCode`, `fullName` đều **nullable**, theo BR-23: track không định danh được thì không lưu định danh.

**2. Số lớp học phần: 4 → 5.** Sĩ số `0, 12, 40, 63, 88`. Lớp sĩ số 0 để thử trạng thái rỗng; **lớp 12 chưa có buổi nào**.

**3. Pool sinh viên: 60 SV riêng biệt**, dùng chéo giữa các lớp cho đủ suất. Đúng thực tế vì một SV học nhiều học phần. **Bỏ con số 45** ở mục 7.

**4. Enum.** Thêm cả 4 vào CLAUDE.md mục 5:

| Enum | Giá trị |
|---|---|
| `ATTENDANCE_STATUS` | `PRESENT` \| `ABSENT` |
| `PRESENCE_EVENT_ORIGIN` | `AUTO` \| `MANUAL` |
| `INTERVAL_CLOSED_BY` | `EVENT` \| `SESSION_CLOSE` |
| `RECOGNIZE_OUTCOME` | 6 giá trị ở mục 5 |

Hai lần đổi tên để tránh va chạm:
- `PRESENCE_EVENT` → **`PRESENCE_EVENT_TYPE`** (không va với kiểu đối tượng `PresenceEvent`)
- Trường `PresenceEvent.source` → **`PresenceEvent.origin`** (không va với `ATTENDANCE_SOURCE = FACE | MANUAL`)

`02_Module_RaVao_v0.1.md` mục 6 đã sửa cho khớp — xem mục 12 của file đó.

## A.3 Chín bổ sung vào mô hình dữ liệu và endpoint

| # | Bổ sung | Căn cứ |
|---|---|---|
| 5 | `PresenceEvent.trackId` (nullable) | File 02 mục 6 |
| 6 | `PresenceInterval.sessionId` | File 02 mục 6 |
| 7 | Kiểu mới `PresenceSummary { studentId, presenceMinutes, correctedEventCount, isEstimated }`. `GET /sessions/:id/presence` trả thêm `summary[]` | **BR-29** |
| 8 | Kiểu mới `PresenceEventChange` + endpoint `GET /presence-events/:id/changes` | **BR-28** |
| 9 | `RoomCameraConfig.awayAlertMinutes` (nullable) | **UC-25** (Should) — tạo trường trước, màn hình làm sau nếu kịp |
| 10 | `RoomCameraConfig.createdBy` | File 02 mục 6 |
| 11 | `Session.roomId` (nullable — buổi không bật theo dõi thì không cần) | Endpoint `/rooms/:roomId/camera-config` |
| 12 | Endpoint mới `PATCH /sessions/:id/presence-tracking` body `{enabled}` | **UC-21** bật/tắt cho buổi đang mở |
| 13 | `unidentifiedTrackCount` trong response `GET /sessions/:id/presence`. Timeline hiện dạng ghi chú nhỏ. **Không kèm bất kỳ định danh nào** | **BR-23** bộ đếm ẩn danh |

## A.4 Tập mã lỗi — đóng, không thêm

```ts
API_ERROR_CODE =
  'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION_ERROR' |
  'SESSION_CLOSED' | 'CONFLICT' | 'BUSINESS_RULE_VIOLATION' | 'INTERNAL_ERROR'
```

Thay cho danh sách bỏ ngỏ `| ...` ở mục 3.

### A.4.1 Mở rộng 22/09/2026 — mã thứ 9

```ts
| 'PASSWORD_CHANGE_REQUIRED'   // HTTP 403
```

Tài khoản đang dùng **mật khẩu tạm** do Admin cấp lại (`User.mustChangePassword = true`).
Mọi endpoint trả mã này, **trừ** bốn đường tối thiểu cần để thoát khỏi trạng thái đó:

| Được phép | Vì sao |
|---|---|
| `GET /auth/me` | Màn hình cần biết mình là ai để hiển thị |
| `POST /auth/change-password` | Chính là lối thoát |
| `POST /auth/logout` | Luôn phải cho phép đi ra |
| `POST /auth/refresh` | Không có nó thì access token hết hạn giữa chừng là kẹt |

**Chặn ở server, không chỉ ở router.** Guard React chỉ là giao diện — người có mật
khẩu tạm mở DevTools gọi thẳng API vẫn phải bị từ chối (CLAUDE.md mục 6:
*"ẩn nút trên UI không phải là phân quyền"*). Chỗ chặn thật nằm trong `guard()`
của lớp mock, chạy trước mọi handler.

### A.17 `PATCH /presence-events/:id` — kiểm dữ liệu và tính lại timeline (25/09/2026)

Nguồn: dựng S-27 (bản tối giản). Mock cũ nhận mọi body, ghi **một** dòng lịch sử kể cả
khi sửa hai trường, và **không** tính lại khoảng có mặt — sửa sự kiện xong timeline và
thời lượng vẫn như cũ.

- **Kiểm hết rồi mới ghi:** `eventType ∈ {ENTER, EXIT}`; `occurredAt` hợp lệ và nằm
  **trong buổi** (từ `openedAt` tới `closedAt`, hoặc tới hiện tại nếu buổi còn mở).
  Không đổi gì → `400`. Có trường `studentId` (gán lại SV) → `400`, chưa hỗ trợ.
- **Mỗi trường đổi một dòng** `PresenceEventChange`, cùng một `changedAt` (BR-28).
- Sự kiện sửa xong: `corrected = true`, `origin = MANUAL`.
- **Tính lại khoảng INSIDE của SV đó** (file 02 mục 3.3): giữ mốc đầu cũ; `EXIT` đóng
  khoảng, `ENTER` mở khoảng mới; còn trong phòng lúc đóng buổi thì đóng tại `closedAt`
  (`SESSION_CLOSE`). `summary` (BR-29) đi theo vì nó tính từ khoảng.
- **Giới hạn có chủ đích:** SV có khoảng đóng vì `TRACKING_OFF` thì **không** tính lại —
  quãng tắt theo dõi không suy ra được từ sự kiện, tính lại là bịa (A.11). Xem TODO.

### A.16 Khối Sinh viên — S-40, S-41, S-42 (25/09/2026)

Nguồn: dựng S-40..S-42 ở chế độ tăng tốc. Mọi mở rộng theo hướng **chặt hơn**; vẫn
không có tham số `studentId` ở bất kỳ endpoint `/me/*` nào (RBAC 4.3).

**1. Mới — `GET /me/class-sections`** → `MyClassSummary[]`

```ts
MyClassSummary {
  classSectionId, code, name, totalPeriods, absenceThresholdPercent,
  sessionsConfirmed, absentPeriods, excusedPeriods, absencePercent,
  exceedsThreshold, absenceLevel: 'SAFE' | 'NEAR' | 'OVER'
}
```

- Lấy **đúng dòng của SV** từ cùng hàm tính báo cáo GV (`buildReport`) — công thức %
  vắng chỉ nằm một chỗ; test kiểm hai phía khớp nhau.
- Chỉ tính buổi **đã xác nhận** (BR-08). BR-09: chỉ cảnh báo.
- `absenceLevel = OVER` theo đúng `exceedsThreshold`.
- `[ĐX]` **Mức "Gần ngưỡng" = từ 75% ngưỡng** (ngưỡng 20% → từ 15%). Con số 75% là đề
  xuất của FE, **chờ quy chế đào tạo**; đổi ở `ABSENCE_NEAR_RATIO` (`mocks/handlers/reports.ts`)
  và backend thật khi có văn bản.
- Nhãn "Trong ngưỡng" dùng tone **trung tính** (chốt 25/09/2026): chỉ Gần / Vượt ngưỡng mang màu.

**2. `GET /me/attendance`** — `session` thêm `classSectionId` (lọc theo lớp bằng id).

**3. `GET /me/sessions/:id`** — thêm `correctedEventCount` (BR-29: thời lượng ước tính
luôn kèm số sự kiện GV đã hiệu chỉnh, của **chính SV đó**). Buổi không có bản ghi của SV
→ **404** (không lộ buổi có tồn tại hay không).

### A.15 `PUT /rooms/:roomId/camera-config` — kiểm dữ liệu, máy chủ gán `createdBy` (25/09/2026)

Nguồn: dựng S-30. Endpoint đã có từ mục 3; mock cũ nhận mọi body và trải `...body` **sau**
`createdBy`, nên body ghi đè được cả `createdBy` lẫn `roomId`.

**Body — `.strict()`:** chỉ `cameraSource`, `linePoints`, `insideSide`, `awayAlertMinutes`.
Trường lạ (kể cả `roomId`, `createdBy`) → `400`. `roomId` lấy từ đường dẫn, `createdBy`
từ người đăng nhập.

| Trường | Ràng buộc | Mã lỗi trong `details` |
|---|---|---|
| `cameraSource` | chuỗi, trim, 1–500 ký tự | `cameraSource` |
| `linePoints` | 2 điểm, `x, y ∈ [0, 1]`, dài ≥ 0.15 khung, **không dốc quá 45°** | `linePoints` = `TOO_SHORT` / `TOO_STEEP` |
| `insideSide` | `ABOVE` \| `BELOW` | `insideSide` |
| `awayAlertMinutes` | số nguyên 1–240 hoặc `null` (tắt) | `awayAlertMinutes` |

- **Vì sao chặn vạch dốc quá 45°.** `insideSide` chỉ có `ABOVE/BELOW`; vạch gần thẳng
  đứng thì "trên/dưới" không còn nghĩa — hai phía của nó là trái/phải. `[ĐX]` Nếu phòng
  thật có camera đặt nghiêng khiến khung cửa đứng dọc trong hình, cần đổi hợp đồng sang
  phía theo **chiều của vạch** (`LEFT_OF_AB` / `RIGHT_OF_AB`) — chờ PoC-03.
- `MIN_LINE_LENGTH = 0.15` là giá trị khởi điểm, chỉnh sau PoC-03.
- Định nghĩa "vạch hợp lệ" nằm **một chỗ** (`shared/utils/virtualLine.ts`), FE và mock
  dùng chung — cùng lối với `CENTER_ZONE` của S-23.
- `ADMIN` đọc được (`GET`), **không** ghi (`PUT` → 403). `STUDENT` → 403 cả hai.
- `GET` phòng chưa có cấu hình → `404`; S-30 coi đó là trạng thái **rỗng** (form mặc
  định để tạo mới), không phải lỗi.

**Bổ sung cùng ngày (chốt 25/09/2026):**

- **`GET /rooms`** → `Room[] = { roomId, name, hasCameraConfig }`. `LECTURER`, `ADMIN`.
  S-22 và S-30 dùng ô chọn thay ô gõ; S-22 khóa phòng `hasCameraConfig = false`.
- **`PUT` phòng không có trong danh sách → `404`.**
- **`PUT` khi phòng đang được theo dõi → `409 CONFLICT`.** "Đang theo dõi" = có buổi
  `OPEN` với `presenceTrackingEnabled = true` và `roomId` là phòng đó. Đổi vạch giữa buổi
  làm sự kiện trước và sau không cùng chuẩn. Tắt theo dõi hoặc đóng buổi rồi mới sửa.
- Ảnh chụp camera và tách mật khẩu camera: việc của backend (TODO BE-S30a, BE-S30b).

### A.14 S-25 — xác nhận và sửa sau xác nhận (25/09/2026)

Nguồn: phản hồi duyệt S-25, 25/09/2026.

**1. `POST /sessions/:id/confirm` — phải đủ cả danh sách buổi** `[CHỐT]`

`records` phải có **mỗi SV của buổi đúng một dòng**. Thiếu, lạ (không thuộc buổi) hay trùng
→ `400 VALIDATION_ERROR`, thông điệp nêu số thiếu / lạ / trùng. Trước đây SV thiếu bị bỏ
qua và giữ `absentPeriods = 0` — SV vắng mà GV quên nhập vẫn được chốt "vắng 0 tiết".

**2. `PATCH /attendance/:recordId` — hai trường mới, mỗi trường chỉ hợp lệ đúng một ca** `[CHỐT]`

```ts
PatchAttendanceRequest {
  status?, absentPeriods?, excused?, reason,
  manualReason?: ManualReason,              // mới
  faceCorrectionKind?: FaceCorrectionKind,  // mới
}
FACE_CORRECTION_KIND = 'MISIDENTIFIED' | 'LEFT_AFTER_CHECKIN' | 'OTHER'
```

| Ca | Bắt buộc | Kết quả |
|---|---|---|
| `ABSENT → PRESENT`, bản ghi chưa có nguồn | `manualReason` (1 trong 6) | `source = MANUAL`, `manualReason` = đúng giá trị GV chọn, `reasonNote` = lý do |
| `PRESENT → ABSENT`, `source = FACE` | `faceCorrectionKind` | Giữ `source = FACE` (dấu vết hệ thống đã ghi rồi GV sửa lại) |
| Mọi ca khác | — | Gửi một trong hai trường trên → `400` |

- **Không tự gán `MANUAL_CHOICE`.** Tự gán làm lệch `manualByReason` của NFR-01.
- Gửi trường ở sai ca bị **từ chối**, không lặng lẽ bỏ qua: không để một con số FA được
  bịa cho bản ghi không phải khuôn mặt.
- Kiểm hết rồi mới ghi: bị từ chối thì bản ghi nguyên vẹn, không có dòng lịch sử nào.

**3. `AttendanceChange.faceCorrectionKind`** — `FaceCorrectionKind | null`. Chỉ có trên
dòng `field = 'status'` của lần sửa `PRESENT → ABSENT` với bản ghi `FACE`; mọi dòng khác
`null`. Lưu thành **trường riêng**, không chỉ nằm trong chữ lý do. Các dòng của cùng một
lần sửa mang **cùng một `changedAt`**. Lần sửa thành thủ công ghi thêm dòng
`field = 'manualReason'` (`null → <giá trị>`).

**4. `AttendanceReportSummary.faceFalseAcceptCount`** — số dòng `status` mang
`MISIDENTIFIED` của các bản ghi trong phạm vi báo cáo (buổi đã xác nhận).

- Lý do: "nhận nhầm người" là ca FA thực địa (file 01 mục 6.4) — ca nguy hiểm nhất, tỷ lệ
  thủ công không bắt được. Đây là nguồn số liệu duy nhất cho nó ở lớp B.
- **Chỉ là số GV phát hiện.** Ca nhận nhầm mà GV không phát hiện không nằm ở đây — báo
  cáo đánh giá phải ghi rõ giới hạn này.

**5. `GET /sessions/:id/presence` — `summary` tính từ dữ liệu của đúng buổi đó**

Mock cũ trả một bảng tổng kết tính sẵn lúc nạp seed: hiệu chỉnh sự kiện xong thì
`correctedEventCount` đứng yên. Giờ tính lại mỗi lần gọi từ `events` và `intervals` của
buổi; khoảng còn mở tính tới thời điểm gọi. S-25 đọc cột "Thời lượng có mặt (ước tính)"
từ đây (BR-29), **không** dùng để điền sẵn số tiết vắng (BR-24).

### A.13 `POST /sessions/:id/recognize` — hai pha: so khớp → thử thách → ghi nhận (24/09/2026)

Nguồn: `docs/S23_spec.md` mục 6 (chốt 23/09/2026). **Thay thế** cách gộp liveness và so
khớp trong một lượt của A.8. Giữ nguyên **một endpoint**, nên vòng lặp một-request-tại-
một-thời-điểm (CLAUDE.md §7) không đổi.

**Request**

```ts
POST /sessions/:id/recognize
{ imageBase64: string, challengeId?: string }
```

- Không có `challengeId` → **pha 1**, nhận diện.
- Có `challengeId` → **pha 2**, khung hình thuộc thử thách đang diễn ra.
- `challengeId` **không phải** `studentId`. FE không biết ứng viên là ai (CLAUDE.md §6).

**Response — bổ sung**

```ts
outcome: ... | 'CHALLENGE_PENDING' | 'MULTIPLE_FACES'
challenge: {
  challengeId: string,
  type: 'BLINK' | 'TURN_LEFT' | 'TURN_RIGHT',   // máy chủ chọn ngẫu nhiên
  expiresAt: string,                             // ISO, mặc định 5 giây
  candidate: { fullName: string, maskedCode: string }
} | null                                         // chỉ có khi CHALLENGE_PENDING
```

| Pha | Kết quả có thể | Tạo bản ghi? |
| --- | --- | --- |
| 1 | `NO_FACE` · `MULTIPLE_FACES` · `LOW_CONFIDENCE` · `NOT_IN_CLASS` · `ALREADY_RECORDED` · `CHALLENGE_PENDING` | **Không bao giờ** |
| 2 | `CHALLENGE_PENDING` (cùng mã — chưa làm thử thách) · `ACCEPTED` · `LIVENESS_FAILED` | Chỉ `ACCEPTED` |

**Ràng buộc — kiểm ở tầng schema và có test riêng:**

1. `CHALLENGE_PENDING` **không tạo bản ghi**. Chỉ `ACCEPTED` ghi nhận (BR-04). Pha 1
   không bao giờ trả `ACCEPTED`.
2. `candidate` **chỉ** có `fullName` và `maskedCode`. Không `studentId`, không `record`.
   `challengeCandidateSchema` dùng `.strict()`: có thêm trường là parse hỏng — mặc định
   Zod **lặng lẽ bỏ** trường lạ, nên một máy chủ lộ `studentId` sẽ không bao giờ bị phát
   hiện ở FE.
3. **Kiểm tra danh tính liên tục.** Mọi khung kèm `challengeId` đều so khớp lại; khuôn
   mặt không còn là ứng viên ban đầu → `LIVENESS_FAILED`, hủy thử thách. Không có bước
   này, một người thật đứng chớp mắt thay cho tấm ảnh của người khác vừa được so khớp là
   qua được.
4. Hết hạn → `LIVENESS_FAILED`.
5. `challengeId` **dùng một lần**, **gắn với một buổi**. Dùng của buổi khác → **422**.
6. `challenge !== null` **đúng bằng** `outcome === CHALLENGE_PENDING`.

**Ba điểm đặc tả chưa nói, mock đã chọn — ĐÃ DUYỆT 24/09/2026** (cùng hai điểm về che MSSV ≤ 2 ký tự và thời gian giữ banner ở reducer):

| # | Chỗ trống | Mock đang làm | Lý do |
| --- | --- | --- | --- |
| 1 | `challengeId` **đã dùng** hoặc **không tồn tại** (cùng buổi) | **422**, như buổi khác | Vòng lặp FE bỏ thử thách ngay khi nhận kết quả cuối, nên mã cũ chỉ đến từ client lỗi hoặc cố tình |
| 2 | Tỷ lệ chế độ `RANDOM` | Pha 1: khớp 70 · thấp 10 · không mặt 10 · **nhiều mặt 5** · lớp khác 5. Pha 2: làm đúng 85 · chưa làm 10 · đổi người 5 | Giữ hình dạng 70/10/10/5/5 của STEP5 §5; ô `LIVENESS_FAILED` 5% của pha 1 chuyển thành `MULTIPLE_FACES` vì liveness giờ chỉ còn ở pha 2 |
| 3 | Mất mặt trong lúc thử thách (vd. SV cúi xuống) | Không mô phỏng riêng; mock chỉ có "vẫn là ứng viên" hoặc "người khác" | Để backend thật quyết — model có thể chịu được mất mặt vài khung |

**Mock tách hai việc.** Kịch bản dev quyết định *mô hình nhìn thấy gì* (một mặt khớp SV
X, hai mặt, người khác bước vào giữa thử thách…); handler quyết định *máy chủ làm gì* với
cái nhìn thấy đó. Kịch bản đổi người đưa vào **đúng một người khác** — chỉ có handler mới
được quyền từ chối. Nhờ vậy kiểm ngược "bỏ kiểm tra danh tính liên tục" mới có nghĩa.

---

### A.12 Đăng ký khuôn mặt — `capture` / `confirm` đi đúng máy trạng thái UC-14 (24/09/2026)

Mock trước đây để lọt năm chỗ, đều trái với quy tắc **đã chốt**:

| # | Lỗ hổng cũ | Quy tắc bị vi phạm |
| --- | --- | --- |
| 1 | `confirm` kích hoạt được khi **chưa chụp lần nào** | BR-14 — chỉ `ACTIVE` sau khi GV xác nhận một lần chụp trực tiếp |
| 2 | Ảnh **không đạt** vẫn xác nhận được | UC-14 ngoại lệ — chất lượng không đạt thì không tạo hồ sơ `ACTIVE` |
| 3 | `capture` nhận ảnh của SV **chưa đồng ý** | UC-14 bước 2 — chặn *trước* khi chụp. Ở hệ thống thật, nhận ảnh là đã tạo embedding |
| 4 | Không kiểm phạm vi — GV bất kỳ chụp/kích hoạt SV bất kỳ | RBAC 4.2 — 🔸 SV lớp phụ trách |
| 5 | Cảnh báo trùng BR-20 gán `sameClass` **ngẫu nhiên, độc lập** với SV được chọn | BR-20 + RBAC 4.2 — có thể trả `sameClass: true` kèm tên SV **lớp khác** |

**Máy trạng thái sau khi sửa.**

| Trạng thái hồ sơ | `capture` đạt | `capture` không đạt | `confirm` |
| --- | --- | --- | --- |
| `NOT_ENROLLED`, `REPLACED` | → `PENDING`, ghi ảnh chờ | giữ nguyên, **xóa** ảnh chờ | cần ảnh chờ |
| `PENDING` | giữ `PENDING`, ghi ảnh chờ mới | **xóa** ảnh chờ | cần ảnh chờ |
| `ACTIVE` (UC-18) | **giữ `ACTIVE`**, ghi ảnh chờ | xóa ảnh chờ | `ACTIVE`, `version + 1` |
| `DISABLED` | **422** | 422 | — |
| chưa đồng ý | **422** (BR-11) | 422 | 422 |

"Ảnh chờ" nằm ở `db.pendingCaptures` (khóa `studentId`), **chỉ** lưu điểm chất lượng,
ai chụp, lúc nào — **không lưu ảnh** (BR-13).

**Ba quyết định nằm ngoài chữ của quy tắc — ĐÃ DUYỆT 24/09/2026:**

1. **`DISABLED` chặn đăng ký lại.** Quản trị viên vô hiệu hóa vì sự cố (BR-13); để GV
   đăng ký lại ngay là vượt qua quyết định đó. Đường đúng: quản trị viên xóa hồ sơ
   (về `NOT_ENROLLED`) rồi GV mới đăng ký.
2. **Hồ sơ `PENDING` có sẵn trong seed vẫn phải chụp lại.** Chụp cách đây nhiều ngày,
   người đứng trước GV hôm nay chưa chắc là người đó — xác nhận phải gắn với một lần
   chụp GV vừa giám sát.
3. **Ảnh trượt sau một ảnh đạt thì xóa ảnh đạt cũ.** Cùng lý do: xác nhận gắn với lần
   chụp **gần nhất**.

**Kịch bản ép được** (widget dev, chỉ ở DEV): đạt · không đạt · trùng cùng lớp ·
trùng lớp khác · ngẫu nhiên.

---

### A.10 Endpoint mới — `GET /class-sections/:id/sessions` (23/09/2026)

Lịch sử buổi điểm danh của **một lớp**, sắp xếp **mới nhất trước**. Trả mảng `Session[]`.

**Phạm vi.** `ADMIN`, hoặc `LECTURER` **đang phụ trách chính lớp đó**. GV gọi với
lớp không phụ trách → **403** (RBAC 4.1).

**Vì sao cần.** Màn hình **S-21 Chi tiết lớp** phải trả lời hai câu ngay khi mở:
*lớp này đã có những buổi nào* và *có buổi nào đang mở không* (BR-02, quyết định
nút trên đầu trang là "Mở buổi" hay "Vào phiên nhận diện"). Không có endpoint này
thì FE phải tải toàn bộ buổi của mọi lớp rồi tự lọc — vừa thừa dữ liệu, vừa là một
chỗ nữa để rò phạm vi.

**Đặt tên theo lối đã có** `GET /class-sections/:id/students`, không đặt
`GET /sessions?classSectionId=` — trong hợp đồng hiện tại `/sessions` chỉ có `POST`.

---

### A.11 `POST /sessions` — bật theo dõi ra/vào thì phòng phải có cấu hình (23/09/2026)

Bổ sung hai ràng buộc khi `presenceTrackingEnabled = true`:

| Tình huống | Mã | Phản hồi |
| --- | --- | --- |
| Thiếu `roomId` | **400** `VALIDATION_ERROR` | `details.roomId` |
| `roomId` chưa có cấu hình vạch ảo | **422** `BUSINESS_RULE_VIOLATION` | nêu rõ tên phòng |

Và: `presenceTrackingEnabled = false` thì `roomId` **bị bỏ**, luôn lưu `null`.

#### Bật/tắt giữa buổi — `PATCH /sessions/:id/presence-tracking` (bổ sung 23/09/2026)

**Căn cứ (file 02 mục 3.3):** *thời lượng có mặt là tổng các khoảng `INSIDE`, và
hệ thống chỉ được ghi nhận thứ nó thực sự quan sát được. Tính ngược là bịa dữ liệu.*

| Thao tác | Việc phải làm với các khoảng `INSIDE` |
| --- | --- |
| **Tắt** giữa chừng | Mọi khoảng còn mở **đóng ngay tại thời điểm tắt**, `closedBy = TRACKING_OFF`. Không để treo tới lúc đóng buổi. |
| **Bật** giữa chừng | Các SV **đã được điểm danh** mở khoảng **mới**, `startedAt` = thời điểm bật. **Không** tính ngược về đầu buổi. |

**Vì sao tắt phải đóng ngay.** Để khoảng treo tới lúc đóng buổi thì thời lượng
tính ra bao gồm cả quãng thời gian hệ thống **không hề quan sát** — camera đã
ngừng, mà bản ghi vẫn nói sinh viên ở trong phòng suốt. Con số đó không phải ước
tính sai, nó là con số bịa.

**Vì sao bật không tính ngược.** Đối xứng với trên: trước thời điểm bật, module
ra/vào không chạy, nên hệ thống không biết ai ở trong phòng lúc nào. Điền vào
quãng đó là bịa theo chiều ngược lại.

**Lý do đóng khoảng là giá trị thứ ba, không dùng lại `SESSION_CLOSE`.** Buổi vẫn
đang mở; ghi là "đóng buổi học" thì nhật ký nói sai về việc đã xảy ra. Cùng một
nguyên tắc với hai mục trên — hệ thống chỉ được ghi đúng thứ nó quan sát được.

**`roomId` trong `PATCH`.** Body nhận thêm `roomId?: string | null` (schema FE
`togglePresenceTrackingRequestSchema` bổ sung trường này ngày 25/09/2026, khi dựng công tắc
UC-21 ở S-27). Bật giữa buổi
vẫn phải giữ đúng bất biến *theo dõi bật ⇒ phòng đã cấu hình vạch ảo*, nhưng buổi
có thể đã được mở mà không chọn phòng — không cho gửi kèm thì **UC-21 (Must)** trở
thành không dùng được. Khi **tắt**, `roomId` của buổi **giữ nguyên**: các khoảng đã
ghi thuộc về phòng đó, xóa đi là mất dấu vết của chính dữ liệu vừa thu được.

**Đóng buổi cũng đóng khoảng.** `POST /sessions/:id/close` trước đây **không** đóng
các khoảng còn mở, dù file 02 mục 3.3 yêu cầu và enum đã có sẵn giá trị
`SESSION_CLOSE` cho đúng việc đó. Đã sửa cùng lúc — cùng một quy tắc, cùng một hàm.

**Vì sao chặn tại lúc mở buổi.** Không có cấu hình vạch ảo (UC-20) thì module ra/vào
không có gì để chạy: buổi vẫn mở bình thường, nhưng tới khi giảng viên mở **S-27
Timeline ra/vào** thì gặp một timeline rỗng mà không có gì giải thích tại sao — và
lúc đó buổi đã diễn ra xong, không sửa lại được nữa. Chặn sớm, ngay chỗ người dùng
còn đổi được quyết định.

**Vì sao bỏ `roomId` khi tắt.** Lưu một phòng không hề được dùng là đặt sẵn một cái
bẫy cho người đọc dữ liệu sau này: báo cáo sẽ thấy buổi "có phòng" mà không có một
sự kiện ra/vào nào.

---

### A.8 `POST /sessions/:id/recognize` trả thêm `record` (23/09/2026)

Bổ sung một trường vào `RecognizeResponse`:

```ts
RecognizeResponse {
  ...                       // như cũ
  record: AttendanceRecord | null
}
```

| `outcome` | `record` |
| --- | --- |
| `ACCEPTED` | bản ghi **vừa tạo** |
| `ALREADY_RECORDED` | bản ghi **đã có** từ trước |
| 4 outcome còn lại | `null` |

Ràng buộc kiểm ở tầng schema, không chỉ ghi trong tài liệu:
1. `record !== null` **đúng bằng** tập `{ACCEPTED, ALREADY_RECORDED}` — cùng tập với `student`.
2. `record.studentId` phải **trùng** `student.id`.

**Vì sao cần.** Không có trường này thì sau mỗi lượt nhận diện, FE phải gọi lại
`GET /sessions/:id/attendance` để cập nhật bảng. Vòng nhận diện chạy tới **3
lần/giây** — refetch cả bảng theo nhịp đó là tự làm nghẽn chính mình, và bảng sẽ
luôn chậm hơn banner danh tính một nhịp.

Có `record`, FE chèn thẳng vào cache bằng `setQueryData`. **Chỉ `refetch` ở hai
thời điểm: mở màn hình, và đóng buổi.**

**Rủi ro đã lường.** Chèn thẳng vào cache nghĩa là bảng trên màn hình do FE tự
dựng, không phải do máy chủ trả. Nếu `record` sai người thì bảng sai mà **không có
request nào thất bại** — không ai báo lỗi. Vì thế ràng buộc 2 ở trên nằm trong
`recognizeResponseSchema`, và có test riêng cho cả ba nhánh (đúng người, thiếu bản
ghi, bản ghi của người khác).

---

### A.9 Nhịp trả lời riêng của `recognize` (23/09/2026)

Mọi handler mock trễ **400–900ms** để nhìn thấy trạng thái chờ. `recognize` là
**ngoại lệ**: **150ms** mặc định.

Lý do: vòng nhận diện chỉ cho phép **một request chạy tại một thời điểm**, khung
hình đến lúc đang bận thì **bỏ**, không xếp hàng. Ở nhịp 400–900ms thì gần như mọi
khung hình đều rơi vào lúc bận, màn hình không bao giờ hiện được kết quả nào.

Widget dev có chế độ **"Chậm 600ms"** để thử đúng tình huống đè nhau. Test canh độ
trễ đã trừ `recognize` ra và có một test riêng canh chiều ngược lại: `recognize`
phải **dưới** `MOCK_DELAY_MIN_MS`, để không ai vô tình đặt nó trở lại nhịp chung.

---

### A.7 Endpoint mới — `GET /admin/overview` (22/09/2026)

Số liệu tổng hợp cho màn hình **S-10 Tổng quan**. Máy chủ tính sẵn và trả về **một lần**.

```ts
AdminOverview {
  classSectionCount, studentCount,
  faceProfileActiveCount, faceProfileActivePercent,
  openSessionCount,              // BR-02 — mỗi lớp tối đa một buổi OPEN
  overThresholdCount,            // BR-09 — chỉ cảnh báo, không kết luận
  manualRatePercent,             // NFR-01 — toàn trường
  totalStudentSessions, manualStudentSessions,
  generatedAt
}
```

**Vì sao không để trình duyệt tự cộng.** Gọi sáu endpoint rồi cộng ở FE có hai vấn đề: sáu lần gọi là sáu cơ hội lệch nhau (một endpoint trả về trước khi endpoint kia ghi xong), và công thức NFR-01 sẽ tồn tại ở **hai nơi** — trong `reports.ts` của máy chủ và trong màn hình tổng quan — rồi một ngày chúng khác nhau mà không ai biết bên nào đúng.

**Phạm vi.** Chỉ `ADMIN`. Giảng viên gọi trả **403**: đây là số liệu toàn trường, không phải của lớp họ phụ trách.

---

### A.4.2 Hai trường mới trên `User` và `Session` (22/09/2026)

| Trường | Kiểu | Vì sao |
|---|---|---|
| `User.mustChangePassword` | `boolean` | Cờ ép đổi mật khẩu sau khi Admin cấp lại |
| `Session.lecturerId` / `Session.lecturerName` | nullable | Chụp giảng viên **tại lúc mở buổi**. Trước đây `Session` không lưu giảng viên nào, nên đổi phân công là đổi ngược cả lịch sử — buổi tháng trước bỗng mang tên người chưa từng dạy |

### A.4.3 `token_version` — vô hiệu mọi phiên cũ

Đổi mật khẩu **và** Admin cấp lại mật khẩu đều tăng `token_version` của tài khoản
(file 01 mục 5). Access token và refresh token đều mang phiên bản; lệch phiên bản
là hỏng ngay.

Kịch bản bắt buộc chặn: giảng viên đang đăng nhập ở máy văn phòng khoa, Admin cấp
lại mật khẩu vì nghi tài khoản bị lộ. Không có `token_version` thì phiên trên máy
đó vẫn chạy bình thường — đúng thứ thao tác cấp lại sinh ra để ngăn.

## A.5 Kỹ thuật

- `npm i -D msw` — đã chốt sẵn trong CLAUDE.md mục 2, chỉ là STEP3 mục 1 thiếu.
- `.env.development` (`VITE_USE_MOCK=true`, không commit) + `.env.example` (commit).

---

## A.6 Quyết định đợt 2 — 19/09/2026

Chốt sau khi rà `01_Actors_UseCase_RBAC_v0.3.md`. Ghi đè phần tương ứng ở mục 2 và 4.

### A.6.1 BR-20 — cảnh báo trùng hồ sơ khi đăng ký (mức **Should**)

`POST /enrollment/capture` trả thêm:

```ts
duplicateWarning: {
  similarity: number,
  sameClass: boolean,
  studentCode: string | null,
  fullName: string | null,
} | null
```

**Quy tắc quyền riêng tư — bắt buộc:**

| Trùng với | `sameClass` | `studentCode` / `fullName` | Thông điệp |
|---|---|---|---|
| SV **trong** lớp GV phụ trách | `true` | **Trả về** | Nêu rõ trùng với ai |
| SV **lớp khác** | `false` | **Phải `null`** | "Trùng với một hồ sơ đã có trong hệ thống, liên hệ quản trị viên" |

GV không có quyền xem sinh viên lớp khác (file 01 mục 4.2). Không được rò danh tính qua đường này.
Ràng buộc đã mã hóa thành `.refine()` trong `faceProfile.ts`, không phải comment.

Dù có cảnh báo hay không, `/enrollment/confirm` **vẫn phải do GV bấm** — hệ thống không tự kích hoạt.

### A.6.2 `/enrollment/confirm` — bỏ `reason`, thêm `identityVerified`

```ts
POST /enrollment/confirm  body { studentId: string, identityVerified: boolean }
```

`identityVerified` = GV khẳng định đã đối chiếu thẻ sinh viên (**BR-14**). `false` → **422**.

**Lý do bỏ `reason`:** ma trận RBAC ban đầu đánh thao tác này là 📝 (bắt buộc lý do). Nhưng một lớp
40 sinh viên là 40 lần xác nhận; bắt gõ lý do mỗi lần thì GV sẽ gõ bừa và log mất giá trị — đúng
thứ Audit Log sinh ra để tránh. Audit Log vẫn ghi đầy đủ. File 01 mục 4.2 đã sửa.

### A.6.3 Báo cáo — chuyển ra khối dùng chung

`GET /reports/attendance` và `GET /reports/attendance/export` **không còn** thuộc riêng khối Giảng viên.

| Role | `classSectionId` | Phạm vi |
|---|---|---|
| Admin | **Tùy chọn** | Không truyền thì lấy toàn trường |
| Giảng viên | **Bắt buộc** | Chỉ lớp được phân công; sai → **403** |

`GET /reports/attendance` → `{ summary, rows }`

```ts
AttendanceReportRow {
  studentId, studentCode, fullName,
  sessionsTotal, presentCount, absentCount,
  absentPeriods, excusedPeriods,      // BR-10: hiện 2 số
  absencePercent,                      // absentPeriods / classSection.totalPeriods
  exceedsThreshold: boolean,           // BR-09, chỉ cảnh báo
  byFaceCount, byManualCount
}

AttendanceReportSummary {
  classSectionCode, classSectionName, totalPeriods, absenceThresholdPercent,
  generatedAt,
  totalStudentSessions, manualStudentSessions, manualRatePercent,
  manualByReason: Record<ManualReason, number>
}
```

**Công thức NFR-01 (file 01 mục 6.3)** — ghi thành comment trong schema:

```
manualRatePercent = manualStudentSessions / totalStudentSessions * 100
```

- Đơn vị là **cặp (sinh viên, buổi)**. Một SV trong một buổi đếm **đúng một lần**, dù thử nhiều lượt.
- SV **vắng hoàn toàn**, không tham gia điểm danh: **không** vào mẫu số.
- 20% là **tín hiệu cần phân tích**, không tự kết luận.

### A.6.4 `MANUAL_REASON` — 6 giá trị `[CHỐT]`

```ts
MANUAL_REASON =
  'RECOGNITION_FAILED' | 'LIVENESS_FAILED' | 'CAMERA_ERROR' |
  'NOT_ENROLLED' | 'PROFILE_DISABLED' | 'MANUAL_CHOICE'
```

Duyệt cả 2 đề xuất `[ĐX]` ở file 01 mục 6.3. Tách `LIVENESS_FAILED` khỏi `RECOGNITION_FAILED` là
dữ liệu cần cho chương thực nghiệm: thất bại do liveness hay do model là hai hướng cải thiện khác nhau.

### A.6.5 Thống nhất tên `LIVENESS_FAILED`

File 01 mục 6.2 (`recognition_attempts.decision`) đã đổi `LIVENESS_FAIL` → `LIVENESS_FAILED`.

### A.6.6 `PresenceInterval` — mục 2 sai, đã sửa

`endedAt`, `durationSeconds`, `closedBy` đều **nullable**. Buổi đang `OPEN` chắc chắn có khoảng
chưa đóng; file 02 mục 3.3 nói khoảng còn mở chỉ kết thúc khi GV đóng buổi.
