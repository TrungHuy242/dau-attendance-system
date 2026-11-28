# TODO — việc hoãn lại, chưa làm

## Bộ kiểm Playwright trong repo

Bộ kiểm nằm ở `frontend/e2e/`, chạy `npm run e2e` (cần `npm run dev` đang chạy).
`playwright` ghim `1.62.1` trong `devDependencies`; `e2e/lib/chung.mjs` chỉ nạp từ `node_modules`
của dự án. Máy mới: `npm i` rồi `npx playwright install chromium`.

| Bộ | Phủ |
|---|---|
| `checkin-luong-chinh.mjs` | Màn check-in: một request tại một thời điểm, trần 3 lần/giây, thử thách → ghi nhận, khóa 3 giây, chèn bản ghi, 5 lượt gần nhất, "đã check-in lúc" tông trung tính, thủ công tự tạm dừng, kết thúc phiên → màn kết quả |
| `checkin-ngoai-le.mjs` | Màn check-in: 3 lỗi camera, giãn nhịp khi mất mạng 1/2/4/8 giây + phục hồi, token hết hạn (làm mới đúng 1 lần), phiên bị đóng từ nơi khác, mở màn check-in cho phiên đã đóng, rời trang thì hủy request và dừng camera |
| `giao-dien-dau.mjs` | Nhận diện xanh DAU, banner check-in (thành công, chưa đăng ký), màn kết quả |
| `phan-trang.mjs` | Phân trang tiếng Việt ở 6 bảng |
| `mock-bi-bo-qua.mjs` | Lỗi đăng nhập khi lớp API giả lập bị bỏ qua |
| `chuyen-huong.mjs` | Vai trò cộng dồn, menu hai nhóm, lọc vai trò |
| `su-kien.mjs` | Sự kiện tôi quản lý, tạo/sửa sự kiện (hộp lý do khi đổi giờ/địa điểm), chi tiết sự kiện (nút mở phiên khóa kèm lý do), chặn tự check-in, thống kê, các màn quản trị, trang người tham gia, cảnh báo đủ chỗ / hết hạn |
| `dien-thoai.mjs` | Màn check-in ở khổ điện thoại 390×844: camera trước, bố cục dọc, header không tràn |
| `cong-khai.mjs` | Danh sách sự kiện công khai (lọc), chi tiết + đăng ký / hủy, chưa đăng nhập → đăng nhập → quay lại đúng trang, sự kiện nội bộ chặn khách ngoài trường, tạo tài khoản, xác nhận email |
| `nguoi-tham-gia.mjs` | Trang chính, hồ sơ khuôn mặt của tôi — chụp trực tiếp (ô đồng ý không tick sẵn, thử thách, chụp, xem lại, chụp lại, gửi, trùng → chờ xác minh, tự xóa) và tải ảnh lên (sai loại, quá 5 MB, ảnh không đạt, ảnh gửi đi không còn EXIF và cạnh dài ≤ 640px, chờ xác minh, thu hồi ảnh xem trước 4 đường), chưa xác nhận email, lịch sử mở rộng dòng |
| `quan-tri.mjs` | Cấp / thu quyền người quản lý (bắt buộc lý do, chặn khi còn quản lý sự kiện, hộp lý do giữ chữ khi bị từ chối), danh sách "Chờ xác minh" (chỉ xem, không ảnh, không Duyệt / Từ chối, vô hiệu hóa có lý do) |
| `checkin-xac-minh.mjs` | Xác minh giấy tờ tại sự kiện: MH-22 thấy trước ai "Chờ xác minh"; MH-23 banner "xuất trình giấy tờ", khung "Chờ xác minh", vòng nhận diện chạy tiếp, "Giấy tờ khớp" có bản ghi, "Không khớp" bắt buộc lý do và không bản ghi; màn rộng và điện thoại dọc 390×844 |

## Hàng chờ duyệt mắt

Ảnh do Playwright chụp, chờ người làm đồ án duyệt phần thẩm mỹ (CLAUDE.md mục 10).
Mở `frontend/screenshots/index.html` để xem hết một lượt.

