# CLAUDE.md — Frontend hệ thống điểm danh khuôn mặt DAU

---

## 1. Bối cảnh

Đồ án tốt nghiệp, làm một mình, hạn Code Freeze 01/11/2026. Hệ thống **điểm danh người tham gia sự kiện** bằng nhận diện khuôn mặt cho Trường Đại học Kiến trúc Đà Nẵng: đăng nhập bằng tài khoản nhà trường cấp, gửi khuôn mặt một lần, đăng ký sự kiện, check-in trước camera (laptop hoặc điện thoại), người quản lý xác nhận và xuất danh sách.

Nguồn chân lý về phạm vi: `docs/04_DacTa_SuKien_v0.1.md` (mã màn hình MH-xx, UC-xx, BR-xx)
và `docs/03_ChuyenHuong_SuKien_v0.2.md`; đăng ký qua link `docs/05_DangKyQuaLink.md`; tài khoản trường cấp
`docs/06_TaiKhoanTruongCap.md`.

Backend: FastAPI + PostgreSQL ở `backend/` — đã nối. **Từ 23/10/2026 frontend mặc định gọi backend thật**
(`npm run dev`). Mock MSW chỉ còn là công cụ cho bộ e2e (`npm run dev:mock`), không dùng để demo hay đo số liệu.

3 role, **cộng dồn**: `ADMIN`, `ORGANIZER` (Người quản lý sự kiện), `PARTICIPANT` (Người tham gia).
Tài khoản mang `roles[]`; tập hợp lệ: `{ADMIN}`, `{PARTICIPANT}`, `{PARTICIPANT, ORGANIZER}`.

Ưu tiên: **chạy được và demo được** hơn là hoàn hảo. Không thêm tính năng ngoài danh sách màn hình ở file 04 mục 2.

---

## 2. Stack đã chốt — không thay thế

| Nhóm         | Thư viện                                        |
| ------------ | ----------------------------------------------- |
| Nền          | React 18 + TypeScript (strict) + Vite           |
| UI           | **Ant Design v5** (`antd`, `@ant-design/icons`) |
| Routing      | React Router v6                                 |
| Server state | TanStack Query v5                               |
| Client state | Zustand (chỉ auth + phiên check-in đang chạy)   |
| Form         | React Hook Form + Zod                           |
| HTTP         | Axios + interceptor                             |
| Biểu đồ      | Recharts                                        |
| Ngày giờ     | Day.js                                          |
| Mock API     | MSW — chỉ cho e2e (`npm run dev:mock`)          |
| Test         | Vitest cho hàm logic (`npm test`) · Playwright 1.62.1 kiểm giao diện trên dev server chế độ mock (`npm run dev:mock` rồi `npm run e2e`, script Node thuần trong `frontend/e2e/`, không dùng `@playwright/test`) |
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
    auth/ public/ admin/ organizer/ participant/
  layouts/        PublicLayout, AdminLayout, UserLayout (ORGANIZER + PARTICIPANT, menu hai nhóm)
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

Theo file 04 mục 7. Khai ở `shared/constants`, khớp đúng chuỗi backend.

```ts
ROLE = "ADMIN" | "ORGANIZER" | "PARTICIPANT";            // User.roles: Role[] — cong don
EVENT_STATUS = "DRAFT" | "PUBLISHED" | "ONGOING" | "ENDED";
REGISTRATION_STATE = "OPEN" | "DEADLINE_PASSED" | "FULL";      // nhan TINH RA, khong luu
EVENT_VENUE_TYPE = "INDOOR" | "OUTDOOR";
EVENT_AUDIENCE = "INTERNAL" | "PUBLIC";
SESSION_STATUS = "OPEN" | "CLOSED" | "CONFIRMED";         // phien check-in, moi su kien mot phien
ATTENDANCE_SOURCE = "FACE" | "MANUAL";
ATTENDANCE_STATUS = "PRESENT" | "ABSENT";                 // ABSENT = da dang ky ma khong den
MANUAL_REASON =
  "RECOGNITION_FAILED" | "LIVENESS_FAILED" | "CAMERA_ERROR" |
  "NO_FACE_PROFILE" | "PROFILE_DISABLED" | "MANUAL_CHOICE";
FACE_PROFILE_STATUS =
  "NOT_ENROLLED" | "ACTIVE" | "PENDING_VERIFICATION" | "DISABLED" | "REPLACED";
FACE_ENROLL_METHOD = "LIVE" | "UPLOAD";
FACE_VERIFICATION_REASON = "UPLOAD" | "DUPLICATE" | "GUEST" | "FACE_CHANGED";  // vi sao "Cho xac minh"; GUEST = khach tu dang ky; FACE_CHANGED = ho so Hop le doi sang mat khac han
UPLOAD_QUALITY_ISSUE = "NO_FACE" | "MULTIPLE_FACES" | "BLURRY" | "TOO_SMALL";
RECOGNIZE_OUTCOME =
  "ACCEPTED" | "ALREADY_RECORDED" | "NO_FACE" | "LIVENESS_FAILED" |
  "LOW_CONFIDENCE" |                                      // 01/11/2026: bo NOT_REGISTERED (BR-15)
  "CHALLENGE_PENDING" | "MULTIPLE_FACES" | "NEEDS_VERIFICATION";
CHALLENGE_TYPE = "BLINK" | "TURN_LEFT" | "TURN_RIGHT";
FACE_CORRECTION_KIND = "MISIDENTIFIED" | "LEFT_AFTER_CHECKIN" | "OTHER";
API_ERROR_CODE =
  "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR" |
  "SESSION_CLOSED" | "CONFLICT" | "BUSINESS_RULE_VIOLATION" | "INTERNAL_ERROR";
EVENT_TEAM = "OPERATIONS" | "GUESTS";            // Nhom Check-in | Nhom Moi khach
EVENT_ACCESS = "LEAD" | "OPERATIONS" | "GUESTS"; // tu cach cua NGUOI DANG XEM, null neu khong thuoc ban to chuc
INVITATION_STATUS = "INVITED" | "REGISTERED" | "ATTENDED" | "GIFT_RECEIVED";  // TINH RA, khong luu
```

