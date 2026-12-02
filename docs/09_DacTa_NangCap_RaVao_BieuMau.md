# Nâng cấp sau buổi gặp cô 26/11 — đặc tả (v0.1, 26/11/2026)

> Sau demo 26/11, cô đồng ý hướng đi và yêu cầu thêm: **báo cáo xem được người ra, người vào**, **chạy sự kiện thật**
> để lấy số liệu báo cáo, và nâng cấp **màn check-in, ban tổ chức, khách mời và quà, báo cáo, biểu mẫu đăng ký**.
> Anh bổ sung thêm: **dùng điện thoại làm camera thứ hai** để một máy check-in ở cửa vào, một máy check-out ở cửa ra.
> **Mô hình nhận diện:** tạm giữ YuNet + SFace + MediaPipe. Mô hình tự train (docs/KE_HOACH_TU_TRAIN_MO_HINH.md)
> cắm vào sau qua `BaseFaceEngine`, không đụng luồng nghiệp vụ.
>
> Hạn: khóa code **09/12/2026**. Mã quy tắc mới bắt đầu từ **BR-60**.

---

## 1. Các quyết định đã chốt (26/11)

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Có tự train mô hình không | **Có, bắt buộc**, nhưng làm song song. Tính năng làm trên mô hình hiện tại trước. |
| Q2 | "Người ra người vào" là gì | **Check-in + check-out bằng khuôn mặt**: giờ vào, giờ ra, thời gian có mặt, ai về sớm. |
| Q3 | Chạy sự kiện thật ở đâu | **Trên laptop của anh, mạng LAN.** Dữ liệu thật không lên bản deploy. |
| Q4 | Check-out hoạt động thế nào | Một phiên. Mỗi **trạm camera** chọn **Vào** hoặc **Ra**. Có thử thách chống giả mạo. Thủ công thì bắt buộc lý do. Nhãn Về sớm. Không check-out thì **vẫn Có mặt**, chỉ gắn nhãn. |
| Q5 | Thêm camera | **Điện thoại làm trạm camera thứ hai** (hoặc thứ ba…). |
| Q6 | Biểu mẫu đăng ký | Làm **giống biểu mẫu thật của trường** (6 mẫu anh gửi 26/11): ô cố định + ô chuẩn bật/tắt + câu hỏi riêng. |

**Chờ anh chốt** (mục 9): con số "đủ thời lượng", cách ghép điện thoại, và cô góp ý cụ thể gì cho màn check-in và khách mời.

---

## 2. Ra / vào: lượt di chuyển (sửa máy trạng thái điểm danh)

### 2.1 Mô hình dữ liệu

Bảng điểm danh hiện chỉ có **giờ vào** (`attendance_records.recorded_at`). Thêm:

| Bảng / cột | Ý nghĩa |
|---|---|
| **`attendance_movements`** (bảng mới) | Mỗi lần đi qua trạm là một dòng: `record_id`, `direction` (`IN` / `OUT`), `at`, `source` (`FACE` / `MANUAL`), `station_id`, `similarity_score`, `manual_reason`, `reason_note`, `actor_id` (người bấm, nếu thủ công) |
| `attendance_records.first_in_at` | = `recorded_at` hiện tại (giữ tên cũ, không đổi cột) |
| `attendance_records.last_out_at` | Giờ ra gần nhất, `NULL` nếu đang ở trong hoặc chưa ra |
| `attendance_records.presence_seconds` | Tổng thời gian có mặt, **tính lại** mỗi khi có lượt mới (cộng các đoạn VÀO→RA) |

> Vì sao cần bảng lượt chứ không chỉ một cột giờ ra: người tham gia ra ngoài giữa chừng rồi quay lại là chuyện
> bình thường. Chỉ giữ một giờ ra thì báo cáo nói sai thời gian có mặt, còn bảng lượt cho cô xem được đúng
> **"ai ra, ai vào, lúc nào"**. Đó chính là thứ cô yêu cầu.

### 2.2 Quy tắc

| Mã | Quy tắc |
|---|---|
| **BR-60** | Trạm **Vào**: chưa có bản ghi thì tạo bản ghi `PRESENT` + lượt `IN` (như hiện nay). Đã có và **đang ở ngoài** (lượt cuối là `OUT`) thì thêm lượt `IN`, banner *"Chào mừng {họ tên} quay lại"*. Đang ở trong thì `ALREADY_RECORDED` như cũ. |
| **BR-61** | Trạm **Ra**: chưa check-in thì `NOT_CHECKED_IN`, banner trung tính *"Chưa check-in — mời gặp ban tổ chức"*, **không ghi gì**. Đang ở trong thì thêm lượt `OUT`, banner *"Tạm biệt {họ tên} — ra lúc HH:mm"*. Đã ra rồi thì `ALREADY_CHECKED_OUT`, tông trung tính *"Đã check-out lúc HH:mm"*. |
| **BR-62** | Check-out bằng khuôn mặt **qua thử thách chống giả mạo** như lúc vào (dùng lại máy trạng thái thử thách, không viết cái thứ hai). Hồ sơ "Chờ xác minh" ở trạm Ra thì không xác minh ở đây, chỉ báo *"mời gặp ban tổ chức"*. |
| **BR-63** | **Check-out thủ công**: bắt buộc chọn nguyên nhân; lý do chữ tùy chọn (sửa 28/11, N12 — mục 11). Dùng lại `MANUAL_REASON`, thêm `FORGOT_CHECKOUT` *"Quên check-out"*. Không tự check-out thủ công cho mình (giống BR-18, BR-53). |
| **BR-64** | **Về sớm**: lượt `OUT` cuối cùng sớm hơn `ends_at − EARLY_LEAVE_MINUTES` (mặc định **15**) thì gắn nhãn **"Về sớm"**. |
| **BR-65** | Đóng phiên mà người còn ở trong (lượt cuối là `IN`): **vẫn `PRESENT`**, gắn nhãn **"Không ghi giờ ra"**. Thời gian có mặt tính đến **giờ kết thúc sự kiện** (không phải giờ đóng phiên), và ghi rõ "ước tính". |
| **BR-66** | **Đủ thời lượng** *(tùy sự kiện, mặc định tắt)*: người tạo sự kiện đặt `min_presence_percent`. Có mặt ≥ ngưỡng thì nhãn "Đủ thời lượng", thiếu thì "Chưa đủ thời lượng". **Không** tự đổi `PRESENT` thành `ABSENT`; Trưởng ban quyết khi xác nhận phiên. |
| **BR-67** | Sửa lượt sau khi phiên `CONFIRMED`: bắt buộc lý do, có lịch sử (như BR sửa kết quả hiện nay). Kiểu sửa: thêm, xóa lượt. *(Đã làm 28/11, xem 2.2b.)* |
| **BR-68** | **Chống đếm hai lần**: cùng một người, cùng hướng, trong **60 giây** thì coi là một lượt (người đứng lâu trước camera). |

