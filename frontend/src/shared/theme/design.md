# Design system — Điểm danh DAU

> **Truy vết:** sinh bằng skill `nutlope/hallmark` v1.1.0 · theme **Cobalt** (cụm modern-minimal) · cài ngày **19/09/2026**.
> **Cobalt điều chỉnh theo nhận diện DAU** · **30/09/2026**, sửa lại cùng ngày — xem mục 2.0. Màu nhận diện và màu chính là xanh lam DAU `#0a5ab5`, lấy từ cổng thông tin chính thức của trường.
> Skill nằm ở `.agents/skills/hallmark/`, không đẩy lên repo. Chỉ dùng cho 2 việc: sinh/cập nhật token, và chạy `hallmark audit` để soát giao diện.
> Hệ component là **Ant Design v5**. Không lấy macrostructure landing page (hero, marquee, bento, dải tối full-bleed) vào ứng dụng này.

File này là **nguồn chân lý**. Đọc trước khi viết bất kỳ màn hình nào.
Giá trị thực thi nằm ở [`antdTheme.ts`](./antdTheme.ts) và [`tokens.ts`](./tokens.ts) — file này giải thích *vì sao*.

---

## 1. Vì sao là Cobalt

Hallmark chia 4 genre, mỗi genre chỉ xoay trong cụm theme của nó. Brief của dự án — công cụ nội bộ, dữ liệu dày, nghiêm túc, không vui nhộn, không gradient tím — rơi vào **modern-minimal**, cụm chỉ có 2 theme: Coral và Cobalt.

**Loại Coral vì lý do nghiệp vụ, không phải thẩm mỹ.** Coral lấy accent đỏ-cam. Ở ứng dụng này toàn bộ dải ấm đã bị ngữ nghĩa chiếm: đỏ = vắng/lỗi/vô hiệu hóa, hổ phách = cảnh báo (đủ chỗ, hết hạn đăng ký, chờ duyệt trùng), lục = hồ sơ hợp lệ. Màu chính đỏ-cam sẽ khiến nút "Xác nhận" và nhãn "Vắng" cùng một họ màu trên cùng một bảng. Cobalt đẩy màu chính sang xanh lam, **giải phóng toàn bộ dải ấm cho trạng thái**.

Cobalt khớp brief: đọc như hạ tầng tốt — điềm tĩnh, chính xác, nhanh; bề mặt dựng bằng hairline 1px thay vì đổ bóng (đúng thứ bảng dày cần); nền lạnh gần trắng không chói trong phòng thiếu sáng; màu chính dùng dưới 5% diện tích (từ 30/09/2026 màu chính là xanh DAU, mục 2.0).

---

## 2. Bảng màu

Toàn bộ sinh từ OKLCH rồi quy đổi sang hex, vì `@ctrl/tinycolor` mà Ant Design dùng để sinh 10 cấp màu **không đọc được cú pháp `oklch()`**.

### 2.0 Cobalt điều chỉnh theo nhận diện DAU (30/09/2026)

**Nguồn màu.** Xanh lam DAU `#0a5ab5` — người làm đồ án đo từ ảnh chụp **trang đăng nhập
chính thức của cổng thông tin DAU**: header toàn chiều rộng màu `#0a5ab5`, logo đặt
trên nền xanh đó.

> **Ghi nhận sai lầm — lần đổi trước (cùng ngày 30/09/2026) là suy luận sai.** Lần đó lấy
> đỏ `#b8240b` từ pixel của file logo rồi coi là màu nhận diện. Màu CHỮ trong logo không phải
> màu nhận diện của hệ thống: cổng trường dùng nền xanh, đỏ chỉ nằm trong logo. Đã bỏ toàn bộ
> mảng đỏ (header đỏ, khối logo đỏ đầu menu, dải đỏ trang đăng nhập, tấm nền sáng sau logo).

