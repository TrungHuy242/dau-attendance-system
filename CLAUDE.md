# CLAUDE.md — Frontend hệ thống điểm danh khuôn mặt DAU

Đọc file này trước khi sinh code. Mọi quy ước dưới đây là bắt buộc.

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
| Test         | Vitest — chỉ test hàm logic, không test UI      |
| Dev HTTPS    | vite-plugin-mkcert                              |

**Không** thêm thư viện khác nếu chưa hỏi. Không dùng Tailwind (đã chọn AntD). Không Redux. Không styled-components — dùng CSS Module cho style riêng, còn lại dùng props của AntD.

---

## 3. Cấu trúc thư mục

```
src/
  app/            main.tsx, router.tsx, providers.tsx
  shared/
    api/          axiosClient.ts, queryClient.ts
    components/   bảng, form, EmptyState, ErrorState, PageHeader
    hooks/        useAuth, useCamera
    types/        kiểu dùng chung
    utils/        format, tính toán
    constants/    enum, nhãn tiếng Việt
  features/
    auth/ admin/ lecturer/ student/
  layouts/        AdminLayout, LecturerLayout, StudentLayout
  mocks/          MSW handlers + dữ liệu giả
```

Mỗi feature tự chứa `api/ components/ pages/ hooks/ schemas/`.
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
- Component quá 250 dòng thì tách.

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
INTERVAL_CLOSED_BY = "EVENT" | "SESSION_CLOSE";
RECOGNIZE_OUTCOME =
  "ACCEPTED" | "ALREADY_RECORDED" | "NO_FACE" | "LIVENESS_FAILED" |
  "LOW_CONFIDENCE" | "NOT_IN_CLASS";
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
- Gửi bằng **HTTP POST**, 1–3 lần/giây, hủy request cũ khi có request mới.
- Luôn dừng `MediaStream` khi unmount, nếu không camera vẫn sáng đèn.
- Xử lý đủ các trường hợp: người dùng từ chối quyền, không có thiết bị, thiết bị đang bị app khác chiếm.
- Dev chạy HTTPS qua mkcert, vì `getUserMedia` chỉ hoạt động trên `localhost` hoặc HTTPS.
- **Không lưu ảnh xuống đĩa hay localStorage ở phía FE.**

---

## 8. Ràng buộc từ nghiệp vụ (đừng tự ý làm khác)

- Thời lượng có mặt luôn hiển thị kèm chữ **"ước tính"**.
- Hệ thống không tự quy đổi thời lượng hay đi trễ thành số tiết vắng. GV nhập và xác nhận.
- Điểm danh thủ công bắt buộc chọn nguyên nhân + nhập lý do. Hiển thị rõ nhãn nguồn `Thủ công` khác với `Khuôn mặt`.
- Sửa kết quả sau khi buổi đã xác nhận: bắt buộc lý do, hiển thị lịch sử thay đổi.
- Màn hình hồ sơ khuôn mặt **chỉ hiện trạng thái**. Không có ảnh, không có embedding, không có nút tải ảnh lên.
- Mỗi lượt nhận diện thành công phải hiện **họ tên + MSSV** vài giây để GV đối chiếu người thật.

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

### Phân vai kiểm chứng (chốt 20/09/2026, sửa 21/09/2026 khi Playwright chạy lại được)

| Ai | Chịu trách nhiệm | Bằng chứng |
| --- | --- | --- |
| **Claude** | **Logic**: `npm run build` sạch, `npm test` xanh, hợp đồng khớp schema, phân quyền đúng RBAC | Kết quả lệnh |
| **Claude** | **Chức năng**: màn hình mở được, bấm được, đủ 4 trạng thái, console không lỗi | Ảnh chụp Playwright |
| **Người làm đồ án** | **Thẩm mỹ**: bố cục, dấu tiếng Việt, cảm giác dùng | Xem ảnh chụp |

- Chụp **mỗi trạng thái một ảnh**, lưu vào `frontend/screenshots/`
  (thư mục này nằm trong `.gitignore` — ảnh sinh lại được, không vào lịch sử git).
- Claude **không báo "xong"**. Câu báo đúng là
  **"logic xong + ảnh đã chụp, chờ anh xem mắt"**.
- **Bước 7 (màn hình camera):** chạy Playwright với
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
- Cấm: gradient, glassmorphism, đổ bóng để tạo chiều sâu, texture nền, chữ gradient,
  viền card dày. Bề mặt dựng bằng hairline 1px như Cobalt quy định.
- Không dùng #fff và #000 thuần.
- Trạng thái không bao giờ chỉ phân biệt bằng màu — luôn kèm chữ hoặc icon.
  Chụp màn hình chuyển sang đen trắng vẫn phải đọc được.

Khi xong một nhóm màn hình, chạy hallmark ở chế độ `audit` trên nhóm đó và báo lại
điểm số. Sửa những mục dưới 3 điểm trước khi commit.