| | Ảnh trong `frontend/screenshots/` | Nội dung |
|---|---|---|
| [ ] | `V11_01..04`, `V11_10..11`, `V11_20..27` | Hai cách gửi khuôn mặt (chọn cách, ảnh không đạt, xem trước ảnh tải lên, chờ xác minh), MH-13 "Chờ xác minh" + hộp vô hiệu hóa, MH-22 cảnh báo, MH-23 banner xuất trình giấy tờ, khung chờ, hộp đối chiếu, "Không khớp" (màn rộng và điện thoại dọc) |
| [ ] | `DOT6_01..02` | Cấp quyền người quản lý (hộp lý do), thu quyền bị chặn |
| [ ] | `DOT5_01..10` | Trang chính người tham gia (có dữ liệu, rỗng), hồ sơ khuôn mặt (đồng ý, thử thách, xem lại, hợp lệ, chờ duyệt, chưa xác nhận email), lịch sử (+ mở rộng dòng) |
| [ ] | `DOT4_01..08` | Danh sách sự kiện công khai (+ lọc), chi tiết (chưa đăng nhập, đã đăng ký, nội bộ bị khóa), tạo tài khoản, xác nhận email |
| [ ] | `DOT3B_01..06`, `DAU_04_MH-23-accepted.png` | Check-in trên điện thoại (thử thách, đã check-in, chưa đăng ký), banner màn rộng, cảnh báo đủ chỗ / hết hạn, màn kết quả |
| [ ] | `DOT3A_01..14` | Sự kiện tôi quản lý (có dữ liệu, rỗng), tạo/sửa sự kiện (lỗi, hộp lý do), chi tiết sự kiện (quá sớm, mở được), thống kê (có dữ liệu, chưa chọn), tổng quan, tất cả sự kiện (+ hộp đổi người quản lý), hồ sơ khuôn mặt, trang người tham gia, lịch sử tham gia |
| [ ] | `DOT2_1..3` | Menu hai nhóm của người quản lý, người quản lý vào khu tham gia, lọc vai trò |
| [ ] | `DAU_01..06`, `E2E_MH-23_1..4` | Đăng nhập, các màn nhận diện DAU, màn check-in (thử thách, đã check-in, mất kết nối, phiên đã đóng) |
| [ ] | **Cỡ chữ banner — thử thật cách 2 m** | Bậc "màn hình công khai" 48/32px (design.md). Đứng thử cách laptop 2 m rồi chốt |

---

## Giả định của màn check-in chờ PoC xác nhận

Màn check-in chạy trọn vòng trên **mock** — mọi kết quả nhận diện do kịch bản ép ra. Các giả
định dưới đây là về **model thật**, chưa ai kiểm. PoC (webcam thật, điện thoại POCO) phải xác
nhận hoặc bác bỏ từng cái.

| # | Giả định | Vì sao quan trọng | Nếu SAI thì sửa |
|---|---|---|---|
| G1 | **Nhịp 3 khung/giây đủ bắt một cái chớp mắt.** Chớp mắt kéo dài ~100–400 ms; khung cách nhau ≥ 334 ms, lại chỉ một request một lúc. | Chớp mắt lọt giữa hai khung → `CHALLENGE_PENDING` mãi → hết giờ → `LIVENESS_FAILED` cho một người thật. | Pha thử thách gửi **chuỗi khung ngắn** (`frames: string[]`, 5–8 khung) cho riêng khung có `challengeId`; hoặc nới trần 3 khung/giây **chỉ trong pha thử thách** (CLAUDE.md mục 7 phải ghi ngoại lệ). Có thể phải tăng `CHALLENGE_TTL_MS`. |
| G2 | **Độ trễ nhận diện thật đủ thấp** (mock đang 150 ms). Phát hiện mặt + embedding + liveness trên CPU có thể 300–1500 ms. | Một request một lúc → trễ 1 s nghĩa là ≤ 1 khung/giây: làm G1 tệ hơn, hàng người đi chậm. | Hạn thử thách tính theo độ trễ đo được (trường `latencyMs` đã có) chứ không cố định 5 s. Xem lại thời gian giữ banner, `CHALLENGE_GRACE_MS`, `TIMEOUT_NHAN_DIEN_MS` (8 s). |
| G3 | **Phát hiện `MULTIPLE_FACES` và lọc `CENTER_ZONE` hoạt động như mô tả.** "Mặt lớn nhất trong vùng trung tâm" chọn đúng người đứng trước máy. | Ở sự kiện, **người xếp hàng phía sau luôn lọt vào khung**. Hiểu theo chữ "nhiều hơn một khuôn mặt" thì gần như mọi khung đều thành `MULTIPLE_FACES`. | Định nghĩa lại `MULTIPLE_FACES` = **từ hai mặt trở lên NẰM TRONG `CENTER_ZONE`**. Tỷ lệ `CENTER_ZONE` (50% × 70%) chỉnh theo khoảng cách đứng thật. |
| G4 | **Đo được `TURN_LEFT` / `TURN_RIGHT` bằng landmark** (5 điểm mốc ở ảnh 640 px). | Landmark 5 điểm đo góc quay kém ở độ phân giải thấp; và phải chốt **trái của ai**: người tham gia thấy ảnh lật gương, máy chủ nhận khung **chưa lật**. | Bỏ `TURN_LEFT`/`TURN_RIGHT`, chỉ giữ `BLINK`; nếu giữ thì ghi rõ quy ước: "trái" là trái của người tham gia = bên PHẢI của khung chưa lật. |

