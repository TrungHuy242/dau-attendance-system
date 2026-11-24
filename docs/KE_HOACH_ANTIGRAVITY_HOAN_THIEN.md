# Đề bài cho Antigravity — đợt hoàn thiện trước 26/11/2026

> Kế hoạch tổng: `docs/KE_HOACH_HOAN_THIEN_26-11.md`. Claude viết từng đề bài, chấm thang 10, dưới 8 thì Claude tự sửa.
> Đề bài sau chỉ được viết khi việc trước đã chấm.

## Luật chung (áp dụng cho MỌI việc AG)

1. **Chỉ làm trên nhánh `hoan-thien`** ở thư mục `D:\TrungHuy\DOANTN`. Không commit, không push, không merge, không đổi nhánh.
   Thư mục `D:\TrungHuy\DOANTN-trien-khai` là của Claude — **không mở, không sửa**.
2. **Chỉ sửa đúng các tệp ghi trong đề bài.** Cần sửa tệp khác thì dừng lại và ghi vào báo cáo, không tự sửa.
3. Không đọc `backend/.env`, không chạy gì lên CSDL dev, không tắt tiến trình ở cổng 8000 / 5173.
4. Đọc `CLAUDE.md` trước khi làm. Không thêm thư viện, không `any`, không `@ts-ignore`, không xóa chú thích "vì sao".
5. Không để lại bất kỳ đột biến / mã thử nào trong code nộp. Claude sẽ grep `ĐỘT BIẾN`, `DOT BIEN`, `console.log`.
6. **Báo cáo trung thực.** Mỗi con số trong báo cáo phải là kết quả lệnh chạy trên đúng code nộp, kèm lệnh đã chạy.
   Chưa chạy thì ghi "chưa chạy". Claude chạy lại tất cả; báo sai một con số là **trừ 2 điểm**.
