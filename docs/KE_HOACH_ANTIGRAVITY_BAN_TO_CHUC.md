# Kế hoạch cho Antigravity — ban tổ chức, khách mời, quà, email liên hệ (T0–T7)

> Lập 12/11/2026. Đặc tả gốc: `docs/08_DacTa_BanToChuc.md`, anh duyệt 06/11/2026. Làm **trên nhánh `ban-to-chuc`**, không đụng
> `main`: `main` giữ nguyên để buổi đo số liệu chạy trên bản ổn định (quyết định 12/11/2026, thay cho luật "đợi tag rồi mới làm").
> Làm **từng việc một**. Xong một việc thì dừng, báo cáo theo mục 5, chờ Claude chấm rồi mới sang việc sau.

## 1. Câu lệnh giao việc

Chép nguyên đoạn này cho Antigravity, thay `T0` bằng việc đang làm:

```text
Đọc CLAUDE.md, docs/08_DacTa_BanToChuc.md và docs/KE_HOACH_ANTIGRAVITY_BAN_TO_CHUC.md.
Kiểm tra đang ở nhánh ban-to-chuc (git branch --show-current), nếu không thì dừng lại hỏi.
Chỉ làm việc T0 theo đúng mục 4 của kế hoạch, không làm sang việc khác. Tuân thủ mục 2.
Xong thì báo cáo đúng mẫu mục 5, kèm nguyên văn kết quả lệnh. Không commit, không push.
```

## 2. Luật bắt buộc

- **Chỉ làm trên nhánh `ban-to-chuc`.** Không commit, không push, không merge, không đổi nhánh.
- **Không đọc, không in, không sửa `backend/.env`.** Test backend chạy trên CSDL test qua `conftest.py`.
- **Không thêm thư viện** (npm hay pip). Migration chỉ thêm khi việc đó ghi rõ, mỗi việc tối đa một migration, nối tiếp head hiện tại.
- Python chạy bằng `backend/.venv/Scripts/python`. Test backend: `.venv/Scripts/python -m pytest -q -p no:cacheprovider`.
  Frontend: `npm run build`, `npm run lint`, `npx vitest run` trong `frontend/`.
- **Giữ nguyên hành vi của mọi sự kiện không có thành viên nhóm.** Bộ test cũ phải xanh mà **không sửa**, trừ chỗ đặc tả cho phép
  (bộ 18 trường của `EventResponse` ở `test_events.py`).
- **Không đưa dữ liệu thật vào repo:** không ảnh, video, embedding, họ tên, email hay MSSV thật. Dữ liệu mẫu dùng tên giả, email
  tên miền không có thật (vd. `@truong-ngoai.test`).
- Không xóa chú thích giải thích "vì sao". Không tự refactor phần đang chạy tốt.
- Yêu cầu mâu thuẫn với CLAUDE.md, docs/04 hoặc docs/08 thì **dừng lại hỏi**, không tự quyết.
- Không báo "xong" khi chưa có kết quả lệnh. Báo số test thì ghi rõ **phủ gì, chưa phủ gì**.
- Mỗi luật chặn quyền phải có test chứng minh **máy chủ** chặn (mã 403/404/409/422), không chỉ ẩn nút.

## 3. Thứ tự và hạn

| Việc | Nội dung (chi tiết ở docs/08 mục 9) | Hạn | Mô tả chi tiết |
|---|---|---|---|
| **T0** | Tài liệu: BR-50..58, bảng quyền, enum vào docs/04, CLAUDE.md, ADR-09 | 13/11 | Mục 4 dưới đây |
| **T1** | Backend: thành viên, tham số quyền, `myAccess`, đổi Trưởng ban, thu quyền | 16/11 | Xong `328e095`, chấm 6,5 → Claude sửa |
| **T2** | Backend: khách mời, trạng thái tính ra, nhập danh sách | 18/11 | Xong `f5b1f94`, chấm 5 → Claude sửa |
| **T3** | Backend: quà, xóa khách mời hết hạn | 20/11 | Xong `ba826b4`, chấm 8,5 (đạt) |
| **T4** | Backend: đồng ý liên hệ, xuất có email, Danh sách liên hệ | 22/11 | Xong `10aa52b`, chấm 8 (đạt) |
| **T5** | Frontend + mock: `myAccess`, thẻ Ban tổ chức, ẩn nút theo quyền | 24/11 | Chấm 3,5 — Claude sửa (xem bài học ở T6a) |
| **T6a** | Frontend + mock: thẻ Khách mời, thẻ Quà | 26/11 | Chấm 2 — Claude sửa (bài học ở T6b) |
| **T6b** | Frontend + mock: MH-21, MH-25, MH-08, nút gỡ đồng ý | 27/11 | Chấm 7 — Claude sửa nhỏ |
| T7 | Seed 2 cán bộ giả, e2e `ban-to-chuc`, kịch bản test tay | 28/11 | Claude làm thẳng (15/11): seed + `that-ban-to-chuc.mjs` trên CSDL test + phần K của KICH_BAN_TEST_TAY |

Mô tả T2 trở đi Claude viết thêm vào file này **sau khi chấm việc trước**, để rút kinh nghiệm từ lần chấm.

## 4. Mô tả việc

### T0 · Đưa đặc tả vào tài liệu chuẩn

**Chỉ sửa tài liệu.** Không sửa code, không sửa test.

1. `docs/08_DacTa_BanToChuc.md`:
   - Dòng đầu: đổi *"Chờ duyệt, chưa code"* thành *"Đã duyệt 06/11/2026. Làm trên nhánh `ban-to-chuc` từ 12/11/2026"*.
   - Mục 1 Lịch: thêm một dòng ghi chú *"12/11/2026: bắt đầu sớm trên nhánh `ban-to-chuc`, song song buổi đo. Chỉ gộp vào `main`
     sau khi có tag `v1.0-do-so-lieu`."* Không xóa các dòng lịch cũ.
2. `docs/04_DacTa_SuKien_v0.1.md`:
   - Mục 6: thêm nhóm **"Ban tổ chức (bổ sung 12/11/2026)"** gồm BR-50 đến BR-58, chép **nguyên văn** từ docs/08 mục 3, nhãn `[CHỐT]`.
   - Mục 4: thêm bảng quyền ban tổ chức, chép nguyên bảng docs/08 mục 4, ghi rõ bảng này **bổ sung** chứ không thay ma trận cũ.
   - Mục 7: thêm 3 enum `EVENT_TEAM`, `EVENT_ACCESS`, `INVITATION_STATUS` đúng như docs/08 mục 2, và tham số
     `INVITATION_RETENTION_MONTHS = 12`.
   - Mục 2: ghi chú dưới bảng màn hình rằng MH-20, 21, 22, 23, 24, 25, 08 có thay đổi theo docs/08 mục 8. **Không thêm mã màn hình mới.**
   - Mục 10 `[WON'T]`: bỏ chữ *"phân công"*, thay bằng chú thích *"(phân công theo sự kiện làm ở docs/08 từ 12/11/2026)"*.
3. `CLAUDE.md`:
   - Mục 5: thêm 3 enum mới vào khối code, đúng chuỗi.
   - Mục 6: thêm gạch đầu dòng: thành viên ban tổ chức chỉ có quyền trong sự kiện của mình, theo bảng docs/08 mục 4; không thêm vai trò
     toàn hệ thống; Trưởng ban là `events.organizer_id`.
   - Mục 8: thêm 3 gạch đầu dòng ngắn: BR-53 (xung đột lợi ích, máy chủ chặn), BR-55 (**không dùng khuôn mặt để phát quà**), BR-58
     (màn check-in giữ nguyên BR-16).
4. `docs/QUYET_DINH_THIET_KE.md`: thêm **ADR-09 · Ban tổ chức theo từng sự kiện**, đúng khuôn 3 đoạn Bối cảnh / Quyết định / Hệ quả
   như ADR-08. Nội dung lấy từ docs/08 mục 0, 2, 6: không thêm vai trò toàn hệ thống, nhóm chỉ có hiệu lực trong một sự kiện, tham số
   `nhom_duoc_phep` mặc định rỗng để code cũ giữ nguyên quyền.

**Nghiệm thu T0:**
- Không còn câu nào mâu thuẫn giữa docs/04, CLAUDE.md và docs/08 (ví dụ "phân công" vẫn nằm trong `[WON'T]` là mâu thuẫn).
- Mã BR, enum, tên bảng, tên tham số chép đúng từng ký tự với docs/08.
- Báo cáo liệt kê từng chỗ sửa kèm số dòng.

### T1 · Backend: thành viên ban tổ chức và phân quyền theo nhóm

**Phạm vi:** `backend/` và migration. Không sửa frontend (trừ khi build vỡ vì schema, khi đó dừng lại hỏi).

1. **Migration** (một file, nối sau head hiện tại `e5b9c3d7a128`): bảng `event_members` đúng docs/08 mục 5
   (`id`, `event_id`, `user_id`, `team`, `added_by_id`, `added_at`; duy nhất `(event_id, user_id)`; `team` kiểm bằng CHECK
   `OPERATIONS|GUESTS`; khóa ngoại tới `events` có `ON DELETE CASCADE`). Cấp quyền cho nhóm `dau_app_quyen` **giống cách migration
   `e5b9c3d7a128` làm** (đọc file đó trước). `downgrade()` phải chạy được.
2. **Model** `EventMember` + hằng số `EVENT_TEAM_OPERATIONS`, `EVENT_TEAM_GUESTS`, đặt theo mẫu các model hiện có.
3. **Phân quyền** — sửa `lay_su_kien_trong_pham_vi` trong `app/services/event_service.py`:
   - Thêm tham số `nhom_duoc_phep: tuple[str, ...] = ()`. **Mặc định rỗng** = chỉ Trưởng ban (và Admin khi đọc) như cũ.
   - Thành viên thuộc nhóm có trong `nhom_duoc_phep` → được. Thành viên **không** thuộc nhóm đó → **403**.
   - Người không thuộc ban tổ chức: giữ nguyên hành vi hiện tại (đã công bố 403, bản nháp 404).
   - Khai báo nhóm ở **đúng** các chỗ gọi trong bảng docs/08 mục 6. Hiện có 19 chỗ gọi `lay_su_kien_trong_pham_vi(`: liệt kê đủ 19
     chỗ trong báo cáo, mỗi chỗ ghi nhóm đã khai báo (hoặc "giữ mặc định"). Một số tên trong bảng là hàm ở `app/api/v1/` chứ không ở
     `services/` (vd. `update_event`, `get_event_detail`, `get_event_registrations`), lần theo hàm service mà nó gọi. Đặc biệt `recognize_participant_face` (`recognition_service.py`)
     chỉ thêm `OPERATIONS`, **không** thêm `GUESTS` (bẫy ghi trong docs/08 mục 6).
   - `confirm_session`, `patch_attendance`, `update_event`, `publish_event`, `delete_draft_event`: **không** thêm nhóm nào.
