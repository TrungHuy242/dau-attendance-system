# CLAUDE.md — Frontend hệ thống điểm danh khuôn mặt DAU

---

## 1. Bối cảnh

Đồ án tốt nghiệp, làm một mình, hạn Code Freeze 01/11/2026. Hệ thống điểm danh bằng nhận diện khuôn mặt cho Trường Đại học Kiến trúc Đà Nẵng, kèm module theo dõi ra/vào để ước lượng thời lượng có mặt.

Backend: FastAPI + PostgreSQL (làm sau). Frontend chạy trên **mock API (MSW)** trước.

3 role: `ADMIN`, `LECTURER`, `STUDENT`.

Ưu tiên: **chạy được và demo được** hơn là hoàn hảo. Không thêm tính năng ngoài danh sách màn hình đã chốt.

---

## 2. Stack đã chốt — không thay thế

| Nhóm         | Thư viện                                        |
| ------------ | ----------------------------------------------- |
| Nền          | React 18 + TypeScript (strict) + Vite           |
| UI           | **Ant Design v5** (`antd`, `@ant-design/icons`) |
| Routing      | React Router v6                                 |
| Server state | TanStack Query v5                               |
| Client state | Zustand (chỉ auth + phiên điểm danh đang chạy)  |
| Form         | React Hook Form + Zod                           |
| HTTP         | Axios + interceptor                             |
| Biểu đồ      | Recharts                                        |
| Ngày giờ     | Day.js                                          |
| Mock API     | MSW                                             |
| Test         | Vitest cho hàm logic (`npm test`) · Playwright 1.62.1 kiểm giao diện trên dev server (`npm run e2e`, script Node thuần trong `frontend/e2e/`, không dùng `@playwright/test`) |
| Dev HTTPS    | vite-plugin-mkcert                              |

**Không** thêm thư viện khác nếu chưa hỏi. Không dùng Tailwind (đã chọn AntD). Không Redux. Không styled-components — dùng CSS Module cho style riêng, còn lại dùng props của AntD.

---

## 3. Cấu trúc thư mục

```
src/
  main.tsx
  app/            router.tsx, providers.tsx, guards.tsx
  shared/
    api/          axiosClient.ts, queryClient.ts, scopedQuery.ts, recognitionClient.ts
    components/   bảng, form, EmptyState, ErrorState, PageHeader
    hooks/        useCamera, usePreviewUrl
    schemas/      Zod schema hợp đồng API — nguồn của mọi kiểu dữ liệu dùng chung
    stores/       Zustand (auth, phiên check-in)
    theme/        design.md, tokens.ts, antdTheme.ts
    utils/        format, tính toán
    constants/    enum, nhãn tiếng Việt
  features/
    auth/ admin/ lecturer/ student/
  layouts/        AdminLayout, LecturerLayout, StudentLayout
  mocks/          MSW handlers + dữ liệu giả
```

Mỗi feature tự chứa `api/ components/ constants/ hooks/ pages/`; thêm `schemas/` khi feature có schema form riêng. Schema hợp đồng API nằm ở `shared/schemas/`.
**Không import chéo giữa các feature.** Dùng chung thì đẩy lên `shared/`.
Alias `@/` trỏ `src`.

---

## 4. Quy ước code

- Component `PascalCase.tsx`, hook `useXxx.ts`, còn lại `camelCase.ts`.
- Kiểu dữ liệu suy ra từ Zod: `type X = z.infer<typeof xSchema>`. Không khai báo hai lần.
- Mọi gọi API đi qua TanStack Query. Không `useEffect` + `fetch` thủ công.
- Không viết chuỗi enum rời trong component. Khai ở `shared/constants`, khớp đúng chuỗi backend.
- Chuỗi tiếng Việt gom theo feature (`constants/labels.ts`). Không làm đa ngôn ngữ.
- Mỗi màn hình phải có đủ 4 trạng thái: loading (Skeleton), lỗi (ErrorState + nút thử lại), rỗng (Empty), có dữ liệu. Không để màn hình trắng.
- Không `any`. Không `@ts-ignore`. Nếu bí thì hỏi thay vì tắt type check.
- Khi sửa một component quá 250 dòng, tách nó ngay trong đợt đó. StyleguidePage (chỉ dùng khi phát triển) được miễn.

---

## 5. Enum khớp backend