---

## Nguồn cho báo cáo

### Test là nguồn cho chương kiểm thử

Test hiện có sẽ trở thành các **TC-xx** trong chương kiểm thử. Khi viết chương đó thì **lấy từ
đây ra, không viết lại từ đầu**. Mỗi ca mang sẵn mã BR / MH của file 04 trong tên.

| File | Nội dung |
|---|---|
| `src/shared/schemas/__tests__/schemas.test.ts` | Ràng buộc ở tầng schema: BR-13, BR-15, BR-16, BR-17, BR-20, BR-23, ràng buộc giờ của form sự kiện |
| `src/mocks/data/__tests__/seed.test.ts` | Dữ liệu mẫu khớp hợp đồng; BR-01, BR-02, BR-07, BR-10, BR-12, BR-18, BR-19, BR-21 |
| `src/mocks/__tests__/*.test.ts` (7 file) | Endpoint mock theo nhóm màn hình, mỗi màn một test đi đúng đường; BR-05, BR-06, BR-09, BR-11, BR-12, BR-18, BR-33, BR-34… |
| `src/shared/api/__tests__/authRefresh.test.ts` | Refresh token: REFRESH-01..08, BOOT-01..03, E2E-01..03 |
| `src/shared/api/__tests__/queryCache.test.ts` | Chống rò cache giữa hai phiên: CACHE-01..07 (xem SEC-01) |

Chạy lại bằng `npm test` để lấy kết quả đưa vào báo cáo.

---

## Chương kiểm thử — ca bảo mật và bài học

### SEC-01 · Rò dữ liệu giữa hai phiên đăng nhập

**Phát hiện 21/09/2026 bằng kiểm tra thủ công. 112 test tự động lúc đó không bắt được.**

Ví dụ thật cho phần *giới hạn của kiểm thử tự động* — nên viết vào chương kiểm thử.

**Triệu chứng.** Đăng xuất người A rồi đăng nhập người B trên cùng một tab: thanh trên cùng
hiện tên B, nhưng nội dung màn hình là dữ liệu của A. Tải lại trang thì đúng.

**Nguyên nhân.** `queryClient` của TanStack Query được tạo ở phạm vi module nên sống suốt vòng
đời trang, lâu hơn phiên đăng nhập. `clearSession()` chỉ dọn Zustand. Khóa cache lúc đó không
gắn với người dùng nào, nên người đăng nhập sau đọc trúng kết quả của người trước.
`staleTime: 30_000` giữ nó "còn tươi" nên không refetch.

**Mức độ.** Lần phát hiện vô hại vì cache chứa mảng rỗng. Đảo chiều thì rò thật: người dùng
sau nhìn thấy dữ liệu của người trước. Máy tính dùng chung ở văn phòng khoa là đúng kịch bản
đó. Vi phạm CLAUDE.md mục 6.

**Vì sao test không bắt được.** Không hàm nào sai cả. Lỗi nằm ở **vòng đời** của một đối tượng
so với vòng đời của phiên đăng nhập. Không có test nào diễn lại chuỗi "đăng nhập A → đăng xuất
→ đăng nhập B → nhìn màn hình". Nó chỉ lộ ra khi có người thực sự làm chuỗi đó và nhìn kết quả.

