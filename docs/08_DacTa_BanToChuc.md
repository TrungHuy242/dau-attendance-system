# Đặc tả ban tổ chức, khách mời, quà tặng, email liên hệ (Mức B)

> v0.1, 05/11/2026. **Đã duyệt 06/11/2026. Làm trên nhánh `ban-to-chuc` từ 12/11/2026.** Cô đã đồng ý hướng ở
> `07_DeXuat_NhomToChuc_QuaTang.md`. Đây là phần mở rộng được duyệt sau Code Freeze, nên khi làm phải giữ nguyên hành vi của mọi
> sự kiện không có thành viên nhóm.

## 0. Giả định thay cô (08/11/2026)

Cô chưa trả lời các câu hỏi làm rõ, anh quyết định làm theo các giả định dưới đây. Cô trả lời khác ở câu nào thì sửa đúng mục ghi
bên cạnh.

| # | Câu hỏi | Giả định đang làm | Sửa ở đâu nếu khác |
|---|---|---|---|
| 1 | "Team" là gì | Ban tổ chức riêng cho từng sự kiện, không phải đội cố định dùng chung | Mục 2, 5 |
| 2 | Ai được vào team | Chỉ tài khoản có quyền Người quản lý sự kiện (cán bộ, giảng viên). Sinh viên vào team là hướng phát triển | BR-51 |
| 3 | Mỗi nhóm làm gì | Theo bảng quyền mục 4. Chỉ Trưởng ban chốt kết quả | Mục 4 |
| 4 | Khách mời | Đại biểu, người ngoài trường. Ban tổ chức tự gửi link, hệ thống không gửi thư. Trạng thái tự tính: đã mời, đã đăng ký, đã đến, đã nhận quà | BR-54 |
| 5 | Quà tặng | Mọi người có mặt đều nhận được, có bộ lọc khách ngoài trường. Mỗi người một phần, số lượng nhập hay không tùy sự kiện. Ghi nhận trên hệ thống, không dùng khuôn mặt | BR-55 |
| 6 | Email | Ô đồng ý riêng, không tick sẵn. Chỉ xuất Danh sách liên hệ, hệ thống không gửi thư | BR-56 |
| 7 | Mức làm | Làm chạy được để demo (Mức B), 16–28/11, mốc cắt 25/11 | Mục 1 |

## 1. Lịch

Nộp báo cáo **09/12/2026**, bảo vệ **31/12/2026**. Mốc đo số liệu đi trước vì kết quả phải gắn một phiên bản code ổn định.

> **12/11/2026:** bắt đầu sớm trên nhánh `ban-to-chuc`, song song buổi đo. Chỉ gộp vào `main` sau khi có tag `v1.0-do-so-lieu`.

| Thời gian | Việc | Ai làm |
|---|---|---|
| 05–08/11 | Push code, A1 đến A4 trong `KE_HOACH_ANTIGRAVITY.md` | Anh, Antigravity |
| 08–15/11 | Thử camera, thử điện thoại, buổi đo. Xong thì gắn tag `v1.0-do-so-lieu` | Anh |
| 16–28/11 | T0 đến T7 ở mục 9 của đặc tả này, trên nhánh `ban-to-chuc` | Theo phân công |
| 29/11–02/12 | Test toàn bộ, đo lại nhanh độ trễ, gộp vào `main`, gắn tag `v1.1` | Anh, Claude |
| 03–09/12 | Hoàn thiện báo cáo, nộp | Anh |
| 10–31/12 | Luyện demo, chỉ sửa lỗi | Anh |

Mốc cắt: nếu **25/11** chưa xong T4 thì dừng, chỉ giữ phần cột email, để phần còn lại vào "Hướng phát triển".

## 2. Thuật ngữ và enum

Không thêm vai trò toàn hệ thống. `ROLE` giữ nguyên. Nhóm chỉ có hiệu lực trong một sự kiện.

> **25/11/2026:** nhãn của `OPERATIONS` đổi từ "Nhóm Quản lý sự kiện" thành **"Nhóm Check-in"**, vì chữ "quản lý" trùng với vai
> trò hệ thống "Người quản lý sự kiện" (quyền tạo sự kiện). Chuỗi enum không đổi. Trong báo cáo: "Nhóm Check-in (team quản lý
> sự kiện theo yêu cầu của cô)". Bản đề xuất 07 giữ tên cũ vì là hồ sơ lúc duyệt.

