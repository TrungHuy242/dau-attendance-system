# Đặc tả hệ thống điểm danh sự kiện bằng nhận diện khuôn mặt — Bản nháp 0.1
> Ngày 01/10/2026 · Dựa trên `03_ChuyenHuong_SuKien_v0.2.md` và các quyết định cùng ngày.
> **Thay thế** phần Actor, Use Case, RBAC, quy tắc nghiệp vụ của file 01 và toàn bộ file 02.
> Phần Audit Log tầng CSDL (file 01 mục 5) và đánh giá AI (file 01 mục 6) **giữ nguyên ý**, chỉ đổi đơn vị "sinh viên – buổi" thành "người – sự kiện".
> File 01, 02 đã xóa khỏi nhánh chính, xem tại tag `truoc-chuyen-huong` trên GitHub.
> **Duyệt 01/10/2026:** mục 5 (cả 5 đề xuất) và các câu hỏi cũ 4–9 ở mục 10 — đã ghi vào thân tài liệu.
> **Sửa 08/10/2026 (giảng viên xác nhận):** gửi khuôn mặt có **hai cách** — chụp trực tiếp hoặc tải ảnh lên.
> Bỏ `PENDING_REVIEW`, thay bằng `PENDING_VERIFICATION` "Chờ xác minh"; việc xác minh chuyển từ Admin
> sang người quản lý **tại sự kiện** (BR-24, BR-26, BR-36). Các chỗ sửa: mục 2, 3, 4, 5.4, 6, 7, 8.
> **Sửa 27/10/2026 — tài khoản do nhà trường cấp** (docs/06): bỏ MH-02, MH-03, UC-02, UC-03; tài khoản người
> của trường do Admin cấp (tạo lẻ hoặc nhập CSV), mật khẩu ban đầu là MSSV, sinh viên đăng nhập **bằng MSSV** (cán bộ, khách: email) (BR-44..BR-48).
> **Sửa 04/11/2026 — rà tài liệu theo code:** BR-03, BR-08, BR-31, mục 7, mục 8, mục 10. Quyết định thiết kế: `QUYET_DINH_THIET_KE.md`; giới hạn và rủi ro: `GIOI_HAN_DA_BIET.md`.
> Nhãn: `[CHỐT]` đã quyết định · `[ĐX]` đề xuất, chờ duyệt · `[HỎI]` cần hỏi lại cô · `[WON'T]` không làm ở bản này

Mã trong tài liệu này **đánh số lại từ đầu**. Mã cũ (S-xx, UC-xx, BR-xx của file 01, 02) chỉ còn
xuất hiện trong mã nguồn chưa chuyển và trong bảng đối chiếu ở **mục 9**. Màn hình mới dùng tiền tố
**MH-** để không nhầm với S-xx cũ trong lúc chuyển đổi.

---

## 1. Actor và vai trò

| Mã | Actor | Enum `ROLE` | Ghi chú |
|---|---|---|---|
| ACT-01 | Quản trị viên | `ADMIN` | Tài khoản cán bộ hệ thống. **Không** tham gia sự kiện, **không** có hồ sơ khuôn mặt, không kiêm vai trò khác `[CHỐT]` |
| ACT-02 | Người quản lý sự kiện | `ORGANIZER` | Quyền **cấp thêm** trên một tài khoản `PARTICIPANT`, do Admin cấp. Vẫn tham gia sự kiện khác, vẫn có hồ sơ khuôn mặt của chính mình `[CHỐT]` |
| ACT-03 | Người tham gia | `PARTICIPANT` | Mọi tài khoản tự đăng ký: sinh viên, giảng viên, khách trường ngoài `[CHỐT]` |
| ACT-04 | Khách chưa đăng nhập | — | Chỉ xem danh sách và chi tiết sự kiện công khai, tạo tài khoản |

**Vai trò cộng dồn** `[CHỐT]`: một tài khoản mang **tập** vai trò, không phải một vai trò.
Các tập hợp lệ: `{ADMIN}`, `{PARTICIPANT}`, `{PARTICIPANT, ORGANIZER}`. Không có `ORGANIZER` đứng
một mình, không có `ADMIN` đi kèm vai trò khác.

> Hệ quả hợp đồng: `User.role: Role` đổi thành `User.roles: Role[]`. Route guard kiểm "có chứa",
> không kiểm "bằng". Thu quyền `ORGANIZER` không đụng tới hồ sơ khuôn mặt, đăng ký hay lịch sử
> tham gia của tài khoản đó.

---

## 2. Danh sách màn hình

### Chung và công khai
| Mã | Màn hình | Route FE `[ĐX]` | Từ màn cũ | Mức |
|---|---|---|---|---|
| MH-01 | Đăng nhập (+ liên kết "Tạo tài khoản") | `/login` | S-01 | Sửa nhỏ |
| ~~MH-02~~ | ~~Tạo tài khoản~~ — *bỏ 27/10/2026: tài khoản do nhà trường cấp (docs/06)* | ~~`/register`~~ → chuyển về `/login` | — | Bỏ |
| ~~MH-03~~ | ~~Xác nhận email~~ — *bỏ 27/10/2026 (docs/06)* | — | — | Bỏ |
| MH-04 | Đổi mật khẩu | `/<vai trò>/change-password` | S-02 | Giữ |
| MH-05 | Danh sách sự kiện công khai | `/events` | — | **Mới** |
| MH-06 | Chi tiết sự kiện + nút Đăng ký (đã đăng ký: Hủy đăng ký, Thêm vào lịch — 11/11/2026) | `/events/:eventId` | — | **Mới** |
| MH-07 | Trang lỗi 403 / 404 | `/403`, `*` | 403, 404 | Giữ |

### Quản trị viên
| Mã | Màn hình | Route FE `[ĐX]` | Từ màn cũ | Mức |
|---|---|---|---|---|
| MH-10 | Tổng quan | `/admin` | S-10 | Sửa số liệu |
| MH-11 | Tài khoản: cấp / thu quyền Người quản lý sự kiện | `/admin/accounts` | S-11 | Sửa nhỏ |
| MH-12 | Tất cả sự kiện: **chỉ xem** + "Đổi người quản lý" có lý do | `/admin/events` | S-12 (+ thao tác của S-14) | Sửa vừa |
| MH-13 | Hồ sơ khuôn mặt + danh sách "Chờ xác minh" (chỉ xem, có vô hiệu hóa) | `/admin/face-profiles` | S-15 | Sửa vừa |
| MH-14 | Nhật ký | `/admin/audit-log` | S-16 | Giữ |

### Người quản lý sự kiện — nhóm menu "Sự kiện tôi quản lý"
| Mã | Màn hình | Route FE `[ĐX]` | Từ màn cũ | Mức |
|---|---|---|---|---|
| MH-20 | Sự kiện tôi quản lý | `/organizer` | S-20 | Sửa vừa |
| MH-21 | Tạo / sửa sự kiện | `/organizer/events/new`, `/organizer/events/:eventId/edit` | S-22 (một phần) | **Mới** |
| MH-22 | Chi tiết sự kiện: DS đăng ký, trạng thái hồ sơ khuôn mặt (thấy trước ai "Chờ xác minh"), nút mở phiên check-in | `/organizer/events/:eventId` | S-21 | Sửa vừa |
| MH-23 | Màn hình check-in (thêm bố cục dọc cho điện thoại, khung "Chờ xác minh" giấy tờ) | `/organizer/events/:eventId/checkin` | S-23 | Giữ phần lớn |
| MH-24 | Kết quả check-in và xác nhận | `/organizer/events/:eventId/results` | S-25 | Sửa vừa |
| MH-25 | Thống kê và xuất danh sách | `/organizer/reports` | S-31 | Sửa vừa |

