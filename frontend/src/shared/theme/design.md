# Design system — Điểm danh DAU

> **Truy vết:** sinh bằng skill `nutlope/hallmark` v1.1.0 · theme **Cobalt** (cụm modern-minimal) · cài ngày **19/09/2026**.
> **Cobalt điều chỉnh theo nhận diện DAU** · **30/09/2026** — xem mục 2.0. Màu chính chuyển từ xanh lam sang xám than; thêm đỏ DAU làm màu nhận diện.
> Skill nằm ở `.agents/skills/hallmark/`, không đẩy lên repo. Chỉ dùng cho 2 việc: sinh/cập nhật token, và chạy `hallmark audit` để soát giao diện.
> Hệ component là **Ant Design v5**. Không lấy macrostructure landing page (hero, marquee, bento, dải tối full-bleed) vào ứng dụng này.

File này là **nguồn chân lý**. Đọc trước khi viết bất kỳ màn hình nào.
Giá trị thực thi nằm ở [`antdTheme.ts`](./antdTheme.ts) và [`tokens.ts`](./tokens.ts) — file này giải thích *vì sao*.

---

## 1. Vì sao là Cobalt

Hallmark chia 4 genre, mỗi genre chỉ xoay trong cụm theme của nó. Brief của dự án — công cụ nội bộ, dữ liệu dày, nghiêm túc, không vui nhộn, không gradient tím — rơi vào **modern-minimal**, cụm chỉ có 2 theme: Coral và Cobalt.

**Loại Coral vì lý do nghiệp vụ, không phải thẩm mỹ.** Coral lấy accent đỏ-cam. Ở ứng dụng này toàn bộ dải ấm đã bị ngữ nghĩa chiếm: đỏ = vắng/lỗi/vô hiệu hóa, hổ phách = cảnh báo ngưỡng, lục = hồ sơ hợp lệ. Màu chính đỏ-cam sẽ khiến nút "Xác nhận" và nhãn "Vượt ngưỡng vắng" cùng một họ màu trên cùng một bảng. Cobalt đẩy màu chính sang xanh lam, **giải phóng toàn bộ dải ấm cho trạng thái**.

Cobalt khớp brief: đọc như hạ tầng tốt — điềm tĩnh, chính xác, nhanh; bề mặt dựng bằng hairline 1px thay vì đổ bóng (đúng thứ bảng dày cần); nền lạnh gần trắng không chói trong lớp thiếu sáng; accent dùng dưới 5% diện tích.

---

## 2. Bảng màu

Toàn bộ sinh từ OKLCH rồi quy đổi sang hex, vì `@ctrl/tinycolor` mà Ant Design dùng để sinh 10 cấp màu **không đọc được cú pháp `oklch()`**.

### 2.0 Cobalt điều chỉnh theo nhận diện DAU (30/09/2026)

**Lý do.** Ứng dụng dùng cho Trường Đại học Kiến trúc Đà Nẵng, cần mang nhận diện của trường.
Nhưng dải màu ấm đã dành cho ngữ nghĩa trạng thái (mục 1, CLAUDE.md §11). Nên:
**đỏ DAU là màu NHẬN DIỆN, không phải màu CHỨC NĂNG.**

| Vai trò | Hex | Nguồn / kiểm | Dùng ở đâu — và CHỈ ở đó |
|---|---|---|---|
| `dauRed` | `#b8240b` | Đọc pixel logo bằng `tools/lay_mau_logo.py` (nhóm lớn nhất, 73% pixel đỏ) | Thanh header, khối logo đầu menu trái, dải nhận diện trang đăng nhập |
| `onDauRed` | `#fbfdfe` | 6.25 trên `dauRed` (AA) | Chữ và icon trên nền đỏ DAU |
| `primary` | `#2b2f36` | 13.44 với chữ trắng (AA) | **Màu chính mới:** nút chính, mục menu đang chọn, focus ring, ô chọn/công tắc đang bật |
| `primaryHover` | `#3a3f47` | 10.39 trên nền | Hover nút chính |
| `primaryActive` | `#1f2328` | — | Nhấn nút chính |
| `primaryBg` | `#ebeff3` | = `bgMuted` | Nền mục menu đang chọn |

**Logo** (`src/assets/logo-dau.png`, 340×52, nền trong suốt, chữ đỏ) **không đặt thẳng lên
nền đỏ** — sẽ chìm mất. Luôn đặt trên một **tấm nền sáng** (`bgContainer`, bo góc `radius`)
nằm trong khối đỏ. Không vẽ lại, không tô màu lại logo.

**S-23 (màn hình công khai):** header KHÔNG tô đỏ cả thanh — chỉ một vạch đỏ DAU mỏng
`STROKE.brandBar` ở mép trên header trung tính, để khung đỏ không lấn banner trạng thái.

**Đỏ DAU vs đỏ trạng thái — cảnh báo.** `#b8240b` và `#c51e21` cách nhau **ΔE00 = 5.3**
(`tools/kiem_mau.py`) — dưới ngưỡng 10, mắt dễ nhầm nếu đặt cạnh nhau. Đỏ trạng thái **giữ
nguyên** theo quyết định 30/09/2026. Hai lớp bảo vệ đang có: (1) đỏ DAU chỉ nằm ở khung
(header, logo, trang đăng nhập), không bao giờ trong vùng nội dung; (2) trạng thái không bao
giờ chỉ bằng màu — luôn kèm chữ và icon (mục 6). Chờ quyết định có đổi đỏ trạng thái không.