```ts
ROLE = "ADMIN" | "LECTURER" | "STUDENT";
SESSION_STATUS = "OPEN" | "CLOSED" | "CONFIRMED";
ATTENDANCE_SOURCE = "FACE" | "MANUAL";
MANUAL_REASON =
  "RECOGNITION_FAILED" | "LIVENESS_FAILED" | "CAMERA_ERROR" |
  "NOT_ENROLLED" | "PROFILE_DISABLED" | "MANUAL_CHOICE";
FACE_PROFILE_STATUS =
  "NOT_ENROLLED" | "PENDING" | "ACTIVE" | "DISABLED" | "REPLACED";
PRESENCE_EVENT_TYPE = "ENTER" | "EXIT";

// Bo sung 19/09/2026 (STEP5 Phu luc A)
ATTENDANCE_STATUS = "PRESENT" | "ABSENT";
PRESENCE_EVENT_ORIGIN = "AUTO" | "MANUAL";
INTERVAL_CLOSED_BY = "EVENT" | "SESSION_CLOSE" | "TRACKING_OFF"; // TRACKING_OFF them 23/09/2026, Phu luc A.11
RECOGNIZE_OUTCOME =
  "ACCEPTED" | "ALREADY_RECORDED" | "NO_FACE" | "LIVENESS_FAILED" |
  "LOW_CONFIDENCE" | "NOT_IN_CLASS" |
  "CHALLENGE_PENDING" | "MULTIPLE_FACES";   // them 24/09/2026, Phu luc A.13

// Bo sung 24/09/2026 (Phu luc A.13)
CHALLENGE_TYPE = "BLINK" | "TURN_LEFT" | "TURN_RIGHT";
// Bo sung 25/09/2026 (Phu luc A.14) — vi sao GV sua ban ghi FACE tu Co mat -> Vang
FACE_CORRECTION_KIND = "MISIDENTIFIED" | "LEFT_AFTER_CHECKIN" | "OTHER";
API_ERROR_CODE =
  "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR" |
  "SESSION_CLOSED" | "CONFLICT" | "BUSINESS_RULE_VIOLATION" | "INTERNAL_ERROR";
```

> `PRESENCE_EVENT` doi ten thanh `PRESENCE_EVENT_TYPE` de khong va voi kieu doi tuong
> `PresenceEvent`. Truong `source` cua `PresenceEvent` doi ten thanh `origin` de khong
> va voi `ATTENDANCE_SOURCE`. Xem STEP5 Phu luc A.

---

## 6. Xác thực & phân quyền

- Access token giữ **trong bộ nhớ** (Zustand), không lưu localStorage. Refresh token nằm ở cookie `httpOnly` do backend set.
- Interceptor: 401 → gọi refresh một lần → thất bại thì đăng xuất, chuyển về `/login`.
- Route guard theo role. Sai role → trang 403, không im lặng chuyển hướng.
- **Ẩn nút trên UI không phải là phân quyền.** Backend mới là nơi chặn. Không bao giờ dựa vào FE để bảo vệ dữ liệu.
- FE không bao giờ gửi `student_id` để quyết định ai được điểm danh. Danh tính chỉ đến từ kết quả nhận diện của backend.

---

## 7. Camera

- Chụp bằng `getUserMedia`, vẽ lên `<canvas>`, xuất JPEG base64 (chất lượng ~0.8, cạnh dài tối đa 640px).
- Gửi bằng **HTTP POST**, **một request tại một thời điểm**. Frame mới chỉ được gửi
  khi request trước đã xong hoặc đã bị hủy. Frame đến trong lúc đang bận thì **bỏ**,
  không xếp hàng. **3 lần/giây là trần trên, không phải nhịp cố định.**
  Lý do: backend thật xử lý model tuần tự. Dồn request vào hàng đợi không làm nhận
  diện nhanh hơn, chỉ làm độ trễ đo được sai lệch — ảnh gửi lúc 10:00:00 mà trả lời
  cho khung hình 10:00:03 thì con số đo được vô nghĩa.
- Code của vòng nhận diện đặt trong `shared/api/` (`recognitionClient.ts`), giữ
  `AbortController` riêng, **không đi qua** `useScopedMutation`. Vòng nhận diện là
  một luồng liên tục có trạng thái, không phải một mutation bấm nút. Ghi lý do này
  vào chú thích đầu file để người sau không "dọn dẹp" nó vào Query.