### 2.2b Chốt khi code N1 (27/11)

- **Lượt vào đầu tiên = `recorded_at` của bản ghi**, không chép vào bảng lượt. Nhờ vậy mọi chỗ đang ghi có mặt
  (khuôn mặt, thủ công, xác minh giấy tờ, sửa sau xác nhận) giữ nguyên, không phải chuyển dữ liệu cũ.
- **BR-68 không cần bộ đếm 60 giây riêng**: máy trạng thái đã tự chặn đếm hai lần. Đang trong thì trạm Vào trả
  `ALREADY_RECORDED`, đã ra thì trạm Ra trả `ALREADY_CHECKED_OUT`, cả hai **không mở thử thách**, không thêm lượt.
- **Trạm Ra còn chạy `CHECKOUT_GRACE_MINUTES` = 30 phút sau `ends_at`**, kể cả khi phiên đã tự đóng (miễn chưa xác
  nhận). Giờ tự đóng phiên **không đổi** (vẫn đúng `ends_at`), nên trạm Vào vẫn tắt đúng giờ như trước.
- **BR-62 (sửa)**: hồ sơ "Chờ xác minh" mà **đã được ghi có mặt** (thủ công, hoặc đã xác minh) vẫn check-out / vào lại
  bằng khuôn mặt được. Danh tính đã được người quản lý xác nhận lúc vào, còn giờ ra thì không quyết định danh tính.
  Chưa có mặt thì trạm Ra trả `NOT_CHECKED_IN` như mọi người khác.
- **Hướng ở pha 2 lấy từ thử thách** (`face_challenges.direction`), không lấy từ request.
- API mới: `POST /sessions/{id}/attendance/manual-movement` (`direction` IN/OUT + nguyên nhân + lý do),
  `GET /attendance/{recordId}/movements`. `POST /sessions/{id}/recognize` nhận thêm `direction` (mặc định `IN`).
  Bản ghi trả thêm `inside, lastOutAt, movementCount, presenceSeconds, presenceEstimated, earlyLeave, noCheckout,
  enoughPresence`; `stats` thêm `inside, checkedOut`; sự kiện thêm `minPresencePercent`.
- **BR-67 (sửa lượt sau xác nhận)**: đã làm 28/11 (sau N11). Chốt khi code:
  - API: `POST /attendance/{recordId}/movements` (`direction` IN/OUT + `at` + `reason`) và
    `DELETE /attendance/{recordId}/movements/{movementId}` (body `reason`). Cả hai trả dòng thời gian mới.
  - **Chỉ Trưởng ban** (như sửa kết quả); Nhóm Check-in, Nhóm Mời khách, Admin → 403. Phiên chưa `CONFIRMED` → 409
    (khi phiên còn chạy thì dùng check-out / vào lại thủ công ở màn check-in). Không sửa lượt của chính mình (BR-53).
  - Chỉ bản ghi `PRESENT`. Lượt thêm phải **sau lượt check-in** và **không ở tương lai**. Sau khi sửa, dãy lượt phải
    **xen kẽ vào / ra**, không thì từ chối kèm câu giải thích. **Lượt check-in đầu tiên không xóa ở đây** (sửa ở "Sửa kết quả").
  - Mỗi lần sửa ghi một dòng lịch sử (`field = "movement"`, giá trị cũ / mới dạng *"Ra · 14:05 28/11"*) và một dòng
    nhật ký `ATTENDANCE_MOVEMENT_EDIT`. Lượt thêm có nguồn `MANUAL`, kèm lý do và người thêm.
  - Giao diện: nút "Thêm lượt" và link "Xóa" ở dòng thời gian một người, mở từ MH-25 hoặc trang Nhật ký ra/vào.

### 2.3 Kết quả nhận diện: thêm vào `RECOGNIZE_OUTCOME`

`CHECKED_OUT` · `ALREADY_CHECKED_OUT` · `NOT_CHECKED_IN` · `REENTERED`. Các kết quả cũ giữ nguyên.
Màn hình **vẫn chỉ hiện họ tên + đơn vị** (BR-16, BR-58).

---

## 3. Nhiều trạm camera: điện thoại làm camera thứ hai

### 3.1 Khái niệm trạm

- **Trạm** = một thiết bị đang chạy màn nhận diện cho **một phiên**, **một hướng** (Vào hoặc Ra).
- Một phiên có thể có nhiều trạm: laptop ở cửa vào, điện thoại ở cửa ra, thêm một điện thoại nữa khi đông.
- Mỗi trạm vẫn theo luật camera ở CLAUDE.md mục 7: **mỗi trạm một request tại một thời điểm**, tối đa 3 lần/giây,
  frame đến lúc đang bận thì bỏ.
- Hướng của trạm là **trạng thái máy** nên giữ trong Zustand, gửi kèm mỗi lần nhận diện (`direction`).
- Bảng `checkin_stations`: `session_id`, `direction`, `label` ("Cửa chính", "Cửa sau"), `kind` (`ACCOUNT` / `PAIRED`), `last_seen_at`, `revoked_at`.