```ts
EVENT_TEAM = "OPERATIONS" | "GUESTS";            // Nhom Check-in | Nhom Moi khach
EVENT_ACCESS = "LEAD" | "OPERATIONS" | "GUESTS"; // tu cach cua NGUOI DANG XEM, null neu khong thuoc ban to chuc
INVITATION_STATUS = "INVITED" | "REGISTERED" | "ATTENDED" | "GIFT_RECEIVED";  // TINH RA, khong luu
```

**Trưởng ban** là `events.organizer_id`, không có dòng trong `event_members`.

## 3. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-50 | Mỗi sự kiện có một Trưởng ban và không hoặc nhiều thành viên. Mỗi người tối đa một nhóm trong một sự kiện. Chỉ Trưởng ban thêm, bớt thành viên. Sự kiện đã kết thúc thì không đổi thành viên |
| BR-51 | Thành viên phải là tài khoản đang hoạt động có vai trò `ORGANIZER`, không phải Trưởng ban. Admin không phải thành viên. **Sửa 27/11/2026:** bỏ điều kiện `ORGANIZER`, sinh viên vào được, tài khoản khách thì không (docs/09 mục 6b) |
| BR-52 | Quyền theo bảng mục 4. Không có trong bảng là **không được**. Admin giữ quyền xem như hiện tại, không làm việc nghiệp vụ (BR-05) |
| BR-53 | Xung đột lợi ích (mở rộng BR-18): người thuộc ban tổ chức không tự check-in thủ công, không tự xác nhận đúng người, không tự sửa kết quả, không tự đánh dấu quà cho mình. Máy chủ chặn, 403 |
| BR-54 | Danh sách khách mời không chiếm chỗ và không tham gia nhận diện. Trạng thái tự tính, khớp theo email. Mỗi email một dòng trong một sự kiện |
| BR-55 | Quà: chỉ sự kiện bật "Có quà tặng". Chỉ người `PRESENT` mới nhận. Mỗi người mỗi sự kiện một lần. Không vượt số lượng nếu có nhập. Bỏ đánh dấu bắt buộc lý do. **Không dùng khuôn mặt để phát quà** |
| BR-56 | Email liên hệ: biểu mẫu có ô riêng, không tick sẵn. Chỉ người đã tick mới vào Danh sách liên hệ. Rút đồng ý: báo ban tổ chức, Trưởng ban hoặc Nhóm Mời khách gỡ, bắt buộc lý do |
| BR-57 | Danh sách khách mời tự xóa sau 12 tháng kể từ giờ kết thúc sự kiện (`INVITATION_RETENTION_MONTHS`) |
| BR-58 | Màn hình check-in giữ nguyên BR-16: không email, không số điện thoại, không MSSV |

## 4. Bảng quyền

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

So với bản đề xuất, có **hai điểm thêm**:

- Nhóm Check-in được xem khách mời, vì BR-36 cần đối chiếu theo danh sách đó ngay tại cửa.
- Nhóm Check-in không thấy email cả trên màn hình, nếu không thì giới hạn ở file xuất không còn ý nghĩa.

## 5. Dữ liệu

Một migration cho mỗi việc T, nối sau `e5b9c3d7a128`. Khóa ngoại tới `events` đều `ON DELETE CASCADE`, để xóa bản nháp vẫn chạy.

| Bảng | Cột | Ràng buộc |
|---|---|---|
| `event_members` | `id`, `event_id`, `user_id`, `team`, `added_by_id`, `added_at` | Duy nhất (`event_id`, `user_id`). `team` kiểm bằng CHECK |
| `event_invitations` | `id`, `event_id`, `full_name`, `email`, `organization`, `note`, `created_by_id`, `created_at`, `updated_at` | Duy nhất (`event_id`, `email`). Email chữ thường |
| `event_gift_receipts` | `id`, `event_id`, `participant_id`, `given_by_id`, `given_by_name`, `given_at` | Duy nhất (`event_id`, `participant_id`) |
| `events` thêm | `has_gifts` bool mặc định false, `gift_quantity` int có thể rỗng | `gift_quantity` dương |
| `registrations` thêm | `contact_consent` bool mặc định false, `contact_consented_at` | |

Bỏ đánh dấu quà thì xóa dòng; lịch sử nằm ở `audit_logs`. Bảng mới phải nhận đúng quyền của nhóm `dau_app_quyen`.

## 6. Phân quyền trong code