### Người tham gia — với ORGANIZER là nhóm menu "Sự kiện tôi tham gia"
| Mã | Màn hình | Route FE `[ĐX]` | Từ màn cũ | Mức |
|---|---|---|---|---|
| MH-30 | Trang chính: sự kiện sắp tới đã đăng ký (nhãn đếm ngược, "Xem tất cả"), khung nhắc sự kiện trong 24 giờ tới — 11/11/2026 | `/participant` | S-40 | Sửa vừa |
| MH-31 | Hồ sơ khuôn mặt của tôi: gửi (chụp trực tiếp hoặc tải ảnh lên), gửi lại, xóa | `/participant/face-profile` | S-29 (một phần) | Sửa lớn |
| MH-32 | **Sự kiện đã đăng ký** (đổi tên từ "Lịch sử tham gia" 11/11/2026): tab "Sắp tới" (đếm ngược, hạn hủy, Xem chi tiết / Thêm vào lịch / Hủy đăng ký) + tab "Đã kết thúc" (kết quả, mở rộng dòng để xem chi tiết) | `/participant/history` (`?tab=da-ket-thuc`) | S-41 + S-42 | Sửa vừa |

**Tổng: 21 mã — 5 mới, 13 sửa, 3 giữ** (403 và 404 chung một mã). File 03 v0.1 ghi "7 mới" là sai, đã sửa ở v0.2.

**Bố cục cho ORGANIZER** `[CHỐT]`: một khung chung, menu trái hai nhóm "Sự kiện tôi quản lý"
(MH-20..25) và "Sự kiện tôi tham gia" (MH-30..32). PARTICIPANT chỉ thấy nhóm thứ hai.

**Sửa 11/11/2026 (phản hồi test tay chức năng 5, người làm đồ án duyệt phương án A):** người tham gia không tìm ra
chỗ xem / hủy sự kiện đã đăng ký và chưa có nhắc lịch. (1) MH-32 thành "Sự kiện đã đăng ký" hai tab — tên menu không
dùng "Sự kiện của tôi" vì trùng mục MH-20 của Người quản lý. (2) Thẻ ở MH-05 đã đăng ký vẫn giữ link "Xem chi tiết".
(3) MH-30 nhắc trong ứng dụng khi sự kiện bắt đầu trong 24 giờ tới hoặc đang diễn ra, kèm nhắc gửi khuôn mặt nếu
chưa có hồ sơ dùng được. (4) Nút "Thêm vào lịch" (MH-06, MH-08, MH-32) tải file `.ics` sinh trên trình duyệt, chỉ
chứa tên, giờ, địa điểm, mã, link sự kiện; nhắc trước 1 ngày và 1 giờ (Google Lịch bỏ qua nhắc trong file nhập,
dùng nhắc mặc định của nó). Không thêm API: dùng `GET /me/registrations` và API hủy sẵn có. Email / Zalo / thông báo
đẩy vẫn không làm (docs/05 mục 5) — hướng phát triển.

**Bỏ:** S-13 Import sinh viên · S-14 Phân công giảng viên (còn lại thao tác "Đổi người quản lý" ở MH-12) ·
S-27 Timeline ra/vào · S-30 Cấu hình camera và vạch ảo · S-42 Chi tiết buổi (gộp vào MH-32).

> **Ghi chú bổ sung 12/11/2026:** MH-20, MH-21, MH-22, MH-23, MH-24, MH-25, MH-08 có thay đổi theo
> `docs/08_DacTa_BanToChuc.md` mục 8. Không thêm mã màn hình mới.

---

## 3. Use Case

| Mã | Use Case | Actor | MoSCoW |
|---|---|---|---|
| UC-01 | Đăng nhập / đăng xuất / đổi mật khẩu | Mọi tài khoản | Must |
| ~~UC-02~~ | ~~Tạo tài khoản~~ — *bỏ 27/10/2026: Admin cấp tài khoản (UC-19, docs/06)* | — | — |
| ~~UC-03~~ | ~~Xác nhận email~~ — *bỏ 27/10/2026: tài khoản trường cấp coi như đã xác nhận* | — | — |
| UC-04 | Xem danh sách và chi tiết sự kiện công khai | Khách, mọi tài khoản | Must |
| UC-05 | Đăng ký / hủy đăng ký sự kiện | Người tham gia | Must |
| UC-06 | Gửi khuôn mặt lần đầu (tự phục vụ, có đồng ý; chụp trực tiếp có thử thách, hoặc tải ảnh lên) | Người tham gia | Must |
| UC-07 | Gửi lại khuôn mặt | Người tham gia | Must |
| UC-08 | Xóa dữ liệu khuôn mặt của mình | Người tham gia | Must `[ĐX]` |
| UC-09 | Check-in bằng khuôn mặt | Người tham gia | Must |
| UC-10 | Xem lịch sử tham gia | Người tham gia | Must |
| UC-11 | Tạo / sửa / công bố sự kiện | Người quản lý | Must |
| UC-12 | Xem danh sách đăng ký và trạng thái hồ sơ khuôn mặt | Người quản lý | Must |
| UC-13 | Mở phiên check-in | Người quản lý | Must |
| UC-14 | Vận hành phiên check-in | Người quản lý | Must |
| UC-15 | Check-in thủ công khi có ngoại lệ | Người quản lý | Must |
| UC-16 | Đóng phiên và xác nhận danh sách tham gia | Người quản lý | Must |
| UC-17 | Sửa kết quả sau xác nhận | Người quản lý | Must |
| UC-18 | Thống kê và xuất danh sách tham gia | Người quản lý, Admin | Must |
| UC-19 | Quản lý tài khoản, cấp / thu quyền Người quản lý | Admin | Must |
| UC-20 | Xem tất cả sự kiện, đổi người quản lý | Admin | Must |
| UC-21 | Quản lý trạng thái hồ sơ khuôn mặt | Admin | Must |
| UC-22 | Xem hồ sơ "Chờ xác minh" (chỉ xem, vô hiệu hóa khi cần) | Admin | Must |
| UC-23 | Xem nhật ký (chỉ đọc) | Admin | Must |
| UC-24 | Tự xóa dữ liệu khuôn mặt sau 12 tháng không tham gia | Hệ thống (tác vụ định kỳ) | Could `[ĐX]` — chỉ backend |
| UC-25 | Xác minh giấy tờ tại sự kiện cho hồ sơ "Chờ xác minh" | Người quản lý | Must |

Quan hệ:
- UC-06, UC-07 **include** "Ghi nhận đồng ý", "Thử thách chống giả mạo", "Kiểm tra trùng hồ sơ", "Ghi nhật ký".
- UC-09 **include** "Thử thách chống giả mạo", "So khớp trong danh sách đăng ký của sự kiện".
- UC-25 **extend** UC-14 (người được nhận ra có hồ sơ `PENDING_VERIFICATION`).
- UC-15 **extend** UC-14 (không nhận ra / chưa có hồ sơ / hồ sơ bị vô hiệu hóa / camera lỗi / chủ động chọn thủ công).
- UC-05 **include** "Kiểm tra điều kiện đăng ký" (BR-06, BR-07, BR-08); hủy theo BR-34.
- UC-11 (khi đổi thời gian hoặc địa điểm sau công bố), UC-15, UC-17, UC-19, UC-20, UC-21, UC-25 **include** "Ghi nhật ký".