7. Vitest chạy từ PowerShell, ổ đĩa viết hoa: `Set-Location "D:\TrungHuy\DOANTN\frontend"; npx vitest run`
   (chạy từ `d:\` chữ thường sẽ lỗi "failed to find the runner").

---

## AG2 — Gắn nhãn với ô nhập ở các form còn thiếu (trợ năng)

### Vấn đề

Form dùng React Hook Form + `Controller`, nên `Form.Item` của AntD **không** tự gắn `<label for>` với ô nhập. Người dùng
bấm vào chữ nhãn thì con trỏ không nhảy vào ô; trình đọc màn hình không đọc được ô đó là gì. Một phần đã sửa đúng ở
`features/admin/components/CreateUserModal.tsx` — **làm theo đúng mẫu đó**:

```tsx
<Form.Item label={L.fullName} htmlFor="tk-fullName" ...>
  <Controller ... render={({ field }) => <Input id="tk-fullName" {...field} />} />
</Form.Item>
```

### Tệp được sửa (và chỉ những tệp này)

| Tệp | Hiện trạng |
|---|---|
| `frontend/src/features/organizer/components/eventForm/EventFormFields.tsx` | 10 nhãn, mới gắn 5 |
| `frontend/src/features/organizer/components/eventDetail/InvitationFormModal.tsx` | 4 nhãn, chưa gắn |
| `frontend/src/features/organizer/components/eventDetail/RevokeGiftModal.tsx` | 1 nhãn |
| `frontend/src/features/organizer/components/recognition/ManualAttendanceModal.tsx` | nhãn "Người tham gia" + ô nguyên nhân / lý do |
| `frontend/src/features/organizer/components/review/EditRecordModal.tsx` | nhãn trạng thái + các ô trong form |
| `frontend/src/features/admin/components/ChangeOrganizerModal.tsx` | 1 nhãn |
| `frontend/src/features/admin/components/DeleteFaceProfileModal.tsx` | 1 nhãn |
| `frontend/src/features/auth/pages/ChangePasswordPage.tsx` | các ô mật khẩu |
| `frontend/src/shared/components/ReasonModal.tsx` | 2 nhãn (dùng chung ở nhiều hộp thoại) |

### Quy tắc đặt id

- Tiền tố riêng cho từng form, chữ thường, gạch nối: `sk-` (form sự kiện), `km-` (khách mời), `qua-` (bỏ đánh dấu quà),
  `tc-` (check-in thủ công), `sua-` (sửa kết quả), `doiql-` (đổi người quản lý), `xoakm-` (xóa khuôn mặt),
  `mk-` (đổi mật khẩu), `lydo-` (ReasonModal).
- **Id phải duy nhất trên trang.** `ReasonModal` có thể mở trên trang đã có form khác — dùng tiền tố `lydo-`, không trùng.
- `Select`, `DatePicker`, `InputNumber`, `Input.TextArea`, `Input.Password`: truyền `id` thẳng vào component (AntD đưa id
  xuống ô nhập thật). `Radio.Group` / `Checkbox.Group`: truyền `id` vào group.
- **Không đổi** id đã có (`tk-*`, `dn-email`, `dkl-*`, các id 5 ô đã gắn trong `EventFormFields`) — e2e đang dùng chúng.

### Không được làm

- Không đổi giao diện, chữ, thứ tự ô, logic kiểm hợp lệ. Diff chỉ gồm thêm `htmlFor` và `id`.
- Không sửa test e2e cũ để "cho xanh".

### Tiêu chí đạt (Claude chấm bằng đúng các bước này)

1. `npm run build` sạch; vitest xanh **đủ số test như trước khi sửa** (ghi số trước và sau vào báo cáo).
2. Chạy `npm run dev:mock -- --port 5174 --strictPort` (qua Git Bash) rồi `BASE=https://localhost:5174 npm run e2e`:
   14/14 bộ xanh. Bộ nào chập chờn thì ghi rõ tên bước, chạy lại bộ đó 2 lần.
3. Claude mở từng form/hộp thoại ở trên và chạy đoạn kiểm DOM:
   *mọi `.ant-form-item-label label` đều có thuộc tính `for`, và `document.getElementById(for)` tồn tại, và không có hai
   phần tử trùng id.* Thiếu một nhãn là trừ điểm.
4. Bấm vào chữ nhãn của ô chữ thường → con trỏ vào đúng ô đó.
5. `git diff --stat` chỉ có các tệp trong bảng trên.

### Báo cáo nộp (dán nguyên vào chat cho anh chuyển Claude)

```
AG2 — báo cáo
- Tệp đã sửa: <danh sách + số nhãn đã gắn mỗi tệp>
- Id đã thêm: <liệt kê theo tệp>
- Lệnh đã chạy và kết quả: build / vitest (trước X, sau Y) / e2e (n/14, bộ nào chập chờn)
- Chưa làm được / cần sửa tệp ngoài danh sách: <ghi rõ, hoặc "không có">
```

---

## AG1 — README cho người chấm đồ án (viết 23/11, sau khi AG2 đạt 9,5/10)

### Người đọc

Giảng viên hướng dẫn và hội đồng chấm: mở GitHub hoặc tệp nén, muốn trong **5 phút** biết hệ thống làm gì, thử ở
đâu, chạy lên máy mình thế nào. Không phải lập trình viên của dự án. Viết tiếng Việt **có dấu**, câu ngắn.

### Tệp được sửa (và chỉ những tệp này)

| Tệp | Việc |
|---|---|
| `README.md` (gốc repo, **tạo mới**) | Trang đầu của đồ án — nội dung ở mục dưới |
| `frontend/README.md` | Chỉ sửa phần **đầu** (dòng 1–5: bỏ câu "chưa triển khai thực tế", thay bằng link bản chạy thật) và phần **cách chạy**. Không viết lại phần khác |
| `backend/README.md` | Chỉ sửa mục 1–8 (cài đặt → seed) nếu có lệnh sai; thêm một dòng trỏ sang mục Docker của README gốc. **Không** đụng mục 9 trở đi (781 dòng — đã đúng) |

### README gốc phải có (theo thứ tự)

1. **Tên đồ án + một đoạn 3–4 câu**: hệ thống làm gì, cho ai (Trường ĐH Kiến trúc Đà Nẵng), vấn đề giải quyết.
2. **Thử ngay** — link `https://daucheckin.zcloudviet.xyz` và bảng tài khoản demo:
   | Vai trò | Đăng nhập | Mật khẩu |
   |---|---|---|
   | Người quản lý sự kiện (Trưởng ban) | `quanly.nguyen@dau.edu.vn` | `123456` |
   | Người tham gia (sinh viên) | `2100000001` (MSSV — sinh viên **chỉ** đăng nhập bằng MSSV) | `123456` |
   | Quản trị viên | `admin@dau.edu.vn` | *cung cấp riêng cho hội đồng* — **KHÔNG ghi mật khẩu Admin vào README** |
   Thêm một dòng: dữ liệu trên bản demo là **dữ liệu giả**; camera chỉ chạy trên HTTPS (link trên đã có).
3. **Tính năng chính** — gạch đầu dòng theo 3 vai trò (lấy từ bảng vai trò trong `frontend/README.md` + Ban tổ chức /
   khách mời / quà tặng ở `docs/08_DacTa_BanToChuc.md`). Không quá 15 dòng.
4. **Kiến trúc** — sơ đồ chữ (ASCII hoặc mermaid) một container: trình duyệt → HTTPS (Caddy) → FastAPI (phục vụ cả
   trang React và `/api`) → PostgreSQL; mô hình AI (OpenCV YuNet + SFace, MediaPipe) chạy trong backend. Lý do một
   container: 2–3 câu (cookie refresh `SameSite=lax`, frontend gọi `/api` tương đối).
5. **Công nghệ** — bảng ngắn frontend / backend / AI / triển khai (lấy đúng từ `CLAUDE.md` mục 2 và
   `backend/requirements.txt`; **không** liệt kê thư viện không có trong repo).
6. **Chạy trên máy** — hai cách:
   - **Cách A — Docker (nhanh nhất):** `docker compose -f deploy/docker-compose.local.yml up --build`, mở
     `http://localhost:8080`, nạp dữ liệu mẫu bằng `docker compose -f deploy/docker-compose.local.yml exec app python -m app.commands.seed`.
   - **Cách B — từng phần (để phát triển):** backend (venv, `pip install`, `.env` từ `.env.example`, tạo 2 database,
     `alembic upgrade head`, `python -m app.commands.tai_mo_hinh`, `python -m app.commands.seed`, `uvicorn`) rồi
     frontend (`npm ci`, `npm run dev`, mở `https://localhost:5173`). Trỏ sang `backend/README.md` / `frontend/README.md`
     cho chi tiết, không chép lại hết.
   - Lệnh viết cho **Windows PowerShell** (máy hội đồng thường là Windows); chỗ nào khác trên macOS/Linux thì ghi một dòng.
7. **Kiểm thử** — lệnh chạy: `pytest` (backend), `npx vitest run`, e2e (`npm run dev:mock` rồi `npm run e2e`). Số
   lượng test: **chỉ ghi số có nguồn**. Số đã có: backend `600 passed` (Claude chạy 23/11/2026, nhánh `trien-khai`);
   vitest `668 passed / 41 tệp` và e2e `14/14 bộ` (Claude chạy lại khi chấm AG2, 23/11/2026). Không bịa số khác.
8. **Bảo mật & quyền riêng tư** — 4–6 gạch đầu dòng, lấy từ `CLAUDE.md` mục 6–8 (token trong bộ nhớ, ảnh không lưu ở
   trình duyệt, màn check-in không hiện email/SĐT/MSSV, phân quyền ở backend, ảnh tải lên luôn chờ xác minh…).
9. **Tài liệu** — danh sách link tới `docs/04`, `docs/05`, `docs/06`, `docs/08`, `docs/QUYET_DINH_THIET_KE.md`,
   `docs/GIOI_HAN_DA_BIET.md`, `deploy/HUONG_DAN_VPS.md`.
10. **Tác giả** — dòng "Đồ án tốt nghiệp — Khoa Công nghệ Thông tin, Trường Đại học Kiến trúc Đà Nẵng, 2026" và
    chỗ trống `<Họ tên sinh viên — MSSV>` / `<Giảng viên hướng dẫn>` để anh tự điền. **Không tự điền tên thật.**

### Các tệp triển khai nằm ở nhánh khác — đọc bằng `git show`, KHÔNG checkout

`Dockerfile`, `.dockerignore`, `deploy/*` đang ở nhánh `trien-khai` (sẽ gộp vào `main` lúc khóa code). Đọc chúng mà
không đổi nhánh, không mở thư mục `DOANTN-trien-khai`:

```
git show trien-khai:Dockerfile
git show trien-khai:deploy/docker-compose.local.yml
git show trien-khai:deploy/docker-compose.yml
git show trien-khai:deploy/HUONG_DAN_VPS.md
git show trien-khai:deploy/env.production.example
```

Link trong README trỏ tới `deploy/...` như thể đã gộp — đúng với bản nộp cuối.

### Không được làm

- **Không chạy bất kỳ lệnh nào lên CSDL** (không `seed`, không `alembic`, không `pytest` — pytest xóa sạch DB test).
  Không chạy `docker`. Không đọc `backend/.env` hay `deploy/.env.production`. Chỉ đọc `*.env.example`.
- Không ghi mật khẩu Admin, IP máy chủ, chuỗi kết nối, token vào README.
- Không thêm huy hiệu (badge) giả, ảnh chụp không có thật, số liệu không có nguồn.
- Không sửa code, không sửa tệp ngoài 3 tệp trên. Không commit.

### Tiêu chí đạt (Claude chấm bằng đúng các bước này)

1. `git diff --stat` + `git status` chỉ có 3 tệp trên.
2. Claude **làm theo từng lệnh** của README gốc (Cách A trên Docker, Cách B trên một bản sao repo sạch với CSDL thử).
   **Mỗi lệnh sai / thiếu bước / sai đường dẫn: −1 điểm.**
3. Mọi link tương đối trong 3 README trỏ tới tệp có thật (sau khi gộp `trien-khai`). Link chết: −0,5 mỗi link.
4. Mọi con số có nguồn (tệp + dòng) hoặc ghi rõ "chạy ngày …". Số không nguồn: −1.
5. Không có mật khẩu Admin, IP, chuỗi kết nối, token. Có: **0 điểm** cả bài.
6. Đọc lên trôi chảy với người không phải lập trình viên: phần 1–3 hiểu được mà không cần biết code.

### Báo cáo nộp

```
AG1 — báo cáo
- Tệp đã sửa/tạo: <3 tệp + số dòng thêm/bớt>
- Nguồn từng con số trong README: <số → tệp:dòng>
- Lệnh trong README mà bạn KHÔNG tự chạy được (vì luật cấm chạy DB/docker): <liệt kê — Claude sẽ chạy>
- Chỗ cần anh tự điền: <liệt kê>
```