Sửa `lay_su_kien_trong_pham_vi` trong `event_service.py`, thêm tham số `nhom_duoc_phep`, **mặc định rỗng**. Nghĩa là mọi chỗ gọi chưa
khai báo vẫn chỉ cho Trưởng ban và Admin như cũ. Thành viên chỉ được khi chỗ gọi khai báo rõ.

Thành viên không đúng nhóm nhận 403. Người không thuộc ban tổ chức giữ nguyên hành vi hiện tại, kể cả 404 với bản nháp.

| Hàm | Chế độ hiện tại | Nhóm được thêm |
|---|---|---|
| `open_session`, `close_session`, `manual_attendance` | `for_update=True` | OPERATIONS |
| `_kiem_tra_chung_xac_minh` | `for_update=True` | OPERATIONS |
| **`recognize_participant_face`** | **`for_update=False`** | OPERATIONS. **Không** cho GUESTS |
| `confirm_session`, `patch_attendance` | `for_update=True` | Không thêm |
| `update_event`, `publish_event`, `delete_draft_event` | `for_update=True` | Không thêm |
| `get_session`, `get_session_attendance`, `get_session_verifications`, `get_attendance_changes` | Đọc | OPERATIONS, GUESTS |
| `get_event_registrations`, `get_event_detail`, `get_event_report`, `export_event_report_csv` | Đọc | OPERATIONS, GUESTS |

**Bẫy cần tránh:** `recognize_participant_face` là thao tác ghi nhưng đang gọi ở chế độ đọc. Nếu cho mọi thành viên đọc theo cách gộp
chung, Nhóm Mời khách sẽ gọi được nhận diện.

**Các chỗ khác phải đổi cùng:**

| Chỗ | Thay đổi |
|---|---|
| `get_organizer_events` | Trả cả sự kiện mình là thành viên |
| `change_event_organizer` | Người được chọn đang là thành viên thì bỏ dòng thành viên trong cùng giao dịch |
| Thu quyền Người quản lý (`user_admin_service`) | Chặn thêm khi còn là thành viên của sự kiện chưa kết thúc |
| `EventResponse` | Thêm `myAccess`, `hasGifts`, `giftQuantity`. Bộ trường cứng ở `test_events.py` sửa từ 18 thành 21. `myAccess` luôn `null` ở API công khai và với Admin |
| `RegistrationRow.email` | Thành `null` với OPERATIONS. Schema FE đổi sang nullable, bảng ẩn cột khi rỗng |

BR-53 phần lớn đã có sẵn, vì `session_service.py` và `identity_verification_service.py` so với người đang thao tác. Việc còn lại là
viết test chứng minh nó đúng với thành viên, và thêm kiểm tra ở quà.

## 7. API

Mọi endpoint yêu cầu `require_roles([ROLE_ORGANIZER])`, trừ khi ghi thêm Admin.

| Phương thức, đường dẫn | Quyền | Ghi chú và mã lỗi |
|---|---|---|
| `GET /events/:id/members` | Ban tổ chức, Admin | `[{ id, userId, fullName, organization, team, addedAt }]` |
| `GET /events/:id/member-candidates?search=` | Trưởng ban | Tối đa 20 tài khoản hợp lệ theo BR-51, có email để chọn đúng người |
| `POST /events/:id/members` | Trưởng ban | `{ userId, team }` → 201. Không hợp lệ 422, đã có 409, đã kết thúc 422 |
| `PATCH /events/:id/members/:memberId` | Trưởng ban | `{ team }` |
| `DELETE /events/:id/members/:memberId` | Trưởng ban | 204. Người đó mất quyền ngay ở request kế tiếp |
| `GET /events/:id/invitations` | Trưởng ban, 2 nhóm | Có `status`. Email rỗng với OPERATIONS |
| `POST /events/:id/invitations` | Trưởng ban, GUESTS | `{ fullName, email, organization, note? }` → 201, trùng 409 |
| `POST /events/:id/invitations/import` | Trưởng ban, GUESTS | `{ rows[] }`, tối đa 200 dòng → `{ created, skipped[] }`. Dòng trùng hoặc sai thì bỏ qua, nêu lý do |
| `PATCH`, `DELETE /events/:id/invitations/:invitationId` | Trưởng ban, GUESTS | |
| `GET /events/:id/gifts` | Trưởng ban, GUESTS | `{ summary: { quantity, given, remaining }, rows[] }`. Gồm người `PRESENT` và người đã nhận quà |
| `POST /events/:id/gifts` | Trưởng ban, GUESTS | `{ participantId }`. Kiểm theo thứ tự ở dưới |
| `DELETE /events/:id/gifts/:participantId` | Trưởng ban, GUESTS | `{ reason }` → 204 |
| `DELETE /events/:id/registrations/:registrationId/contact-consent` | Trưởng ban, GUESTS | `{ reason }` → 204 |
| `GET /reports/events/:id/export?includeEmail=true` | Trưởng ban, GUESTS | Thiếu tham số thì giữ bản cũ cho mọi người được xem |
| `GET /reports/events/:id/contacts` | Trưởng ban, GUESTS | CSV: họ tên, email, đơn vị, loại tài khoản |