### 3.2 Ghép điện thoại: hai cách, **anh chọn một** (mục 9)

| Cách | Làm sao | Ưu | Nhược |
|---|---|---|---|
| **A. Ghép bằng mã QR** *(đề xuất)* | Laptop: "Thêm trạm camera", chọn Vào/Ra, hiện **mã QR dùng một lần**. Điện thoại quét thì mở `/tram/<mã>`, thành trạm luôn, **không đăng nhập**. | Nhanh tại cửa. Không phải gõ mật khẩu ban tổ chức lên điện thoại mượn. Mã chỉ làm được một việc là gửi khung hình cho đúng phiên đó. | Thêm bảng mã + endpoint ghép, khoảng nửa ngày |
| B. Đăng nhập trên điện thoại | Điện thoại đăng nhập bằng tài khoản Nhóm Check-in, mở màn nhận diện, chọn Ra. | Không thêm gì về bảo mật | Gõ mật khẩu tại cửa; điện thoại đó có toàn quyền Nhóm Check-in |

Quy tắc cho cách A:

| Mã | Quy tắc |
|---|---|
| **BR-70** | Mã ghép **dùng một lần**, hết hạn sau **10 phút** nếu chưa quét, chỉ lưu **bản băm**. Quét xong thì cấp **mã trạm** gắn với đúng `session_id` + `direction`. |
| **BR-71** | Mã trạm **chỉ** gọi được endpoint nhận diện của phiên đó. Không đọc danh sách, không check-in thủ công, không xác nhận đúng người. Người quản lý vẫn làm những việc đó trên laptop. |
| **BR-72** | Mã trạm **hết hiệu lực** khi phiên đóng, hoặc khi người quản lý bấm "Gỡ trạm". Laptop thấy danh sách trạm đang chạy (đèn xanh nếu có tín hiệu trong 30 giây). |
| **BR-73** | Chỉ Trưởng ban và Nhóm Check-in của **đúng sự kiện** được tạo mã ghép (theo docs/08 mục 4). |

### 3.2b Chốt khi code N3 (27/11)

- API: `POST/GET /sessions/{id}/stations`, `POST /sessions/{id}/stations/{sid}/revoke` (Trưởng ban + Nhóm Check-in),
  `POST /stations/pair` (công khai), `GET /stations/me`, `POST /stations/recognize` (header `X-Station-Token`).
- Mã trạm sai / đã gỡ trả **403, không 401**: frontend coi 401 là phiên đăng nhập hết hạn, sẽ đi làm mới token và đẩy về
  trang đăng nhập — điện thoại trạm không đăng nhập.
- Hướng của trạm do máy chủ giữ: `direction` trong body của `/stations/recognize` bị bỏ qua (BR-71).
- Mã trạm **chỉ giữ trong bộ nhớ trang** (như access token): tải lại trang thì phải quét mã mới. Màn điện thoại ghi rõ.
- Lượt RA / VÀO LẠI qua trạm ghi `attendance_movements.station_id` (báo cáo N4 hiện được "Cửa sau").
- `last_seen_at` ghi tối đa 10 giây một lần; trạm có tín hiệu trong 30 giây thì laptop hiện "Đang chạy".
- Lượt nhận diện từ trạm ghi vào bộ đo số liệu cùng loại `RECOGNIZE` với màn người quản lý.
- Mock e2e: mỗi tab có CSDL mock riêng nên dùng mã `e2e-ra` / `e2e-vao` (chỉ có ở mock). Luồng ghép thật phủ ở
  pytest `tests/test_tram.py`.

### 3.3 Màn hình

- **MH-23 (laptop)** thêm: công tắc hướng **VÀO / RA** to, rõ, có chữ và icon, không chỉ dựa vào màu; khối "Trạm camera"
  (danh sách trạm, nút Thêm trạm, Gỡ); bộ đếm **Đã vào · Đã ra · Đang trong hội trường**.
- **MH-23b `/tram/<mã>` (điện thoại)** *(mới)*: chỉ camera trước + banner + nhãn hướng to ("CỬA RA"), bố cục dọc,
  không danh sách bên cạnh. Mất mạng hoặc mã hết hạn thì báo bằng chữ.
- **Kỹ thuật LAN:** điện thoại cần HTTPS để mở camera. Dùng mkcert (cài chứng chỉ gốc lên điện thoại, đã có
  `docs/HUONG_DAN_THU_DIEN_THOAI.md`). Cần **đo lại độ trễ** khi 2–3 trạm cùng gửi, vì backend xử lý mô hình tuần tự.
- **Cách đo (N7):** file đo có thêm cột `nguon` (LAPTOP hoặc `TRAM:<tên> (<6 ký tự id>)`) và `huong`.
  `tong_hop_do_tre` in thêm bảng theo nguồn và theo số nguồn gửi chồng thời gian (1 / 2 / 3), trên `server_ms`
  (gồm cả thời gian chờ mô hình). File 9 cột kiểu cũ vẫn đọc được. Kịch bản buổi tập:
  `docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md`.


### 3.4 Camera hai cửa trên màn quản lý, chống giả mạo theo từng cửa (N10, 28/11)

Anh xem kịch bản test thủ công rồi yêu cầu thêm (28/11): màn quản lý **thấy cả hai camera**, phân biệt rõ cửa vào / cửa
ra; chạy được kiểu **1 laptop + 1 điện thoại** hoặc **2 điện thoại**; nhận diện **khi người ta đang đi** qua cửa; quản lý
**bật / tắt** chống giả mạo. Anh chọn: ảnh qua máy chủ (không WebRTC), Trưởng ban bật tắt theo từng cửa, nhiều mặt thì
lấy mặt to nhất.