**Đã xử lý.** Hai lớp chắn độc lập, mỗi lớp có test riêng canh:

| Lớp | Cơ chế | Test canh |
|---|---|---|
| 1 | Dọn cache khi `user.id` đổi (kể cả thành `null`) | CACHE-01, CACHE-02, CACHE-02b |
| 2 | Gắn `user.id` vào đầu mọi khóa cache | CACHE-03, CACHE-04, CACHE-05 |

Đã kiểm ngược bằng cách phá từng lớp và xác nhận đúng nhóm test chuyển đỏ.

**Đã cưỡng chế ở tầng kiểu, không dựa vào trí nhớ.** Sửa một lỗi là xong một lần; chặn cả loại
lỗi mới là xong mãi:

| Tầng | Cơ chế | Bắt được kiểu sai nào |
|---|---|---|
| `tsc` | `scopedKey()` trả kiểu có dấu `ScopedKey`; `useScopedQuery` chỉ nhận kiểu đó | Đi đúng cửa nhưng quên gắn phạm vi cho khóa |
| `oxlint` | `no-restricted-imports` cấm `useQuery`/`useMutation`/`useQueryClient` ngoài `shared/api/` | Đi vòng qua cửa, gọi thẳng TanStack Query |

**Bài học.** Test tự động chỉ kiểm được những kịch bản người viết đã nghĩ tới. Lỗi nảy sinh khi
hai thành phần có vòng đời khác nhau cùng tồn tại thường không ai nghĩ tới trước. Nó được phát
hiện nhờ thao tác thủ công, rồi mới được mã hóa thành test chặn hồi quy.

### TEST-01 · Test xanh nhưng màn hình hỏng

**Phát hiện 23/09/2026 khi chụp màn hình nhật ký.** Ví dụ về **giới hạn của chính bộ test**.

**Triệu chứng.** Ngăn kéo chi tiết của màn nhật ký báo *"Không tìm thấy lịch sử thay đổi cho
bản ghi này"*, console báo 404 — trong khi test tương ứng vẫn xanh.

**Nguyên nhân.** Seed ghi `targetId` là **id người dùng**, trong khi `targetType` của chính dòng
đó là `AttendanceRecord`. Dữ liệu tự mâu thuẫn với chính nó.

**Vì sao test không bắt được.** Hai bên đi hai đường khác nhau:

| | Lấy `recordId` từ đâu |
|---|---|
| Test cũ | `db.attendanceChanges[0].recordId` — **thẳng từ db** |
| Màn hình | `auditLog.targetId` → rồi mới gọi `/attendance/{id}/changes` |

Test kiểm được **endpoint**, không kiểm được **liên kết giữa hai bảng**.

**Bài học.** *Test phải đi đúng con đường màn hình đi, không đi đường tắt qua `db`* — thành quy
tắc ở CLAUDE.md mục 12. Test hiện tại: `admin.test.ts` › "TEST-01".

### TOOL-01 · Công cụ soát thiết kế tự động bắt được lỗi nhãn nút mà test và mắt người bỏ qua

**Phát hiện 23/09/2026 khi chạy `hallmark audit`.** Nguyên liệu cho **chương công nghệ**.

**Lỗi.** Một màn hình có hai điều khiển cùng nhãn **"Hủy"**: đường dẫn trên đầu trang (về trang
chi tiết) và nút dưới form (gọi `navigate(-1)`, lùi một bước trong lịch sử trình duyệt). Cùng
một chữ, hai hành vi. Người gõ thẳng địa chỉ rồi bấm nút dưới form sẽ bị đẩy **ra khỏi ứng dụng**.

**Vì sao các lớp kiểm chứng khác đều bỏ qua.**

| Lớp | Vì sao không bắt được |
| --- | --- |
| Test tự động | Chỉ test hàm logic, không test giao diện (CLAUDE.md mục 2) |
| Ảnh chụp Playwright | Hai nút đều hiện đúng, bấm đều chạy — ảnh tĩnh không cho thấy chúng đi đâu |
| Type check, lint | Hai lời gọi `navigate` đều hợp lệ về kiểu |

**Công cụ bắt được vì nó soát theo một danh mục anti-pattern có tên** (*same label, two
behaviours*), không soát theo "có chạy không".

