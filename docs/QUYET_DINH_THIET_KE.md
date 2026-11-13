# Quyết định thiết kế (ADR)

> Lập 04/11/2026. Ghi các quyết định đã chốt, nhất là chỗ khác với kế hoạch ban đầu, để báo cáo và buổi bảo vệ giải
> thích được vì sao. Mã BR, MH theo `04_DacTa_SuKien_v0.1.md`. Mã GH, R theo `GIOI_HAN_DA_BIET.md`.
>
> File `BM02_De cuong CT.docx` trong repo chỉ là biểu mẫu còn nội dung mẫu, không phải đề cương của đề tài. Các câu
> "đề cương ghi" dưới đây lấy từ bản rà soát 31/10/2026, cần đối chiếu lại với đề cương thật.

| Mã | Quyết định | Ngày |
|---|---|---|
| ADR-01 | Vai trò cộng dồn | 01/10/2026 |
| ADR-02 | Tài khoản do nhà trường cấp | 27/10, 30/10/2026 |
| ADR-03 | Dùng YuNet + SFace | Chức năng 10 |
| ADR-04 | Kiểm trùng toàn trường lúc gửi khuôn mặt | 31/10/2026 |
| ADR-05 | Giữ check-in tự động, thêm khóa đổi mặt | 31/10/2026 |
| ADR-06 | Chỉ so trong danh sách đăng ký | 01/11/2026 |
| ADR-07 | Ứng dụng chạy bằng tài khoản CSDL quyền hẹp | 02/11/2026 |
| ADR-08 | Một biểu mẫu đăng ký chung | docs/05 v0.3 |
| ADR-09 | Ban tổ chức theo từng sự kiện | 12/11/2026 |

## ADR-01 · Vai trò cộng dồn

**Bối cảnh.** Bản đầu quy định mỗi tài khoản một vai trò. Giảng viên quản lý sự kiện này vẫn có thể là người tham gia
sự kiện khác, và bản đó tự mâu thuẫn với chính nó (docs/03 v0.2).

**Quyết định.** Tài khoản mang `roles[]`. Tập hợp lệ: `{ADMIN}`, `{PARTICIPANT}`, `{PARTICIPANT, ORGANIZER}`. Phân quyền
kiểm "có chứa", không kiểm "bằng".

**Hệ quả.** Người quản lý có thể đăng ký sự kiện người khác quản lý. Vì vậy cần BR-18: không tự check-in thủ công, không
tự sửa kết quả ở sự kiện mình quản lý. `ADMIN` không kiêm vai trò khác (BR-02).

## ADR-02 · Tài khoản do nhà trường cấp

**Bối cảnh.** Đề cương ghi "đăng ký tài khoản", nhưng thực tế ở trường sinh viên không tự tạo tài khoản. Giảng viên
hướng dẫn yêu cầu sửa luồng cho đúng thực tế.

**Quyết định.** Bỏ tự tạo tài khoản và mã xác nhận email. Admin cấp lẻ hoặc nhập CSV. Sinh viên đăng nhập **chỉ bằng
MSSV**, mật khẩu ban đầu là MSSV, bắt đổi ở lần đầu. Tài khoản không có MSSV đăng nhập bằng email (BR-44 đến BR-48).

**Hệ quả.** Không còn tài khoản rác và không cần gửi thư. Đổi lại, mật khẩu ban đầu đoán được: xem R-01.

## ADR-03 · Dùng YuNet + SFace

**Bối cảnh.** Kế hoạch ban đầu dự định so sánh FaceNet và ArcFace (docs/03 mục 8). Backend xử lý tuần tự từng khung hình
và chạy trên laptop.

**Quyết định.** Dùng YuNet và SFace có sẵn trong OpenCV: nhẹ, chạy CPU, không cần GPU hay trình biên dịch C++. Chống giả
mạo dùng MediaPipe Face Landmarker. Đặc trưng 128 chiều, ngưỡng cosine 0.363 theo công bố của OpenCV.

**Hệ quả.** Không thêm hạ tầng AI riêng. **Repo không có số liệu so sánh SFace với FaceNet hay ArcFace**, nên báo cáo chỉ
nêu lý do triển khai ở trên, không viết là đã so sánh và chọn vì chính xác hơn. Ngưỡng chưa hiệu chỉnh cho điều kiện thực
tế: xem `THONG_SO_CHO_BAO_CAO.md` mục 3.

## ADR-04 · Kiểm trùng toàn trường lúc gửi khuôn mặt

**Bối cảnh.** Nguyên tắc của đề tài là không so với toàn bộ CSDL. Nhưng nếu không kiểm trùng thì một người có thể gắn
cùng khuôn mặt vào nhiều tài khoản để điểm danh hộ.

**Quyết định.** Đây là **ngoại lệ có chủ đích**. Lúc check-in chỉ so trong danh sách đăng ký (ADR-06). Riêng lúc gửi khuôn
mặt, so với mọi hồ sơ `ACTIVE` và `PENDING_VERIFICATION` của tài khoản khác. Trùng thì về "Chờ xác minh", người gửi không
biết trùng với ai. Xác nhận đúng người một ca trùng thì hồ sơ bên kia về "Chờ xác minh" và ghi nhật ký (BR-26).

**Hệ quả.** Một khuôn mặt chỉ `ACTIVE` ở một tài khoản. Kiểm trùng có ngưỡng riêng `FACE_DUPLICATE_THRESHOLD`, hiện vẫn
bằng 0.363. Số hồ sơ càng nhiều càng dễ báo trùng oan, nên giá trị sẽ chốt theo số liệu đo: xem R-09.

## ADR-05 · Giữ check-in tự động, thêm khóa đổi mặt