| Vai trò | Hex | Kiểm (`tools/kiem_mau.py`) | Dùng ở đâu |
|---|---|---|---|
| `dauBlue` | `#0a5ab5` | 6.55 với chữ `#fbfdfe` (AA) | **Màu nhận diện:** thanh header toàn chiều rộng, dải header trang đăng nhập |
| `onDauBlue` | `#fbfdfe` | 6.55 trên `dauBlue` | Chữ, icon trên nền xanh DAU |
| `primary` | `#0a5ab5` | = `dauBlue`, 6.55 chữ trắng trên nút (AA) | **Màu chính:** nút chính, mục menu đang chọn, focus ring, ô chọn/công tắc bật |
| `primaryHover` | `#2a74c7` | 4.66 với chữ trắng (AA) | Hover nút chính |
| `primaryActive` | `#084a95` | 8.49 với chữ trắng | Nhấn nút chính |
| `primaryBg` | `#e7eff9` | chữ `dauBlue` trên nền này 5.76 | Nền mục menu đang chọn, nhãn "đang mở" |
| `primaryBorder` | `#b3cbe9` | viền trang trí, không mang chữ | Viền nhãn "đang mở", nhãn "Bạn", banner thử thách màn check-in |

**Đỏ chỉ còn nằm trong ảnh logo**, không dùng làm mảng màu. Đỏ trạng thái (vắng, lỗi, vô hiệu
hóa) giữ nguyên `#c51e21` — cách xanh DAU ΔE00 = 44.7, không thể nhầm.

**Không dùng** cam `#fd5812` và xanh ngọc `#2fc7ca` của cổng trường: cam trùng dải cảnh báo
(mục 2.4), và cả hai là màu mẫu giao diện của nhà cung cấp OneUni, không phải nhận diện trường.

**Trang đăng nhập (24/11/2026):** ngay dưới header là **dải đầu trang** cùng màu `dauBlue`, mang tên ứng dụng
"Check-in sự kiện DAU" và một dòng giới thiệu (chữ `onDauBlue`); thẻ đăng nhập viền hairline đè lên mép dưới dải,
**không** đổ bóng; chân trang một dòng ghi tư cách đồ án. Đây vẫn là ngoại lệ "dải đầu trang đăng nhập" ở CLAUDE.md
mục 11 — không màn hình nào khác được có dải xanh lớn. Biểu tượng tab là huy hiệu cắt từ logo (`public/favicon-*.png`).

**Bố cục:** header một thanh ngang toàn chiều rộng màu `dauBlue`, logo bên trái — giống cổng
trường. Menu trái nằm DƯỚI header, nền sáng. Logo đặt thẳng trên nền xanh, **không** có tấm
nền sau logo. Logo đã có tên trường; dòng chữ tên trường chỉ hiện khi logo trên header không
đọc được (`LOGO_READABLE_ON_BLUE` trong `shared/constants/brand.ts`).

**Màn check-in (màn hình công khai):** dùng header xanh + logo như mọi màn hình (sửa 30/09/2026) — header trắng trước đây chỉ để khung ĐỎ không lấn banner lỗi đỏ; header nay là xanh nên lý do đó không còn.

**Bỏ hẳn xanh info Cobalt `#006ddd` (30/09/2026).** Nó chỉ cách `dauBlue` ΔE00 = 7.8 — nút chính
và liên kết / Alert info / nhãn "Khuôn mặt" trông như cùng một màu. Thay bằng:
- Liên kết, vạch trái Alert info, nhãn "đang mở" (phiên `OPEN`) → **xanh DAU** `#0a5ab5`.
- Nhãn "Khuôn mặt" → **tone trung tính**, giữ viền liền + icon quét (mục 5.1).

### 2.1 Nền và viền

| Vai trò | Hex | OKLCH gốc | Dùng ở đâu |
|---|---|---|---|
| `bgContainer` | `#fbfdfe` | `99.2% .003 250` | Nền Card, Table, Header, Modal |
| `bgLayout` | `#f3f5f8` | `97% .005 252` | Nền chìm của Layout |
| `bgHover` | `#f0f3f6` | `96.2% .006 252` | Dòng bảng khi rê chuột |
| `bgMuted` | `#ebeff3` | `95% .007 252` | Nền đầu bảng, vùng bị vô hiệu |
| `border` | `#dadee3` | `90% .008 255` | **Hairline 1px** — dựng mọi bề mặt |
| `borderStrong` | `#c3c8ce` | `83% .010 255` | Viền input khi hover/focus |