| Mã | Quy tắc |
|---|---|
| **BR-74** | Phiên có hai cờ `liveness_in` / `liveness_out`, mặc định **bật**. Chỉ **Trưởng ban** đổi (`PUT /sessions/{id}/liveness`); Nhóm Check-in, Nhóm Mời khách, Admin: 403; phiên đã xác nhận: 409. Mỗi lần đổi ghi nhật ký `SESSION_LIVENESS_CHANGE`. Cửa đang tắt: nhận ra là ghi ngay (ACCEPTED / CHECKED_OUT / REENTERED / NEEDS_VERIFICATION), không cần đứng giữa khung, không cần nhìn thẳng; bản ghi và phản hồi có `livenessPassed = false` để báo cáo phân biệt. Gửi khuôn mặt (MH-31) **luôn** có thử thách. Người tham gia (`/me/sessions/{id}`) không thấy hai cờ này. |
| **BR-75** | Cửa đang tắt chống giả mạo mà khung có nhiều mặt: lấy mặt **to gấp ít nhất 2 lần** mặt thứ hai (người sát camera); hai mặt gần bằng nhau vẫn báo "Nhiều khuôn mặt". Cửa đang bật: giữ luật cũ (từ chối). |
| **BR-76** | Máy chủ giữ **khung hình mới nhất** và **kết quả mới nhất** của từng trạm điện thoại **trong bộ nhớ** (không đĩa, không CSDL, không log), quá 15 giây coi như không có, gỡ trạm là xóa ngay. `GET /sessions/{id}/stations/{sid}/frame` chỉ Trưởng ban + Nhóm Check-in; danh sách trạm có `lastResult` (chỉ họ tên + đơn vị, BR-16) và `hasFrame`. |

**Màn hình:**
- MH-23: hàng "Chống giả mạo — Cửa VÀO / Cửa RA" (Trưởng ban: công tắc; người khác: nhãn). Cửa tắt hiện nhãn cảnh báo
  "Đang tắt — đi qua là nhận". Công tắc **Camera laptop**: tắt thì laptop chỉ giám sát (chạy kiểu 2 điện thoại).
- Có trạm điện thoại đang chạy, hoặc laptop chỉ giám sát → **lưới camera**: mỗi camera một ô ghi to **CỬA VÀO / CỬA RA**
  (chữ + biểu tượng), tên trạm, tín hiệu, hình ~1 hình/giây, kết quả nhận diện mới nhất. Chưa có trạm → bố cục cũ.
- MH-23b (điện thoại): cửa đang tắt chống giả mạo → nhãn cảnh báo bằng chữ.

**Không làm:** video trực tiếp (WebRTC), chống giả mạo không cần động tác (cần mô hình riêng — hướng phát triển cùng mô
hình tự train), xem camera laptop từ điện thoại.


### 3.5 Chống giả mạo thụ động, 3 chế độ theo cửa (N11, 28/11)

Anh yêu cầu (28/11): chống giả mạo **không cần người dừng lại làm động tác**, nhưng vẫn phân biệt được ảnh in và ảnh trên
điện thoại. Anh chọn: dùng tạm MiniFASNet, mỗi cửa có 3 chế độ, mặc định Thụ động.

| Mã | Quy tắc |
|---|---|
| **BR-77** | Mỗi cửa có một chế độ: **PASSIVE** (thụ động, mặc định của phiên mới), **ACTION** (thử thách động tác như cũ), **OFF** (tắt). Thay hai cờ bật/tắt của BR-74; phiên đã có giữ nguyên hành vi (bật → ACTION, tắt → OFF). PASSIVE: mô hình MiniFASNetV2 chấm khung **trước khi so khớp**; dưới `PASSIVE_LIVENESS_THRESHOLD` (0,8) → `LIVENESS_FAILED`, không lộ là giống ai. Mặt thật phải đạt ở ít nhất `PASSIVE_LIVENESS_FRAMES` (2) khung trong `PASSIVE_LIVENESS_WINDOW_SECONDS` (3 giây) mới ghi — một khung may mắn của tấm ảnh không đủ. Không cần đứng giữa khung, không cần nhìn thẳng; nhiều mặt thì lấy mặt to nhất (BR-75). Bản ghi `livenessPassed = true` (OFF: false). Gửi khuôn mặt (MH-31) vẫn luôn có thử thách động tác. |

**Mô hình:** MiniFASNetV2 của minivision-ai/Silent-Face-Anti-Spoofing (Apache-2.0), bản ONNX từ kho mirror
`yakhyo/uniface-weights` (tải ở `tai_mo_hinh`, kiểm SHA-256), chạy bằng OpenCV DNN như YuNet/SFace, khoảng 3 ms/khung.
Tiền xử lý đúng mã gốc: cắt quanh khung mặt ×2,7 (chạm mép thì dịch), 80×80, BGR, **không** chia 255, lớp 1 = mặt thật.
Chừa chỗ thay mô hình tự train (`BasePassiveLivenessEngine`).

### 3.6 Luồng hình xem trực tiếp camera điện thoại (N11, 28/11)

| Mã | Quy tắc |
|---|---|
| **BR-78** | Điện thoại gửi thêm **luồng ảnh nhỏ** (~320 px, ~10 hình/giây) qua WebSocket `/api/ws/stations/preview`; máy chủ chuyển thẳng tới màn quản lý của đúng phiên (`/api/ws/sessions/{id}/preview`). Token gửi trong **tin nhắn đầu**, không đặt trên URL. Quyền như BR-76 (Trưởng ban + Nhóm Check-in). Không lưu gì; mỗi màn có hàng đợi 2 khung, chậm thì bỏ khung cũ; máy chủ chặn trên 15 hình/giây và ảnh quá 200 KB. Tách hẳn khỏi vòng nhận diện (vẫn POST, một request tại một thời điểm). Mất luồng thì ô camera tự quay về hỏi khung mỗi giây (BR-76). |

Ô camera điện thoại cùng cỡ với ô laptop, ảnh lấp kín khung (cover).

### 3.7 Chỉ check-in hay có check-out — tùy phiên (02/12/2026)