### 3.1 Luồng chính UC-06 `[ĐX]` — sửa 08/10/2026
1. **Tiền điều kiện:** đã đăng nhập, email đã xác nhận (BR-03), hồ sơ đang `NOT_ENROLLED`.
2. Màn hình MH-31 hiện nội dung đồng ý: mục đích, ai xem được, thời hạn lưu, cách xóa. Ô đồng ý **không tick sẵn**. Chưa tick → nút "Tiếp tục" khóa; máy chủ cũng từ chối (BR-23). Đồng ý áp cho **cả hai cách**.
3. Người dùng chọn một trong hai cách (BR-24). Màn hình ghi rõ: *"Tải ảnh lên thì hồ sơ cần ban tổ chức đối chiếu giấy tờ ở sự kiện đầu tiên bạn tham gia. Chụp trực tiếp thì không cần."*
   - **Chụp trực tiếp (khuyến khích):** đứng trước camera, qua thử thách chớp mắt / quay trái / quay phải (BR-25), chụp một khung hình.
   - **Tải ảnh lên:** chọn tệp JPG hoặc PNG, tối đa 5 MB. Trình duyệt vẽ lại ảnh qua canvas: xóa thông tin ẩn (EXIF, GPS), thu cạnh dài về tối đa 640px.
4. Người dùng xem lại đúng ảnh sẽ gửi (object URL trong bộ nhớ, BR-30) rồi bấm "Gửi".
5. Máy chủ kiểm chất lượng (đúng một khuôn mặt, đủ rõ, đủ cỡ), tạo đặc trưng, kiểm trùng (BR-26):
   - Không đạt chất lượng → báo **lý do cụ thể**, **không lưu gì**.
   - Chụp trực tiếp, không trùng → `ACTIVE`, ghi nhật ký.
   - Tải ảnh lên → `PENDING_VERIFICATION` (lý do `UPLOAD`), **không bao giờ** thẳng lên `ACTIVE`.
   - Trùng hồ sơ của tài khoản khác (cả hai cách) → `PENDING_VERIFICATION` (lý do `DUPLICATE`). Người gửi chỉ thấy "Hồ sơ đang chờ xác minh", **không** thấy trùng với ai.
- **Ngoại lệ:** ảnh không đạt / thử thách thất bại → không tạo hồ sơ, làm lại. Hủy giữa chừng → thu hồi ảnh xem trước, hồ sơ giữ nguyên.
- UC-07 giống UC-06; khác: hồ sơ cũ giữ `ACTIVE` cho tới khi hồ sơ mới thành `ACTIVE`, lúc đó hồ sơ cũ thành `REPLACED`. Hồ sơ mới vào `PENDING_VERIFICATION` thì hồ sơ cũ vẫn `ACTIVE`.

### 3.2 Luồng chính UC-25 — xác minh giấy tờ tại sự kiện `[CHỐT]` 08/10/2026
1. Người có hồ sơ `PENDING_VERIFICATION` đứng trước camera ở MH-23. So khớp + **thử thách chống giả mạo như mọi người** (BR-13).
2. Đạt → kết quả `NEEDS_VERIFICATION`, **chưa tạo bản ghi tham gia**. Banner công khai: *"Chào {họ tên} — mời gặp ban tổ chức để xác nhận"* (đổi 26/10/2026: không đòi xuất trình giấy tờ trước đám đông). Vòng nhận diện **chạy tiếp** cho người kế.
3. Người đó vào khung "Chờ xác minh" của người quản lý (màn rộng và bố cục dọc điện thoại).
4. Người quản lý bấm vào người đó, đối chiếu họ tên, đơn vị với người thật (danh sách khách mời, nhận mặt hoặc giấy tờ):
   - **"Xác nhận đúng người"** → hồ sơ `ACTIVE`; tạo bản ghi nguồn `FACE`, đánh dấu *đã xác minh tại sự kiện*; ghi nhật ký.
   - **"Không đúng người"** (bắt buộc lý do) → **không** tạo bản ghi; hồ sơ về `NOT_ENROLLED` (xóa đặc trưng); ghi nhật ký. Người đó vẫn được check-in thủ công nếu ban tổ chức xác định đúng người.
- Chỉ người quản lý của **đúng sự kiện đó** xác minh được; không xác minh cho chính mình (BR-18).
- MH-22 hiện trước ai trong danh sách đăng ký đang "Chờ xác minh" để chuẩn bị.

---

## 4. Ma trận phân quyền

✅ được phép · 🔸 trong phạm vi · 📝 bắt buộc lý do + nhật ký · ❌ không cấp quyền (không có endpoint, hoặc máy chủ trả 403)

| Thao tác | Khách | PARTICIPANT | + ORGANIZER | ADMIN |
|---|---|---|---|---|
| Xem DS / chi tiết sự kiện đã công bố | ✅ | ✅ | ✅ | ✅ |
| Xem sự kiện `DRAFT` | ❌ | ❌ | 🔸 của mình | ✅ |
| Tạo tài khoản | ❌ (khách ngoài trường: tài khoản khách qua link, docs/05) | — | — | ✅ 📝 tạo lẻ / nhập CSV (BR-35, BR-48) |
| Đăng ký / hủy đăng ký sự kiện | ❌ | ✅ (BR-06, BR-07, BR-34) | ✅ kể cả sự kiện mình quản lý | ❌ |
| Gửi / gửi lại / xóa khuôn mặt **của mình** (chụp trực tiếp hoặc tải ảnh lên, chỉ ở MH-31) | ❌ | ✅ | ✅ | ❌ |
| Tạo / sửa / công bố sự kiện | ❌ | ❌ | 🔸 của mình (đổi giờ, địa điểm sau công bố: 📝, BR-33) | ❌ |
| Xem DS đăng ký + trạng thái hồ sơ khuôn mặt | ❌ | ❌ | 🔸 sự kiện mình quản lý | ✅ |
| Mở / đóng phiên, xác nhận danh sách | ❌ | ❌ | 🔸 sự kiện mình quản lý | ❌ |
| Gửi khung hình nhận diện | ❌ | ❌ | 🔸 phiên `OPEN` của mình | ❌ |
| Check-in thủ công | ❌ | ❌ | 🔸 📝 — **trừ chính mình** (BR-18) | ❌ |
| Xác minh giấy tờ hồ sơ "Chờ xác minh" tại sự kiện | ❌ | ❌ | 🔸 sự kiện mình quản lý, "Không khớp" 📝 — **trừ chính mình** (BR-36) | ❌ |
| Sửa kết quả sau xác nhận | ❌ | ❌ | 🔸 📝 — **trừ bản ghi của chính mình** (BR-18) | ❌ |
| Xem kết quả | ❌ | 🔸 của mình | 🔸 sự kiện mình quản lý | ✅ |
| Thống kê và xuất danh sách | ❌ | ❌ | 🔸 sự kiện mình quản lý | ✅ |
| Cấp / thu quyền ORGANIZER, khóa, reset mật khẩu | ❌ | ❌ | ❌ | ✅ 📝 |
| Đổi người quản lý sự kiện | ❌ | ❌ | ❌ | ✅ 📝 |
| Xem danh sách "Chờ xác minh"; vô hiệu hóa, xóa hồ sơ | ❌ | ❌ | ❌ | ✅ 📝 (không duyệt / từ chối) |
| Xem / tải xuống ảnh, đặc trưng khuôn mặt | ❌ | ❌ | ❌ | ❌ |
| Tải ảnh khuôn mặt lên **cho người khác**, gán khuôn mặt cho người khác | ❌ | ❌ | ❌ | ❌ |
| Xem nhật ký | ❌ | ❌ | ❌ (lịch sử sửa của bản ghi ở MH-24) | ✅ chỉ đọc |