Không `#fff`, không `#000`. Nền lạnh (hue 250–258) để giảm chói.

### 2.2 Chữ

| Cấp | Hex | Tương phản trên nền | Dùng ở đâu |
|---|---|---|---|
| `textPrimary` | `#192029` | **16.08** | Nội dung chính, tiêu đề |
| `textSecondary` | `#424852` | **9.03** | Nhãn, mô tả phụ |
| `textTertiary` | `#6c727a` | **4.76** | Chú thích, placeholder, đơn vị |

Cả 3 cấp đạt WCAG AA (ngưỡng 4.5).

### 2.3 Accent — ĐÃ BỎ (30/09/2026)

Xanh lam Cobalt `#006ddd` và bốn biến thể (`accentHover`, `accentActive`, `accentBg`,
`accentBorder`) đã **gỡ khỏi bảng màu**. Màu chính và màu thông tin đều là xanh DAU (mục 2.0).
Hệ còn **một** màu xanh duy nhất.

**Ngân sách màu chính: dưới 5% diện tích màn hình.** Không tô nền lớn bằng màu chính.

### 2.4 Màu ngữ nghĩa

| Ý nghĩa | Hex | Nền | Viền | Tương phản |
|---|---|---|---|---|
| Thành công / hợp lệ | `#007e46` | `#e2f6e8` | `#b7e0c4` | 5.05 |
| Cảnh báo / gần ngưỡng | `#a96100` | `#ffedd9` | `#f7cfa4` | 4.68 |
| Lỗi / vắng / vô hiệu | `#c51e21` | `#ffe9e5` | `#ffc3bc` | 5.75 |
| Thủ công / đã thay thế | `#65389f` | `#f1eaff` | `#d8cbf4` | 7.86 |
| Trung tính / chưa đăng ký | `#656970` | `#eef0f3` | `#d6d9de` | 5.41 |

Tất cả đạt AA. Hổ phách gốc `oklch(68% .15 70)` chỉ đạt **2.90** nên đã hạ xuống `56%`.

---

## 3. Chữ

**Inter** cho toàn bộ giao diện. **JetBrains Mono** cho MSSV, mã sự kiện, số liệu trong bảng, mốc thời gian.

Bỏ Space Grotesk (font display của Cobalt): ứng dụng này không có chữ display, tiêu đề lớn nhất 24px — ở cỡ đó Space Grotesk và Inter gần như không phân biệt được, thêm nó chỉ tốn thêm một lượt tải font.

### Kiểm tra dấu tiếng Việt

Gọi Google Fonts CSS2 API **cho từng trọng lượng**, kiểm khối `@font-face` nhãn `/* vietnamese */` phải chứa:

- `U+1EA0–1EF9` — 134 ký tự Việt tổ hợp (`ạ ả ấ ầ ẩ ẫ ậ ắ ằ ẳ ẵ ặ ệ ộ ợ ự ỹ`…)
- `U+0102-0103` (Ăă) · `U+0110-0111` (Đđ) · `U+01A0-01A1` (Ơơ) · `U+01AF-01B0` (Ưư)
- `U+20AB` (₫)

| Font | Khối `vietnamese` | Kết quả |
|---|---|---|
| Inter 400/500/600/700 | 4/4 trọng lượng | đủ |
| JetBrains Mono 400/500 | 2/2 trọng lượng | đủ |

Đây là kiểm **bảng mã glyph**, không phải kiểm bằng mắt. Soi dấu chồng/lệch ở `/dev/styleguide`.

### Thang cỡ chữ — 6 bậc, không thêm