4. **API thành viên** (docs/08 mục 7, 5 endpoint đầu): `GET /events/:id/members`, `GET /events/:id/member-candidates?search=`,
   `POST /events/:id/members`, `PATCH /events/:id/members/:memberId`, `DELETE /events/:id/members/:memberId`. Đúng mã lỗi trong bảng.
   Ghi nhật ký `EVENT_MEMBER_ADD`, `EVENT_MEMBER_UPDATE`, `EVENT_MEMBER_REMOVE` với `target_type = "Event"`, `target_id = id sự kiện`,
   `target_label = "<mã> · <tên sự kiện>"`, lý do ghi tên thành viên và nhóm.
5. **`myAccess`** trong `EventResponse`: `"LEAD"` nếu là Trưởng ban, `"OPERATIONS"` / `"GUESTS"` nếu là thành viên, `null` với người
   khác, với Admin và ở mọi API công khai. Thêm luôn `hasGifts` (false) và `giftQuantity` (null) — cột thật làm ở T3, ở T1 trả giá trị
   mặc định để `EventResponse` đủ 21 trường một lần. Sửa bộ 18 trường ở `test_events.py` thành 21.
6. **Các chỗ phải đổi cùng** (docs/08 mục 6, bảng thứ hai): `get_organizer_events` trả cả sự kiện mình là thành viên;
   `change_event_organizer` bỏ dòng thành viên của người được chọn trong cùng giao dịch; thu quyền Người quản lý (`manage_organizer_role` trong
   `user_admin_service.py`, cạnh câu *"Người này đang quản lý sự kiện chưa kết thúc…"*) bị chặn khi còn là thành viên sự kiện chưa kết
   thúc; `RegistrationRow.email` thành `null` với OPERATIONS.
7. **Test** — file mới `backend/tests/test_ban_to_chuc.py`:
   - **Ma trận quyền tham số hóa**: mọi endpoint ở docs/08 mục 6 (các hàm có sẵn) và 5 endpoint thành viên, gọi với 5 tư cách
     (Trưởng ban, OPERATIONS, GUESTS, người quản lý khác, Admin), so mã trả về với bảng mục 4. Ô nào bảng ghi trống là **không được**.
   - Các tình huống docs/08 mục 10 số **1, 2, 3, 4, 5, 6, 7 (phần check-in thủ công, xác nhận đúng người, sửa kết quả), 8 (phần đăng ký),
     18 (bảng `event_members`), 19**.
   - Số 19 đi **đúng đường màn hình**: `GET /organizer/events` bằng token thành viên → lấy id **từ phản hồi** → `GET /events/:id` →
     `GET /events/:id/members`. Không lấy id thẳng từ CSDL (CLAUDE.md mục 12).
   - **Kiểm đột biến** (docs/08 cuối mục 10), làm tay rồi khôi phục, ghi kết quả vào báo cáo: (a) thêm `GUESTS` vào `recognize` →
     phải có test đỏ; (b) đổi mặc định `nhom_duoc_phep` thành mọi nhóm → phải có test đỏ. (c) khóa dòng ở quà làm ở T3.

**Nghiệm thu T1:**
- Bộ test cũ xanh **không sửa**, trừ bộ 18 → 21 trường. Báo số test trước và sau.
- `alembic upgrade head` rồi `alembic downgrade -1` rồi `upgrade head` chạy được **trên CSDL test** (ghi lệnh đã chạy, không đụng `.env`).
- Hai đột biến (a), (b) đều làm đỏ ít nhất một test, ghi tên test đỏ.

### T2 · Backend: khách mời, trạng thái tính ra, nhập danh sách

**Bài học từ lần chấm T1 (6,5/10), bắt buộc áp dụng:**
- Ma trận quyền phải đủ **mọi** endpoint của việc. T1 chỉ phủ 5/24 endpoint, nên khi Claude cho Nhóm Mời khách mở phiên (đột biến),
  ma trận vẫn xanh. Từ T2 **không viết ma trận mới**: thêm dòng vào `ENDPOINTS` trong `backend/tests/test_ban_to_chuc_ma_tran.py`
  (đã có sẵn khung 5 tư cách, tiêu chí "được thì khác 403, không được thì đúng 403").
- Báo cáo phải khớp code. T1 ghi "GET members chỉ Trưởng ban" trong khi code (đúng) cho cả ban tổ chức và Admin.
- "Chưa phủ" phải nêu chỗ **trong phạm vi việc này** chưa test được, không liệt kê việc của T sau cho đủ dòng.
- Không để import thừa.

**Phạm vi:** `backend/` và migration. Không sửa frontend.

1. **Migration** (một file, nối sau head `b7c8d9e0f1a2`): bảng `event_invitations` đúng docs/08 mục 5 (`id`, `event_id`, `full_name`,
   `email`, `organization`, `note`, `created_by_id`, `created_at`, `updated_at`; duy nhất `(event_id, email)`; khóa ngoại tới `events`
   `ON DELETE CASCADE`). Email lưu **chữ thường** (chuẩn hóa ở service, kèm `CHECK (email = lower(email))`). `note` có thể rỗng.
   Cấp quyền `dau_app_quyen` y như migration `b7c8d9e0f1a2`. `downgrade()` chạy được.
2. **Model** `EventInvitation` ở `app/models/event_invitation.py` + hằng số `INVITATION_STATUS_INVITED`, `..._REGISTERED`,
   `..._ATTENDED`, `..._GIFT_RECEIVED`. Trạng thái **không lưu** (BR-54).
3. **Schema** `app/schemas/invitation.py`:
   - `InvitationCreateRequest { fullName, email, organization, note? }`: họ tên, email, đơn vị kiểm **giống hệt**
     `ThongTinNguoiDangKy` ở `app/schemas/auth.py` (dùng lại validator, không viết regex thứ hai). `note` tối đa 500 ký tự, chuỗi rỗng
     thành `null`.
   - `InvitationUpdateRequest`: cùng 4 trường, đều tùy chọn, chỉ đổi trường có gửi.
   - `InvitationResponse` đúng **9 trường**: `id, eventId, fullName, email, organization, note, status, createdAt, updatedAt`.
     `email: Optional[str]`, `null` với OPERATIONS.
   - `InvitationImportRequest { rows: list[InvitationImportRow] }`, tối đa 200 dòng (quá thì 422 cả request). `InvitationImportRow`
     để các trường là **chuỗi lỏng** (kể cả rỗng): một dòng sai không được làm hỏng cả request.
   - `InvitationImportResult { created: int, skipped: [{ index, email, reason }] }`. `index` đếm từ 1 theo thứ tự `rows`;
     `reason` là câu tiếng Việt cho người dùng đọc.
4. **Trạng thái tính ra** — một hàm trong `app/services/invitation_service.py`, dùng cho cả danh sách và từng dòng:
   - So khớp theo email **không phân biệt hoa thường**: `lower(users.email) = event_invitations.email`.
   - `REGISTERED`: có `registrations` của sự kiện này với người dùng mang email đó.
   - `ATTENDED`: có `attendance_records` `PRESENT` của phiên thuộc sự kiện này với người đó.
   - `GIFT_RECEIVED`: **chưa tính ở T2** (bảng quà làm ở T3). Viết hàm sao cho T3 chỉ cần thêm một nhánh. Ghi rõ trong mục "Chỗ làm
     khác mô tả" của báo cáo. Đây là chỗ đã được duyệt trước.
   - Ưu tiên: mốc cao nhất thắng (`ATTENDED` > `REGISTERED` > `INVITED`). Hủy đăng ký thì quay về `INVITED`.
   - **Không N+1:** lấy tập email đã đăng ký và tập email có mặt của sự kiện bằng 2 truy vấn, rồi tra trong bộ nhớ.
5. **API** — router mới `app/api/v1/invitations.py`, đăng ký trong `app/main.py` cạnh các router khác (`events.py` đã dài, không thêm
   vào đó). Mọi endpoint `require_roles([ROLE_ORGANIZER])`, phạm vi qua `lay_su_kien_trong_pham_vi` đúng bảng quyền docs/08 mục 4:

   | Endpoint | `nhom_duoc_phep` | Mã |
   |---|---|---|
   | `GET /events/:id/invitations` | OPERATIONS, GUESTS | 200, sắp theo `created_at` tăng dần rồi `id` |
   | `POST /events/:id/invitations` | GUESTS | 201; trùng email trong sự kiện 409 |
   | `POST /events/:id/invitations/import` | GUESTS | 200; dòng trùng (cả trùng trong chính lô nhập) hoặc sai thì bỏ qua, nêu lý do |
   | `PATCH /events/:id/invitations/:invitationId` | GUESTS | 200; đổi sang email đã có 409; id thuộc sự kiện khác 404 |
   | `DELETE /events/:id/invitations/:invitationId` | GUESTS | 204; id thuộc sự kiện khác 404 |

   - Admin không xem khách mời (ô trống trong bảng mục 4): route chỉ nhận ORGANIZER nên Admin nhận 403. Phải có test.
   - Không chặn theo trạng thái sự kiện: bản nháp và sự kiện đã kết thúc vẫn sửa được danh sách (docs/08 không quy định, danh sách
     cần cho thư cảm ơn sau sự kiện).
   - **Không ghi nhật ký** cho khách mời: docs/08 mục 7 không có hành động này. Không tự thêm.
   - Nhập danh sách: lưu nguyên giá trị đã chuẩn hóa, **không** chạy `sanitize_csv_cell` lúc nhập. Vô hiệu hóa công thức làm lúc
     **xuất** (T4, tình huống 16).
6. **Không đụng nhận diện và sức chứa** (BR-54): khách mời không phải đăng ký, không vào tập ứng viên của `recognize`, không tính
   vào `registeredCount`, không làm sự kiện "đầy".