**Nguyên tắc giữ nguyên từ file 01:** kiểm vai trò chưa đủ, mọi quyền 🔸 phải kiểm phạm vi ở
máy chủ. ORGANIZER gọi sự kiện không phải của mình → 403 (hoặc 404 để không lộ sự kiện `DRAFT`), **trừ khi** là thành viên ban
tổ chức của sự kiện đó: khi ấy quyền theo bảng dưới (bổ sung 12/11/2026). Cột "+ ORGANIZER" ở bảng trên là quyền của Trưởng ban.

### Bảng quyền ban tổ chức (bổ sung 12/11/2026 theo docs/08 mục 4)

> Bảng này **bổ sung** cho ma trận ở trên: chi tiết quyền của từng thành viên ban tổ chức trong một sự kiện, không thay ma trận
> cũ. Không có trong bảng là **không được** (BR-52).

| Thao tác | Trưởng ban | Nhóm Check-in | Nhóm Mời khách | Admin |
|---|:---:|:---:|:---:|:---:|
| Sửa, công bố, xóa bản nháp | Có | | | |
| Thêm, bớt thành viên | Có | | | |
| Xem thành viên | Có | Có | Có | Xem |
| Xem sự kiện, phiên, kết quả, báo cáo | Có | Có | Có | Xem |
| Mở, đóng phiên | Có | Có | | |
| Nhận diện, check-in thủ công | Có | Có | | |
| Xác nhận đúng / không đúng người | Có | Có | | |
| **Xác nhận phiên, sửa kết quả** | Có | | | |
| Xem danh sách đăng ký | Có, có email | Có, **không email** | Có, có email | Xem, có email |
| Xem khách mời | Có, có email | Có, **không email** | Có, có email | |
| Thêm, sửa, xóa, nhập khách mời | Có | | Có | |
| Xem, đánh dấu, bỏ đánh dấu quà | Có | | Có | |
| Xuất danh sách không email | Có | Có | Có | Xem |
| Xuất có email, xuất Danh sách liên hệ, gỡ đồng ý | Có | | Có | |

---

## 5. Hai máy trạng thái và quan hệ giữa chúng `[CHỐT]`

### 5.1 Vòng đời sự kiện — `EVENT_STATUS`
```
DRAFT ──(ORGANIZER bấm "Công bố")──> PUBLISHED ──(tới startsAt)──> ONGOING ──(tới endsAt)──> ENDED
```
- `DRAFT → PUBLISHED` ("Đã công bố"): **chỉ do thao tác** của ORGANIZER. Điều kiện: đủ trường bắt buộc, `startsAt` ở tương lai.
- `PUBLISHED → ONGOING → ENDED`: **chỉ theo thời gian**. Máy chủ tính từ đồng hồ khi đọc; không có nút chuyển tay, không có tác vụ nền.
- **Đổi 05/10/2026:** `REGISTRATION_OPEN` → `PUBLISHED`. Việc còn nhận đăng ký là nhãn **tính ra** từ trạng thái, hạn đăng ký và số chỗ: "Đang nhận đăng ký", "Hết hạn đăng ký", "Đã đủ chỗ" — không phải trạng thái lưu trữ.
- Không quay ngược. Xóa sự kiện: chỉ khi còn `DRAFT`. Hủy sự kiện đã công bố: `[WON'T]` ở bản này.
  *(26/10/2026: đã làm — nút "Xóa bản nháp" ở MH-22, chỉ người quản lý của chính sự kiện; `DELETE /events/{id}`,
  đã công bố → 422, người quản lý khác → 404, Admin → 403; ghi nhật ký `EVENT_DELETE`.)*

### 5.2 Phiên check-in — `SESSION_STATUS`
```
(chưa có) ──(ORGANIZER mở, trong khung giờ)──> OPEN ──(ORGANIZER đóng)──> CLOSED ──(ORGANIZER xác nhận)──> CONFIRMED
```
- **Mỗi sự kiện đúng một phiên** (BR-10). Đóng rồi không mở lại.
- Mở chỉ được trong **khung giờ check-in** = `[startsAt − CHECKIN_OPEN_BEFORE_MINUTES, endsAt]`, mặc định 30 phút (BR-11).
- Tới `endsAt` mà phiên còn `OPEN` → máy chủ tự chuyển `CLOSED`. Lý do: ngoài khung giờ thì không được check-in nữa, để phiên "mở" là nói dối về trạng thái.
- Sau `CONFIRMED`: sửa được, bắt buộc lý do, lưu lịch sử (BR-19).

### 5.3 Quan hệ
| Sự kiện \ Phiên | chưa có | OPEN | CLOSED | CONFIRMED |
|---|---|---|---|---|
| `DRAFT` | ✅ | ❌ không mở được | ❌ | ❌ |
| `PUBLISHED` | ✅ | ✅ chỉ trong 30 phút trước `startsAt` | ✅ | ✅ |
| `ONGOING` | ✅ | ✅ | ✅ | ✅ |
| `ENDED` | ✅ (không ai mở → mọi người đăng ký ghi `ABSENT` khi xác nhận) | ❌ (tự đóng lúc `endsAt`) | ✅ | ✅ |

- Hai máy độc lập: sự kiện sang `ENDED` **không** tự xác nhận phiên; xác nhận phiên **không** đổi trạng thái sự kiện.
- Sự kiện `ENDED` mà chưa có phiên: ORGANIZER vẫn "xác nhận danh sách" được — mọi người đăng ký đều `ABSENT`, có thể check-in thủ công từng người kèm nguyên nhân `CAMERA_ERROR` hoặc `MANUAL_CHOICE`. Cách này phủ trường hợp hỏng thiết bị cả buổi.

### 5.4 Hồ sơ khuôn mặt — `FACE_PROFILE_STATUS` (sửa 08/10/2026)
```
NOT_ENROLLED ──(chụp trực tiếp + qua thử thách + không trùng)──> ACTIVE
NOT_ENROLLED ──(tải ảnh lên + đạt chất lượng)──> PENDING_VERIFICATION   (lý do UPLOAD)
NOT_ENROLLED ──(cả hai cách + TRÙNG tài khoản khác)──> PENDING_VERIFICATION   (lý do DUPLICATE)
PENDING_VERIFICATION ──(người quản lý: "Xác nhận đúng người" tại sự kiện, nhật ký)──> ACTIVE
PENDING_VERIFICATION ──(người quản lý: "Không đúng người" 📝)──> NOT_ENROLLED   (đặc trưng bị xóa)
ACTIVE ──(gửi lại thành công)──> REPLACED   (hồ sơ mới thành ACTIVE)
mọi trạng thái ──(Admin vô hiệu hóa 📝)──> DISABLED
ACTIVE / PENDING_VERIFICATION ──(người dùng tự xóa)──> NOT_ENROLLED
```
| Giá trị | Nhãn |
|---|---|
| `NOT_ENROLLED` | Chưa đăng ký |
| `ACTIVE` | Hợp lệ |
| `PENDING_VERIFICATION` | Chờ xác minh |
| `DISABLED` | Vô hiệu hóa |
| `REPLACED` | (nội bộ, khi đăng ký lại) |

- Bỏ `PENDING` cũ ("chờ giảng viên xác nhận") và `PENDING_REVIEW` (Admin duyệt trùng) — gộp vào `PENDING_VERIFICATION`.
- **Ảnh tải lên không bao giờ thẳng lên `ACTIVE`**: không có thử thách chống giả mạo lúc gửi, nên phải đối chiếu người thật + giấy tờ thật một lần.
- `DISABLED` không tự gửi lại được; Admin mở lại thì về `NOT_ENROLLED`.