| Token | px | Dùng ở đâu |
|---|---|---|
| `fontSizeXS` | 12 | Chú thích, nhãn Tag, đơn vị |
| `fontSizeSM` | 13 | Chữ phụ trong bảng dày |
| `fontSize` | 14 | **Mặc định** — nội dung, nhãn form |
| `fontSizeLG` | 16 | Tiêu đề Card, số liệu nổi bật |
| `fontSizeXL` | 20 | Tiêu đề màn hình (`PageHeader`) |
| `fontSizeXXL` | 24 | Số thống kê lớn ở Tổng quan |

Cao dòng: 1.5 cho chữ chạy, 1.35 cho tiêu đề.

### Ngoại lệ — bậc chữ "màn hình công khai" (CHỈ màn check-in)

Thêm 24/09/2026. **Chỉ màn hình check-in được dùng**, và oxlint chặn
import `FONT_SIZE_PUBLIC` ở mọi nơi khác.

**Lý do:** màn check-in là màn hình duy nhất quay về phía đám đông — laptop đặt hướng màn hình về
người tham gia, người đọc đứng cách **1,5–2 m**. Trên điện thoại (bố cục dọc) người đứng gần nên dùng bậc chữ thường lớn nhất. Thang 6 bậc ở trên
dựng cho người ngồi trước máy; bậc lớn nhất 24px không đọc được từ 2 m.

| Token | px | Dùng ở đâu |
|---|---|---|
| `displayLg` | 48 | Họ tên và dấu tích trong banner `ACCEPTED` / `CHALLENGE_PENDING` |
| `displayMd` | 32 | Câu hướng dẫn trên banner (chớp mắt, đứng vào khung, mỗi lượt một bạn…) |

**Giá trị tạm thời** — điểm khởi đầu. Người làm đồ án sẽ đứng thử cách laptop 2 m rồi
chốt lại. Đổi giá trị chỉ cần sửa một chỗ trong `tokens.ts`.

---

## 4. Bo góc · Đổ bóng · Khoảng cách

**Bo góc** — vẽ bằng thước, không bo tròn kiểu viên thuốc:
`radiusSM 4` (Tag, Badge) · `radius 6` (**mặc định** — nút, input, select) · `radiusLG 8` (Card, Modal, Table)

**Đổ bóng** — Cobalt **cấm dùng bóng để tạo chiều sâu**. Chiều sâu đến từ hairline.

- `shadowNone` — mặc định cho mọi bề mặt phẳng: Card, Table, Panel
- `shadowSubtle` `0 1px 2px rgba(25,32,41,.05)` — chỉ cho phần tử **nổi lên trên**: Dropdown, Popover, Tooltip
- `shadowOverlay` `0 6px 16px rgba(25,32,41,.08)` — **chỉ** Modal và Drawer

**Khoảng cách** — thang 4px: `4 · 8 · 12 · 16 · 24 · 32 · 48`. Không dùng giá trị ngoài thang.

---

## 5. Quy ước màu riêng cho nghiệp vụ

### 5.1 Nguồn điểm danh — `ATTENDANCE_SOURCE`

Yêu cầu: **phân biệt rõ mà KHÔNG dựa vào màu** (sửa 30/09/2026).

| Nguồn | Màu | Kiểu Tag | Icon | Chữ |
|---|---|---|---|---|
| `FACE` | **trung tính** `#656970` | **nền đặc** — tô `slateBg`, **viền liền** | `ScanOutlined` | Khuôn mặt |
| `MANUAL` | tím `#65389f` | **viền đứt** — nền trắng, `border-style: dashed` | `EditOutlined` | Thủ công + dòng nguyên nhân |

"Khuôn mặt" là trường hợp thường → trung tính, cùng nguyên tắc với nhãn "Có mặt": trong bảng
điểm danh chỉ ngoại lệ mới cần nổi bật. Phân biệt với "Thủ công" bằng **kiểu viền liền/đứt**,
**icon**, và **dòng nguyên nhân** bên dưới nhãn Thủ công — cả ba sống sót khi in đen trắng.

Tím nằm ngoài dải ấm nên không đụng ngữ nghĩa trạng thái. Lệnh cấm trong brief là "gradient tím", không phải sắc tím.