**Đã sửa.** Đường dẫn trên đầu gọi **tên nơi đến**; cả hai về cùng một đích; bỏ `navigate(-1)`.
Quy ước này giữ ở mọi màn mới (nút quay lại ghi "Sự kiện tôi quản lý", "Chi tiết sự kiện").

### SEC-02 · Hai quyết định hợp lý, ghép lại thành lỗ hổng

**Phát hiện 23/09/2026.** Ví dụ về lỗ hổng **không nằm ở chỗ nào cụ thể** mà ở chỗ hai quyết
định gặp nhau (file 04 giữ thành SEC-02).

| Quyết định | Riêng lẻ thì |
| --- | --- |
| Mật khẩu ban đầu đặt bằng mã số người dùng (xem SEC-03) | Hợp lý: dễ nhớ, quản trị viên không phải phát mật khẩu từng người |
| Màn check-in hiện họ tên + mã số để người quản lý đối chiếu người thật | Hợp lý: chống nhận nhầm |

**Ghép lại:** màn check-in quay về phía **đám đông**. Ai chưa đăng nhập lần đầu mà bị hiện mã số
trước mọi người thì bất kỳ ai đứng gần cũng đăng nhập thay được.

**Xử lý ở đề tài hiện tại.** Màn check-in chỉ hiện **họ tên + đơn vị**, không MSSV, không email
(BR-16) — có test ở `recognize.test.ts`, `schemas.test.ts` và e2e. MSSV đầy đủ chỉ hiện ở màn
riêng của người quản lý (chi tiết sự kiện, kết quả check-in).

### SEC-03 · Mật khẩu ban đầu đoán được

**Chốt 22/09/2026, ở bản trước khi chuyển hướng:** tài khoản tạo hàng loạt có mật khẩu ban đầu
**bằng chính mã số** của người dùng, kèm cờ `mustChangePassword`.

**Rủi ro.** Mã số không phải bí mật (nằm trên thẻ, trên danh sách), nên mật khẩu ban đầu **đoán
được** — trong khoảng từ lúc tạo tài khoản tới lần đăng nhập đầu tiên.

**Giảm thiểu đã áp dụng, còn giữ trong mã hiện tại.**

| Biện pháp | Ở đâu |
|---|---|
| Bắt buộc đổi mật khẩu ở lần đăng nhập đầu | Chặn ở **server**: mọi endpoint trả 403 `PASSWORD_CHANGE_REQUIRED` trừ 4 đường tối thiểu |
| Admin thấy ai chưa đổi mật khẩu lần đầu | Bộ lọc "Chưa đổi mật khẩu lần đầu" ở màn tài khoản |

**Đề tài hiện tại loại bỏ gốc rủi ro.** Người tham gia tự tạo tài khoản với mật khẩu của mình
(MH-02); tài khoản Admin tạo hộ nhận **mật khẩu tạm ngẫu nhiên** (BR-35). Không còn thời điểm
nào tồn tại mật khẩu đoán được. Hướng phát triển: email kích hoạt có liên kết dùng một lần.

**Phương án đã cân nhắc và loại (bản trước).** Sinh mật khẩu tạm ngẫu nhiên cho từng người khi
tạo hàng loạt: an toàn hơn, nhưng hàng trăm mật khẩu phải phát tay — trên thực tế dẫn tới in cả
danh sách ra giấy, tức là tạo lỗ hổng lớn hơn ở chỗ khác.

### TEST-02 · Độ phủ test — đo một lần, KHÔNG đặt làm ngưỡng chặn

Đo **23/09/2026** (trước khi chuyển hướng) bằng `vitest run --coverage`: dòng **50,6%**, câu lệnh
49,1%, nhánh 38,1%, hàm 36,0%. Tầng logic (mock handler, schema, phân quyền, store) **72–100%**;
toàn bộ màn hình ≈ 0% vì đồ án có chủ đích không test giao diện tự động (kiểm bằng ảnh chụp,
CLAUDE.md mục 10).

**Không đặt làm ngưỡng chặn.** Ép đạt một tỷ lệ sẽ đẩy đi viết test cho `tokens.ts` và component
hiển thị — nơi test không phát hiện được gì. Con số này để **biết vùng nào mỏng**, không để đạt.

