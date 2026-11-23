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
