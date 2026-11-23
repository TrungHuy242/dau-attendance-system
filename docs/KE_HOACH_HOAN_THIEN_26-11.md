# Kế hoạch hoàn thiện và deploy — hạn nộp thứ Năm 26/11/2026

> Viết 23/11/2026 (thứ Hai). Còn **3 ngày làm việc**: thứ Hai tối, thứ Ba, thứ Tư; sáng thứ Năm chỉ kiểm và nộp.
> Nguyên tắc: **không thêm chức năng mới** (CLAUDE.md mục 1). Ba ngày này chỉ làm cho app **chạy được trên web, ổn định,
> người khác tự chạy được, demo trơn tru**. Mọi thứ đang chạy tốt thì không đụng.

---

## 1. Hiện trạng (đã kiểm 23/11)

| Mặt | Tình trạng |
|---|---|
| Chức năng | Đủ màn hình theo docs/04 + docs/05 + docs/06 + docs/08 (ban tổ chức), đã gộp `main`, tag `v1.0-do-so-lieu` |
| Test | pytest 587 · vitest 668 · e2e 14/14 bộ · test tay phần K đạt (trừ 1 ý ghi rõ) |
| Deploy | **Chưa có gì**: không Dockerfile, không cấu hình máy chủ, không README gốc |
| Rủi ro deploy đã thấy | Frontend gọi `/api` tương đối + cookie refresh `SameSite=lax` → phải chạy **cùng một tên miền**; backend cần OpenCV + MediaPipe + 41 MB mô hình → cần **≥ 1 GB RAM**; seed dùng mật khẩu chung `123456` cho cả **Admin** → không được lên mạng công khai như vậy |
| Việc mở trong TODO | Test chập chờn (2 e2e), kiểm object URL ở MH-31, nhãn form thiếu `htmlFor`, B7/B8 chờ số liệu đo, B9 chờ địa chỉ liên hệ, báo cáo Word |

## 2. Mục tiêu thứ Năm — "xong" nghĩa là

1. **Một đường link HTTPS** mở được từ máy cô và từ **điện thoại** (camera chạy được vì có HTTPS, không cần mkcert).
2. Trên link đó: tài khoản demo dữ liệu **giả**, Admin mật khẩu mạnh, chạy trọn kịch bản demo 5 phút.
3. **README gốc**: người khác clone về chạy được bằng vài lệnh (cả cách chạy local lẫn Docker).
4. Toàn bộ test xanh trên bản nộp, tag **`v1.1`** trên `main`.
5. **Video demo dự phòng** 5 phút (phòng khi mạng hỏng lúc thuyết trình).

## 3. Chia việc

### 3.1 Cách hai bên làm song song mà không giẫm chân

- **Claude** làm trong **git worktree riêng**, nhánh `trien-khai` (thư mục khác, cùng repo) — chỉ đụng tệp deploy và cấu hình.
- **Antigravity** làm ở thư mục chính, nhánh `hoan-thien`, **chỉ** sửa đúng các tệp ghi trong đề bài từng việc.
- Luật cũ giữ nguyên với Antigravity: không commit, không push, không đổi nhánh, không đọc `backend/.env`, không đụng CSDL dev.
- Claude chấm từng việc (thang 10, dưới 8 thì Claude tự sửa), commit sau khi anh duyệt; cuối thứ Tư gộp cả hai nhánh vào `main`.

### 3.2 Việc của Claude

| Mã | Việc | Kết quả kiểm được |
|---|---|---|
| **C1** | Gói app thành **một container**: build frontend → FastAPI phục vụ luôn trang tĩnh (SPA) và `/api` trên cùng tên miền; tự chạy `alembic upgrade head` khi khởi động | `docker build` + `docker run` trên máy anh, mở `http://localhost:8080` chạy trọn luồng đăng nhập → check-in |
| **C2** | Cấu hình bản production: `ENVIRONMENT=production` (cookie `Secure`), JWT secret ngẫu nhiên, tắt trang `/api/docs`, CORS đúng tên miền; **seed demo riêng** — Admin mật khẩu mạnh lấy từ biến môi trường, tài khoản demo giữ mật khẩu dễ nhớ nhưng không có quyền Admin | Test backend mới cho seed demo; kiểm cookie `Secure` trên link thật |
| **C3** | **Deploy** lên nơi anh chọn (mục 5) + CSDL Neon miễn phí (lưu bền, không hết hạn như Render) | Link HTTPS chạy; thử trên **điện thoại thật** của anh |
| **C4** | Viết lại **kịch bản demo một vai** (Trưởng ban) + nội dung **slide bảng phân quyền** | Claude tự chạy trọn luồng trên link deploy bằng Playwright, chụp ảnh từng cảnh |
| **C5** | Chấm việc của Antigravity; chạy lại toàn bộ test; gộp nhánh; tag `v1.1` | Kết quả lệnh + log |

### 3.3 Việc của Antigravity (đề bài chi tiết Claude viết sau khi anh duyệt kế hoạch)

Chọn việc **có đầu ra kiểm được bằng lệnh**, ít rủi ro — rút kinh nghiệm T5/T6a (báo cáo sai ở frontend).