Anh yêu cầu (02/12): hai cửa phải **tùy chỉnh được** — một người quản lý một camera chỉ check-in cũng chạy được, cần thì
thêm check-out; **mặc định chỉ check-in**. Anh chọn: công tắc ở **màn check-in** (đổi được khi phiên đang chạy), đã có
lượt ra thì **chặn tắt, báo lý do**.

| Mã | Quy tắc |
|---|---|
| **BR-79** | Phiên có cờ `checkout_enabled`, phiên mới mặc định **tắt** (`DEFAULT_CHECKOUT_ENABLED = False`). Chỉ **Trưởng ban** đổi (`PUT /sessions/{id}/checkout`, body `{enabled}`); Nhóm Check-in, Nhóm Mời khách, Admin: 403; phiên đã xác nhận: 409; mỗi lần đổi ghi nhật ký `SESSION_CHECKOUT_CHANGE`. **Tắt bị chặn (409, kèm lý do)** khi đã có lượt RA (*"Đã có N lượt ra — không tắt check-out được nữa"*) hoặc còn trạm cửa RA chưa gỡ. Đang tắt thì **máy chủ chặn (422)** mọi đường RA: nhận diện hướng RA (laptop và trạm), tạo trạm RA, check-out / vào lại thủ công, thêm lượt sau xác nhận (BR-67); không có giờ gia hạn check-out sau giờ kết thúc. Báo cáo của phiên chỉ check-in **không** gắn "Về sớm", "Không ghi giờ ra" và **không** xét "Đủ thời lượng" (BR-64..66); phản hồi báo cáo có `checkoutEnabled` để màn hình ẩn thẻ / cột ra-vào. Phiên cũ đã có lượt RA hoặc trạm RA được migration bật sẵn (giữ hành vi cũ). |

**Màn hình:**
- MH-23: hàng cài đặt có công tắc **"Check-out"** (Trưởng ban) hoặc chữ trạng thái (người khác): *"Chỉ check-in"* /
  *"Có check-out (theo dõi ra / vào)"*. Tắt thì thanh trạm hiện nhãn cố định **CỬA VÀO** thay công tắc VÀO / RA, một con
  số **"Đã check-in N"**, không có chọn chống giả mạo cửa RA; thẻ bên phải gọi là "Lượt check-in".
- Hộp "Trạm điện thoại": cửa RA khóa, kèm dòng lý do *"Phiên đang chỉ check-in — muốn thêm trạm cửa RA thì bật 'Có
  check-out' trên màn check-in."* Vẫn thêm được trạm cửa VÀO (điện thoại làm camera thứ hai ở cửa phụ).
- MH-25: phiên chỉ check-in thì ẩn hàng thẻ ra / vào và các cột "Giờ ra", "Thời gian có mặt", "Ghi chú ra/vào".

---

## 4. Biểu mẫu đăng ký theo mẫu thật của trường

### 4.1 Rút ra từ 6 biểu mẫu thật (26/11)

| Biểu mẫu | Ô hỏi |
|---|---|
| Giao lưu KoreaTech | Email · Họ tên · Ngành · Lớp · MSSV · SĐT · Đã từng giao lưu quốc tế (chọn một) · Ngôn ngữ giao tiếp (chọn nhiều + Mục khác) · Biết Robotics (chọn một) · Cam kết tham gia đủ (Có/Không) · Câu hỏi cho chương trình (tùy chọn) |
| Hiến máu nhân đạo | Email · Họ tên · SĐT · Lớp · Số lần đã hiến máu · Nhóm máu |
| Tập huấn kỹ năng mềm CĐ01 | Email · Tên · Lớp · MSSV · 2 câu chọn một (khảo sát) · Câu hỏi cho chương trình |
| Tập huấn kỹ năng mềm CĐ03 | Email · Họ tên · MSSV · SĐT · Lớp · Ngành · **Khoa (chọn một, 8 khoa)** · Câu hỏi cho chương trình và diễn giả |
| Xem phim Mưa Đỏ | Email · Họ tên · Chi đoàn (Lớp) · MSSV · Đơn vị/CLB - Đội, nhóm · SĐT |
| Lễ kỷ niệm 20 năm | Họ tên sinh viên · Lớp · Chức vụ (Lớp trưởng/Bí thư/Không) |

Phần đầu luôn có **tiêu đề + mô tả dài**: thời gian, địa điểm, đối tượng, quyền lợi, nghĩa vụ, hạn đăng ký, lưu ý.
Phần cuối có **lời cảm ơn** ("Kết quả tuyển chọn sẽ được thông báo qua email", "Hẹn gặp bạn tại chương trình").

### 4.2 Thiết kế: ba lớp ô

| Lớp | Ô | Ai quyết |
|---|---|---|
| **Cố định** | Họ và tên · Email | Luôn có, luôn bắt buộc (cần để khớp tài khoản, BR-41) |
| **Ô chuẩn** *(bật/tắt, chọn bắt buộc)* | MSSV · Lớp / Chi đoàn · Khoa *(chọn một trong danh sách khoa của trường)* · Ngành · Số điện thoại · Đơn vị / CLB · Chức vụ | Người tạo sự kiện |
| **Câu hỏi riêng** *(tối đa 10)* | Kiểu: **Trả lời ngắn** · **Đoạn văn** · **Chọn một** · **Chọn nhiều** (có tùy chọn "Mục khác") · bắt buộc / không | Người tạo sự kiện |

Thêm cho sự kiện: **mô tả nhiều đoạn** (xuống dòng, gạch đầu dòng, chữ đậm) và **lời cảm ơn sau khi gửi**.

### 4.3 Quy tắc