- [x] Đo lại **28/11/2026** (`vitest run --coverage`, 712/714 test; 2 test đỏ ở `lienHeQua` do file dở dang
      `mocks/handlers/reports.ts`): dòng **80,3%**, câu lệnh 78,2%, nhánh 73,0%, hàm 71,6%.
      **Cách đọc:** chưa cấu hình `coverage.include` nên mẫu số chỉ gồm file mà test nạp vào (tầng logic), KHÔNG gồm
      màn hình `.tsx` — giao diện kiểm bằng e2e Playwright (21 bộ, 600 bước, 28/11 đạt hết) và ảnh chụp.
      Theo vùng (dòng): `mocks/handlers` 78,0% · `shared/utils` 91,3% · `shared/schemas` 93,8% · `shared/constants` 94,3%
      · `shared/api` 85,0% · `shared/stores` 82,4% · hook / api của `features/*` 50–83%.
      Backend: 792 test pytest đạt; chưa đo độ phủ (máy chưa cài `pytest-cov`).

---

## Việc cho backend

Những thứ **không thể** làm ở frontend, ghi lại để khi viết backend không bỏ sót.

### BE-01 · Khóa tạm tài khoản sau 5 lần đăng nhập sai liên tiếp

Biện pháp chống dò mật khẩu. Frontend không làm được việc này — đếm số lần sai ở trình duyệt thì
xóa `localStorage` là hết. Phải đếm ở phía máy chủ, theo tài khoản và theo địa chỉ IP.

### BE-02 · Nhật ký chỉ ghi thêm, cùng transaction với thao tác

BR-31, BR-32: thay đổi nghiệp vụ và dòng nhật ký nằm trong cùng một transaction; bảng nhật ký
chỉ cho `INSERT` ở tầng CSDL. Mock chỉ mô phỏng được phía API.

---

## Kỹ thuật, làm sau

- [x] **Tách chunk bằng `React.lazy` theo route.** Đã chuyển toàn bộ trang sang `React.lazy` bọc `Suspense` và `Skeleton`. Entry JS giảm từ 1.703,55 kB xuống 172,66 kB (gzip 54,22 kB), 107 chunk, hết cảnh báo chunk > 500 kB (Đợt A - A2).
- [x] `StyleguidePage` đã được đưa vào nhánh `import.meta.env.DEV`, hoàn toàn không xuất hiện trong bundle production (Đợt A - A2).
- [x] **Khi menu có divider/submenu:** Đã thêm hàm `locItems` lọc bỏ mục không có `key` trước khi đưa vào Menu trong `AppShell.tsx` (Đợt A - A3).
- [x] **Màn gửi khuôn mặt (MH-31):** 4 đường thu hồi object URL (gửi / hủy / chụp lại hoặc chọn ảnh khác / rời
      trang, BR-30) đã kiểm ở `e2e/nguoi-tham-gia.mjs` cho cả chụp trực tiếp và tải ảnh lên (rà lại 28/11).
- [x] **XONG 28/11** — bước "khóa 3 giây" 5/5 đạt (~3,1 s); bước "khoảng gửi ≥ 334ms" từng trượt (đo 305ms) vì lấy giờ
      Node nhận sự kiện: `khoangGui` nay lấy `request.timing().startTime` của trình duyệt, 6/6 đạt (nhỏ nhất 358–385ms).
      Ghi chép cũ: **e2e chập chờn `checkin-luong-chinh.mjs`, bước "khoa 3 giay sau ACCEPTED"** — 23/10/2026: trượt
      (2,6–2,8 s, ngưỡng 2,8 s) trên dev server đã chạy lâu / máy đang gánh backend; code cũ trượt 1/7,
      server mới bật đạt 8/8 (2943–3028 ms). Thời điểm sự kiện `response` của Playwright đến muộn khi máy bận.
- [x] **XONG 28/11** — đúng là do đo hai `boundingBox()` rời nhau trong lúc banner đổi người / đổi chiều cao; nay đo cả
      hai trong cùng một lần vẽ, 8/8 đạt. Ghi chép cũ: **e2e chập chờn `checkin-xac-minh.mjs`** — 21/10/2026: bước "khung chờ xác minh NẰM DƯỚI
      banner" và "'Không khớp' -> KHÔNG vào danh sách Đã check-in" lúc đạt lúc trượt. Có từ TRƯỚC Đợt A
      (commit `4161441` trượt 1/3 lượt), sau Đợt A khoảng 4/8. Nghi so vị trí bounding box ngay sau
      `choBanner` khi bố cục chưa ổn định. Chưa sửa.