---

## 6. Quy tắc nghiệp vụ

### Tài khoản và vai trò
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-01 | [CHỐT] | *(27/10/2026: không còn tự đăng ký — BR-44, docs/06.)* Mọi tài khoản tự đăng ký là `PARTICIPANT`. `ORGANIZER` chỉ do Admin cấp thêm, kèm lý do, ghi nhật ký. Vai trò cộng dồn (mục 1). Tài khoản Admin tạo hộ: xem BR-35 |
| BR-02 | [CHỐT] | `ADMIN` không tham gia sự kiện, không có hồ sơ khuôn mặt, không kiêm vai trò khác |
| BR-03 | [CHỐT] | *(Sửa 04/11/2026: không còn mã xác nhận email — docs/06.)* Gửi khuôn mặt cần `emailVerified`: tài khoản trường cấp có sẵn giá trị này, khách được miễn và ảnh luôn "Chờ xác minh" (BR-42). Đăng ký sự kiện `PUBLIC` không cần email đã xác nhận (sự kiện `INTERNAL`: BR-06) |
| BR-04 | [ĐX] | Chỉ thu họ tên, email, đơn vị (khoa / trường / cơ quan); số điện thoại không bắt buộc |

### Sự kiện và đăng ký
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-05 | [CHỐT] | Chỉ ORGANIZER tạo và sửa sự kiện, chỉ sự kiện mình quản lý. Admin **không** tạo hay sửa nội dung; chỉ "Đổi người quản lý", bắt buộc lý do — Admin không làm thay việc nghiệp vụ |
| BR-06 | [CHỐT] | Sự kiện `INTERNAL` vẫn hiện ở danh sách công khai, có nhãn "Nội bộ trường". *(Sửa 07/11/2026: xét theo tài khoản, không theo đuôi email, vì giảng viên có thể dùng email ngoài.)* Chỉ tài khoản **do trường cấp** (không phải khách) **đã xác nhận** mới đăng ký được. Sự kiện `PUBLIC` không bắt điều kiện email |
| BR-07 | [ĐX] | Đăng ký được khi sự kiện `PUBLISHED` hoặc `ONGOING`, chưa quá `registrationDeadline`, còn chỗ. Mỗi người một đăng ký mỗi sự kiện |
| BR-08 | [ĐX] | Không có quầy đăng ký tại chỗ. Người đến mà chưa đăng ký quét QR ở cửa, đăng ký trên điện thoại, rồi check-in. Muốn nhận người đến muộn thì đặt hạn đăng ký bằng giờ kết thúc; đăng ký lúc phiên đang mở tự tạo bản ghi điểm danh, không cần code thêm. Chờ cô xác nhận |
| BR-09 | [CHỐT] | Không đổi người quản lý khi phiên đang `OPEN` → 409. Phiên lưu tên người quản lý tại lúc mở, nên kết quả đã xác nhận giữ tên người cũ |

### Check-in
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-10 | [CHỐT] | Mỗi sự kiện đúng một phiên check-in. Sự kiện nhiều ngày / nhiều phiên: `[WON'T]` |
| BR-11 | [CHỐT] | ORGANIZER mở phiên bằng tay, chỉ trong khung giờ `[startsAt − 30 phút, endsAt]` (tham số `CHECKIN_OPEN_BEFORE_MINUTES`). Ngoài khung: nút khóa kèm lý do; máy chủ trả 422 `BUSINESS_RULE_VIOLATION` |
| BR-12 | [ĐX] | Chỉ so khớp với người **đã đăng ký đúng sự kiện đó** và có hồ sơ `ACTIVE` hoặc `PENDING_VERIFICATION` (hồ sơ chờ xác minh đi theo BR-36) |
| BR-13 | [ĐX] | Ghi nhận nguồn `FACE` chỉ khi qua thử thách **và** độ tương đồng vượt ngưỡng (hai pha như cũ) |
| BR-14 | [ĐX] | Mỗi người tối đa một lượt check-in mỗi sự kiện; lần sau trả `ALREADY_RECORDED` |
| BR-15 | [CHỐT] | *(Sửa 01/11/2026, khớp đề cương: chỉ so trong danh sách đã đăng ký, không so cả CSDL.)* Người chưa đăng ký đứng trước camera không được nhận ra → `LOW_CONFIDENCE`, chữ "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức". Không nói người đó là ai. Bỏ kết quả `NOT_REGISTERED`: so cả CSDL làm người đã đăng ký đứng ngược sáng bị báo nhầm "chưa đăng ký" |
| BR-16 | [CHỐT] | Màn hình check-in là không gian công khai: lượt thành công hiện **họ tên + đơn vị**. Không email, không số điện thoại, không MSSV (khách không có MSSV) |
| BR-17 | [CHỐT] | Check-in thủ công: ORGANIZER của sự kiện, bắt buộc chọn nguyên nhân, nguồn `MANUAL`. Lý do chữ **tùy chọn** (sửa 28/11/2026, N12 — docs/09 mục 11) |
| BR-18 | [CHỐT] | ORGANIZER **không** check-in thủ công và **không** sửa kết quả của **chính mình** ở sự kiện mình quản lý (xung đột lợi ích). Chặn ở máy chủ: 403 |
| BR-19 | [CHỐT] | Sửa kết quả sau `CONFIRMED`: bắt buộc lý do, lưu lịch sử cũ → mới, người, thời gian |
| BR-20 | [CHỐT] | Kết quả thủ công hoặc đã sửa **không** tính là AI nhận đúng; lượt AI thất bại trước đó vẫn tính vào đánh giá |
| BR-21 | [CHỐT] | Tỷ lệ thủ công tính trên cặp (người, sự kiện), mỗi cặp một lần; người đăng ký mà không đến **không** vào mẫu số |