| Mã | Quy tắc |
|---|---|
| **BR-80** | Cấu hình biểu mẫu lưu theo sự kiện (`events.registration_form`, JSONB). Câu trả lời lưu theo lượt đăng ký (`registrations.form_answers`, JSONB) kèm **phiên bản biểu mẫu** lúc gửi. |
| **BR-81** | Đã có người đăng ký thì **không xóa, không đổi kiểu** câu hỏi cũ, chỉ thêm câu mới hoặc ẩn câu cũ, để câu trả lời cũ còn đọc được. |
| **BR-82** | Đã đăng nhập thì **điền sẵn** họ tên, email, MSSV, đơn vị từ tài khoản (họ tên, email khóa không sửa). Giống ô "Lưu lại email" của Google Form. |
| **BR-83** | Máy chủ kiểm lại toàn bộ: ô bắt buộc, kiểu, lựa chọn có nằm trong danh sách không, độ dài tối đa. **Không tin FE.** |
| **BR-84** | Ai xem được câu trả lời: Trưởng ban + Nhóm Mời khách (những người vốn thấy email). Nhóm Check-in chỉ thấy họ tên + đơn vị như hiện nay. **Màn check-in không bao giờ hiện câu trả lời** (BR-16). |
| **BR-85** | Xuất Excel danh sách đăng ký có thêm **mỗi câu hỏi một cột**. |
| **BR-86** | Nhắc ở ô đồng ý: chỉ thu những ô sự kiện cần (thay **BR-04** cũ "chỉ thu họ tên, email, đơn vị"). Câu trả lời xóa theo cùng thời hạn lưu khách mời (`INVITATION_RETENTION_MONTHS`). |

**Không làm**: rẽ nhánh theo câu trả lời, nhiều trang, tải tệp lên, chấm điểm, tự gửi email kết quả tuyển chọn.

### 4.3b Chốt khi code N5

- **Ô chuẩn còn 6**: MSSV · Lớp / Chi đoàn · Khoa · Ngành · Chức vụ · CLB / Đội, nhóm. **Số điện thoại không thành ô chuẩn**
  vì biểu mẫu khách đã có sẵn ô SĐT (docs/05). Mỗi ô có 3 mức: Tắt / Không bắt buộc / Bắt buộc. Khoa là ô chọn một
  trong 8 khoa (lấy từ biểu mẫu CĐ03), danh sách khai ở cả backend lẫn `shared/constants/registrationForm.ts`.
- Giới hạn (máy chủ kiểm): 10 câu hỏi riêng · 15 lựa chọn mỗi câu · câu hỏi 200 ký tự · lựa chọn 100 · trả lời ngắn 255 ·
  đoạn văn 2000 · lời cảm ơn 500 · mô tả sự kiện tăng lên 4000 ký tự. Câu chọn một / chọn nhiều cần ít nhất 2 lựa chọn.
- `registration_form = null` nghĩa là sự kiện dùng biểu mẫu cũ (chỉ các ô cố định). `version` do **máy chủ** đặt và tăng
  mỗi lần sửa; câu trả lời lưu dạng `{version, fields, answers}`.
- Lỗi trả theo từng ô: khóa `field.<ô>` / `question.<id>` trong `details` của `VALIDATION_ERROR`, FE tô đúng ô đó.
- BR-81: đã có người đăng ký thì máy chủ trả `BUSINESS_RULE_VIOLATION` nếu xóa hoặc đổi kiểu câu cũ. FE khóa nút Xóa /
  ô Kiểu và **khóa luôn công tắc tắt cả biểu mẫu**. Câu đã ẩn vẫn có cột trong file xuất, tiêu đề ghi "(đã ẩn)".
- BR-82: người đã đăng nhập điền biểu mẫu ngay trên `/dk/:id`. Nút "Đăng ký" ở trang chi tiết chuyển sang đó khi sự kiện
  có ô thêm. MSSV điền sẵn từ tài khoản và **khóa**.
- BR-84: danh sách đăng ký trả `formAnswers = null` cho Nhóm Check-in. Cột "Câu trả lời" trong bảng chỉ hiện khi có người
  đã trả lời.
- BR-85: xuất **CSV** (giống các file xuất hiện có, Excel mở được), không làm `.xlsx`. Gọi
  `GET /events/{id}/registrations/export`, chỉ Trưởng ban + Nhóm Mời khách; Admin bị 403. Mỗi lần xuất ghi nhật ký
  `CONTACT_EXPORT`.
- Mô tả nhiều đoạn: dòng bắt đầu bằng "- " hoặc "• " thành gạch đầu dòng, `**chữ**` thành chữ đậm. **Không render HTML**
  (`shared/components/RichDescription.tsx`).
- Ngưỡng đủ thời lượng (BR-66) nằm ở form sự kiện, ngay trên trình dựng biểu mẫu; để trống là không xét.

---

## 5. Báo cáo: ra / vào

Màn Báo cáo (MH-24) và file xuất thêm:

- Bảng: **Giờ vào đầu · Giờ ra cuối · Số lần ra/vào · Thời gian có mặt · Nhãn** (Về sớm / Không ghi giờ ra / Đủ, Chưa đủ thời lượng).
- Bấm một người thì hiện **dòng thời gian các lượt**: 08:02 Vào (khuôn mặt, Cửa chính) → 09:40 Ra → 09:55 Vào lại → 11:05 Ra.
- **Biểu đồ theo giờ** (Recharts, có sẵn): số lượt vào và số lượt ra mỗi 10 phút, cộng đường **"đang trong hội trường"**.
- Thẻ số: Đã vào · Đã ra · Về sớm · Không ghi giờ ra · Thời gian có mặt trung bình.
- Excel: thêm sheet **"Lượt ra vào"** (mỗi lượt một dòng) bên cạnh sheet danh sách.

---

### 5b. Nhật ký ra/vào (N11, 28/11)

Trang `/organizer/events/:id/movements`, mở từ nút **Nhật ký ra/vào** ở MH-22: mọi lượt vào / ra theo thời gian (lượt
check-in lấy từ bản ghi, các lượt sau từ `attendance_movements`), lọc theo tên / hướng / nguồn / cửa, bấm tên mở dòng thời
gian của người đó, xuất CSV. API `GET /reports/events/{id}/movements` — quyền như xem báo cáo (Trưởng ban, hai nhóm,
Admin). Không email / SĐT / MSSV.


## 6. Ban tổ chức