> Tham số cấu hình: `CHECKIN_OPEN_BEFORE_MINUTES = 30`, `INTERNAL_EMAIL_DOMAIN = "dau.edu.vn"`,
> `FACE_RETENTION_MONTHS = 12`, `INVITATION_RETENTION_MONTHS = 12`, `UPLOAD_MAX_MB = 5`.

---

## 6. Xác thực & phân quyền

- Access token giữ **trong bộ nhớ** (Zustand), không lưu localStorage. Refresh token nằm ở cookie `httpOnly` do backend set.
- Interceptor: 401 → gọi refresh một lần → thất bại thì đăng xuất, chuyển về `/login`.
- Route guard theo role, kiểm **"có chứa"** trong `roles[]`, không kiểm "bằng". Sai role → trang 403, không im lặng chuyển hướng.
- **Không tự tạo tài khoản** (docs/06, BR-44): tài khoản người của trường do Admin cấp — tạo lẻ hoặc nhập CSV;
  **sinh viên đăng nhập CHỈ bằng MSSV** (gõ email của sinh viên bị từ chối), mật khẩu ban đầu là MSSV, **bắt đổi ở lần
  đăng nhập đầu**. Tài khoản không có MSSV (quản trị viên, giảng viên, khách) đăng nhập bằng email (BR-47). Email sinh viên
  tự sinh `ten_MSSV@dau.edu.vn` (BR-45), giảng viên được dùng email ngoài; MSSV không đoán từ email. Sai gì cũng cùng một câu báo. Sai liên tiếp 5 lần khóa đăng nhập 15 phút (BR-49), vẫn câu báo đó.
- Có nhánh route **công khai** không cần đăng nhập: danh sách / chi tiết sự kiện, **biểu mẫu đăng ký qua link `/dk/:eventId`** (docs/05). Bấm "Đăng ký" khi chưa đăng nhập → mở trang đó: **một biểu mẫu chung** (nút Đăng nhập ở góc phải thanh trên). Email trùng tài khoản trường + **họ tên khớp** → ghi vào tài khoản đó, không đăng nhập hộ; email mới → tài khoản khách tạo ngầm (không mã email). Sự kiện nội bộ chỉ nhận tài khoản trường (docs/05 v0.3). Vào trang cần đăng nhập khi chưa đăng nhập → `/login`, đăng nhập xong quay lại đúng trang.
- **Ẩn nút trên UI không phải là phân quyền.** Backend mới là nơi chặn. Không bao giờ dựa vào FE để bảo vệ dữ liệu.
- FE không bao giờ gửi id người tham gia để quyết định ai được check-in bằng khuôn mặt. Danh tính chỉ đến từ kết quả nhận diện của backend. Đăng ký sự kiện lấy danh tính từ token, không từ body.
- `ORGANIZER` không check-in thủ công cho chính mình ở sự kiện mình quản lý — máy chủ chặn (BR-18), FE chỉ ẩn lựa chọn.
- Thành viên ban tổ chức chỉ có quyền trong sự kiện của mình, theo bảng docs/08 mục 4; không thêm vai trò toàn hệ thống; Trưởng ban là `events.organizer_id`.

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
  Mở từ **điện thoại** qua mạng LAN thì bắt buộc HTTPS và phải cài chứng chỉ gốc mkcert lên
  điện thoại (xử lý ở tuần 6). Màn check-in trên điện thoại dùng **camera trước** và **bố cục dọc**:
  camera trên, banner dưới, danh sách bên cạnh ẩn.