### Khuôn mặt và dữ liệu cá nhân
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-22 | [CHỐT] | Mỗi người gửi khuôn mặt một lần, dùng cho mọi sự kiện |
| BR-23 | [CHỐT] | Phải có **đồng ý rõ ràng** trước khi gửi: ô riêng, không tick sẵn, nêu mục đích, ai xem được, thời hạn lưu, cách xóa. Lưu phiên bản nội dung và thời điểm đồng ý. Rút đồng ý = xóa đặc trưng |
| BR-24 | [CHỐT] | Hai cách gửi (sửa 08/10/2026): **chụp trực tiếp** (khuyến khích) hoặc **tải ảnh lên**. Tải lên chỉ ở MH-31, chỉ cho chính mình: JPG/PNG, tối đa `UPLOAD_MAX_MB` (5) MB; trình duyệt vẽ lại qua canvas, **xóa EXIF/GPS**, cạnh dài tối đa 640px; máy chủ kiểm chất lượng (đúng một khuôn mặt, đủ rõ, đủ cỡ), không đạt → báo lý do cụ thể, **không lưu gì**. Không vai trò nào tải ảnh khuôn mặt cho người khác hay gán khuôn mặt cho người khác |
| BR-25 | [ĐX] | Chụp trực tiếp: thử thách chống giả mạo ngay lúc gửi, không chỉ lúc check-in. Ảnh tải lên không có thử thách → luôn `PENDING_VERIFICATION` (BR-26) |
| BR-26 | [CHỐT] | Ảnh tải lên → `PENDING_VERIFICATION`, **không bao giờ** thẳng lên `ACTIVE`. Đặc trưng mới quá giống hồ sơ `ACTIVE` của **tài khoản khác** (cả hai cách) → `PENDING_VERIFICATION`. Không lộ danh tính tài khoản kia cho người gửi. Xác minh theo BR-36. *31/10/2026: so trùng cả hồ sơ `PENDING_VERIFICATION`; xác nhận đúng người một ca trùng → hồ sơ bên kia về `PENDING_VERIFICATION` (một khuôn mặt chỉ `ACTIVE` ở một tài khoản); hồ sơ `ACTIVE` gửi lại khuôn mặt **khác hẳn** mặt cũ → `PENDING_VERIFICATION`, lý do `FACE_CHANGED` (khóa đổi mặt).* |
| BR-27 | [CHỐT] | Không vai trò nào xem hoặc tải xuống ảnh, đặc trưng khuôn mặt. Admin chỉ quản lý trạng thái: xem danh sách "Chờ xác minh" kèm lý do (tải ảnh lên / trùng hồ sơ), vô hiệu hóa, xóa — có lý do + nhật ký; **không** duyệt / từ chối. ORGANIZER chỉ thấy **trạng thái** hồ sơ của người đăng ký sự kiện mình |
| BR-28 | [ĐX] | Người dùng tự xóa dữ liệu khuôn mặt của mình bất cứ lúc nào → `NOT_ENROLLED` |
| BR-29 | [ĐX] | Tự xóa dữ liệu khuôn mặt sau `FACE_RETENTION_MONTHS` (12) tháng không tham gia sự kiện nào. Chỉ backend |
| BR-30 | [CHỐT] | Ảnh xem trước ở MH-31 (khung vừa chụp hoặc ảnh vừa chọn để tải lên) chỉ là object URL trong bộ nhớ, thu hồi ngay khi gửi, hủy, chụp lại / chọn lại hoặc rời trang. Không lưu xuống trình duyệt, không gửi lại |

### Nhật ký
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-31 | [CHỐT] | Nhật ký ghi người, đối tượng, hành động, thời gian, lý do; không ảnh, không đặc trưng; chỉ ghi thêm ở tầng CSDL (file 01 mục 5): trigger chặn sửa, xóa và tài khoản ứng dụng chỉ có `SELECT`, `INSERT` trên hai bảng nhật ký (ADR-07) |
| BR-32 | [CHỐT] | Thay đổi nghiệp vụ và dòng nhật ký nằm trong cùng một transaction |

### Bổ sung khi duyệt 01/10/2026
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-33 | [CHỐT] | Sửa sự kiện sau khi công bố: được sửa. Đổi **thời gian** hoặc **địa điểm** bắt buộc lý do, ghi nhật ký. Không hạ số người tối đa thấp hơn số đã đăng ký → 409 `CONFLICT` *01/11/2026 (B10): đã mở phiên check-in thì **khóa giờ bắt đầu**, giờ kết thúc **chỉ được kéo dài** — sự kiện trễ giờ thì kéo dài để phiên không tự đóng giữa chừng (khuyến nghị đặt giờ kết thúc dư ~30 phút). Bấm Kết thúc phiên khi còn người chờ xác minh: hộp xác nhận báo số người; check-in thủ công một người đang chờ thì người đó rời khung "Chờ xác minh".* |
| BR-34 | [CHỐT] | Người tham gia hủy đăng ký được **trước `registrationDeadline`**; chỗ được trả lại ngay. Lý do: sự kiện giới hạn chỗ mà không cho hủy thì báo đầy trong khi thực tế còn trống. Quá hạn → 422 `BUSINESS_RULE_VIOLATION`. *04/11/2026 (B11): phiên đã `CONFIRMED` mà đã có bản ghi điểm danh → 409, kết quả đã xác nhận chỉ đổi qua sửa kết quả có lý do (BR-19).* |
| BR-36 | [CHỐT] | Xác minh tại sự kiện (08/10/2026): hồ sơ `PENDING_VERIFICATION` vẫn qua thử thách như mọi người; đạt → `NEEDS_VERIFICATION`, **chưa tạo bản ghi**, vào khung "Chờ xác minh", vòng nhận diện chạy tiếp. Người quản lý **của đúng sự kiện** bấm "Xác nhận đúng người" → `ACTIVE` + bản ghi `FACE` đánh dấu đã xác minh giấy tờ + nhật ký; "Không khớp" (bắt buộc lý do) → **không** bản ghi, hồ sơ `NOT_ENROLLED` (xóa đặc trưng) + nhật ký. Không xác minh cho chính mình |
| BR-35 | [CHỐT] | Admin tạo tài khoản hộ (cán bộ không tự đăng ký): tập vai trò `{PARTICIPANT}` hoặc `{ADMIN}`, mật khẩu tạm, bắt đổi mật khẩu lần đầu (cơ chế `mustChangePassword` giữ từ hệ cũ). *27/10/2026: có MSSV thì mật khẩu ban đầu là MSSV (BR-46); thêm nhập CSV (BR-48) — docs/06* |

### An toàn phiên đăng nhập
| Mã | Quy tắc |
|---|---|
| SEC-01 | Đổi người dùng trên cùng trình duyệt không rò cache dữ liệu của người trước (giữ) |
| SEC-02 | Màn hình check-in quay về phía đám đông: không hiện thông tin liên lạc (thay SEC-03 cũ) |

### Ban tổ chức (bổ sung 12/11/2026)
| Mã | Nhãn | Quy tắc |
|---|---|---|
| BR-50 | [CHỐT] | Mỗi sự kiện có một Trưởng ban và không hoặc nhiều thành viên. Mỗi người tối đa một nhóm trong một sự kiện. Chỉ Trưởng ban thêm, bớt thành viên. Sự kiện đã kết thúc thì không đổi thành viên |
| BR-51 | [CHỐT] | Thành viên phải là tài khoản đang hoạt động có vai trò `ORGANIZER`, không phải Trưởng ban. Admin không phải thành viên |
| BR-52 | [CHỐT] | Quyền theo bảng mục 4. Không có trong bảng là **không được**. Admin giữ quyền xem như hiện tại, không làm việc nghiệp vụ (BR-05) |
| BR-53 | [CHỐT] | Xung đột lợi ích (mở rộng BR-18): người thuộc ban tổ chức không tự check-in thủ công, không tự xác nhận đúng người, không tự sửa kết quả, không tự đánh dấu quà cho mình. Máy chủ chặn, 403 |
| BR-54 | [CHỐT] | Danh sách khách mời không chiếm chỗ và không tham gia nhận diện. Trạng thái tự tính, khớp theo email. Mỗi email một dòng trong một sự kiện |
| BR-55 | [CHỐT] | Quà: chỉ sự kiện bật "Có quà tặng". Chỉ người `PRESENT` mới nhận. Mỗi người mỗi sự kiện một lần. Không vượt số lượng nếu có nhập. Bỏ đánh dấu bắt buộc lý do. **Không dùng khuôn mặt để phát quà** |
| BR-56 | [CHỐT] | Email liên hệ: biểu mẫu có ô riêng, không tick sẵn. Chỉ người đã tick mới vào Danh sách liên hệ. Rút đồng ý: báo ban tổ chức, Trưởng ban hoặc Nhóm Mời khách gỡ, bắt buộc lý do |
| BR-57 | [CHỐT] | Danh sách khách mời tự xóa sau 12 tháng kể từ giờ kết thúc sự kiện (`INVITATION_RETENTION_MONTHS`) |
| BR-58 | [CHỐT] | Màn hình check-in giữ nguyên BR-16: không email, không số điện thoại, không MSSV |

