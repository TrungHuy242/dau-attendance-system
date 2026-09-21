# BƯỚC 4 — Design system (qua Hallmark) + đưa dự án lên GitHub

---

## PHẦN 0 — Xử lý 2 vấn đề còn lại của bước 3

### (a) Menu không tô sáng ở màn hình con — SỬA NGAY
Đổi `selectedKeys` trong `AppShell.tsx` sang so khớp tiền tố, chọn key dài nhất khớp được:

```tsx
const selectedKey = (items ?? [])
  .map((i) => String(i!.key))
  .filter((key) => location.pathname === key || location.pathname.startsWith(key + '/'))
  .sort((a, b) => b.length - a.length)[0];

<Menu mode="inline" items={items} selectedKeys={selectedKey ? [selectedKey] : []} ... />
```

### (b) F5 kẹt ở Spin — VÁ TẠM, xử lý thật ở bước 5
Trong `main.tsx` (hoặc `Providers`), gọi `setBootstrapped()` **không điều kiện** khi app khởi động. Hệ quả tạm thời: F5 sẽ về `/login`, chấp nhận được trong giai đoạn mock.
Ở bước 5, thay bằng: `hadSession()` → gọi `/auth/refresh` → thành công thì `setSession`, thất bại thì `clearSession`.
Ghi `// TODO(buoc-5): thay bang goi /auth/refresh` ngay tại chỗ vá.

---

## PHẦN 1 — Cài Hallmark & chọn theme

```bash
npx skills add nutlope/hallmark
```
Claude Code tự nhận skill ở `~/.claude/skills/hallmark/`.

### Vì sao không để Hallmark dựng UI trực tiếp
Hallmark mạnh ở landing page và trang marketing. Dự án này là **ứng dụng quản trị nội bộ**: 23 màn hình, chủ yếu là bảng, form, biểu đồ, và một màn hình camera. Ant Design đã lo phần component. Nếu để Hallmark dựng lại từ đầu, bạn mất công gấp đôi và vỡ tiến độ.

**Cách dùng đúng:** lấy theme + token, không lấy layout.

### Brief đưa cho Hallmark
```
Sản phẩm: ứng dụng web nội bộ cho trường đại học — điểm danh sinh viên bằng nhận diện khuôn mặt.
Người dùng: giảng viên, sinh viên, quản trị viên. Dùng trong lớp học, trên laptop, đôi khi ánh sáng kém.
Tính chất: công cụ làm việc hằng ngày, dữ liệu dày (bảng, biểu đồ), phiên làm việc ngắn nhưng lặp lại.
Cảm giác cần có: đáng tin cậy, rõ ràng, nghiêm túc nhưng không khô cứng. Đây là hệ thống xử lý
dữ liệu sinh trắc học nên giao diện phải toát lên sự cẩn trọng, không "vui nhộn", không gradient tím,
không hiệu ứng thừa.
Bối cảnh: Trường Đại học Kiến trúc Đà Nẵng — người dùng có gu thẩm mỹ, giao diện quá xấu sẽ bị chú ý.

RÀNG BUỘC BẮT BUỘC:
1. Toàn bộ chữ là TIẾNG VIỆT CÓ DẤU. Font phải hỗ trợ đầy đủ bộ ký tự Việt (Inter, Be Vietnam Pro,
   Source Sans 3, Lexend, Plus Jakarta Sans...). Font nào thiếu dấu tiếng Việt là loại thẳng.
2. Hệ thống component là Ant Design v5, không đổi.
3. Kết quả cần là BỘ TOKEN, không phải trang HTML.
```

### Đầu ra cần có: `src/shared/theme/design.md`
- Bảng màu: primary, success, warning, error, info, 3 cấp màu chữ, 2 cấp nền, màu viền
- Font chữ + thang cỡ chữ (tối đa 6 bậc)
- Bo góc, đổ bóng, thang khoảng cách
- Quy ước màu riêng cho nghiệp vụ:
  - Nguồn `Khuôn mặt` vs `Thủ công` — hai màu phân biệt rõ, không chỉ khác sắc độ
  - Trạng thái hồ sơ: chưa đăng ký / chờ xác nhận / hợp lệ / vô hiệu hóa
  - Cảnh báo ngưỡng vắng
  - **Phải phân biệt được khi in đen trắng và với người mù màu đỏ–lục.** Luôn kèm chữ hoặc icon, không dùng mỗi màu.

### Nạp vào Ant Design: `src/shared/theme/antdTheme.ts`
```ts
import type { ThemeConfig } from 'antd';

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: '...',
    colorSuccess: '...',
    colorWarning: '...',
    colorError: '...',
    fontFamily: "'...', -apple-system, 'Segoe UI', sans-serif",
    fontSize: 14,
    borderRadius: 6,
    colorBgLayout: '...',
  },
  components: {
    Table: { headerBg: '...' },
    Menu: { itemSelectedBg: '...' },
  },
};
```
Sửa `providers.tsx` dùng `theme={antdTheme}`. **Không viết màu rời trong component**, mọi màu phải lấy từ token.