- Luôn dừng `MediaStream` khi unmount, nếu không camera vẫn sáng đèn.
- Xử lý đủ các trường hợp: người dùng từ chối quyền, không có thiết bị, thiết bị đang bị app khác chiếm.
- Dev chạy HTTPS qua mkcert, vì `getUserMedia` chỉ hoạt động trên `localhost` hoặc HTTPS.
- **Không lưu ảnh xuống đĩa hay localStorage ở phía FE.**
- **Ngoại lệ duy nhất — ảnh xem trước ở S-29** (chốt 24/09/2026): embedding tạo từ
  khung hình đã chụp, không phải hình trực tiếp, nên GV phải xem được đúng khung đó
  mới xác minh được thứ đi vào hồ sơ (BR-14). Chỉ giữ dưới dạng **object URL trong
  bộ nhớ**; **thu hồi ngay** khi xác nhận, hủy, chụp lại, hoặc rời trang. Không
  localStorage, không sessionStorage, không gửi lại lên máy chủ. Xem
  `shared/utils/previewUrl.ts`.

---

## 8. Ràng buộc từ nghiệp vụ (đừng tự ý làm khác)

- Thời lượng có mặt luôn hiển thị kèm chữ **"ước tính"**.
- Hệ thống không tự quy đổi thời lượng hay đi trễ thành số tiết vắng. GV nhập và xác nhận.
- Điểm danh thủ công bắt buộc chọn nguyên nhân + nhập lý do. Hiển thị rõ nhãn nguồn `Thủ công` khác với `Khuôn mặt`.
- Sửa kết quả sau khi buổi đã xác nhận: bắt buộc lý do, hiển thị lịch sử thay đổi.
- Màn hình hồ sơ khuôn mặt **chỉ hiện trạng thái**. Không có ảnh, không có embedding, không có nút tải ảnh lên.
- Mỗi lượt nhận diện thành công phải hiện **họ tên + MSSV đã che trên S-23; MSSV đầy
  đủ ở S-21, S-25** để GV đối chiếu người thật (sửa 24/09/2026 theo đặc tả S-23 mục 2:
  màn hình S-23 quay về phía cả lớp, xem SEC-03). Cụ thể (chốt 23/09/2026):
  - **Banner lớn**: xếp hàng, **mỗi người tối thiểu 3 giây**, không đè lên nhau.
  - **Danh sách "5 lượt gần nhất"** luôn hiện bên cạnh, **không tự mất**.
  - Hai thứ bù cho nhau: banner để đối chiếu người đang đứng trước camera, danh
    sách để rà lại nếu GV vừa ngoảnh đi. Không phải chọn giữa nhanh và an toàn.
- `ALREADY_RECORDED` hiển thị **tông trung tính (info)**, chữ *"Đã điểm danh lúc
  HH:mm"*. **Không tô xanh như thành công, không thêm dòng mới vào bảng.** Nó không
  phải lỗi, nhưng cũng không phải một người vừa được ghi nhận.
- Dữ liệu và trạng thái máy không bao giờ nằm ở hai nơi:
  **TanStack Query giữ DỮ LIỆU** (danh sách điểm danh, thông tin buổi);
  **Zustand chỉ giữ TRẠNG THÁI MÁY** (đang bật camera / tạm dừng / `sessionId` đang mở).

---

## 9. Git

- Không commit ảnh, video khuôn mặt, embedding, file `.env`, dữ liệu sinh viên thật.
- Dữ liệu mock phải là tên giả, MSSV giả.
- Commit tiếng Việt hoặc tiếng Anh đều được, miễn nêu rõ việc đã làm.

---

## 10. Cách làm việc

- Làm **từng bước một**. Xong một bước thì dừng, báo lại, chờ xác nhận rồi mới sang bước sau.
- Trước khi sinh code cho một màn hình, tóm tắt trong 3–5 dòng: màn hình này gồm gì, gọi API nào, có trạng thái gì.
- Nếu yêu cầu mâu thuẫn với file này hoặc với quy tắc nghiệp vụ, **hỏi lại**, đừng tự quyết.
- Không tự refactor những phần đang chạy tốt nếu không được yêu cầu.
- Khi báo số lượng test, **ghi rõ phủ cái gì và chưa phủ cái gì**. Con số trần
  ("37 test cho 42 handler") dễ bị hiểu thành đã phủ hết.

### Phân vai kiểm chứng

| Ai | Chịu trách nhiệm | Bằng chứng |
| --- | --- | --- |
| **Claude** | **Logic**: `npm run build` sạch, `npm test` xanh, hợp đồng khớp schema, phân quyền đúng RBAC | Kết quả lệnh |
| **Claude** | **Chức năng**: màn hình mở được, bấm được, đủ 4 trạng thái, console không lỗi | Ảnh chụp Playwright |
| **Người làm đồ án** | **Thẩm mỹ**: bố cục, dấu tiếng Việt, cảm giác dùng | Xem ảnh chụp |