| Mã | Việc | Tệp được sửa | Claude chấm bằng |
|---|---|---|---|
| **AG1** | **README gốc** + cập nhật `backend/README.md`, `frontend/README.md`: giới thiệu, kiến trúc, chạy local, chạy Docker (sau C1), tài khoản demo, link deploy | 3 tệp README | Claude làm theo **từng lệnh** trên máy sạch; sai một lệnh là trừ điểm |
| **AG2** | Nhãn form gắn ô nhập (`htmlFor`/`id`) ở form tạo/sửa sự kiện và form thêm tài khoản (lỗi trợ năng cũ) | 2–3 component form | vitest + e2e + Claude bấm vào nhãn kiểm focus |
| **AG3** | Sửa 2 e2e chập chờn (`checkin-luong-chinh` bước khóa 3 giây, `checkin-xac-minh` bước bố cục) — **sửa cách đo của test, không sửa sản phẩm** | 2 tệp `frontend/e2e/*.mjs` | Chạy mỗi bộ 10 lần liền phải xanh cả 10 |
| **AG4** | Kiểm Playwright cho 4 đường thu hồi object URL ở MH-31 (TODO dòng 241) | 1 tệp e2e mới | Claude cài đột biến bỏ `revokeObjectURL` — test phải đỏ |

### 3.4 Việc của anh (chỉ anh làm được)

| Khi nào | Việc |
|---|---|
| Hôm nay | Duyệt kế hoạch + trả lời mục 5 |
| Thứ Ba | Tạo tài khoản nơi deploy + Neon (Claude hướng dẫn từng bước, **anh tự dán bí mật vào trang cài đặt**, không gửi vào chat) |
| Thứ Tư | Thử link trên điện thoại; tập demo 2 lần; **quay video dự phòng**; chép số liệu vào báo cáo Word |
| Thứ Năm | Nộp |

## 4. Lịch

| Ngày | Claude | Antigravity | Anh |
|---|---|---|---|
| **T2 23/11 tối** | Viết đề bài AG1–AG4; bắt đầu C1 (Dockerfile, chạy thử local) | AG2 | Duyệt kế hoạch |
| **T3 24/11** | C1 xong → C2 → C3 deploy bản thử; chấm AG2 | AG3, rồi AG4 | Tạo tài khoản deploy + Neon |
| **T4 25/11** | C3 bản chính, thử điện thoại; C4 kịch bản + chạy thử trên link; chấm AG3, AG4; **22:00 khóa code**, gộp `main`, chạy toàn bộ test | AG1 (README, cần link deploy từ C3) | Tập demo, quay video |
| **T5 26/11 sáng** | Kiểm khói link deploy lần cuối; tag `v1.1`; push | — | Nộp |

**Cắt giảm nếu trễ** (bỏ theo thứ tự này, từ dưới lên): AG4 → AG3 → AG2. **Không bao giờ bỏ**: C1–C3 (deploy), C4 (kịch bản), README, video dự phòng.

## 5. Quyết định (anh chốt 23/11)

- **Nơi deploy:** VPS nhỏ + CSDL Neon làm link chính; Cloudflare Tunnel trên máy anh làm link dự phòng.
- **Nộp thứ Năm:** link web, mã nguồn, báo cáo Word, video / demo trực tiếp — đủ cả bốn.
- **Kế hoạch:** duyệt, bắt đầu ngay 23/11. Đề bài Antigravity ở `docs/KE_HOACH_ANTIGRAVITY_HOAN_THIEN.md`.

### Bảng so sánh lúc chọn (lưu lại để ghi vào báo cáo)

**Nơi chạy backend** (Claude đã tra 23/11):

| Lựa chọn | Chi phí | Ưu | Nhược |
|---|---|---|---|
| **VPS nhỏ** 1–2 GB RAM (DigitalOcean / Vultr / nhà cung cấp Việt Nam) + Neon | ~100–150 nghìn đồng/tháng | Chạy 24/7, đủ RAM cho nhận diện, HTTPS tự động qua Caddy, cô mở lúc nào cũng được | Tốn tiền; anh phải tạo máy và thêm khóa SSH |
| **Máy của anh + Cloudflare Tunnel** | Miễn phí | Dựng nhanh nhất, máy anh khỏe nên nhận diện nhanh, có HTTPS cho điện thoại | Link chỉ sống khi laptop bật và đang chạy |
| Render gói miễn phí | Miễn phí | Không cần quản máy | Chỉ 512 MB RAM, 0,1 CPU — nhiều khả năng không đủ cho OpenCV + MediaPipe; ngủ sau 15 phút, mất khoảng 1 phút để dậy |
| Hugging Face Spaces | Miễn phí (trên giấy) | Tài liệu ghi 16 GB RAM | Diễn đàn đang báo gói CPU miễn phí bị khóa với tài khoản thường — không chắc dùng được |

**Claude khuyên:** VPS làm link chính, Cloudflare Tunnel trên máy anh làm **link dự phòng** cho buổi thuyết trình.

**Câu hỏi khác:** thứ Năm nộp những gì (link, mã nguồn, báo cáo Word, video)? Cô có yêu cầu link chạy đến ngày bảo vệ 31/12
không? Câu trả lời quyết định có cần VPS chạy hơn một tháng.

## 6. Rủi ro và cách chặn

| Rủi ro | Chặn |
|---|---|
| Lộ dữ liệu thật trên mạng | Bản deploy chỉ có seed giả + khuôn mặt của chính anh; **không bao giờ** sao CSDL dev lên |
| Ai đó vào Admin bằng `123456` | Seed demo lấy mật khẩu Admin từ biến môi trường (C2); tắt `/api/docs` |
| Thiếu RAM khi nhận diện | Thử `docker run --memory=1g` trên máy anh trước khi deploy (C1) |
| Hai agent sửa trùng tệp | Worktree riêng + danh sách tệp được phép trong đề bài; Claude kiểm `git diff --stat` trước khi chấm |
| Antigravity báo cáo sai | Như cũ: grep "ĐỘT BIẾN", chạy lại test trên code nộp, đòi đối chứng dương |
| Mạng hỏng lúc thuyết trình | Link dự phòng (Tunnel) + video quay sẵn |