### Việc còn lại của bước 4
1. `src/shared/theme/tokens.ts` — hằng số cho màu nghiệp vụ (nguồn điểm danh, trạng thái hồ sơ).
2. Component dùng chung trong `shared/components/`: `PageHeader`, `DataTable` (bọc Table, gắn sẵn phân trang + rỗng + loading), `EmptyState`, `ErrorState`, `ConfirmDialog`, `ReasonModal` (modal bắt buộc nhập lý do — dùng lại ở điểm danh thủ công, sửa kết quả, vô hiệu hóa hồ sơ), `SourceTag`, `FaceProfileStatusTag`.
3. Một trang `/dev/styleguide` (chỉ hiện khi `import.meta.env.DEV`) bày tất cả component trên để soát nhanh.

---

## PHẦN 2 — GitHub

### 2.1 Tạo repo
1. Vào github.com → **New repository**
2. Tên: `dau-attendance-system`
3. **Chọn Private.** Bắt buộc: dự án liên quan dữ liệu sinh trắc học và danh sách sinh viên. Đến lúc nộp muốn công khai thì đổi sau.
4. Không tick "Add README", "Add .gitignore" (đã có sẵn trong dự án)

### 2.2 `.gitignore` — kiểm tra trước khi commit lần đầu
```gitignore
node_modules/
dist/
.env
.env.*
!.env.example

# Chứng chỉ dev
*.pem
.vite/

# Dữ liệu cá nhân — TUYỆT ĐỐI KHÔNG ĐẨY LÊN
data/faces/
data/embeddings/
*.jpg
*.jpeg
*.png
*.mp4
!src/assets/**

# IDE / OS
.vscode/
.idea/
Thumbs.db
.DS_Store
```
Riêng logo hoặc icon của dự án thì đặt trong `src/assets/` (đã được loại trừ ở dòng `!src/assets/**`).

### 2.3 Đẩy lần đầu
```bash
git init
git add .
git commit -m "chore: khoi tao du an frontend (buoc 3)"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/dau-attendance-system.git
git push -u origin main
```

### 2.4 Quy ước commit
Dạng: `<loại>: <việc đã làm>`
`feat` tính năng mới · `fix` sửa lỗi · `chore` cấu hình, dọn dẹp · `docs` tài liệu · `refactor` sửa cấu trúc không đổi hành vi

Ví dụ:
```
feat: man hinh phien nhan dien (S-23)
fix: dung MediaStream khi roi man hinh camera
docs: cap nhat CLAUDE.md theo buoc 4
```
Dùng tiếng Việt không dấu trong commit để tránh lỗi mã hóa trên Windows.

### 2.5 Nhánh
Làm một mình thì **commit thẳng lên `main`**, không cần nhánh phụ. Đổi lại phải giữ `main` luôn chạy được: không commit code đang lỗi.

Riêng **ngày 01/11 (Code Freeze)**, tạo tag:
```bash
git tag -a v1.0-code-freeze -m "Code freeze 01/11/2026"
git push origin v1.0-code-freeze
```
Tag này là bằng chứng bạn giữ đúng cam kết đóng băng tính năng — đáng giá khi trình bày trước Hội đồng.

### 2.6 Quy tắc từ giờ trở đi
**Xong mỗi bước là commit + push.** Cuối mỗi bước, Claude Code phải:
1. Chạy `npm run build`, chắc chắn không lỗi
2. `git status` xem có file nào không nên đẩy lên không
3. Commit theo quy ước ở 2.4
4. `git push`
5. Báo lại mã commit

**Không bao giờ commit:** ảnh/video khuôn mặt, file embedding, danh sách sinh viên thật, `.env`, chứng chỉ `.pem`.

### 2.7 Thêm vào `CLAUDE.md`
Bổ sung vào mục 9:
```
- Xong mỗi bước: chạy npm run build → kiểm tra git status → commit theo quy ước → push lên main → báo mã commit.
- Trước khi commit, rà lại xem có file ảnh, video, dữ liệu sinh viên thật hay .env bị thêm nhầm không.
```

---

## Checklist nghiệm thu bước 4
- [ ] Menu tô sáng đúng ở cả màn hình con (`/lecturer/classes/CLS01`)
- [ ] F5 không còn kẹt ở Spin
- [ ] Có `design.md` và `antdTheme.ts`, giao diện đổi màu theo token mới
- [ ] Font hiển thị tiếng Việt có dấu đầy đủ, không bị lỗi dấu hay thiếu ký tự
- [ ] Trang `/dev/styleguide` bày đủ component dùng chung
- [ ] `ReasonModal` chặn được nút xác nhận khi chưa nhập lý do
- [ ] Trạng thái vẫn phân biệt được khi chuyển ảnh chụp màn hình sang đen trắng
- [ ] Repo private đã tạo, code đã push lên `main`
- [ ] `git log` có ít nhất 2 commit, `.env` và file ảnh không nằm trong repo