- **Cho sinh viên làm thành viên ban tổ chức** (BR-51 sửa): đúng câu cô gợi ý về Bí thư, Lớp trưởng chi đoàn. Quyền vẫn
  theo docs/08 mục 4, chỉ trong sự kiện đó. Không thêm vai trò toàn hệ thống.
- BR-53 giữ nguyên, thêm vào danh sách "không tự làm cho mình": **check-out thủ công cho chính mình**.

### 6b. Chốt khi code N6

- **BR-51 sửa:** thành viên là tài khoản **trường cấp** đang hoạt động (người quản lý, giảng viên hoặc sinh viên), không
  phải tài khoản khách, không phải Admin, không phải Trưởng ban. Không còn đòi vai trò `ORGANIZER`.
- **Lớp ngoài của API** (`require_ban_to_chuc`): qua nếu có `ORGANIZER`, hoặc là thành viên của ít nhất một sự kiện.
  Quyền trong từng sự kiện vẫn do `lay_su_kien_trong_pham_vi` kiểm theo bảng docs/08 mục 4. Thành viên sự kiện A gọi
  sự kiện B vẫn nhận 403; với bản nháp thì 404.
- **Chỉ người quản lý tạo sự kiện:** `POST /events` vẫn đòi `ORGANIZER`. Sinh viên trong ban không có nút "Tạo sự kiện",
  gõ thẳng `/organizer/events/new` thì gặp trang 403.
- `GET /organizer/events` mở cho mọi tài khoản đã đăng nhập, chỉ trả sự kiện của chính người gọi; không thuộc ban nào
  thì nhận danh sách rỗng. FE dùng chính danh sách này (chung cache với màn "Sự kiện của tôi") để quyết định có hiện
  nhóm menu "Ban tổ chức" và có mở khu `/organizer` không.
- Ô tìm ứng viên tìm được theo **MSSV**. Sinh viên hiện "Sinh viên · MSSV …", không hiện email.
- **Bỏ chặn thu quyền người quản lý** khi người đó đang là thành viên ban tổ chức: thành viên không còn cần
  `ORGANIZER`, nên thu quyền xong người đó vẫn ở đúng nhóm cũ. Chặn khi đang là **Trưởng ban** thì giữ nguyên.
- BR-53 cho check-out thủ công cho chính mình đã có từ N1; N6 thêm test cho sinh viên trong ban.

## 7. Khách mời và quà, màn check-in

**Chờ anh ghi lại cô góp ý cụ thể.** Trong lúc chờ, những phần ăn theo các mục trên sẽ làm luôn:
- Khách mời: cột **Giờ vào / Giờ ra**. Trạng thái "Đã đến" lấy từ lượt `IN` đầu tiên.
- Quà: chỉ người đã có lượt `IN` (giữ BR-55).
- Màn check-in: công tắc Vào/Ra, bộ đếm, khối trạm (mục 3.3).

**Chốt khi code N6:** danh sách khách mời có thêm `checkedInAt` (lượt VÀO đầu tiên) và `checkedOutAt` (lượt RA cuối,
**chỉ khi khách đang ở ngoài**; vào lại thì trống). Chỉ `GET` danh sách mới tính hai trường này; phản hồi thêm / sửa
để null. Nhóm Check-in vẫn thấy giờ nhưng không thấy email. Quà không đổi: điều kiện `PRESENT` đã đồng nghĩa với có
lượt vào (BR-55).

## 8. Mô hình nhận diện: chừa chỗ cho mô hình tự train

- Giữ `BaseFaceEngine`. Thêm cấu hình `FACE_ENGINE` (`sface` / `dau_mobilefacenet`) và **ngưỡng theo từng mô hình**.
- Mỗi đặc trưng khuôn mặt ghi **tên mô hình** đã sinh ra nó (`embedding_model`). Đổi mô hình thì không so lẫn đặc
  trưng của hai mô hình. Cần sinh lại đặc trưng (làm ở bước M7 của kế hoạch train).
- Bước này làm sau cùng, khi mô hình tự train có số trên LFW.

## 9. Anh cần chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| C1 | Ghép điện thoại | **Cách A: mã QR** |
| C2 | Ngưỡng "đủ thời lượng" (BR-66) | Tùy sự kiện, mặc định **tắt**, gợi ý 80% khi bật |
| C3 | `EARLY_LEAVE_MINUTES` | **15 phút** |
| C4 | Cô góp ý gì cho màn check-in, khách mời và quà | Anh ghi lại 1–2 câu |
| C5 | Ai code | Xem mục 10 |

## 10. Thứ tự làm và lịch (27/11 → 09/12)

| # | Việc | Ngày | Phụ thuộc |
|---|---|---|---|
| N1 | CSDL + máy trạng thái ra/vào (bảng lượt, BR-60…68), test backend | 27–28/11 | — |
| N2 | Trạm camera + công tắc Vào/Ra trên MH-23 | 29/11 | N1 |
| N3 | Ghép điện thoại bằng QR + MH-23b | 30/11–01/12 | N2 |
| N4 | Báo cáo ra/vào + Excel | 02/12 | N1 |
| N5 | Biểu mẫu đăng ký (cấu hình ở form sự kiện + MH-08 + xuất Excel) | 03–05/12 | — (làm song song được) |
| N6 | Ban tổ chức cho sinh viên + phần ăn theo ở khách mời / quà | 05/12 | N1 |
| N7 | **Tập dượt sự kiện thật trên LAN** (2–3 bạn, 2 trạm), đo độ trễ khi nhiều trạm | 06/12 | N1–N4 |
| N8 | **Sự kiện thật** + số liệu báo cáo, xóa dữ liệu thật sau khi đo | 07/12 | N7 |
| N9 | Sửa lỗi, toàn bộ test, gộp `main`, tag | 08–09/12 | — |
| song song | Train mô hình (M1→M6); cắm vào hệ thống (mục 8) nếu kịp và đạt ngưỡng | — | — |