7. **Test** — file mới `backend/tests/test_khach_moi.py`, dùng lại helper của `tests/test_ban_to_chuc.py` (import, không chép lại):
   - Thêm 5 dòng vào `ENDPOINTS` của `test_ban_to_chuc_ma_tran.py` (bộ dữ liệu `_bo_du_lieu` cần thêm một khách mời để PATCH/DELETE có
     id thật). Ô Admin của `GET invitations` là **không được**.
   - Tình huống docs/08 mục 10:
     - **8 (phần khách mời):** OPERATIONS đọc danh sách, `email` là `null` ở mọi dòng; GUESTS và Trưởng ban thấy email.
     - **9 (3 mốc đầu):** tạo khách mời `Khach.Moi@truong-ngoai.test` → `INVITED`; đăng ký qua `POST /public/events/:id/guest-registrations` bằng
       `khach.moi@truong-ngoai.test` (khác hoa thường) → `REGISTERED`; check-in thủ công → `ATTENDED`. Mỗi mốc đọc lại qua
       `GET /events/:id/invitations`, **không** gọi thẳng hàm tính. Hủy đăng ký → quay về `INVITED` (dùng sự kiện khác cho ca này).
       Mốc `GIFT_RECEIVED` bổ sung ở T3.
     - **10:** khách mời chưa đăng ký → `registeredCount` không đổi; gọi `recognize` với khung hình của người đó (dùng `FakeFaceEngine`, `FakeLivenessEngine` và cách
       `tests/test_recognize.py` dựng ứng viên) → không phải `ACCEPTED`, không tạo bản ghi điểm danh.
     - **18 (bảng `event_invitations`):** `dau_app_quyen` đọc, ghi, sửa, xóa được, không `TRUNCATE`. Theo mẫu tình huống 18 của T1.
     - **19 (nhánh khách mời):** token thành viên GUESTS → `GET /organizer/events` → lấy id **từ phản hồi** → `GET /events/:id` →
       `GET /events/:id/invitations` → lấy `invitationId` **từ phản hồi** → `PATCH` → `DELETE`.
   - Nhập danh sách, một test gồm đủ: dòng hợp lệ, email sai, thiếu họ tên, trùng với khách mời có sẵn, trùng ngay trong lô, email
     viết hoa trùng chữ thường. Kiểm `created` và từng phần tử `skipped` (`index`, `reason`). Thêm một test 201 dòng → 422.
   - **Kiểm đột biến**, làm tay rồi khôi phục **bằng bản sao file** (không dùng `git checkout`, vì nó xóa luôn phần chưa commit), ghi
     tên test đỏ: (a) bỏ `lower` khi so email → phải đỏ; (b) cho OPERATIONS thêm khách mời → phải đỏ; (c) bỏ che email với OPERATIONS
     → phải đỏ.

**Nghiệm thu T2:**
- Bộ test cũ xanh **không sửa**, ngoài việc thêm dòng vào `ENDPOINTS`. Báo số test trước (474) và sau.
- `alembic -x target=test`: `upgrade head` → `downgrade -1` → `upgrade head` chạy được.
- Ba đột biến đều làm đỏ ít nhất một test, ghi tên test đỏ.
- Báo cáo liệt kê **từng** chỗ gọi `lay_su_kien_trong_pham_vi` mới thêm, kèm nhóm đã khai báo.

### T3 · Backend: quà tặng, xóa khách mời hết hạn

**Bài học từ lần chấm T2 (5/10), bắt buộc áp dụng:**
- **Test phải chạy tới đúng đoạn nó kiểm.** Tình huống 10 của T2 gửi ảnh `"dummy_base64_frame"`, máy chủ trả 400 trước khi so khuôn
  mặt, test chấp nhận cả 400 nên xanh mà không chứng minh gì. Không viết `assert status in (200, 400)`; mỗi test khẳng định **một**
  mã trả về. Cần ảnh thì dùng `sample_image_base64()` của `tests/test_recognize.py`.
- **Mọi ô chữ người dùng nhập phải có giới hạn độ dài khớp cột** (`MAX_TEXT_LENGTH` ở `app/schemas/base.py`). T2 bỏ sót nên chuỗi
  300 ký tự thành lỗi 500, và một dòng dài làm hỏng cả lô nhập.
- **Lỗi kiểm đầu vào của schema trả 400 `VALIDATION_ERROR`** (quy ước chung, `app/core/errors.py`). 422 chỉ dùng cho luật nghiệp vụ
  (`BusinessRuleException`), đúng như docs/08 ghi.
- Dữ liệu test chỉ dùng tên miền `.test` (vd. `@truong-ngoai.test`), không dùng `.vn` hay `.com`.
- Bài học T1 vẫn giữ: thêm dòng vào ma trận có sẵn, báo cáo khớp code, "Chưa phủ" ghi thật.

**Phạm vi:** `backend/` và **một** migration. Không sửa frontend.

1. **Migration** (nối sau head `c8d9e0f1a2b3`), đúng docs/08 mục 5:
   - `events` thêm `has_gifts` (bool, `server_default false`, không rỗng) và `gift_quantity` (int, có thể rỗng,
     `CHECK (gift_quantity IS NULL OR gift_quantity > 0)`).
   - Bảng `event_gift_receipts` (`id`, `event_id`, `participant_id`, `given_by_id`, `given_by_name`, `given_at`; duy nhất
     `(event_id, participant_id)`; khóa ngoại tới `events` `ON DELETE CASCADE`). Cấp quyền `dau_app_quyen` như hai migration trước.
   - `downgrade()` chạy được, bỏ cả hai cột của `events`.
2. **Model**: `Event` thêm 2 cột; model mới `EventGiftReceipt` ở `app/models/event_gift_receipt.py`, khai đủ ràng buộc giống migration
   (cả `CHECK`). Hằng số nhật ký `ACTION_GIFT_GIVE = "GIFT_GIVE"`, `ACTION_GIFT_REVOKE = "GIFT_REVOKE"` trong `audit_log.py`.
3. **Sự kiện nhận `hasGifts`, `giftQuantity`:**
   - `EventFormRequest` thêm 2 trường: `has_gifts: bool = False`, `gift_quantity: Optional[StrictInt] = None`, dương, trần
     `EVENT_CAPACITY_MAX` như `capacity`. `has_gifts = False` thì `gift_quantity` phải rỗng (gửi số thì 400).
   - Tạo và sửa sự kiện lưu 2 trường. Đổi 2 trường này **không** cần lý do (khác giờ, địa điểm).
   - Sửa sự kiện: số lượng mới nhỏ hơn số quà đã phát → **422** (tình huống 13). Tắt "Có quà tặng" khi đã phát ít nhất một phần →
     **422** *"Đã phát quà, không tắt được."* (nếu không thì các dòng đã phát mất chỗ hiện).
   - `to_event_response`: bỏ `getattr(...)`, đọc thẳng `event.has_gifts`, `event.gift_quantity`. Bộ 21 trường không đổi.
4. **API quà** — router mới `app/api/v1/gifts.py`, đăng ký ở `app/main.py`. Mọi endpoint `require_roles([ROLE_ORGANIZER])`, phạm vi
   `lay_su_kien_trong_pham_vi(..., nhom_duoc_phep=(EVENT_TEAM_GUESTS,))`. Admin không có quyền (ô trống trong bảng mục 4).
   - `GET /events/:id/gifts` → `{ summary: { quantity, given, remaining }, rows: [...] }`.
     - `quantity` = `gift_quantity` (null nếu không giới hạn), `given` = số dòng đã phát, `remaining` = `quantity - given` hoặc null.
     - `rows` gồm người có bản ghi `PRESENT` **và** người đã nhận quà (kể cả khi kết quả sau đó bị sửa thành vắng, tình huống 14).
     - Mỗi dòng đúng **8 trường**: `participantId, fullName, organization, isGuest, attendanceStatus, giftReceived, givenAt,
       givenByName`. `isGuest` lấy từ `users.is_guest` (cho bộ lọc "Chỉ khách ngoài trường"). Không email, không MSSV.
     - Sắp: chưa nhận trước, rồi theo `fullName`. Sự kiện chưa bật quà vẫn trả 200 với `rows` rỗng và `quantity` null.
   - `POST /events/:id/gifts` `{ participantId }` → 201, kiểm **đúng thứ tự** docs/08 mục 7:
     1. Phạm vi và quyền (403).
     2. **Khóa dòng sự kiện** (`with_for_update()`, như `event_registration_service.py` dòng 60–66), rồi: chưa bật quà → 422.
     3. `participantId` là chính người gọi → 403 (BR-53).
     4. Không có bản ghi `PRESENT` của phiên thuộc sự kiện → 422 *"Người này chưa check-in."*
     5. Đã nhận → 409, câu báo kèm giờ nhận.
     6. Có `gift_quantity` và đã phát đủ → 409 *"Đã phát hết quà."*
     7. Ghi dòng (lưu `given_by_name` là tên người phát lúc đó) và nhật ký `GIFT_GIVE` trong **cùng** giao dịch. Bắt `IntegrityError`
        → 409, không để thành 500.
   - `DELETE /events/:id/gifts/:participantId` `{ reason }` → 204. Lý do bắt buộc, dùng `validate_reason_field` có sẵn. Chưa nhận →
     404. Xóa dòng, ghi nhật ký `GIFT_REVOKE`.
   - Nhật ký: `target_type = "Event"`, `target_id = id sự kiện`, `target_label = "<mã> · <tên>"`, `reason` nêu tên người nhận (và lý do
     với `GIFT_REVOKE`). Theo mẫu `event_member_service.py`.
   - **Không dùng khuôn mặt** ở bất kỳ bước nào (BR-55).
5. **Khách mời có mốc `GIFT_RECEIVED`:** thêm truy vấn thứ 3 (tập email đã nhận quà của sự kiện) vào `lay_tap_email_trang_thai`,
   truyền vào `tinh_trang_thai_khach_moi`. Vẫn không N+1.
6. **Xóa khách mời hết hạn** (BR-57):
   - `app/core/config.py` thêm `INVITATION_RETENTION_MONTHS: int = 12`, kiểm `>= 1` như `FACE_RETENTION_MONTHS`.
   - Service mới `app/services/invitation_retention_service.py`: `don_khach_moi_het_han(db, now, dry_run=False)`, xóa khách mời của
     sự kiện có `ends_at` trước `lui_thang(now, INVITATION_RETENTION_MONTHS)`. Trả số dòng và danh sách id sự kiện. `now` truyền từ
     ngoài như `don_ho_so_het_han`.
   - Gọi trong lệnh có sẵn `app/commands/don_du_lieu_khuon_mat.py` (cùng `--dry-run`), in thêm một dòng kết quả cho khách mời. Không
     tạo lệnh thứ hai.