---

## 7. Enum và tham số cấu hình

```ts
ROLE = "ADMIN" | "ORGANIZER" | "PARTICIPANT";            // User.roles: Role[]
EVENT_STATUS = "DRAFT" | "PUBLISHED" | "ONGOING" | "ENDED";
// Nhan TINH RA, khong luu: REGISTRATION_STATE = "OPEN" | "DEADLINE_PASSED" | "FULL"
//   ("Đang nhận đăng ký" / "Hết hạn đăng ký" / "Đã đủ chỗ") — chot 05/10/2026
EVENT_VENUE_TYPE = "INDOOR" | "OUTDOOR";                  // dùng cho thực nghiệm (file 03 mục 9)
EVENT_AUDIENCE = "INTERNAL" | "PUBLIC";
SESSION_STATUS = "OPEN" | "CLOSED" | "CONFIRMED";         // giữ
ATTENDANCE_SOURCE = "FACE" | "MANUAL";                    // giữ
ATTENDANCE_STATUS = "PRESENT" | "ABSENT";                 // giữ; ABSENT = đã đăng ký mà không đến
MANUAL_REASON =
  "RECOGNITION_FAILED" | "LIVENESS_FAILED" | "CAMERA_ERROR" |
  "NO_FACE_PROFILE" | "PROFILE_DISABLED" | "MANUAL_CHOICE";   // NOT_ENROLLED -> NO_FACE_PROFILE
FACE_PROFILE_STATUS =
  "NOT_ENROLLED" | "ACTIVE" | "PENDING_VERIFICATION" | "DISABLED" | "REPLACED";  // 08/10: PENDING_REVIEW -> PENDING_VERIFICATION
FACE_ENROLL_METHOD = "LIVE" | "UPLOAD";                   // 08/10/2026
FACE_VERIFICATION_REASON = "UPLOAD" | "DUPLICATE";        // vì sao "Chờ xác minh"
UPLOAD_QUALITY_ISSUE = "NO_FACE" | "MULTIPLE_FACES" | "BLURRY" | "TOO_SMALL";  // ảnh tải lên không đạt
RECOGNIZE_OUTCOME =
  "ACCEPTED" | "ALREADY_RECORDED" | "NO_FACE" | "LIVENESS_FAILED" |
  "LOW_CONFIDENCE" |                                         // 01/11: bỏ NOT_REGISTERED (BR-15)
  "CHALLENGE_PENDING" | "MULTIPLE_FACES" |
  "NEEDS_VERIFICATION";                                      // 08/10: qua thử thách, chờ đối chiếu giấy tờ
CHALLENGE_TYPE = "BLINK" | "TURN_LEFT" | "TURN_RIGHT";    // giữ
FACE_CORRECTION_KIND = "MISIDENTIFIED" | "LEFT_AFTER_CHECKIN" | "OTHER";  // LEFT_AFTER_CHECKIN: "Rời sự kiện sau khi check-in"
API_ERROR_CODE = (giữ nguyên 8 giá trị)
EVENT_TEAM = "OPERATIONS" | "GUESTS";            // Nhóm Check-in | Nhóm Mời khách
EVENT_ACCESS = "LEAD" | "OPERATIONS" | "GUESTS"; // tư cách của NGƯỜI ĐANG XEM, null nếu không thuộc ban tổ chức
INVITATION_STATUS = "INVITED" | "REGISTERED" | "ATTENDED" | "GIFT_RECEIVED";  // TÍNH RA, không lưu
```

**Bỏ:** `PRESENCE_EVENT_TYPE`, `PRESENCE_EVENT_ORIGIN`, `INTERVAL_CLOSED_BY`, `INSIDE_SIDE`, `IMPORT_ROW_KIND`, mức cảnh báo vắng (`ABSENCE_LEVEL`).

| Tham số | Mặc định | Dùng ở |
|---|---|---|
| `CHECKIN_OPEN_BEFORE_MINUTES` | 30 | BR-11 |
| `INTERNAL_EMAIL_DOMAIN` | `dau.edu.vn` | BR-45 |
| `FACE_RETENTION_MONTHS` | 12 | BR-29 |
| `UPLOAD_MAX_MB` | 5 | BR-24 |
| `IMAGE_MAX_EDGE_PX` | 640 | BR-24, CLAUDE.md mục 7 |
| `INVITATION_RETENTION_MONTHS` | 12 | BR-57 |

Bảng đầy đủ, gồm các ngưỡng nhận diện và chống giả mạo: `THONG_SO_CHO_BAO_CAO.md`.

---

## 8. Hệ quả lên dữ liệu và hợp đồng API `[ĐX]`

Phác thảo để duyệt hướng; chi tiết trường và mã lỗi viết vào phụ lục hợp đồng ở đợt 3. Danh sách endpoint đang chạy: `backend/README.md`.

| Thực thể | Trường chính | Thay cho |
|---|---|---|
| `User` | `roles[]`, `fullName`, `email`, `emailVerified`, `organization`, `phone?`, `mustChangePassword` | `User` (bỏ `role` đơn, bỏ MSSV bắt buộc) |
| `Event` | `name`, `description`, `startsAt`, `endsAt`, `venueName`, `venueType`, `capacity?`, `registrationDeadline`, `audience`, `status`, `organizerId`, `organizerName`, `registeredCount` | `ClassSection` |
| `Registration` | `eventId`, `userId`, `registeredAt` | danh sách lớp (`enrollments`) |
| `CheckinSession` | `eventId` (duy nhất), `status`, `openedAt`, `organizerName` (chụp lúc mở) | `Session` (bỏ `periods`, `roomId`, `trackingEnabled`) |
| `AttendanceRecord` | `status`, `source`, `manualReason`, `similarityScore`, `recordedAt`, `identityVerified` (đã xác minh giấy tờ tại sự kiện, BR-36) | giữ (bỏ `absentPeriods`, `excused`) |
| `FaceProfile` | `status`, `method`, `verificationReason?`, `consentVersion`, `consentedAt`, `updatedAt` | giữ (bỏ `sameClass` trong cảnh báo trùng) |
| `IdentityVerification` | `sessionId`, `participantId`, `status` (chờ / khớp / không khớp), `createdAt`, `decidedBy`, `reason?` | **mới** 08/10/2026 (BR-36) |

| Nhóm | Endpoint |
|---|---|
| Công khai | `GET /public/events`, `GET /public/events/:id` |
| Tài khoản | `POST /auth/login`, `POST /auth/change-password`, `POST /auth/set-password`, `POST /users`, `POST /users/import`, `POST /public/events/:id/guest-registrations` |
| Người tham gia | `POST /events/:id/registrations`, `DELETE /events/:id/registrations/me`, `GET /me/registrations`, `GET /me/attendance`, `GET /me/face-profile`, `POST /me/face-profile/liveness`, `POST /me/face-profile` (chụp trực tiếp), `POST /me/face-profile/upload` (tải ảnh lên), `DELETE /me/face-profile` |
| Người quản lý | `GET /organizer/events`, `POST /events`, `PATCH /events/:id`, `POST /events/:id/publish`, `GET /events/:id/registrations`, `POST /events/:id/session`, `POST /sessions/:id/recognize`, `POST /sessions/:id/attendance/manual`, `POST /sessions/:id/close`, `POST /sessions/:id/confirm`, `PATCH /attendance-records/:id`, `GET /sessions/:id/verifications`, `POST /sessions/:id/verifications/:vid/match`, `POST /sessions/:id/verifications/:vid/mismatch`, `GET /reports/events/:id` (+ CSV) |
| Admin | `GET /admin/overview`, `POST /users/:id/organizer`, `GET /admin/events`, `PUT /events/:id/organizer`, `GET /admin/face-verifications` (chỉ xem), các endpoint hồ sơ khuôn mặt (vô hiệu hóa) và nhật ký cũ |

