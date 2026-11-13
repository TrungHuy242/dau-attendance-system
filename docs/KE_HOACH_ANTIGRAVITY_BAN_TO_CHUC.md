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
| **T2** | Backend: khách mời, trạng thái tính ra, nhập danh sách | 18/11 | Mục 4 dưới đây |
| T3 | Backend: quà, xóa khách mời hết hạn | 20/11 | Claude viết sau khi chấm T2 |
| T4 | Backend: đồng ý liên hệ, xuất có email, Danh sách liên hệ | 22/11 | Mốc cắt 25/11 (docs/08 mục 1) |
| T5 | Frontend + mock: `myAccess`, thẻ Ban tổ chức, ẩn nút theo quyền | 24/11 | |
| T6 | Frontend + mock: Khách mời, Quà, MH-21, MH-25, MH-08 | 26/11 | |
| T7 | Seed 2 cán bộ giả, e2e `ban-to-chuc`, kịch bản test tay | 28/11 | |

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

**Ghi sẵn cho T5 (frontend):** `registrationRowSchema.email` trong `frontend/src/shared/schemas/event.ts` đang là `z.email()`. Từ T1,
OPERATIONS nhận `email: null` nên phải đổi sang cho phép `null`, bảng ẩn cột khi rỗng (docs/08 mục 6).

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