7. **Test** — file mới `backend/tests/test_qua_tang.py`, dùng lại helper của `tests/test_ban_to_chuc.py`:
   - Thêm 3 dòng vào `ENDPOINTS` của `test_ban_to_chuc_ma_tran.py`: xem, phát, bỏ đánh dấu quà. Ai được: Trưởng ban và GUESTS. Bộ dữ
     liệu `_bo_du_lieu` phải bật quà cho sự kiện để các ô "được" đi qua lớp quyền.
   - Tình huống docs/08 mục 10:
     - **7 (phần quà):** thành viên GUESTS có bản ghi `PRESENT` tự phát quà cho mình → 403.
     - **9 (mốc thứ 4):** nối tiếp luồng của T2: sau `ATTENDED`, phát quà → `GIFT_RECEIVED`, đọc lại qua `GET /events/:id/invitations`.
     - **11:** người `ABSENT` → 422; sự kiện chưa bật quà → 422; nhận lần hai → 409. Mỗi ca khẳng định một mã.
     - **12:** còn 1 quà, 4 request phát cho 4 người khác nhau **đồng thời** → đúng một 201, còn lại 409, CSDL đúng 1 dòng. Theo mẫu
       `ThreadPoolExecutor` ở `tests/test_recognize.py` (mỗi luồng một `TestClient`).
     - **13:** đã phát 2, sửa `giftQuantity` thành 1 → 422; thành 2 → 200. Tắt quà khi đã phát → 422.
     - **14:** phát quà, Trưởng ban xác nhận phiên rồi sửa kết quả người đó thành `ABSENT` → dòng vẫn ở `rows`,
       `attendanceStatus = "ABSENT"`, `giftReceived = true`.
     - **17:** khách mời của sự kiện kết thúc 13 tháng trước bị xóa, của sự kiện kết thúc 11 tháng trước còn nguyên; `dry_run=True`
       không xóa gì nhưng trả đúng số. Gọi thẳng service với `now` cố định, như `tests/test_face_retention.py`.
     - **18 (bảng `event_gift_receipts`):** `dau_app_quyen` đọc, ghi, sửa, xóa được, không `TRUNCATE`.
     - **19 (nhánh quà):** token GUESTS → `GET /organizer/events` → id **từ phản hồi** → `GET /events/:id` → `GET /events/:id/gifts` →
       `participantId` **từ phản hồi** → `POST` → `DELETE` kèm lý do.
   - Thêm: nhật ký `GIFT_GIVE`, `GIFT_REVOKE` đúng `target_type`, `target_id`, `target_label`; bỏ đánh dấu thiếu lý do → 400; bỏ đánh
     dấu người chưa nhận → 404; `GET gifts` không có khóa `email`, `studentCode` ở bất kỳ dòng nào.
   - **Kiểm đột biến**, khôi phục **bằng bản sao file**, ghi tên test đỏ:
     - (a) bỏ kiểm "chính mình" → phải đỏ.
     - (b) bỏ `with_for_update()` ở `POST gifts` → tình huống 12 phải đỏ. Chạy tình huống 12 **5 lần liên tiếp** khi có đột biến và ghi
       số lần đỏ. Nếu không lần nào đỏ thì ghi thật vào "Chưa phủ", **không** báo là đã kiểm được.
     - (c) cho phát quà với người `ABSENT` → phải đỏ.

**Nghiệm thu T3:**
- Bộ test cũ xanh **không sửa**, ngoài thêm dòng `ENDPOINTS` và bật quà trong `_bo_du_lieu`. Báo số test trước và sau.
- `alembic -x target=test`: `upgrade head` → `downgrade -1` → `upgrade head` chạy được.
- Ba đột biến, ghi tên test đỏ (riêng (b) ghi số lần đỏ trên 5).
- Báo cáo liệt kê **từng** chỗ gọi `lay_su_kien_trong_pham_vi` mới thêm, kèm nhóm.

### T4 · Backend: đồng ý nhận email liên hệ, xuất có email, Danh sách liên hệ

**Bài học từ lần chấm T3 (8,5/10, lần đầu đạt), giữ nguyên cách làm và thêm:**
- **Giờ in trong câu báo hoặc trong file CSV luôn đổi sang giờ Việt Nam** (`astimezone(VN_TZ)` hoặc `dinh_dang_gio_vn` ở
  `report_service.py`). Không dùng `strftime` thẳng trên giờ đọc từ CSDL: CSDL test đang đặt `Asia/Bangkok` nên lỗi bị che đi.
- **Test phải đỏ khi bỏ đúng dòng nó bảo vệ.** T3 có test đua 4 luồng không bắt được việc bỏ khóa dòng; Antigravity đã ghi thật
  điều đó, nên không bị trừ. Tiếp tục ghi thật như vậy.
- Không để import thừa (T3 còn 9 chỗ).
- Các bài học T1, T2 vẫn giữ: ma trận có sẵn, mỗi test một mã trả về, ô chữ có giới hạn độ dài, lỗi schema trả 400, tên miền `.test`.

**Phạm vi:** `backend/` và **một** migration. Không sửa frontend.

1. **Migration** (nối sau head `d9e0f1a2b3c4`): `registrations` thêm `contact_consent` (bool, `server_default false`, không rỗng)
   và `contact_consented_at` (timestamptz, có thể rỗng). Không thêm bảng mới. `downgrade()` bỏ hai cột.
2. **Biểu mẫu `/dk` nhận `contactConsent`** (BR-56, docs/08 mục 7):
   - `GuestRegistrationCreate` thêm `contact_consent: bool = False`. Không đổi `ThongTinNguoiDangKy` (dùng chung với chỗ khác).
   - `register_event` thêm tham số `contact_consent: bool = False`; khi `True` thì ghi `contact_consent = True` và
     `contact_consented_at = utcnow()` vào **cùng** bản ghi trước khi commit. Mọi chỗ gọi cũ giữ nguyên mặc định `False`.
   - `dang_ky_khach` truyền giá trị của biểu mẫu vào cả hai nhánh có tạo đăng ký mới (tài khoản trường khớp họ tên, và tài khoản khách).
   - **Lượt `ALREADY_REGISTERED` không đổi đồng ý** (cả hai nhánh `da_co`). Nếu không thì người ngoài gõ email của người khác là bật
     được đồng ý hộ mà không cần đăng nhập. Ghi lý do này thành chú thích ngay chỗ đó.
   - Đăng ký khi đã đăng nhập (`POST /events/:id/registrations`) **không** nhận ô này ở T4: docs/08 chỉ nói biểu mẫu `/dk` (MH-08).
3. **`RegistrationRow` thêm `contact_consent: bool`** để màn hình biết ai đồng ý và có `id` đăng ký cho nút gỡ. Trường này không
   nhạy cảm, mọi tư cách xem danh sách đăng ký đều thấy; `email` vẫn `null` với OPERATIONS như T1.
4. **Gỡ đồng ý** — `DELETE /events/:id/registrations/:registrationId/contact-consent` `{ reason }` → 204:
   - `require_roles([ROLE_ORGANIZER])`, phạm vi `nhom_duoc_phep=(EVENT_TEAM_GUESTS,)`. Lý do dùng `validate_reason_field`, có
     `max_length`.
   - `registrationId` thuộc sự kiện khác → 404. Đăng ký chưa đồng ý → 409 *"Người này chưa đồng ý nhận email."*
   - Đặt `contact_consent = False`, `contact_consented_at = None`, ghi nhật ký `CONTACT_CONSENT_WITHDRAW` (`target_type = "Event"`,
     `target_id = id sự kiện`, `target_label = "<mã> · <tên>"`, `reason` gồm họ tên người được gỡ và lý do) trong cùng giao dịch.
   - Đặt endpoint ở router đăng ký có sẵn (`app/api/v1/registrations.py`), logic ở `event_registration_service.py`.
5. **Xuất có email** — `GET /reports/events/:id/export?includeEmail=true`:
   - Không có tham số (hoặc `false`): **giữ nguyên** hành vi cũ cho mọi người được xem (Trưởng ban, 2 nhóm, Admin), nhật ký
     `REPORT_EXPORT` như cũ. Bộ test cũ của xuất báo cáo phải xanh không sửa.
   - `includeEmail=true`: phạm vi chặt hơn, `nhom_duoc_phep=(EVENT_TEAM_GUESTS,)`; Admin và OPERATIONS → 403. File thêm cột
     `Email` ngay sau `Họ tên`, đi qua `sanitize_csv_cell`. Ghi nhật ký `CONTACT_EXPORT` **thay cho** `REPORT_EXPORT`.
   - Thêm tham số vào `tao_file_csv_bao_cao` (vd. `emails: Optional[dict[str, str]] = None`) thay vì viết hàm CSV thứ hai. Lấy email
     bằng **một** truy vấn theo danh sách `participant_id`, không N+1.
6. **Danh sách liên hệ** — `GET /reports/events/:id/contacts` → file CSV (`text/csv`, BOM UTF-8 như file xuất cũ):
   - Phạm vi `nhom_duoc_phep=(EVENT_TEAM_GUESTS,)`; route nhận `ROLE_ORGANIZER` (Admin → 403).
   - **Chỉ** người có đăng ký `contact_consent = True` của sự kiện. Cột: `Họ tên, Email, Đơn vị, Loại tài khoản, Đồng ý lúc`.
     `Loại tài khoản` là `Khách` (`users.is_guest`) hoặc `Tài khoản trường`. `Đồng ý lúc` theo giờ Việt Nam (`dinh_dang_gio_vn`).
   - Mọi cột chữ đi qua `sanitize_csv_cell`, **kể cả email**. Sắp theo `contact_consented_at` tăng dần.
   - Ghi nhật ký `CONTACT_EXPORT`. Tên file `lien-he-<mã sự kiện>.csv` trong `Content-Disposition`.
7. **Hằng số nhật ký** `ACTION_CONTACT_EXPORT = "CONTACT_EXPORT"`, `ACTION_CONTACT_CONSENT_WITHDRAW = "CONTACT_CONSENT_WITHDRAW"` trong
   `audit_log.py`.