- [ ] **Test chập chờn `UC-01: sai mat khau tra 401...`** — đỏ MỘT lần ngày 24/09/2026 với
      `TypeError: Body is unusable: Body has already been read` trong lượt chạy toàn bộ. Chạy
      riêng 3/3 xanh. Chưa tìm ra nguyên nhân. Nếu đỏ lại, ghi thời điểm và file nào chạy cùng lúc.
      28/11: chạy toàn bộ vitest nhiều lượt không tái hiện.
- [x] **`AppShell` ở màn hẹp:** Dưới mốc `lg`, ẩn Sider và chuyển sang dùng `Drawer` mở từ nút ☰ trên Header (`aria-label="Mở menu"`), không còn bị nút nổi đè lên nội dung (Đợt A - A3).
- [x] **Trước demo:** Đã nhúng InterVariable.woff2 và JetBrainsMono-Regular/Medium.woff2 kèm file giấy phép SIL OFL vào `public/fonts/`, khai báo `@font-face` trong `src/shared/theme/fonts.css`, gỡ bỏ liên kết Google Fonts trong `index.html` (Đợt A - A1).


---

## Ghi chú về refresh token

- **Điều hướng khi hết phiên đi qua route guard, không qua `window.location`.** `clearSession()`
  đặt `user = null`, `RequireAuth` render lại và tự `<Navigate to="/login" state={{ from }} />`.
  Cách này giữ được đường dẫn cũ để quay lại sau khi đăng nhập. Nếu sau này có màn hình gọi API
  **ngoài** cây `RequireAuth` thì phải xem lại điểm này.
- **Chưa có "đăng nhập lại rồi tiếp tục việc đang làm".** Phiên hết hạn là mất thao tác đang dở.
  Chấp nhận được ở phạm vi đồ án.
- **`testTimeout` đã nâng lên 30s** trong `vitest.config.ts`: mỗi handler mock ngủ 400–900ms theo
  thiết kế, trần 5s mặc định làm test đỏ ngẫu nhiên.

## Rà soát logic 31/10/2026 (báo cáo B1–B10)

Đã sửa 31/10 (kèm test, đã kiểm đột biến): **B3** không hủy đăng ký sau khi đã check-in / đang chờ xác minh (409);
**B5** giới hạn IP đếm ngay đầu biểu mẫu, quản trị viên / tài khoản khóa trả một câu chung; **B2** kiểm trùng so cả
hồ sơ "Chờ xác minh", và xác nhận đúng người một ca trùng thì hồ sơ bên kia về "Chờ xác minh" (`FACE_DUPLICATE_FLAG`).

- [x] **B4 — XONG 01/11: bỏ nhánh NOT_REGISTERED** (chỉ so trong danh sách đăng ký, khớp đề cương). Làm sau buổi báo
      cáo cô 31/10, trước Code Freeze. Sửa BR-15 (docs/04), CLAUDE.md mục 8 (`NOT_REGISTERED`), test nhận diện.
- [x] **B1 — đã chốt 31/10:** giữ check-in tự động (KHÔNG đối chiếu mọi người tại sự kiện). Đã làm **khóa đổi mặt**
      (hồ sơ ACTIVE gửi mặt khác hẳn -> PENDING, lý do `FACE_CHANGED`) + "một mặt một tài khoản" (B2). Giới hạn còn lại
      (thông đồng ngay từ đầu) ghi ở `docs/GIOI_HAN_DA_BIET.md`; hướng phát triển: ảnh thẻ SV làm tham chiếu (hỏi cô).