**Bối cảnh.** Bài toán chống điểm danh hộ: thử thách chống giả mạo chỉ chứng minh người thật, không chứng minh chủ tài
khoản. Phương án "ai cũng trình thẻ ở lần check-in đầu" chặn được việc này nhưng bị loại, vì khi đó hệ thống không còn
check-in tự động.

**Quyết định.** Giữ check-in tự động. Thêm khóa đổi mặt: hồ sơ `ACTIVE` gửi lại khuôn mặt khác hẳn thì về "Chờ xác minh",
lý do `FACE_CHANGED`. Kết hợp với ADR-04.

**Hệ quả.** Chặn được kiểu cho mượn tài khoản rồi đổi mặt. Chưa chặn được hai người thông đồng ngay từ đầu: xem GH-01.

## ADR-06 · Chỉ so trong danh sách đăng ký

**Bối cảnh.** Đề cương ghi chỉ so trong danh sách đăng ký của sự kiện. Code từng có nhánh so thêm hồ sơ ngoài sự kiện để
báo `NOT_REGISTERED`. Nhánh này có thể báo oan: người đã đăng ký đứng ngược sáng, điểm với chính mình thấp, nhưng lại giống
một người ngoài danh sách, thế là bị báo "chưa đăng ký".

**Quyết định.** Bỏ nhánh và bỏ kết quả `NOT_REGISTERED`. Không khớp ai thì trả `LOW_CONFIDENCE`: *"Chưa nhận ra — nếu chưa
đăng ký sự kiện, mời gặp ban tổ chức"*, không kèm danh tính (BR-15).

**Hệ quả.** Đúng đề cương và không dùng dữ liệu khuôn mặt của người không liên quan đến sự kiện. Hệ thống không còn
phân biệt được "chưa đăng ký" với "không nhận ra".

## ADR-07 · Ứng dụng chạy bằng tài khoản CSDL quyền hẹp

**Bối cảnh.** Trigger chặn sửa, xóa nhật ký, nhưng chủ bảng vẫn `TRUNCATE` hoặc tắt trigger được. Ứng dụng từng chạy bằng
`postgres`.

**Quyết định.** Migration `e5b9c3d7a128` tạo nhóm quyền `dau_app_quyen`: `audit_logs`, `attendance_changes` chỉ `SELECT`,
`INSERT`; bảng khác đọc, ghi, sửa, xóa; không bảng nào có `TRUNCATE`; không sửa được cấu trúc bảng. Migration chạy bằng
tài khoản riêng (`MIGRATION_DATABASE_URL`). Không thêm trigger `BEFORE TRUNCATE`: tài khoản ứng dụng vốn không có quyền
này, còn trigger sẽ chặn luôn bước dọn dữ liệu của bộ test.

**Hệ quả.** Lỗi hoặc lỗ hổng ở tầng ứng dụng không xóa được `audit_logs`. Người giữ tài khoản `postgres` vẫn có toàn quyền,
đây là giới hạn của mọi hệ CSDL. Xem thêm GH-02 và R-04.

## ADR-08 · Một biểu mẫu đăng ký chung

**Bối cảnh.** Một link hoặc QR phát cho mọi người, cả sinh viên lẫn khách. Buộc sinh viên đăng nhập giữa biểu mẫu là thừa,
vì email đã đủ để nhận ra tài khoản trường.

**Quyết định.** Một biểu mẫu cho mọi người, nút Đăng nhập ở góc phải. Email trùng tài khoản trường và họ tên khớp thì ghi
đăng ký vào tài khoản đó, không đăng nhập hộ. Email mới thì tạo ngầm tài khoản khách. Sự kiện nội bộ chỉ nhận tài khoản
trường. Ảnh của khách luôn "Chờ xác minh" (docs/05 v0.3).

**Hệ quả.** Không cần gửi thư. Đổi lại, biểu mẫu không chứng minh người điền là chủ email: xem R-05.

## ADR-09 · Ban tổ chức theo từng sự kiện

**Bối cảnh.** Một sự kiện cần nhiều người cùng tổ chức: quản lý check-in, đối chiếu khách mời, phát quà. Cấp vai trò toàn hệ
thống thì người đó có quyền ở mọi sự kiện khác, trái nguyên tắc đặc quyền tối thiểu.

**Quyết định.** Không thêm vai trò toàn hệ thống, `ROLE` giữ nguyên. Nhóm ban tổ chức (`EVENT_TEAM`: `OPERATIONS`, `GUESTS`) chỉ có
hiệu lực trong một sự kiện. Trưởng ban là `events.organizer_id`, không có dòng trong `event_members`. Hàm
`lay_su_kien_trong_pham_vi` nhận thêm tham số `nhom_duoc_phep`, **mặc định rỗng**: chỗ gọi chưa khai báo vẫn chỉ cho Trưởng ban và
Admin như cũ, thành viên chỉ được khi chỗ gọi khai báo rõ nhóm (docs/08 mục 6).

**Hệ quả.** Thành viên chỉ làm được trong sự kiện của mình, theo bảng docs/08 mục 4. Bị bỏ khỏi nhóm thì mất quyền ở request kế
tiếp. Sự kiện đã kết thúc thì **không đổi thành viên** (BR-50), thành viên vẫn xem được kết quả và báo cáo. Sự kiện không có thành
viên giữ nguyên hành vi. Đổi lại, mỗi chỗ gọi phải khai báo đúng nhóm: khai sai một chỗ là mở quyền ngoài ý muốn, như
`recognize_participant_face` (thao tác ghi gọi ở chế độ đọc), nên bắt buộc có ma trận quyền và kiểm đột biến.