- Chụp **mỗi trạng thái một ảnh**, lưu vào `frontend/screenshots/`
  (thư mục này nằm trong `.gitignore` — ảnh sinh lại được, không vào lịch sử git).
- Claude **không báo "xong"**. Câu báo đúng là
  **"logic xong + ảnh đã chụp, chờ anh xem mắt"**.
- **Màn hình camera:** chạy Playwright với
  `--use-fake-device-for-media-stream` và `--use-fake-ui-for-media-stream`
  để giả lập webcam, không cần thiết bị thật.
- Xong một nhóm màn hình thì chạy `hallmark audit` trên nhóm đó và báo điểm số
  (mục 11), trước khi commit.

---

## 11. Design system — bắt buộc với MỌI màn hình

Nguồn chân lý là `src/shared/theme/design.md` (theme Cobalt, sinh bằng skill
nutlope/hallmark). Skill hallmark chỉ dùng cho 2 việc: sinh/cập nhật token, và
chạy `audit` để soát giao diện. KHÔNG dùng hallmark để dựng lại layout, KHÔNG lấy
macrostructure landing page (hero, marquee, bento, dải tối full-bleed) vào ứng dụng
quản trị này. Hệ component vẫn là Ant Design v5.

Trước khi viết bất kỳ màn hình nào: đọc `design.md`, lấy token từ đó.

Bắt buộc:
- Mọi màu, cỡ chữ, bo góc, khoảng cách lấy từ `antdTheme.ts` hoặc `tokens.ts`.
  Không viết mã màu hex, không viết px rời trong component.
- Font: Inter cho toàn bộ UI. JetBrains Mono cho MSSV, mã lớp, số liệu trong bảng,
  mốc thời gian.
- Dải màu ấm (đỏ, cam, hổ phách) DÀNH RIÊNG cho ngữ nghĩa trạng thái: vắng, lỗi,
  vô hiệu hóa, cảnh báo ngưỡng. Không dùng làm màu trang trí hay màu nút thường.
- Accent xanh lam chiếm dưới 5% diện tích màn hình: nút chính, focus ring, mục menu
  đang chọn. Không tô nền lớn bằng màu chính.
  Ngoại lệ có chủ đích: màu nhận diện DAU #0a5ab5 được dùng làm nền cho header
  toàn chiều rộng và dải đầu trang đăng nhập (design.md mục 2.0). Ngoài hai vùng này,
  quy tắc giữ nguyên.
- Cấm: gradient, glassmorphism, đổ bóng để tạo chiều sâu, texture nền, chữ gradient,
  viền card dày. Bề mặt dựng bằng hairline 1px như Cobalt quy định.
- Không dùng #fff và #000 thuần.
- Trạng thái không bao giờ chỉ phân biệt bằng màu — luôn kèm chữ hoặc icon.
  Chụp màn hình chuyển sang đen trắng vẫn phải đọc được.

Khi xong một nhóm màn hình, chạy hallmark ở chế độ `audit` trên nhóm đó và báo lại
điểm số. Sửa những mục dưới 3 điểm trước khi commit.

Stamp Hallmark chỉ áp cho file trang (`pages/`), không áp cho component dùng chung
trong `shared/components/` — component dùng chung không thuộc về một trang nào.
Audit báo major ở đây thì bỏ qua, ghi rõ lý do trong báo cáo audit.

---

## 12. Test phải đi đúng đường màn hình đi

Mỗi màn hình dựng xong phải kèm **ít nhất một test đi đúng đường màn hình đi**:

> gọi endpoint **danh sách** → lấy id **từ phản hồi** → gọi endpoint **chi tiết**
> bằng chính id đó.

**Không lấy id thẳng từ `db`.** Lấy thẳng từ `db` là bỏ qua đúng đoạn có thể sai —
đoạn nối giữa hai bảng. Endpoint có thể hoàn hảo trong khi con đường dẫn tới nó gãy.

**Căn cứ: TEST-01** (xem `TODO.md`). Seed ghi `targetId` là id sinh viên trong khi
`targetType` của chính dòng đó là `AttendanceRecord`. Test vẫn xanh vì nó lấy
`recordId` thẳng từ `db.attendanceChanges`; màn hình thì đi qua `auditLog.targetId`
và nhận 404. Lỗi chỉ lộ ra khi nhìn ảnh chụp.

Các endpoint chưa có màn hình thì chưa cần — viết test đoán
đường khi chưa biết màn hình đi đường nào thì cũng chỉ đoán trượt.