**`POST /events/:id/gifts`, thứ tự kiểm** (khóa dòng sự kiện để không vượt số lượng khi hai người bấm cùng lúc):

1. Phạm vi và quyền, sai thì 403.
2. Sự kiện chưa bật quà thì 422.
3. Là chính mình thì 403.
4. Không có bản ghi `PRESENT` thì 422 *"Người này chưa check-in."*
5. Đã nhận thì 409 kèm giờ nhận.
6. Hết quà thì 409 *"Đã phát hết quà."*
7. Ghi dòng và nhật ký trong cùng giao dịch.

**Thay đổi API có sẵn:**

- Tạo, sửa sự kiện nhận thêm `hasGifts`, `giftQuantity`. Số lượng mới không được nhỏ hơn số quà đã phát.
- Biểu mẫu `/dk` nhận thêm `contactConsent`, mặc định false. Lượt `ALREADY_REGISTERED` **không** cập nhật đồng ý, nếu không thì người
  ngoài bật được đồng ý cho email của người khác mà không cần đăng nhập.

**Nhật ký.** Hành động mới: `EVENT_MEMBER_ADD`, `EVENT_MEMBER_UPDATE`, `EVENT_MEMBER_REMOVE`, `GIFT_GIVE`, `GIFT_REVOKE`,
`CONTACT_EXPORT`, `CONTACT_CONSENT_WITHDRAW`. Tất cả dùng `targetType = Event` và `targetId = id sự kiện` để đường màn hình không gãy
(bài học TEST-01). Thêm nhãn vào `AUDIT_ACTION_LABEL`. Xuất có email ghi `CONTACT_EXPORT`.

**File CSV.** Mọi cột người dùng nhập đi qua `sanitize_csv_cell`, kể cả email và ghi chú.

## 8. Màn hình

Không thêm trang. Đọc `design.md` trước khi làm. Mỗi màn hình đủ 4 trạng thái.

| Màn hình | Thay đổi |
|---|---|
| MH-20 | Hiện sự kiện mình là thành viên, kèm nhãn Trưởng ban / Nhóm Check-in / Nhóm Mời khách |
| MH-21 | Thêm "Có quà tặng" và số lượng. `EventFormFields.tsx` đang 243 dòng nên tách `GiftFields.tsx` |
| MH-22 | Chia thẻ: Tổng quan, Ban tổ chức, Khách mời, Quà. Thẻ và nút hiện theo `myAccess`. Tách thành component vì `EventDetailPage.tsx` đã 162 dòng |
| MH-22 Ban tổ chức | Bảng thành viên. Trưởng ban có ô tìm tài khoản, chọn nhóm, đổi nhóm, bỏ khỏi nhóm |
| MH-22 Khách mời | Bộ đếm 4 trạng thái, bảng, thêm, sửa, xóa, nhập CSV. Trạng thái kèm chữ, không chỉ màu |
| MH-22 Quà | Đã phát / còn lại, ô tìm, lọc "Chỉ khách ngoài trường", nút đánh dấu, bỏ đánh dấu có lý do |
| MH-23 | Nhóm Mời khách vào bằng đường dẫn thì nhận trang báo không có quyền, không bật camera |
| MH-24 | Nút xác nhận phiên và sửa kết quả chỉ hiện cho Trưởng ban |
| MH-25 | Trưởng ban và Nhóm Mời khách có thêm "Xuất có email", "Danh sách liên hệ" |
| MH-08 | Ô đồng ý không tick sẵn: *"Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ chức."* |

Nút ẩn theo `myAccess` chỉ để gọn giao diện. Máy chủ vẫn là nơi chặn.

## 9. Chia việc

Mỗi việc dừng lại chấm, dưới 8 phải sửa. Thang chấm như `KE_HOACH_ANTIGRAVITY.md` mục 7.