- **Không lưu ảnh xuống đĩa hay localStorage ở phía FE.**
- **Ngoại lệ duy nhất — ảnh xem trước ở MH-31 "Hồ sơ khuôn mặt của tôi"**: đặc trưng tạo từ
  khung hình đã chụp (hoặc ảnh đã chọn để tải lên), không phải hình
  trực tiếp, nên **chính người gửi** phải xem được đúng ảnh đó trước khi bấm Gửi (BR-30).
  Chỉ giữ dưới dạng **object URL trong bộ nhớ**; **thu hồi ngay** khi gửi, hủy, chụp lại,
  hoặc rời trang. Không localStorage, không sessionStorage, không gửi lại lên máy chủ. Xem
  `shared/utils/previewUrl.ts`.
- **Tải ảnh lên — chỉ ở MH-31, chỉ cho chính mình** (BR-24): JPG/PNG, tối đa 5 MB. Trình duyệt
  **vẽ lại qua canvas** trước khi gửi: xóa thông tin ẩn (EXIF, GPS), thu cạnh dài về tối đa 640px.
  Không gửi tệp gốc. Không vai trò nào khác tải ảnh khuôn mặt, không ai gán khuôn mặt cho người khác.
- Lúc gửi khuôn mặt cũng chạy **thử thách chống giả mạo** (BR-25), dùng lại máy trạng thái
  thử thách của vòng nhận diện, không viết cái thứ hai.

---

## 8. Ràng buộc từ nghiệp vụ (đừng tự ý làm khác)

Mã quy tắc theo file 04 mục 6.

- Check-in / check-out / vào lại thủ công **bắt buộc chọn nguyên nhân**; ô lý do chữ **không bắt buộc** (người dùng chọn
  28/11/2026, N12 — nguyên nhân đã nói đủ, ai muốn thì ghi thêm). Nhật ký dùng tên nguyên nhân khi không có ghi chú.
  Hiển thị rõ nhãn nguồn `Thủ công` khác với `Khuôn mặt`.
- Sửa kết quả sau khi phiên đã **xác nhận** (`CONFIRMED`): bắt buộc lý do, hiển thị lịch sử thay đổi.
- Mỗi sự kiện **một** phiên check-in. Nút "Mở phiên" chỉ bật trong khung
  [bắt đầu − 30 phút, kết thúc]; ngoài khung thì khóa **kèm lý do bằng chữ** (BR-11).
- Trạng thái sự kiện và trạng thái phiên là **hai máy riêng** (file 04 mục 5) — không suy cái này từ cái kia trên FE.
- Màn hình hồ sơ khuôn mặt (Admin MH-13, danh sách đăng ký MH-22) **chỉ hiện trạng thái**.
  Không có ảnh, không có embedding, không có nút tải ảnh lên. **Chỉ MH-31** có hai cách gửi:
  "Chụp trực tiếp (khuyến khích)" và "Tải ảnh lên", và chỉ cho chính người đang đăng nhập.
- Gửi khuôn mặt cần **ô đồng ý riêng, không tick sẵn**, nêu mục đích, ai xem được, thời hạn lưu, cách xóa (BR-23).
- **Ảnh tải lên không bao giờ thẳng lên `ACTIVE`** — luôn `PENDING_VERIFICATION` "Chờ xác minh".
  Trùng hồ sơ tài khoản khác (cả hai cách) cũng `PENDING_VERIFICATION`; người gửi **không** thấy
  trùng với ai. MH-31 ghi rõ: "Tải ảnh lên thì hồ sơ cần ban tổ chức đối chiếu giấy tờ ở sự kiện
  đầu tiên bạn tham gia. Chụp trực tiếp thì không cần."
- **Xác minh tại sự kiện** (BR-36): hồ sơ chờ xác minh vẫn qua thử thách; đạt → `NEEDS_VERIFICATION`,
  **chưa tạo bản ghi**, banner *"Chào {họ tên} — mời gặp ban tổ chức để xác nhận"* (không xưng hô, không đòi
  "xuất trình giấy tờ" trước đám đông — khách ngoài trường thường là đại biểu, đổi 26/10/2026), vào khung
  "Chờ xác minh", vòng nhận diện chạy tiếp. Người quản lý **của đúng sự kiện** đối chiếu theo danh sách khách
  mời, nhận mặt hoặc giấy tờ, rồi bấm "Xác nhận đúng người" (→ `ACTIVE` + bản ghi `FACE` đã xác minh) hoặc
  "Không đúng người" (bắt buộc lý do, không bản ghi, hồ sơ về `NOT_ENROLLED`). Admin **không** duyệt / từ chối,
  chỉ xem và vô hiệu hóa.
