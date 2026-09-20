# TODO — việc hoãn lại, chưa làm

## Chờ văn bản của trường

### BR-09 `[XM]` — ca biên 20.0% chẵn

**Đang dùng `>` (nghiêm ngặt): `absencePercent > absenceThresholdPercent`.**
Nghĩa là vắng **đúng 20.0%** hiện **KHÔNG** bị đánh dấu vượt ngưỡng.

Seed đã dựng sẵn ca biên để thử:

| MSSV | Họ tên | Lớp | Tiết vắng | % | Hiện tại |
|---|---|---|---|---|---|
| 2100000081 | Nguyễn Hữu Toàn | NLCB2026.01 | 6 / 30 | **20.0% chẵn** | không cảnh báo |
| 2100000082 | Trần Thị Tố Uyên | NLCB2026.01 | 7 / 30 | 23.3% | cảnh báo |

Khi có quy chế đào tạo của trường:

1. Đối chiếu quy chế ghi **"từ 20%"** (→ đổi sang `>=`) hay **"vượt 20%"** (→ giữ `>`).
2. Sửa phép so sánh ở `src/mocks/handlers/reports.ts` (hàm tính `exceedsThreshold`).
3. Cập nhật BR-09 trong `01_Actors_UseCase_RBAC_v0.3.md` mục 7, bỏ nhãn `[XM]`.
4. Sửa lại test ca biên trong `src/mocks/data/__tests__/seed.test.ts`
   (hiện đang khẳng định có **đúng 1** sinh viên ở mức 20.0% chẵn).

Ngưỡng vẫn phải là **tham số cấu hình** `classSection.absenceThresholdPercent`,
không hard-code số 20 vào logic.

---

## Nguồn cho báo cáo

### Seed data và test là nguồn cho chương kiểm thử

56 test hiện có sẽ trở thành các **TC-xx** trong chương kiểm thử của báo cáo.
Khi viết chương đó thì **lấy từ đây ra, không viết lại từ đầu**.

| File | Số ca | Nội dung |
|---|---|---|
| `src/shared/schemas/__tests__/schemas.test.ts` | 23 | Ràng buộc BR ở tầng schema: BR-06, BR-08, BR-11, BR-14, BR-19, BR-20, BR-21, BR-23 |
| `src/mocks/data/__tests__/seed.test.ts` | 33 | Dữ liệu mẫu khớp hợp đồng + BR-02, BR-07, BR-09, BR-10, BR-15, BR-25, BR-28, BR-29, NFR-01 |

Mỗi ca đã mang sẵn mã BR trong tên, chỉ cần đánh số TC và đối chiếu.
Chạy lại bằng `npm test` để lấy kết quả đưa vào báo cáo.

---

## Kỹ thuật, làm sau

- [ ] **Bước 10:** tách chunk bằng `React.lazy` theo route (bundle hiện 892 kB)
- [ ] **Bước 10:** `StyleguidePage` đang vào bundle production dù route bị chặn — chuyển sang `React.lazy` cùng lúc tách chunk theo route
- [ ] **Khi menu có divider/submenu:** lọc item không có `key` trước khi `map` trong `AppShell`
- [ ] **Bước 6:** đưa `/change-password` vào trong layout theo role