| Việc | Nội dung | Nghiệm thu chính |
|---|---|---|
| **T0** | Đưa BR-50 đến BR-58, bảng quyền, enum vào `docs/04` và `CLAUDE.md`. Bỏ `[WON'T]` "phân công". Ghi ADR-09 | Không còn mâu thuẫn giữa đặc tả và tài liệu |
| **T1** | Backend: `event_members`, tham số quyền, API thành viên, `myAccess`, đổi Trưởng ban, thu quyền | Bộ test cũ xanh không sửa, trừ bộ 18 trường |
| **T2** | Backend: khách mời, trạng thái tính ra, nhập danh sách | Test 4 trạng thái qua đúng luồng thật |
| **T3** | Backend: quà, xóa khách mời hết hạn trong lệnh dọn dữ liệu | Test đồng thời không vượt số lượng |
| **T4** | Backend: đồng ý liên hệ, xuất có email, Danh sách liên hệ | Test người ngoài không bật được đồng ý hộ |
| **T5** | Frontend + mock: `myAccess`, thẻ Ban tổ chức, ẩn nút theo quyền | Ảnh chụp 3 tư cách, đủ 4 trạng thái |
| **T6** | Frontend + mock: thẻ Khách mời, Quà, MH-21, MH-25, MH-08 | Ảnh chụp từng trạng thái, `hallmark audit` |
| **T7** | Seed 2 cán bộ giả, bộ e2e `ban-to-chuc`, kịch bản test tay, thử trên backend thật | 14 bộ e2e đạt, luồng mục 3 của bản đề xuất chạy trọn |

## 10. Test bắt buộc

**Ma trận quyền (T1 đến T4).** Một test tham số hóa gọi **mọi** endpoint ở mục 6 và 7 với 5 tư cách: Trưởng ban, OPERATIONS, GUESTS,
người quản lý khác, Admin. Mỗi ô đối chiếu mã trả về với bảng mục 4.

| # | Tình huống | Kỳ vọng |
|---|---|---|
| 1 | Sự kiện không có thành viên, chạy các luồng cũ | Không đổi gì |
| 2 | GUESTS gọi `recognize` | 403 |
| 3 | OPERATIONS gọi xác nhận phiên, sửa kết quả | 403 |
| 4 | Bỏ thành viên khi đang đăng nhập | Request kế tiếp 403 |
| 5 | Thu quyền Người quản lý của thành viên sự kiện chưa kết thúc | Bị chặn |
| 6 | Đổi Trưởng ban sang một thành viên | Người đó là Trưởng ban, không còn dòng thành viên |
| 7 | Thành viên có đăng ký, tự check-in thủ công, tự xác nhận, tự sửa, tự nhận quà | Đều 403 |
| 8 | OPERATIONS đọc đăng ký, khách mời | `email` rỗng |
| 9 | Khách mời → đăng ký cùng email (khác hoa thường) → check-in → nhận quà | Trạng thái đổi đủ 4 mốc |
| 10 | Khách mời chưa đăng ký chạy nhận diện | Không phải ứng viên, `registeredCount` không đổi |
| 11 | Người `ABSENT`, sự kiện chưa bật quà, nhận lần hai | 422, 422, 409 |
| 12 | Còn 1 quà, hai request đồng thời | Một 201, một 409 |
| 13 | Hạ số lượng dưới số đã phát | 422 |
| 14 | Quà đã phát, kết quả bị sửa thành vắng | Dòng vẫn hiện, kèm trạng thái vắng |
| 15 | Biểu mẫu không tick, có tick, gửi lại lần hai có tick | false, true, lần hai không đổi |
| 16 | Email bắt đầu bằng `=` trong khách mời khi xuất | Bị vô hiệu hóa |
| 17 | Lệnh dọn dữ liệu, `--dry-run` và chạy thật | Xóa đúng khách mời quá 12 tháng, dry-run không xóa |
| 18 | Tài khoản `dau_app_quyen` trên 3 bảng mới | Đọc, ghi, sửa, xóa được, không `TRUNCATE` |
| 19 | Đi đúng đường màn hình: `/organizer/events` → lấy id từ phản hồi → chi tiết → thành viên, khách mời, quà | Thành viên đi trọn không lỗi |

**Kiểm đột biến bắt buộc** với 3 điểm: bỏ OPERATIONS khỏi `recognize`, đổi mặc định `nhom_duoc_phep` thành mọi nhóm, bỏ khóa dòng ở quà.