**Cắt nếu trễ** (bỏ từ dưới lên): N6 phần khách mời → biểu đồ theo giờ ở N4 → câu hỏi kiểu "Đoạn văn" ở N5.
**Không bỏ**: N1, N2, N3 (đúng yêu cầu của cô và anh), N7, N8 (số liệu báo cáo).

---

## 11. N12 — sửa sau buổi test tay camera (28/11/2026)

Anh test trên link công khai (laptop + điện thoại, SK-001) và báo 5 điểm. Đã chốt và làm:

| Vấn đề anh gặp | Nguyên nhân tìm được | Cách sửa |
|---|---|---|
| Hình điện thoại trên màn quản lý trễ 5–6 giây | Luồng hình gửi đều ~10 khung/giây, khung cũ xếp trong bộ đệm WebSocket, máy chủ, Caddy, proxy | **Xác nhận từng khung**: điện thoại chỉ gửi khung kế khi máy chủ trả `"k"`; máy chủ chỉ gửi khung **mới nhất** của một trạm khi màn quản lý trả `"k:<mã trạm>"`. Mỗi chặng một khung trên đường, không dồn (cùng nguyên tắc vòng nhận diện) |
| Hình điện thoại bị phóng to, khung dọc | Ô camera dùng `cover` cắt ảnh dọc 3:4 vào ô 16:9; trang trạm khóa bố cục dọc | Ô camera hiện **đủ khung** (`contain`). Trang trạm: máy **xoay ngang** → bố cục ngang, camera 16:9 như laptop; để dọc → nhắc xoay ngang; nút **Toàn màn hình** khóa chiều ngang trên máy hỗ trợ (Chrome Android) |
| Người đi cách camera ~1 m khó bắt mặt | Ảnh 640 px, ngưỡng mặt tối thiểu 80 px (điện thoại dọc chỉ ~360 px ngang → mặt ~40 px) | Camera cửa (chế độ Thụ động / Tắt): `FACE_MIN_SIZE_PX_CUA = 48`, `FACE_BLUR_MIN_VARIANCE_CUA = 35`. Gửi khuôn mặt (MH-31) và chế độ Có động tác giữ 80 px / 60. Ảnh vẫn 640 px (CLAUDE.md mục 7). Giá trị tạm, chốt bằng số liệu N7 |
| "Chỉ thấy 5 lượt ở dưới, không thấy danh sách" | Dải "5 lượt gần nhất" chỉ giữ 5 lượt của laptop đó | Cột phải màn check-in thêm thẻ **"Lượt ra/vào"**: đủ mọi lượt của phiên (cả trạm điện thoại, cả thủ công), mới nhất ở trên, tìm theo tên. Dải 5 lượt vẫn giữ |
| Check-in thủ công không cần lý do khi nguyên nhân đã đủ | — | **Nguyên nhân vẫn bắt buộc, lý do chữ tùy chọn** cho check-in / check-out / vào lại thủ công (BR-17, BR-63). Sửa kết quả / sửa lượt sau xác nhận (BR-19, BR-67) **vẫn bắt buộc** lý do. Nhật ký dùng tên nguyên nhân khi không có ghi chú |

**Giới hạn còn lại — CPU của VPS.** Đo trên VPS (1 CPU, 28/11, ảnh giả): dò mặt YuNet 34 ms (640 px), trích đặc trưng
SFace 70 ms, chống giả mạo MiniFASNet 7 ms → ~110 ms một khung có mặt. Hai camera × 3 khung/giây ≈ 70 % CPU, nên lúc
đông người camera vẫn có thể chậm. Ở sự kiện thật (N8) nên chạy máy chủ trên laptop trong mạng LAN (CPU nhanh hơn nhiều),
hoặc nâng VPS lên 2 CPU.

### 11b. N13 — tối ưu đường mạng cho camera điện thoại (28/11/2026, tối)

Anh test lại N12 vẫn thấy điện thoại giật và khó nhận. Đo trên bản thật lúc đó: điện thoại chỉ gửi **~1,2 khung/giây**
(laptop 1,0–1,3; trần 3), CPU VPS gần như rảnh (load 0,1). Từ máy anh: ping VPS ~130 ms, đẩy một khung ~100 KB mất
0,5–2,5 giây. VPS → Neon 31 ms × 3–12 truy vấn mỗi lượt. **Nút thắt là đường mạng, không phải mô hình.** Ở chế độ Thụ
động cần 2 khung đạt trong 3 giây, nên người đi ngang camera (~2 giây trong khung) thường chỉ kịp 1–2 khung.

Anh chọn (28/11): (1) khung nhẹ hơn, (2) ưu tiên nhận diện, (3) bật ghi số liệu đo trên VPS, (4) chuẩn bị chạy LAN.

| Việc | Làm gì |
|---|---|
| Khung nhẹ hơn | Vòng nhận diện (laptop + trạm) gửi **byte JPEG** (`Content-Type: image/jpeg`), `direction` / `challengeId` trên query — bỏ 33 % phình của base64. JPEG nén 0,7 thay vì 0,8 (MH-31 vẫn 0,8). Vẫn 640 px. Máy chủ nhận cả JSON cũ (`khung_nhan_dien.py`), kiểm ảnh vẫn chỉ ở `doc_anh_base64` |
| Ưu tiên nhận diện | Luồng xem trực tiếp từ điện thoại **nhường** khi khung nhận diện đang tải lên, nhịp ~6 hình/giây (trước 10) |
| Số liệu đo | VPS bật `MEASURE_LOG_DIR=/app/do_lieu` (volume `do_lieu`): mỗi lượt ghi thời gian máy chủ + RTT trình duyệt, không ảnh, không danh tính. Đọc bằng `python -m app.commands.tong_hop_do_tre <file.csv>` |
| Chạy LAN | `scripts/chay_lan.ps1` (xem hướng dẫn N7 mục 1.2). Khuyên dùng cho N8 |

Không làm: nới chế độ Thụ động còn 1 khung (anh không chọn — giữ độ chặn ảnh giả).