- [x] **B6 — XONG 02/11** — migration `e5b9c3d7a128` tạo nhóm quyền `dau_app_quyen`: `audit_logs`,
      `attendance_changes` chỉ SELECT + INSERT; bảng khác SELECT/INSERT/UPDATE/DELETE; không bảng nào có TRUNCATE,
      không sửa cấu trúc / tắt trigger. Lệnh `python -m app.commands.tao_tai_khoan_csdl` tạo tài khoản đăng nhập;
      `MIGRATION_DATABASE_URL` cho migration. `tests/test_quyen_csdl.py` (11 test) chạy bằng tài khoản tạm cùng nhóm.
      KHÔNG thêm trigger `BEFORE TRUNCATE`: tài khoản ứng dụng vốn không có quyền TRUNCATE, còn trigger sẽ chặn
      luôn bước dọn dữ liệu của bộ test (chạy bằng `postgres`). Máy anh chưa chuyển — 3 bước ở README mục 4.1.
- [x] **B10 — XONG 01/11** (hộp kết thúc phiên báo số người chờ; check-in thủ công rời khung chờ; đã có phiên thì khóa giờ bắt đầu, giờ kết thúc chỉ kéo dài) — cảnh báo khi đóng phiên còn lượt chờ xác minh; đã có phiên thì chỉ cho kéo dài giờ kết thúc.
- [ ] **B8** — đã tách `FACE_DUPLICATE_THRESHOLD` (A1, 06/11, mặc định vẫn 0.363); còn chốt giá trị bằng số liệu đo.
- [x] **B7 — XONG ở N10 (BR-75)**: nhiều khuôn mặt thì lấy mặt to gấp ≥ 2 lần mặt thứ hai (`face_engine.py`). Không
      đòi "ở giữa khung" nữa vì camera cửa nhận người đang đi (BR-74).
- [x] **Tài liệu — XONG 04/11**: `docs/THONG_SO_CHO_BAO_CAO.md` (thông số đối chiếu code), `docs/QUYET_DINH_THIET_KE.md`
      (ADR-01..08), `docs/GIOI_HAN_DA_BIET.md` (GH-01..03, bảng rủi ro R-01..09, cách vận hành walk-in / mất mạng).
      Sửa chỗ cũ ở docs/03, 04, 05, KICH_BAN, README backend + frontend.
- [ ] **Báo cáo Word** (không ở trong repo): anh chép theo `docs/THONG_SO_CHO_BAO_CAO.md` mục 1.
- [ ] **B9 còn lại**: ghi kênh yêu cầu xóa dữ liệu lên màn hình đồng ý — cần địa chỉ liên hệ của ban tổ chức, và phải
      tăng `FACE_CONSENT_VERSION` vì đổi văn bản đồng ý.
- [x] **B11 — XONG 04/11**: phiên đã `CONFIRMED` mà có bản ghi điểm danh thì hủy đăng ký trả 409 (BR-34). Người đăng ký
      sau khi xác nhận chưa có bản ghi nên vẫn hủy được; phiên mới đóng chưa xác nhận vẫn hủy được.
- [x] **R-01 — XONG 04/11**: sai liên tiếp 5 lần khóa đăng nhập 15 phút (BR-49, `tests/test_gioi_han_dang_nhap.py`).
      Chưa chặn được thử mỗi MSSV một lần bằng chính MSSV đó: ghi ở `docs/GIOI_HAN_DA_BIET.md` R-01.

## Sau Code Freeze — lịch đến 09/12/2026 (lập 05/11)

Nộp báo cáo 09/12, bảo vệ 31/12. Chi tiết: `docs/08_DacTa_BanToChuc.md` mục 1.

- [x] **Đợt A** (đến 08/11): `docs/KE_HOACH_ANTIGRAVITY.md` A1 đến A4.
- [x] **Buổi đo** (đến 15/11): camera thật, điện thoại, đo số liệu, tag `v1.0-do-so-lieu` (đã gắn).
- [x] **Đợt T** (16–28/11): ban tổ chức, khách mời, quà, email liên hệ, `docs/08_DacTa_BanToChuc.md` T0 đến T7. Mốc cắt 25/11.
- [ ] **Chốt** (29/11–02/12): ~~test toàn bộ~~ (xong 28/11: pytest 792/792, vitest 712/714, e2e 21 bộ / 600 bước),
      đo lại nhanh độ trễ (cần camera thật, làm cùng N7), tag phiên bản cuối (đã dùng đến `v1.4`).
- [x] **Nâng cấp ra/vào + biểu mẫu** (docs/09, N1–N11 + BR-67): xong 28/11. Còn N7 tập dượt camera thật, N8 sự kiện
      thật — cần người thật.
