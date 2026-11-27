# Deploy bản công khai — phần anh làm (khoảng 20 phút)

> Chỉ có hai việc cần tài khoản đứng tên anh: **CSDL Neon** và **VPS**. Phần còn lại (cài Docker, chép code, build, chạy,
> nạp dữ liệu demo, kiểm HTTPS) Claude làm qua SSH. **Không dán mật khẩu / chuỗi kết nối vào chat** — dán thẳng vào tệp.

## Bước 1 — CSDL Neon (miễn phí, không hết hạn)

1. Vào https://neon.com → **Sign up** (đăng nhập bằng GitHub cho nhanh).
2. **Create project**: tên `dau-diem-danh`, Postgres bản 16 hoặc 17, **Region: AWS Asia Pacific (Singapore)** (gần Việt Nam nhất).
3. Ở trang project → **Connect** → chọn database `neondb` → sao chép **Connection string** (dạng
   `postgresql://...@...neon.tech/neondb?sslmode=require`).
4. Mở tệp `D:\TrungHuy\DOANTN-trien-khai\deploy\.env.production` bằng VS Code, dán vào sau `DATABASE_URL=` (cùng một
   dòng, không dấu cách, không ngoặc kép). Lưu tệp. Tệp này **không** vào git.

> Cũng trong tệp đó, dòng `SEED_ADMIN_PASSWORD=` là **mật khẩu Admin của bản công khai** — Claude đã sinh ngẫu nhiên.
> Anh tự mở tệp để đọc khi cần đăng nhập Admin; Claude không in nó ra chat.

## Bước 2 — VPS

Chọn một nhà cung cấp có máy ở **Singapore** (hoặc Việt Nam), cấu hình:

| Mục | Chọn |
|---|---|
| Hệ điều hành | **Ubuntu 24.04 LTS** |
| RAM | **2 GB** (app chạy chỉ cần ~200 MB, nhưng build ảnh Docker trên máy cần ~1,5 GB) |
| Ổ đĩa | ≥ 25 GB |
| Đăng nhập | **SSH key** — dán khóa công khai dưới đây |

Khóa công khai (an toàn để dán ở bất kỳ đâu; khóa bí mật nằm ở `C:\Users\Acer\.ssh\dau_vps`, không bao giờ gửi đi):

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGCPgqGibLYUWmKr6NJJVt2H6ii2p8Fzx2Jt7/fkiTZI dau-diem-danh-deploy
```

Gợi ý nhà cung cấp (giá tham khảo, kiểm lại trên trang của họ): DigitalOcean, Vultr (có Singapore, trả bằng thẻ);
hoặc nhà cung cấp Việt Nam (AZDIGI, Vietnix, BizFly Cloud…) nếu anh muốn trả bằng chuyển khoản.

Tạo xong, **gửi Claude địa chỉ IP** của máy (IP không phải bí mật).

## Bước 3 — Claude làm tiếp

1. SSH vào máy, cài Docker, mở cổng 80/443.
2. Chép mã nguồn nhánh `trien-khai` + tệp `.env.production` lên máy (qua SSH, không qua chat, không qua GitHub).
3. `DOMAIN=<ip-gạch-nối>.sslip.io docker compose -f deploy/docker-compose.yml up -d --build` — tên miền miễn phí dựa
   trên IP, Caddy tự xin chứng chỉ HTTPS.
4. Nạp dữ liệu demo (giả), kiểm bằng Playwright trên link thật, báo anh link để thử trên điện thoại.

## Tên miền ZCloudViet chuyển về VPS (23/11/2026)

`https://daucheckin.zcloudviet.xyz` là tên miền con ZCloudViet cấp — không trỏ DNS được, nên app `web` trên ZCloudViet chỉ
chạy **bộ chuyển tiếp** `deploy/zcloudviet/` (Caddy) về `https://103-68-84-204.sslip.io`. Mọi xử lý vẫn ở VPS.

- Đưa lên: build_type `dockerfile`, zip đúng hai tệp `deploy/zcloudviet/Dockerfile` + `Caddyfile` rồi `deploy_upload`.
- IP thật của người dùng: bộ chuyển tiếp gửi `CF-Connecting-IP` trong `X-Forwarded-For`; Caddy trên VPS chỉ tin IP ra của
  ZCloudViet, đặt ở `TRUSTED_PROXIES=<ip>/32` trong `/opt/dau/deploy/.env`. ZCloudViet đổi IP ra thì backend thấy IP
  của ZCloudViet (giới hạn đăng ký khách theo IP gộp chung) — xem log app rồi cập nhật biến này.
- Dự phòng khi VPS hỏng: `rollback` app ZCloudViet về release 974 (bản app đầy đủ, biến môi trường vẫn còn, cùng CSDL Neon).