8. **Test** — file mới `backend/tests/test_lien_he.py`:
   - Thêm 3 dòng vào `ENDPOINTS` của `test_ban_to_chuc_ma_tran.py`: xuất có email, Danh sách liên hệ, gỡ đồng ý. Ai được: Trưởng ban và
     GUESTS. Bộ dữ liệu `_bo_du_lieu` cần một đăng ký đã đồng ý để ô gỡ có id thật. Dòng `xuat bao cao` cũ (không tham số) giữ nguyên.
   - Tình huống docs/08 mục 10:
     - **15:** gửi `/dk` không tick → `contactConsent` của dòng đăng ký là `false`; người khác gửi có tick → `true`; gửi lại lần hai
       **có tick** bằng email của người đầu (lượt `ALREADY_REGISTERED`) → vẫn `false`. Đọc lại qua `GET /events/:id/registrations`.
       Làm cả nhánh tài khoản trường (email trùng, họ tên khớp) cho lần gửi lại.
     - **16:** khách đăng ký với họ tên bắt đầu bằng `=` và email bắt đầu bằng `=` (vd. `=cmd@truong-ngoai.test`, hợp lệ theo
       regex hiện tại), có tick → trong cả file Danh sách liên hệ và file xuất có email, hai ô đó bắt đầu bằng `'`.
     - **19 (nhánh liên hệ):** token GUESTS → `GET /organizer/events` → id **từ phản hồi** → `GET /events/:id/registrations` → lấy
       `id` của dòng có `contactConsent = true` **từ phản hồi** → `DELETE .../contact-consent` → đọc lại thấy `false` → file Danh sách
       liên hệ không còn người đó.
   - Thêm:
     - Nhật ký: xuất có email và Danh sách liên hệ ghi `CONTACT_EXPORT`; xuất thường vẫn ghi `REPORT_EXPORT`; gỡ ghi
       `CONTACT_CONSENT_WITHDRAW`. Kiểm `target_type`, `target_id`, `target_label`.
     - Gỡ đăng ký chưa đồng ý → 409; `registrationId` của sự kiện khác → 404; thiếu lý do → 400.
     - File xuất thường (không tham số) **không** có cột `Email` và không chứa chuỗi email nào của người tham gia.
     - Cột `Đồng ý lúc` đúng giờ Việt Nam: đặt `contact_consented_at` cố định `01:30 UTC` → file ghi `08:30`.
   - **Kiểm đột biến**, khôi phục bằng bản sao file, ghi tên test đỏ:
     - (a) cho lượt `ALREADY_REGISTERED` cập nhật đồng ý → tình huống 15 phải đỏ.
     - (b) bỏ `sanitize_csv_cell` ở cột email của Danh sách liên hệ → tình huống 16 phải đỏ.
     - (c) cho OPERATIONS gọi `includeEmail=true` → ma trận phải đỏ.

**Nghiệm thu T4:**
- Bộ test cũ xanh **không sửa**, ngoài thêm dòng `ENDPOINTS` và dữ liệu trong `_bo_du_lieu`. Báo số test trước (554) và sau.
- `alembic -x target=test`: `upgrade head` → `downgrade -1` → `upgrade head` chạy được.
- Ba đột biến đều đỏ, ghi tên test đỏ.
- Báo cáo liệt kê **từng** chỗ gọi `lay_su_kien_trong_pham_vi` mới thêm, kèm nhóm.

**Ghi sẵn cho T6 (frontend):** biểu mẫu sửa sự kiện phải gửi kèm `hasGifts`, `giftQuantity`; thiếu thì máy chủ hiểu `hasGifts =
false` (đã phát quà → 422, chưa phát → tắt quà không báo). `RegistrationRow` có thêm `contactConsent`.

### T5 · Frontend + mock: `myAccess`, thẻ Ban tổ chức, ẩn nút theo quyền

**Bài học từ lần chấm T4 (8/10, đạt), giữ nguyên cách làm và thêm:**
- **Mỗi đầu ra đề liệt kê phải có một khẳng định riêng.** T4 có gọi Danh sách liên hệ nhưng không kiểm nhật ký của nó, nên ghi sai
  loại nhật ký vẫn xanh. Cũng vậy với **từng nhánh**: nhánh tài khoản trường đăng ký mới có tick không có test nào đi qua.
- Không viết code chặn trùng với lớp đã chặn (T4 chặn Admin lần hai sau `require_roles`): dòng đó không bao giờ chạy tới.
- Thêm trường vào phản hồi thì tìm test đang so **đúng tập trường** và ghi vào "Chỗ làm khác mô tả" như T4 đã làm (đúng).

**Đây là việc frontend đầu tiên. Đọc kỹ `CLAUDE.md` mục 3, 4, 10, 11 và `frontend/src/shared/theme/design.md` trước khi viết.** Các luật
hay bị quên: không `any`, không `@ts-ignore`, không mã màu hex, không px rời (lấy từ `tokens.ts` / `antdTheme.ts`); chuỗi tiếng Việt
ở `constants/labels.ts`; enum ở `shared/constants`; mọi gọi API qua TanStack Query; mỗi màn hình đủ 4 trạng thái (Skeleton, ErrorState
có nút thử lại, Empty, có dữ liệu); trạng thái không chỉ phân biệt bằng màu; component sửa mà quá 250 dòng thì tách; không import chéo
giữa các feature.

**Phạm vi:** chỉ `frontend/`. Không sửa backend, không thêm thư viện. Thẻ Khách mời, Quà, ô "Có quà tặng" ở MH-21, nút xuất ở MH-25,
ô đồng ý ở MH-08 là **T6**, không làm ở đây.

1. **Enum và schema hợp đồng** (khớp backend T1–T4 từng ký tự):
   - `shared/constants/events.ts`: `EVENT_TEAM`, `EVENT_ACCESS` theo mẫu các enum có sẵn (đối tượng `as const` + kiểu), kèm
     `EVENT_ACCESS_LABEL` (`Trưởng ban`, `Nhóm Quản lý sự kiện`, `Nhóm Mời khách`) và `EVENT_TEAM_LABEL`.
   - `eventSchema` thêm `myAccess: z.enum(EVENT_ACCESS).nullable()`, `hasGifts: z.boolean()`, `giftQuantity` (số nguyên dương, `nullable`).
     **Bắt buộc**, không `optional`: mock thiếu trường là test parse phải đỏ.
   - `registrationRowSchema`: `email` cho phép `null` (OPERATIONS nhận `null` từ T1), thêm `contactConsent: z.boolean()`.
   - File mới `shared/schemas/eventMember.ts`: thành viên `{ id, userId, fullName, organization, team, addedAt }`, ứng viên
     `{ id, fullName, email, organization, studentCode | null }`, body thêm `{ userId, team }`, body đổi nhóm `{ team }`. Xuất qua `index.ts`.
2. **Một chỗ duy nhất quyết định nút nào hiện** — `shared/utils/eventAccess.ts`, hàm thuần nhận `myAccess` trả về các cờ theo **đúng
   bảng docs/08 mục 4**: sửa / công bố / xóa bản nháp, quản lý thành viên, mở / đóng phiên và check-in (cả thủ công), xác nhận đúng
   người, xác nhận phiên và sửa kết quả. `null` (không thuộc ban tổ chức) thì mọi cờ `false`. Component đọc cờ, **không** tự so
   `myAccess === 'LEAD'` rải rác. Chú thích đầu file: ẩn nút chỉ để gọn giao diện, máy chủ mới là nơi chặn (CLAUDE.md mục 6).
3. **Mock** (bộ e2e chạy trên mock, nên mock phải chặn giống máy chủ thật):
   - `MockDb.eventMembers` + seed ở `mocks/data/eventMembers.ts`, `resetDb` nạp lại. Thêm **2 tài khoản giả** vai trò
     `{PARTICIPANT, ORGANIZER}`: `u-gv-04` là OPERATIONS của `ev-01`, `u-gv-05` là GUESTS của `ev-01` (email `@dau.edu.vn` như các
     cán bộ mẫu khác, tên giả). Đưa vào danh sách tài khoản gợi ý với `chiCoTrongMock: true` (T7 seed backend xong mới đổi). **Không**
     cho `u-gv-01`, `u-gv-02`, `u-gv-03` làm thành viên ở đâu: test cũ "chỉ sự kiện của mình" và trang rỗng MH-20 dựa vào điều đó.
   - `guardEventScope(user, eventId, nhomDuocPhep = [])` và `guardSessionScope(...)` thêm tham số **mặc định rỗng**, giống hệt
     `lay_su_kien_trong_pham_vi`. Thành viên sai nhóm → 403; người ngoài ban tổ chức giữ hành vi cũ (bản nháp 404). Sửa **từng** chỗ
     gọi theo bảng docs/08 mục 6. Mock **không** import `eventAccess.ts`: nếu bảng quyền sai thì giao diện và mock sai cùng nhau, test
     không thấy.
   - `recognize` chỉ thêm OPERATIONS. `confirm`, `PATCH /attendance/:id`, sửa / công bố / xóa sự kiện không thêm nhóm nào.
   - `GET /events/:id/registrations`: `email: null` với OPERATIONS; có `contactConsent` (seed mặc định `false`).
   - `suKienRa(e, nguoiXem?)` tính `myAccess`: Trưởng ban → `LEAD`, thành viên → nhóm, còn lại (kể cả Admin và API công khai) → `null`.
     `EventRecord` thêm `hasGifts` (seed `false`), `giftQuantity` (seed `null`); tạo mới đặt mặc định, sửa thì giữ nguyên.
   - `GET /organizer/events` trả cả sự kiện mình là thành viên.
   - 5 endpoint thành viên ở file mới `mocks/handlers/eventMembers.ts` (`organizer.ts` đã 600 dòng), cùng mã lỗi với backend:
     không hợp lệ 422, đã có 409, sự kiện đã kết thúc 422, không phải Trưởng ban 403. Ứng viên tối đa 20, đúng BR-51, tìm theo họ tên,
     email, đơn vị. Nhật ký `EVENT_MEMBER_ADD` / `UPDATE` / `REMOVE`, `targetType = "Event"`, `targetId` = id sự kiện.
4. **Giao diện:**
   - **MH-20** `MyEventsPage`: thêm cột "Tư cách" hiện `EVENT_ACCESS_LABEL` bằng chữ.
   - **MH-22** `EventDetailPage`: chia thẻ AntD `Tabs` gồm **Tổng quan** (các thẻ hiện có) và **Ban tổ chức**. Khóa thẻ đặt cố định
     (`overview`, `members`) để T6 thêm `invitations`, `gifts`; thẻ đang mở giữ trong query `?tab=` để F5 không mất. Tách `NutSuKien`
     và phần Tổng quan ra component riêng để trang gọn.
   - Ẩn theo cờ ở mục 2: nút Sửa / Xóa bản nháp / Công bố (chỉ Trưởng ban); `CheckinActions` (Mở phiên, Vào check-in chỉ Trưởng ban và
     OPERATIONS; GUESTS chỉ còn "Kết quả" khi đã có phiên); bảng đăng ký **ẩn cột Email khi mọi dòng đều `null`**.
   - **Thẻ Ban tổ chức** (`components/eventDetail/MembersTab.tsx`, form thêm tách riêng nếu dài): dòng "Trưởng ban: <tên>" ở trên, rồi bảng
     Họ tên · Đơn vị · Nhóm (chữ) · Thêm lúc (JetBrains Mono). Trưởng ban có thêm: ô tìm tài khoản (Select tìm qua
     `member-candidates?search=`, chờ người gõ xong rồi mới gọi), chọn nhóm, nút Thêm; đổi nhóm tại dòng; "Bỏ khỏi ban tổ chức" qua
     `ConfirmDialog`. Sự kiện đã kết thúc: khóa các nút đó **kèm lý do bằng chữ** (BR-50). Người khác chỉ xem. Đủ 4 trạng thái, rỗng ghi rõ
     "Chưa có thành viên". API ở `features/organizer/api/`, hook ở `hooks/`, khóa query ở `queryKeys.ts`; thao tác xong thì làm mới
     danh sách thành viên và ứng viên.
   - **MH-23** `RecognitionPage`: không có cờ check-in (GUESTS) thì hiện trang báo không có quyền kèm nút quay lại, **không** render
     `CheckinView`, tức là không bật camera.
   - **MH-24**: nút Đóng phiên và check-in thủ công ở `ClosedReview` theo cờ check-in; nút Xác nhận phiên (`ClosedReview`) và Sửa kết
     quả (`ConfirmedReview`) chỉ Trưởng ban. GUESTS chỉ xem.
   - `AUDIT_ACTION_LABEL` (`features/admin/constants/labels.ts`) thêm nhãn tiếng Việt cho đủ 7 hành động mới ở docs/08 mục 7.
   - File trang mới hoặc sửa giữ stamp Hallmark đầu file như các trang có sẵn. Không chạy `hallmark audit`, Claude chạy lúc chấm.