**Xanh lam Cobalt KHÔNG còn là màu chính** — giữ vai trò màu THÔNG TIN (mục 2.3).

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

### 2.3 Accent — xanh lam Cobalt (từ 30/09/2026: màu THÔNG TIN, không còn là màu chính)

> Từ 30/09/2026 nút chính, mục menu đang chọn và focus ring dùng `primary` xám than (mục 2.0).
> Xanh lam còn lại cho: Alert info, liên kết, nhãn nguồn "Khuôn mặt", buổi đang mở, vạch ảo S-30.

| Vai trò | Hex | Tương phản |
|---|---|---|
| `accent` | `#006ddd` | 4.86 trên nền · 4.96 với chữ trắng |
| `accentHover` | `#2984f2` | — |
| `accentActive` | `#0056b9` | — |
| `accentBg` | `#e3f0ff` | nền mục menu đang chọn |
| `accentBorder` | `#b7d5fe` | viền vùng được chọn |

**Ngân sách accent: dưới 5% diện tích màn hình.** Không tô nền lớn bằng màu chính hay màu thông tin. (Trước 30/09/2026: nút chính, focus ring, mục menu đang chọn, liên kết.)

> **Lệch có chủ đích khỏi spec Cobalt.** Spec ghi `oklch(58% 0.20 256)` → `#0076ed`, chỉ đạt **4.28**, dưới ngưỡng AA. Hạ xuống `55%` để đạt **4.86**. Chọn đọc được hơn là trung thành tuyệt đối với spec.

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

**Inter** cho toàn bộ giao diện. **JetBrains Mono** cho MSSV, mã lớp, số liệu trong bảng, mốc thời gian.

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

### Ngoại lệ — bậc chữ "màn hình công khai" (CHỈ S-23)

Thêm 24/09/2026. **Chỉ màn hình S-23 (Phiên nhận diện) được dùng**, và oxlint chặn
import `FONT_SIZE_PUBLIC` ở mọi nơi khác.

**Lý do:** S-23 là màn hình duy nhất quay về phía cả lớp — laptop đặt hướng màn hình về
sinh viên, người đọc đứng cách **1,5–2 m** (đặc tả S-23 mục 1, mục 3). Thang 6 bậc ở trên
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

Yêu cầu: **hai màu phân biệt rõ, không chỉ khác sắc độ**.

| Nguồn | Màu | Kiểu Tag | Icon | Chữ |
|---|---|---|---|---|
| `FACE` | xanh lam `#006ddd` | **nền đặc** — tô `accentBg`, viền liền | `ScanOutlined` | Khuôn mặt |
| `MANUAL` | tím `#65389f` | **viền đứt** — nền trắng, `border-style: dashed` | `EditOutlined` | Thủ công |

Khác nhau trên **4 kênh** cùng lúc: sắc độ (256° so với 300°), độ sáng (55% so với 45%), **kiểu viền liền/đứt**, và icon. Kiểu viền là kênh duy nhất sống sót hoàn toàn khi in đen trắng.

Tím nằm ngoài dải ấm nên không đụng ngữ nghĩa trạng thái. Lệnh cấm trong brief là "gradient tím", không phải sắc tím.

### 5.2 Trạng thái hồ sơ khuôn mặt — `FACE_PROFILE_STATUS`

| Trạng thái | Màu | Icon | Chữ |
|---|---|---|---|
| `NOT_ENROLLED` | trung tính `#656970` | `MinusCircleOutlined` | Chưa đăng ký |
| `PENDING` | hổ phách `#a96100` | `ClockCircleOutlined` | Chờ xác nhận |
| `ACTIVE` | lục `#007e46` | `CheckCircleOutlined` | Hợp lệ |
| `DISABLED` | đỏ `#c51e21` | `StopOutlined` | Vô hiệu hóa |
| `REPLACED` | tím `#65389f` | `SwapOutlined` | Đã thay thế |

### 5.3 Cảnh báo ngưỡng vắng

| Mức | Màu | Icon | Chữ |
|---|---|---|---|
| An toàn | lục `#007e46` | `CheckCircleOutlined` | Trong ngưỡng |
| Gần ngưỡng | hổ phách `#a96100` | `WarningOutlined` | Gần ngưỡng |
| Vượt ngưỡng | đỏ `#c51e21` | `CloseCircleOutlined` | Vượt ngưỡng |

Hệ thống **không** tự quy đổi ra số tiết vắng — chỉ cảnh báo. Giảng viên nhập và xác nhận.

---

## 6. Đọc được khi in đen trắng và với người mù màu đỏ–lục

**Nói thẳng về giới hạn.** Độ sáng tương đối của 6 màu ngữ nghĩa nằm trong khoảng hẹp:

| Màu | Độ sáng tương đối |
|---|---|
| hổ phách | 18.8% |
| xanh lam | 16.2% |
| lục | 15.4% |
| trung tính | 14.0% |
| đỏ | 12.9% |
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
