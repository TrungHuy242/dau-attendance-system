# Giới hạn đã biết — để đưa vào báo cáo (31/10/2026)

## GH-01 · Chống giả mạo chứng minh "người thật", chưa chứng minh "chủ tài khoản"

**Hiện trạng.** Khi tự gửi khuôn mặt bằng *Chụp trực tiếp*, hệ thống bắt làm thử thách ngẫu nhiên (chớp mắt / quay
trái / quay phải) để chặn ảnh in, ảnh trên màn hình và video quay sẵn. Thử thách chỉ chứng minh người đứng trước camera
là **người thật**; nó **không** chứng minh người đó là **chủ tài khoản**. Nếu chủ tài khoản đưa tài khoản cho người khác
(thông đồng), người kia có thể gửi khuôn mặt của chính mình vào tài khoản đó ngay từ đầu.

**Các lớp đã có để thu hẹp rủi ro** (đều tự động, không cần người đứng cạnh lúc check-in):

1. Mật khẩu ban đầu là MSSV và **bị bắt đổi ở lần đăng nhập đầu** — người ngoài chỉ biết MSSV không dùng được lâu.
2. **Một khuôn mặt chỉ thuộc một tài khoản**: khuôn mặt gửi vào trùng hồ sơ của tài khoản khác (kể cả hồ sơ đang chờ
   xác minh) thì cả hai về "Chờ xác minh"; khi một bên được xác nhận đúng người, bên kia bị chuyển về "Chờ xác minh" và
   ghi nhật ký. Người đi hộ mà cũng đăng ký khuôn mặt cho tài khoản của mình sẽ bị phát hiện.
3. **Khóa đổi mặt**: hồ sơ đang hợp lệ mà gửi lại một khuôn mặt khác hẳn khuôn mặt cũ thì không được thay ngay —
   chặn kiểu "cho mượn tài khoản rồi đổi mặt".
4. Ảnh tải lên, tài khoản khách và các ca bất thường ở trên phải được người quản lý xác nhận đúng người ở lần check-in
   đầu (BR-36) — chỉ các ca ngoại lệ, không phải mọi người.

**Phần chưa chặn được.** Hai người thông đồng, người đi hộ gửi khuôn mặt của mình vào tài khoản của người kia ngay từ
đầu và không bao giờ đăng ký khuôn mặt cho tài khoản riêng.

**Hướng phát triển.** Dùng **ảnh thẻ sinh viên do nhà trường cung cấp làm ảnh tham chiếu**: khi sinh viên tự chụp, hệ
thống tự so với ảnh thẻ — khớp thì hợp lệ, lệch thì chờ xác minh. Check-in tại sự kiện vẫn tự động hoàn toàn. Cần nguồn
ảnh hợp lệ và quy định xử lý dữ liệu sinh trắc học theo Luật 91/2025 (dữ liệu cá nhân nhạy cảm).