- **Khách ngoài trường** (docs/05 v0.2): gửi ảnh khuôn mặt là **tùy chọn**; không gửi thì người quản lý
  check-in thủ công. Ảnh khách gửi luôn "Chờ xác minh" (lý do `GUEST`).
- Mỗi lượt check-in thành công trên MH-23 hiện **họ tên + đơn vị** (khoa, trường, cơ quan).
  **Không** email, số điện thoại, MSSV — màn hình quay về phía đám đông, và khách ngoài trường
  không có MSSV (BR-16, SEC-02). Cách hiện:
  - **Banner lớn**: xếp hàng, **mỗi người tối thiểu 3 giây**, không đè lên nhau.
  - **Danh sách "5 lượt gần nhất"** luôn hiện bên cạnh, **không tự mất** (trên bố cục dọc của điện thoại: ẩn).
  - Hai thứ bù cho nhau: banner để đối chiếu người đang đứng trước camera, danh
    sách để rà lại nếu người quản lý vừa ngoảnh đi. Không phải chọn giữa nhanh và an toàn.
- `ALREADY_RECORDED` hiển thị **tông trung tính (info)**, chữ *"Đã check-in lúc
  HH:mm"*. **Không tô xanh như thành công, không thêm dòng mới vào bảng.** Nó không
  phải lỗi, nhưng cũng không phải một người vừa được ghi nhận.
- **Chỉ so trong danh sách đã đăng ký** của sự kiện (đề cương, BR-15 sửa 01/11/2026) — không so cả CSDL. Người chưa
  đăng ký nhận `LOW_CONFIDENCE`: *"Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức"*, không kèm danh tính.
  Không còn kết quả `NOT_REGISTERED`.
- Sự kiện nội bộ vẫn hiện ở danh sách công khai với nhãn **"Nội bộ trường"**; nút Đăng ký giải thích
  vì sao bị khóa nếu là tài khoản khách hoặc chưa xác nhận (BR-06, xét theo tài khoản, không theo đuôi email).
- Dữ liệu và trạng thái máy không bao giờ nằm ở hai nơi:
  **TanStack Query giữ DỮ LIỆU** (sự kiện, danh sách đăng ký, kết quả check-in);
  **Zustand chỉ giữ TRẠNG THÁI MÁY** (đang bật camera / tạm dừng / `sessionId` đang mở).
- BR-53 (xung đột lợi ích, máy chủ chặn): người thuộc ban tổ chức không tự check-in thủ công, không tự xác nhận đúng người, không tự sửa kết quả, không tự đánh dấu quà cho mình.
- BR-55 (quà tặng): chỉ người `PRESENT` mới nhận, mỗi người một phần; không dùng khuôn mặt để phát quà.
- BR-58: màn hình check-in giữ nguyên BR-16: không email, không số điện thoại, không MSSV.
- BR-79 (02/12/2026): phiên **mặc định chỉ check-in**; Trưởng ban bật "Có check-out" ở màn check-in khi cần ra / vào.
  Tắt thì máy chủ chặn mọi đường RA; đã có lượt ra thì không tắt được (docs/09 mục 3.7).

---

## 9. Git

- Không commit ảnh, video khuôn mặt, embedding, file `.env`, dữ liệu người dùng thật.
- Dữ liệu mock phải là tên giả, MSSV giả, email và số điện thoại giả (khách ngoài trường dùng tên miền không có thật).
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
- Font: Inter cho toàn bộ UI. JetBrains Mono cho mã định danh, số liệu trong bảng,
  mốc thời gian.
- Dải màu ấm (đỏ, cam, hổ phách) DÀNH RIÊNG cho ngữ nghĩa trạng thái: vắng, lỗi,
  vô hiệu hóa, chờ duyệt trùng, cảnh báo (sự kiện đã đầy, quá hạn đăng ký). Không dùng làm
  màu trang trí hay màu nút thường.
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

**Căn cứ: TEST-01** (xem `TODO.md`). Seed ghi `targetId` là id người dùng trong khi
`targetType` của chính dòng đó là `AttendanceRecord`. Test vẫn xanh vì nó lấy
`recordId` thẳng từ `db.attendanceChanges`; màn hình thì đi qua `auditLog.targetId`
và nhận 404. Lỗi chỉ lộ ra khi nhìn ảnh chụp.

Các endpoint chưa có màn hình thì chưa cần — viết test đoán
đường khi chưa biết màn hình đi đường nào thì cũng chỉ đoán trượt.