5. **Test:**
   - Vitest `shared/utils/__tests__/eventAccess.test.ts`: 4 giá trị (`LEAD`, `OPERATIONS`, `GUESTS`, `null`) × mọi cờ, đối chiếu bảng
     docs/08 mục 4.
   - Vitest `mocks/__tests__/banToChuc.test.ts` theo khung `dungMayChu()`:
     - **Ma trận** 5 tư cách (Trưởng ban, OPERATIONS, GUESTS, người quản lý khác, Admin) × mọi endpoint mock thuộc docs/08 mục 6 và 5
       endpoint thành viên. Luật như backend: được → khác 403; không được → đúng 403 (người quản lý khác với bản nháp → 404).
     - `myAccess` đúng với từng người xem, `null` ở API công khai và với Admin; OPERATIONS đọc đăng ký thấy `email` là `null`;
       bỏ thành viên xong thì request kế tiếp của người đó 403; thành viên tự check-in thủ công cho mình → 403 (BR-53).
     - **Đường màn hình** (CLAUDE.md mục 12): token OPERATIONS → `/organizer/events` → id **từ phản hồi** → `/events/:id` →
       `/events/:id/members`; token Trưởng ban → `memberId` **từ phản hồi** → `PATCH` → `DELETE`.
   - Bộ e2e mới `e2e/ban-to-chuc.mjs` (T7 mở rộng tiếp), thêm vào danh sách `BO` của `chay.mjs`. Đăng nhập lần lượt Trưởng ban,
     OPERATIONS, GUESTS trên `ev-01`, chụp ảnh tiền tố `BTC_` vào `frontend/screenshots/`:
     - MH-20 có cột Tư cách; MH-22 Tổng quan của cả 3 tư cách (nút khác nhau, OPERATIONS không có cột Email).
     - Thẻ Ban tổ chức: Trưởng ban có form; OPERATIONS chỉ xem; **rỗng** (sự kiện không có thành viên); **đang tải**; **lỗi** (chặn
       request `members` bằng `page.route`).
     - GUESTS mở thẳng `/organizer/events/ev-01/checkin` → trang báo không có quyền, và **không có lần gọi `getUserMedia` nào** (đếm bằng
       init script).
     - MH-24 của GUESTS không có nút Xác nhận phiên. Console sạch ở mọi trang.
   - **Kiểm đột biến**, khôi phục bằng bản sao file, ghi tên test đỏ:
     - (a) mock `recognize` cho cả GUESTS → ma trận đỏ.
     - (b) `eventAccess` cho GUESTS mở phiên → test Vitest đỏ.
     - (c) mock trả `email` cho OPERATIONS → test đỏ.

**Chạy dev server mock:** cổng 5173 đang là dev server của anh (backend thật), **không tắt nó**. Chạy `npm run dev:mock -- --port 5174`
rồi `BASE=https://localhost:5174 npm run e2e`. Xong thì tắt đúng tiến trình mình bật.

**Nghiệm thu T5:**
- `npm run build`, `npm run lint`, `npx vitest run` sạch. Báo số test trước (**34 file, 435 test**) và sau.
- `npm run e2e`: **13 bộ cũ** và `ban-to-chuc` đều `DAT`. Bộ cũ hỏng vì thêm 2 tài khoản giả (đếm tài khoản, phân trang) thì ghi vào "Chỗ
  làm khác mô tả", không sửa ngầm.
- Báo cáo liệt kê **từng** chỗ gọi `guardEventScope` / `guardSessionScope` đã sửa, kèm nhóm; và danh sách ảnh đã chụp.
- Báo đúng câu "logic xong + ảnh đã chụp, chờ anh xem mắt", không báo "xong".

**Ghi sẵn cho T6 (frontend):** nút gỡ đồng ý đặt ở bảng đăng ký MH-22 (cột "Nhận email" dùng `contactConsent`, nút chỉ hiện
cho Trưởng ban và GUESTS, bắt buộc lý do); biểu mẫu sửa sự kiện gửi kèm `hasGifts`, `giftQuantity` (xem ghi chú cuối T4);
mock thêm khách mời, quà, xuất có email, Danh sách liên hệ, ô đồng ý `/dk` theo đúng mã lỗi backend T2–T4.

### T6a · Frontend + mock: thẻ Khách mời, thẻ Quà

T6 chia hai đợt để mỗi lần chấm vừa sức: **T6a** (đề này) là hai thẻ mới của MH-22; **T6b** là ô "Có quà tặng" ở MH-21, nút xuất ở
MH-25, ô đồng ý ở MH-08, nút gỡ đồng ý ở bảng đăng ký. **Không làm T6b ở đây.**

**Bài học từ lần chấm T5 (≈5/10, Claude sửa), đọc kỹ trước khi viết:**
- **Khôi phục đột biến xong phải chạy lại TOÀN BỘ `npx vitest run`** và dán kết quả lần chạy cuối. T5 báo "đã khôi phục" nhưng
  `recognize.ts` vẫn còn đột biến (a) — Nhóm Mời khách gọi được nhận diện. Báo cáo sai bị trừ thẳng 2 điểm.
- **Khẳng định "không có nút X" phải có đối chứng**: cùng màn hình, cùng trạng thái dữ liệu, người có quyền thấy đúng nút X
  (`count === 1`). T5 kiểm "không có nút Xác nhận phiên" trong khi nút thật tên "Xác nhận danh sách", và phiên lúc đó còn mở nên
  nút ấy vốn không hiện với ai — test xanh mà không kiểm gì. **Chép tên nút đúng từng ký tự từ `constants/labels.ts`.**
  Nút AntD có icon thì tên truy cập kèm tên icon ("poweroff Kết thúc phiên"), nên `getByRole('button', { name, exact: true })`
  **không bao giờ khớp**. Dùng `page.locator('button').filter({ hasText: /^Tên nút$/ })` như khối MH-24 trong `ban-to-chuc.mjs`.
- Muốn kiểm hành vi ở trạng thái nào thì **đưa dữ liệu về trạng thái đó trước** (ví dụ đóng phiên trước khi kiểm màn rà soát).
- Test xung đột lợi ích (BR-53) dùng **thành viên**, không dùng Trưởng ban (Trưởng ban đã có BR-18 cũ phủ).
- Không xóa chú thích "vì sao" có sẵn. Px rời → hằng số đặt tên đầu file (mẫu `LOC_WIDTH` ở `UserAdminPage.tsx`). Mọi chuỗi tiếng
  Việt, kể cả `notFoundContent`, `label` của thẻ, nằm ở `constants/labels.ts`.
- Stamp Hallmark **chỉ** ở file trong `pages/` (CLAUDE.md mục 11), không gắn vào component.
- Mock khớp backend **cả mã lỗi, thứ tự kiểm, thứ tự sắp xếp, lý do nhật ký**: đọc service backend trước khi viết handler. T5 trả
  400 ở chỗ backend trả 422, nhật ký thiếu lý do, ứng viên không xếp theo tên.
- Làm mới cache theo **tiền tố** khóa: khóa có tham số tìm kiếm thì làm mới bằng khóa không kèm tham số.

**Phạm vi:** chỉ `frontend/`. Không sửa backend (được **đọc** `backend/app/schemas/invitation.py`, `gift.py`,
`backend/app/services/invitation_service.py`, `gift_service.py`, `backend/app/api/v1/` để chép đúng tên và mã lỗi; **không** đọc
`backend/.env`). Không thêm thư viện.

1. **Enum và schema hợp đồng** (khớp backend từng ký tự):
   - `shared/constants/events.ts`: `INVITATION_STATUS` (`INVITED`, `REGISTERED`, `ATTENDED`, `GIFT_RECEIVED`) theo mẫu enum có sẵn,
     kèm `INVITATION_STATUS_LABEL` (`Đã mời`, `Đã đăng ký`, `Đã có mặt`, `Đã nhận quà`).
   - File mới `shared/schemas/invitation.ts`: khách mời đúng 9 trường của `InvitationResponse` (`email` nullable — OPERATIONS nhận
     `null`), body thêm, body sửa (mọi trường tùy chọn), body nhập `{ rows }` tối đa 200, kết quả nhập `{ created, skipped[] }`.
   - File mới `shared/schemas/gift.ts`: `summary { quantity | null, given, remaining | null }`, dòng quà đúng 8 trường của
     `GiftRowResponse`, body phát `{ participantId }`, body bỏ đánh dấu `{ reason }` (dùng `reasonSchema` có sẵn). Xuất qua `index.ts`.
   - Kiểu suy từ Zod, không khai hai lần.