FE route theo `eventId` (mỗi sự kiện một phiên); API nhận diện vẫn theo `sessionId`.

---

## 9. Bảng đối chiếu mã cũ → mã mới

File 01, 02 đã xóa khỏi nhánh chính, xem tại tag `truoc-chuyen-huong` trên GitHub.

### 9.1 Màn hình
| Cũ | Mới | Ghi chú |
|---|---|---|
| S-01 Đăng nhập | MH-01 | + liên kết "Tạo tài khoản" |
| S-02 Đổi mật khẩu | MH-04 | |
| S-10 Tổng quan | MH-10 | số liệu sự kiện |
| S-11 Tài khoản | MH-11 | đổi vai trò → cấp / thu `ORGANIZER` |
| S-12 Lớp học phần | MH-12 | chỉ xem + đổi người quản lý |
| S-13 Import sinh viên | — | **bỏ** |
| S-14 Phân công giảng viên | (thao tác trong MH-12) | **bỏ màn**, giữ ý "đổi người phụ trách có lý do" |
| S-15 Hồ sơ khuôn mặt | MH-13 | + danh sách "Chờ xác minh" (chỉ xem) |
| S-16 Audit Log | MH-14 | |
| S-20 Lớp phụ trách | MH-20 | |
| S-21 Chi tiết lớp | MH-22 | + nút mở phiên |
| S-22 Mở buổi điểm danh | MH-21 (một phần), nút mở phiên ở MH-22 | **bỏ màn** |
| S-23 Phiên nhận diện | MH-23 | + bố cục dọc |
| S-25 Đóng & xác nhận buổi | MH-24 | bỏ số tiết, có phép |
| S-27 Timeline ra/vào | — | **bỏ** |
| S-29 Đăng ký khuôn mặt (GV) | MH-31 | tự phục vụ |
| S-30 Cấu hình camera | — | **bỏ** |
| S-31 Thống kê | MH-25 | bỏ ngưỡng vắng |
| S-40 Trang chính SV | MH-30 | |
| S-41 Lịch sử điểm danh | MH-32 | |
| S-42 Chi tiết buổi SV | MH-32 (mở rộng dòng) | **bỏ màn** |

### 9.2 Use Case
| Cũ | Mới | | Cũ | Mới |
|---|---|---|---|---|
| UC-01 | UC-01 | | UC-13 | UC-18 |
| UC-02 | UC-19 | | UC-14 | UC-06 (bỏ GV giám sát) |
| UC-03 | UC-20 (chỉ xem) | | UC-15 | UC-09 |
| UC-04 | **bỏ** | | UC-16 | UC-10 |
| UC-05 | UC-20 (đổi người quản lý) | | UC-17 | UC-08 (Could → Must) |
| UC-06 | UC-21 | | UC-18 | UC-07 |
| UC-07 | UC-23 | | UC-19 | UC-12 |
| UC-08 | UC-13 | | UC-20..UC-25 (ra/vào) | **bỏ** |
| UC-09 | UC-14 | | — | UC-02, 03, 04, 05, 11, 22, 24 (**mới**) |
| UC-10 | UC-15 | | | |
| UC-11 | UC-16 | | | |
| UC-12 | UC-17 | | | |

### 9.3 Quy tắc nghiệp vụ
| Cũ | Mới | Ghi chú |
|---|---|---|
| BR-01 GV được phân công mới mở buổi | BR-05, ma trận mục 4 | phạm vi theo người quản lý |
| BR-02 số tiết; tối đa 1 buổi OPEN/lớp | BR-10 | bỏ số tiết; một phiên mỗi sự kiện |
| BR-03 so khớp trong DS lớp | BR-12 | |
| BR-04 ghi FACE khi qua liveness + ngưỡng | BR-13 | |
| BR-05 1 bản ghi/buổi | BR-14 | |
| BR-06 thủ công có nguyên nhân + lý do | BR-17 | + BR-18 mới |
| BR-07 lịch sử sửa | BR-19 | |
| BR-08 GV nhập số tiết vắng | — | **bỏ** |
| BR-09 ngưỡng vắng | — | **bỏ** |
| BR-10 nghỉ có phép | — | **bỏ** |
| BR-11 đồng ý trước khi đăng ký | BR-23 | chặt hơn |
| BR-12 thủ công không tính AI đúng | BR-20 | |
| BR-13 Admin chỉ quản lý trạng thái | BR-27 | |
| BR-14 GV giám sát, đối chiếu thẻ | — | **bỏ**, thay bằng BR-03, BR-25, BR-26 |
| BR-15 Audit Log | BR-31 | |
| BR-16 GV chỉ xem trạng thái hồ sơ lớp mình | BR-27 | |
| BR-17 cùng transaction | BR-32 | |
| BR-18 không tải ảnh lên | BR-24 | 08/10/2026: tải lên được, chỉ ở MH-31 cho chính mình |
| BR-19 tỷ lệ thủ công tính một lần | BR-21 | |
| BR-20 trùng hồ sơ → cảnh báo GV | BR-26 | → `PENDING_VERIFICATION`, người quản lý xác minh tại sự kiện (BR-36) |
| BR-21 họ tên + MSSV che | BR-16 | họ tên + đơn vị |
| BR-22 liveness cả lúc đăng ký | BR-25 | |
| BR-23..BR-29 (ra/vào, file 02) | — | **bỏ** |
| SEC-01 rò cache khi đổi người dùng | SEC-01 | |
| SEC-02 mật khẩu ban đầu = MSSV | — | **bỏ** (không còn import) |
| SEC-03 màn nhận diện quay về phía lớp | SEC-02 | |

---

## 10. Còn mở

**Hỏi cô** `[HỎI]` (từ file 03 v0.2):
1. Tên đề tài A hay B; thủ tục đổi tên với khoa.
2. Không có quầy đăng ký tại chỗ, người đến muộn quét QR ở cửa (BR-08) — cô có đồng ý không.
3. ~~Báo lại cô: bắt xác nhận email trước khi gửi khuôn mặt~~ — hết hiệu lực: đã bỏ mã xác nhận email (docs/06, BR-03).

**Đã duyệt 01/10/2026** (trước là câu hỏi 4–9):
- Hủy đăng ký: **làm** — BR-34.
- Người quản lý không sửa kết quả của chính mình — BR-18.
- Admin tạo tài khoản hộ — BR-35.
- Sự kiện `PUBLIC` đăng ký không cần email đã xác nhận — BR-03 (phần gửi khuôn mặt đã đổi theo docs/06).
- `LEFT_AFTER_CHECKIN` giữ, nhãn "Rời sự kiện sau khi check-in".
- Sửa sự kiện sau công bố — BR-33.

### `[WON'T]` ở bản này
Sự kiện nhiều ngày / nhiều phiên · đăng ký tại chỗ · hủy sự kiện đã công bố · truyền hình ảnh từ
điện thoại về laptop · import danh sách người tham gia (nhập CSV **tài khoản** ở docs/06 là việc khác) · ra/vào, vạch ảo,
thời lượng có mặt · số tiết, ngưỡng vắng, nghỉ có phép · đa ngôn ngữ.

*12/11/2026: "phân công" đã rời danh sách này. Phân công theo từng sự kiện (ban tổ chức) làm theo docs/08, ADR-09.*