### 5.2 Trạng thái hồ sơ khuôn mặt — `FACE_PROFILE_STATUS`

| Trạng thái | Màu | Icon | Chữ |
|---|---|---|---|
| `NOT_ENROLLED` | trung tính `#656970` | `MinusCircleOutlined` | Chưa đăng ký |
| `PENDING` | hổ phách `#a96100` | `ClockCircleOutlined` | Chờ xác nhận |
| `ACTIVE` | lục `#007e46` | `CheckCircleOutlined` | Hợp lệ |
| `DISABLED` | đỏ `#c51e21` | `StopOutlined` | Vô hiệu hóa |
| `REPLACED` | tím `#65389f` | `SwapOutlined` | Đã thay thế |

### 5.3 Cảnh báo đăng ký

| Trường hợp | Màu | Icon | Chữ |
|---|---|---|---|
| Sự kiện đã đủ chỗ | hổ phách `#a96100` | `TeamOutlined` | Đã đủ chỗ |
| Đã qua hạn đăng ký | hổ phách `#a96100` | `ClockCircleOutlined` | Hết hạn đăng ký |

Chỉ hiện với sự kiện đã công bố và chưa kết thúc. Cảnh báo **không** đổi trạng thái sự kiện — trạng thái do máy chủ tính.

---

## 6. Đọc được khi in đen trắng và với người mù màu đỏ–lục

**Nói thẳng về giới hạn.** Độ sáng tương đối của 6 màu ngữ nghĩa nằm trong khoảng hẹp:

| Màu | Độ sáng tương đối |
|---|---|
| hổ phách | 18.8% |
| lục | 15.4% |
| trung tính | 14.0% |
| đỏ | 12.9% |
| xanh DAU (màu chính, 30/09/2026) | 10.7% |
| tím | 8.1% |

Chênh lệch 12.9% so với 18.8% là **quá nhỏ để phân biệt bằng mắt** sau khi chuyển ảnh sang thang xám. Ép giãn khoảng này ra sẽ phá vỡ tương phản chữ, hoặc làm màu mất ý nghĩa quy ước — đỏ phải ra đỏ.

**Cho nên màu không bao giờ là kênh duy nhất.** Ba quy tắc bắt buộc:

1. **Mọi Tag trạng thái phải có chữ.** Không có Tag chỉ-màu, không có chấm tròn đứng một mình.
2. **Mọi Tag trạng thái phải có icon**, và icon phải khác nhau về **hình dáng**, không chỉ khác màu: dấu tích trong vòng tròn · dấu nhân trong vòng tròn · dấu than trong tam giác · dấu trừ trong vòng tròn · đồng hồ · hai mũi tên đổi chỗ.
3. **Nguồn `FACE` / `MANUAL` thêm kênh kiểu viền** liền/đứt — kênh này độc lập hoàn toàn với màu.

Cách kiểm: chụp màn hình, chuyển sang thang xám, vẫn phải đọc được. Kênh cứu là **chữ + hình icon + kiểu viền**, không phải màu.

Với người mù màu đỏ–lục, cặp nguy hiểm là lục `#007e46` và đỏ `#c51e21` — hồ sơ hợp lệ so với vô hiệu hóa. Hai icon dấu tích và dấu nhân khác nhau tuyệt đối về hình, cộng thêm chữ "Hợp lệ" / "Vô hiệu hóa".

---

## 7. Cấm — rà lại trước khi commit

- Gradient mọi loại, chữ gradient, glassmorphism
- Đổ bóng để tạo chiều sâu — chỉ 3 loại bóng ở mục 4, đúng chỗ đã nêu
- Texture nền, hoa văn, ảnh nền
- Viền card dày — bề mặt dựng bằng hairline 1px
- `#fff` và `#000` thuần
- Mã màu hex hoặc px rời trong component — lấy từ `antdTheme.ts` / `tokens.ts`
- Dải ấm (đỏ, cam, hổ phách) làm màu trang trí hay màu nút thường
- Bo góc kiểu viên thuốc, nút bo tròn hoàn toàn