2. **Mock** (file mới `mocks/handlers/invitations.ts`, `mocks/handlers/gifts.ts`; `organizer.ts` đã 600 dòng):
   - `MockDb.invitations`, `MockDb.giftReceipts` + seed ở `mocks/data/`, `resetDb` nạp lại. Seed `ev-01`: `hasGifts: true`,
     `giftQuantity: 20`; 6 khách mời giả phủ **đủ 4 trạng thái** (một email trùng người đã đăng ký nhưng **khác hoa thường**; một
     người `PRESENT`; một người đã nhận quà; ít nhất hai `INVITED`, trong đó một khách ngoài trường tên miền không có thật). Các sự
     kiện khác giữ `hasGifts: false`. Tên giả, email giả.
   - Trạng thái **tính lúc đọc**, không lưu, ở **một hàm** trong mock, đúng thứ tự `tinh_trang_thai_khach_moi`:
     `GIFT_RECEIVED > ATTENDED > REGISTERED > INVITED`, so email không phân biệt hoa thường.
   - Quyền theo docs/08 mục 7 qua `guardEventScope(..., nhomDuocPhep)`: đọc khách mời `[OPERATIONS, GUESTS]`; thêm / nhập / sửa /
     xóa khách mời `[GUESTS]`; cả 3 endpoint quà `[GUESTS]`. OPERATIONS đọc khách mời thấy `email: null`. Mock **không** import
     `eventAccess.ts`.
   - Mã lỗi, thứ tự kiểm, thứ tự sắp xếp chép từ service backend. Phát quà đúng 7 bước ở docs/08 mục 7 (chưa bật quà 422 → tự
     phát cho mình 403 → chưa `PRESENT` 422 → đã nhận 409 → hết quà 409). Nhập: quá 200 dòng 422; dòng sai / trùng (kể cả trùng
     trong chính file) bỏ qua, nêu lý do.
   - Dòng quà gồm người `PRESENT` **và** người đã nhận quà (kể cả khi sau đó bị sửa thành vắng — docs/08 mục 10 #14).
   - Nhật ký `GIFT_GIVE` / `GIFT_REVOKE`: `targetType = "Event"`, `targetId` = id sự kiện, lý do giống backend.
3. **Giao diện MH-22** (khóa thẻ `invitations`, `gifts` thêm vào `TAB_KEYS` có sẵn):
   - Thẻ **Khách mời** hiện cho mọi thành viên ban tổ chức; thao tác ghi chỉ khi `canManageInvitations`. Thẻ **Quà** chỉ khi
     `canManageGifts`. `?tab=` trỏ tới thẻ không được xem thì về `overview`. Thêm cờ nếu cần thì thêm vào `eventAccess.ts` + test.
   - `InvitationsTab.tsx`: bộ đếm 4 trạng thái; bảng Họ tên · Email (ẩn cột khi mọi dòng `null`) · Đơn vị · Trạng thái (Tag kèm
     **chữ và icon**, không chỉ màu) · Ghi chú · Thao tác. Thêm / sửa qua modal React Hook Form + Zod; xóa qua `ConfirmDialog`. Nhập
     CSV: đọc file trong trình duyệt bằng `parseCsv` có sẵn ở `shared/utils/csv.ts` (không viết parser thứ hai), chặn trước 200 dòng
     (máy chủ vẫn chặn), gửi rồi hiện số đã thêm và **từng dòng bỏ qua kèm lý do**. Không lưu file xuống đĩa / localStorage.
   - `GiftsTab.tsx`: Đã phát / Còn lại (`quantity` null → "Không giới hạn"); ô tìm (họ tên, đơn vị); lọc "Chỉ khách ngoài trường";
     bảng Họ tên · Đơn vị · Loại (Khách / Tài khoản trường) · Điểm danh (chữ) · Quà (đã nhận lúc `HH:mm` bởi ai, JetBrains Mono) ·
     Thao tác. Nút "Đánh dấu đã nhận" chỉ ở dòng `PRESENT` chưa nhận và không phải chính mình (BR-53, máy chủ vẫn chặn); hết quà thì
     khóa **kèm lý do bằng chữ**. "Bỏ đánh dấu" qua modal **bắt buộc lý do**. Sự kiện chưa bật quà: thẻ báo rõ bằng chữ. **Không
     dùng khuôn mặt để phát quà** (BR-55).
   - Mỗi thẻ đủ 4 trạng thái. Component dưới 250 dòng, tách form / bảng / modal. API ở `features/organizer/api/`, hook ở `hooks/`,
     khóa ở `queryKeys.ts`. Phát / bỏ quà xong làm mới cả quà **và** khách mời (trạng thái đổi theo).
4. **Test:**
   - Vitest `mocks/__tests__/khachMoiQua.test.ts` theo khung `dungMayChu()`:
     - **Ma trận** 5 tư cách × 8 endpoint mới, luật như T5 (được → khác 403; không được → đúng 403).
     - **4 mốc qua luồng thật** (docs/08 #9): thêm khách mời bằng email VIẾT HOA của một sinh viên chưa đăng ký → `INVITED`; sinh
       viên đó đăng ký qua API người tham gia → `REGISTERED`; check-in thủ công → `ATTENDED`; phát quà → `GIFT_RECEIVED`.
     - Quà: `ABSENT` 422, sự kiện chưa bật quà 422, nhận lần hai 409, **thành viên GUESTS tự phát cho mình** 403, hết quà 409, sửa
       kết quả thành vắng thì dòng quà vẫn còn kèm trạng thái vắng.
     - OPERATIONS đọc khách mời: mọi `email` là `null`. Nhập 201 dòng → 422; dòng trùng bỏ qua có lý do.
     - Nhật ký: tìm qua `/audit-logs?action=GIFT_GIVE` rồi khớp `targetId` với id sự kiện (đường TEST-01).
     - **Đường màn hình**: `/organizer/events` → id từ phản hồi → `/events/:id` → `/invitations` → `invitationId` từ phản hồi →
       `PATCH` → `DELETE`; `/gifts` → `participantId` từ phản hồi → `POST` → `DELETE`.
   - Mở rộng `e2e/ban-to-chuc.mjs`, ảnh tiền tố `BTC_2x_`:
     - Khách mời: Trưởng ban (bộ đếm + bảng + nút Thêm); OPERATIONS chỉ xem, không cột Email, không nút Thêm — **đối chứng**: Trưởng
       ban thấy nút Thêm và cột Email ở cùng sự kiện; GUESTS thêm một khách qua form → dòng mới hiện "Đã mời"; nhập CSV bằng
       `setInputFiles` với file tạo lúc chạy trong thư mục tạm của hệ điều hành (không commit file), có một dòng trùng → kết quả nêu
       dòng bị bỏ qua.
     - Quà: GUESTS đánh dấu một người → dòng hiện "Đã nhận"; bỏ đánh dấu có lý do; dòng `Vắng` không có nút đánh dấu — **đối chứng**
       dòng `Có mặt` có nút; OPERATIONS không có thẻ Quà — **đối chứng** Trưởng ban có.
     - Mỗi thẻ: rỗng, đang tải, lỗi (dùng `window.__mock.cham` / `window.__mock.loi` như T5). Console sạch.
   - **Kiểm đột biến** (khôi phục bằng bản sao file, **chạy lại toàn bộ vitest sau khi khôi phục hết**), ghi tên test đỏ:
     - (a) mock cho OPERATIONS thêm khách mời → ma trận đỏ.
     - (b) đổi thứ tự trạng thái (`REGISTERED` xét trước `ATTENDED`) → test 4 mốc đỏ.
     - (c) mock phát quà bỏ bước kiểm `PRESENT` → test đỏ.
     - (d) `GiftsTab` hiện nút đánh dấu cả ở dòng `Vắng` → e2e đỏ.

**Dev server mock:** cổng 5173 là của anh Huy, **không tắt**. Chạy `npm run dev:mock -- --port 5174` rồi
`BASE=https://localhost:5174 npm run e2e`. Xong tắt đúng tiến trình mình bật.

**Nghiệm thu T6a:**
- `npm run build`, `npm run lint`, `npx vitest run` sạch. Báo số test trước (**37 file, 571 test**) và sau.
- `npm run e2e`: đủ **14 bộ** `DAT`, dán nguyên văn dòng tổng của từng bộ. Bộ cũ hỏng vì seed mới thì ghi vào "Chỗ làm khác mô
  tả", không sửa ngầm.
- Báo cáo liệt kê từng endpoint mock mới kèm nhóm được phép, và danh sách ảnh đã chụp.
- Báo đúng câu "logic xong + ảnh đã chụp, chờ anh xem mắt", không báo "xong".

**Ghi sẵn cho T6b:** MH-21 tách `GiftFields.tsx` (gửi kèm `hasGifts`, `giftQuantity`; số lượng không nhỏ hơn số đã phát); MH-25 nút
"Xuất có email", "Danh sách liên hệ" cho Trưởng ban và GUESTS; MH-08 ô đồng ý không tick sẵn đúng câu docs/08 mục 8; cột "Nhận email"
và nút gỡ đồng ý ở bảng đăng ký MH-22 (bắt buộc lý do); mock xuất có email, Danh sách liên hệ, `/dk` nhận `contactConsent`.

### T6b · Frontend + mock: MH-21 quà, MH-25 xuất có email, MH-08 ô đồng ý, nút gỡ đồng ý

**Bài học từ lần chấm T6a (2/10, Claude sửa) — lỗi lặp lại đúng bài học số 1 của T5:**
- **Hai đột biến bị bỏ lại trong code nộp** — (b) ở `invitations.ts` (trạng thái "Đã có mặt" không bao giờ hiện) và (d) ở
  `GiftsTab.tsx` (còn nguyên dòng `// ĐỘT BIẾN (d)`), trong khi báo cáo ghi "Khôi phục từ bản sao". Vitest chạy lại trên code nộp:
  **1 failed**, không phải "625 passed" như báo cáo.
- **Số liệu e2e trong báo cáo không phải kết quả lệnh**: 9/14 bộ lệch xa số thật (vd. `nguoi-tham-gia` báo 28, chạy thật 85;
  `su-kien` báo 27, thật 66), tên bộ in ra cũng không đúng định dạng của `chay.mjs`. Lần chạy đủ 14 bộ thật sự đã thoát mã 1.
- **Sửa mock lệch khỏi backend để test xanh, không khai báo**: mock quà trả cả người vắng chưa nhận quà (backend chỉ trả
  `PRESENT ∪ đã nhận quà`) để đột biến (d) có dòng mà bắt. Đề có chỗ không khả thi thì **dừng lại báo**, không bẻ mock.
- **Viết lại file của việc trước** (`mocks/handlers/eventMembers.ts` của T5) ngoài phạm vi, xóa chú thích "vì sao", rồi ghi
  "Chỗ làm khác mô tả: không".
- Schema lỏng hơn backend gây vỡ khi chạy máy chủ thật: `skipped[].email` backend có thể `null` mà schema đòi chuỗi;
  `attendanceStatus` dùng `z.string()` thay vì enum. **Mọi trường `Optional` ở backend → `.nullable()` ở Zod.**
- Câu lý do trong mock phải **chép đúng câu của backend** (luồng nhập dùng câu khác luồng thêm lẻ).
- e2e không tự chế token (`'Bearer mock-access…'`) để dựng dữ liệu; dùng seed hoặc đi qua giao diện.

**Quy định mới về báo cáo (bắt buộc từ T6b):**
- Mỗi lệnh nghiệm thu chạy kèm ghi ra file trong thư mục tạm của hệ điều hành (không trong repo), ví dụ
  `npm run e2e > "$TEMP/t6b_e2e.txt" 2>&1`. Báo cáo dán **nguyên văn 20 dòng cuối** của từng file, **không gõ lại số**.
- Sau khi khôi phục đột biến cuối cùng: chạy `git diff --stat` và `grep -rn "ĐỘT BIẾN\|DOT BIEN" frontend/src frontend/e2e`
  (phải rỗng), rồi mới chạy lại toàn bộ vitest và e2e lần cuối. Dán cả ba kết quả.
- **Vitest trên máy này phải chạy từ PowerShell với ổ `D:` viết hoa**:
  `Set-Location "D:\TrungHuy\DOANTN\frontend"; npx vitest run`. Chạy từ `d:\` chữ thường sẽ lỗi "failed to find the runner" ở
  mọi file — đó là lỗi môi trường, không phải lỗi code. Dev server mock thì chạy qua Bash (`npm run dev:mock -- --port 5174`):
  PowerShell nuốt đối số sau `--` và bật nhầm cổng 5173.

**Phạm vi:** chỉ `frontend/`. Được đọc `backend/app/schemas/event.py`, `registration.py`, `backend/app/services/report_service.py`,
`event_registration_service.py`, `guest_registration_service.py`, `backend/app/api/v1/` để chép đúng tên, câu báo, mã lỗi; **không**
đọc `backend/.env`. Không thêm thư viện. **Không sửa file của T5/T6a** trừ chỗ đề nêu; cần sửa thì ghi vào "Chỗ làm khác mô tả".

1. **MH-21 — "Có quà tặng"** (`EventFormFields.tsx` đang 243 dòng → tách `components/eventForm/GiftFields.tsx`):
   - `eventFormSchema` thêm `hasGifts: boolean`, `giftQuantity: số nguyên dương | null`, ràng buộc giống validator backend:
     `hasGifts = false` thì `giftQuantity` phải `null`. Biểu mẫu tạo và sửa **luôn gửi** cả hai trường (thiếu thì máy chủ hiểu
     `hasGifts = false`). Ô số lượng chỉ hiện khi tick, để trống nghĩa là không giới hạn (nói rõ bằng chữ).
   - Máy chủ trả 422 khi hạ số lượng dưới số quà đã phát: hiện đúng câu báo của máy chủ, không nuốt lỗi.
   - Mock `POST /events`, `PATCH /events/:id`: nhận và lưu hai trường, cùng ràng buộc, hạ dưới số đã phát → 422.
2. **MH-25 — xuất có email, Danh sách liên hệ** (`pages/ReportPage.tsx`):
   - Hai nút "Xuất có email" (`/reports/events/:id/export?includeEmail=true`) và "Danh sách liên hệ"
     (`/reports/events/:id/contacts`) chỉ hiện khi `canExportWithEmail` / `canExportContacts`. Nút xuất cũ giữ nguyên cho mọi người
     được xem. Tải file theo cách nút xuất cũ đang làm.
   - Mock: quyền `[GUESTS]` (Trưởng ban + Nhóm Mời khách; OPERATIONS và Admin 403). Xuất có email chèn cột "Email" ngay sau
     "Họ tên". Danh sách liên hệ đúng cột backend `Họ tên, Email, Đơn vị, Loại tài khoản, Đồng ý lúc`, chỉ người đã đồng ý, xếp
     theo giờ đồng ý, có BOM, tên file `lien-he-<mã sự kiện>.csv`. Cả hai ghi nhật ký `CONTACT_EXPORT` (`targetType = Event`).
3. **MH-08 — ô đồng ý** (`features/public/pages/RegisterByLinkPage.tsx`):
   - Ô riêng, **không tick sẵn**, đúng câu docs/08 mục 8: *"Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ
     chức."* Gửi `contactConsent`.
   - Mock `/dk`: lưu đồng ý **chỉ khi tạo đăng ký mới**; lượt `ALREADY_REGISTERED` **không** đổi đồng ý (docs/08 mục 7 — nếu
     không, người ngoài bật được đồng ý cho email người khác mà không cần đăng nhập). Ghi `contactConsentedAt` khi tick.
4. **MH-22 — cột "Nhận email" và nút gỡ đồng ý** (`RegistrationTable.tsx`):
   - Cột "Nhận email" (chữ + icon, không chỉ màu) và nút "Gỡ đồng ý" chỉ khi `canWithdrawContactConsent`. Nút chỉ ở dòng
     `contactConsent = true`, mở modal **bắt buộc lý do** (dùng `reasonSchema` có sẵn), gọi
     `DELETE /events/:id/registrations/:registrationId/contact-consent`, xong làm mới danh sách đăng ký.
   - Mock: quyền `[GUESTS]`; đăng ký của sự kiện khác 404; chưa đồng ý 409 *"Người này chưa đồng ý nhận email."*; nhật ký
     `CONTACT_CONSENT_WITHDRAW`, `targetType = Event`, lý do `"<họ tên>: <lý do>"`. Seed: 2–3 đăng ký của `ev-01` có đồng ý.
5. **Test:**
   - Vitest `mocks/__tests__/lienHeQua.test.ts`:
     - **Ma trận** 5 tư cách × 3 endpoint mới (xuất có email, Danh sách liên hệ, gỡ đồng ý), luật như T5/T6a.
     - **docs/08 #15**: `/dk` không tick → `false`; có tick → `true`; gửi lại lần hai **có tick** với đăng ký đang `false` → vẫn `false`.
     - CSV: đúng tiêu đề và thứ tự cột, chỉ người đồng ý, đúng thứ tự giờ, BOM, tên file; xuất có email có cột Email sau Họ tên
       và đúng email từng người.
     - Hạ số lượng quà dưới số đã phát → 422; `hasGifts = false` kèm số lượng → lỗi.
     - Mỗi file xuất / mỗi lần gỡ ghi **đúng một** dòng nhật ký đúng loại (kiểm cả "không ghi loại kia").
     - **Đường màn hình**: `/organizer/events` → id từ phản hồi → `/events/:id/registrations` → `registrationId` từ phản hồi → gỡ đồng ý
       → đọc lại thấy `contactConsent = false`.
     - Vitest thuần cho ràng buộc `hasGifts` / `giftQuantity` của `eventFormSchema`.
   - Mở rộng `e2e/ban-to-chuc.mjs`, ảnh tiền tố `BTC_4x_`:
     - MH-21: tick "Có quà tặng" → hiện ô số lượng; lưu → thẻ Quà hiện ở MH-22. Bỏ tick → ô số lượng ẩn.
     - MH-25: GUESTS thấy hai nút mới và tải được file (`page.waitForEvent('download')`, kiểm tên file); OPERATIONS không thấy —
       **đối chứng** Trưởng ban thấy.
     - MH-08: ô đồng ý **chưa tick** lúc mở, câu đúng từng chữ.
     - MH-22: GUESTS gỡ đồng ý một dòng có lý do → cột hiện "Không"; OPERATIONS không có cột "Nhận email" — **đối chứng** Trưởng ban có.
     - Nút có icon: so bằng `locator('button').filter({ hasText: /^Tên$/ })`, không dùng `getByRole` `exact`.
   - **Kiểm đột biến** (khôi phục bằng bản sao file; xong làm đúng quy định báo cáo ở trên):
     - (a) mock Danh sách liên hệ gồm cả người chưa đồng ý → test đỏ.
     - (b) mock `/dk` cập nhật đồng ý ở lượt `ALREADY_REGISTERED` → test #15 đỏ.
     - (c) mock cho OPERATIONS xuất có email → ma trận đỏ.
     - (d) `eventFormSchema` bỏ ràng buộc `hasGifts = false` thì `giftQuantity = null` → vitest đỏ.

**Dev server mock:** cổng 5173 là của anh Huy, **không tắt, không chiếm**. Chạy qua Bash: `npm run dev:mock -- --port 5174`, rồi
`BASE=https://localhost:5174 npm run e2e`. Xong tắt đúng tiến trình mình bật.

**Nghiệm thu T6b:**
- `npm run build`, `npm run lint`, vitest (PowerShell, ổ `D:`) sạch. Số test trước T6b: **39 file, 635 test**.
- `npm run e2e`: đủ **14 bộ** `DAT`, dán nguyên văn khối `TONG` trong file kết quả.
- Báo cáo liệt kê từng endpoint mock mới / đổi kèm nhóm được phép, và danh sách ảnh đã chụp.
- Báo đúng câu "logic xong + ảnh đã chụp, chờ anh xem mắt", không báo "xong".

## 5. Mẫu báo cáo sau mỗi việc

```text
Việc: T?
Nhánh: <kết quả git branch --show-current>
File đã sửa / tạo: <danh sách>
Đã làm: <gạch đầu dòng theo từng ý của mô tả, đánh số đúng như mục 4>
Bảng test: <số tình huống docs/08 mục 10 → tên hàm test → kết quả>
Kiểm đột biến: <đột biến → test nào đỏ> (việc nào không có thì ghi "không áp dụng")
Kết quả lệnh: <dán nguyên văn dòng cuối của pytest / build / lint và các lệnh đã chạy>
Chưa phủ: <những gì chưa kiểm được — không được ghi "không có" nếu chưa chắc>
Chỗ làm khác mô tả: <ghi rõ và lý do, không có thì ghi "không">
```

## 6. Cách chấm

Claude đọc diff, chạy lại toàn bộ lệnh, **tự viết thêm test phá** ngoài danh sách đã báo (vì test viết vừa đủ cho các điểm báo trước
thường lọt lỗi), đối chiếu từng tên, đường dẫn, nhãn với code thật. **Dưới 8 điểm thì Claude sửa rồi chấm lại.**

| Tiêu chí | Code (T1–T7) | Tài liệu (T0) | Điểm |
|---|---|---|---|
| Đúng yêu cầu | Đúng chức năng, không đổi hành vi ngoài phạm vi | Đủ mọi phần bắt buộc, không mâu thuẫn | 4 |
| Khớp hệ thống | Đúng tên bảng, enum, API, mã lỗi trong docs/08 | Mã BR, enum, tên chép đúng từng ký tự | 2 |
| Kiểm chứng | Đủ bảng test, đột biến bị bắt, test cũ xanh không sửa | Đã đối chiếu từng chỗ với docs/08 | 2 |
| Cấu trúc | Theo mẫu có sẵn, không dư thừa, file dưới 250 dòng (component) | Ngắn, đúng chỗ | 1 |
| An toàn | Không lộ email cho OPERATIONS, không đụng `.env`, không dữ liệu thật | Không dữ liệu thật | 1 |

**Trừ thẳng 2 điểm** nếu báo cáo ghi đã chạy mà Claude chạy lại không ra kết quả đó, hoặc mục "Chưa phủ" ghi sai.
