# Giới hạn đã biết và rủi ro — để đưa vào báo cáo

> Lập 31/10/2026, bổ sung 04/11/2026. Mỗi mục ghi hiện trạng đã kiểm trong code. Lý do các quyết định: `QUYET_DINH_THIET_KE.md`.

## GH-01 · Chống giả mạo chứng minh "người thật", chưa chứng minh "chủ tài khoản"

**Hiện trạng.** Khi tự gửi khuôn mặt bằng *Chụp trực tiếp*, hệ thống bắt làm thử thách ngẫu nhiên (chớp mắt / quay
trái / quay phải) để chặn ảnh in, ảnh trên màn hình và video quay sẵn. Thử thách chỉ chứng minh người đứng trước camera
là **người thật**; nó **không** chứng minh người đó là **chủ tài khoản**. Nếu chủ tài khoản đưa tài khoản cho người khác
(thông đồng), người kia có thể gửi khuôn mặt của chính mình vào tài khoản đó ngay từ đầu.

**Các lớp đã có để thu hẹp rủi ro** (đều tự động, không cần người đứng cạnh lúc check-in):

1. Mật khẩu ban đầu là MSSV và **bị bắt đổi ở lần đăng nhập đầu**; backend khóa mọi chức năng khác cho tới khi đổi.
   Lớp này chỉ thu hẹp thời gian: người biết MSSV mà đăng nhập trước chủ tài khoản vẫn vào được (R-01). Khi đó chủ
   tài khoản sẽ phát hiện vì không đăng nhập được nữa.
2. **Một khuôn mặt chỉ thuộc một tài khoản**: khuôn mặt gửi vào trùng hồ sơ của tài khoản khác (kể cả hồ sơ đang chờ
   xác minh) thì cả hai về "Chờ xác minh" (dùng ngưỡng kiểm trùng riêng `FACE_DUPLICATE_THRESHOLD`, B8); khi một bên được xác nhận đúng người, bên kia bị chuyển về "Chờ xác minh" và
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

## GH-02 · `attendance_changes` chưa bất biến tuyệt đối

Tài khoản ứng dụng không sửa, không xóa thẳng được bảng này. Nhưng khóa ngoại của nó là `ON DELETE CASCADE`, và tài khoản
ứng dụng được xóa `checkin_sessions`, `attendance_records`. Xóa phiên hay bản ghi điểm danh sẽ kéo theo lịch sử sửa của
chúng (đã thử: lệnh seed xóa được phiên có lịch sử sửa). Hiện không API nào xóa được bản ghi đã có lịch sử sửa: hủy đăng
ký chỉ xóa bản ghi chưa có nguồn, loại này chưa từng bị sửa. Đường xóa duy nhất là lệnh seed của dữ liệu mẫu.
`audit_logs` không có khóa ngoại và có trigger chặn xóa, nên không bị ảnh hưởng.

**Hướng phát triển.** Đổi khóa ngoại sang không cho xóa, và để lệnh seed chạy bằng tài khoản chủ bảng.

## GH-03 · Khách ngoài trường có thể mất đường quay lại

Phiên đăng nhập của khách sống 7 ngày. Còn phiên thì khách đặt được mật khẩu ở trang Đổi mật khẩu, sau đó đăng nhập bằng
email, và tự xóa dữ liệu khuôn mặt ở MH-31.

Hết phiên mà chưa đặt mật khẩu thì khách **không tự vào lại được**: điền lại biểu mẫu chỉ ghi đăng ký, không cấp phiên, và
hệ thống không có chức năng quên mật khẩu. Đường còn lại là nhờ quản trị viên cấp lại mật khẩu tạm, hoặc xóa hồ sơ khuôn
mặt theo yêu cầu (có lý do, ghi nhật ký).

**Còn thiếu.** Màn hình đồng ý chỉ ghi cách xóa bằng nút trong trang, chưa ghi kênh liên hệ để khách yêu cầu xóa khi đã mất
phiên. Việc rút đồng ý và xóa dữ liệu là quyền của chủ thể dữ liệu, nên cần bổ sung khi có địa chỉ liên hệ chính thức.

## Bảng rủi ro

Mức đánh giá theo tác động nếu xảy ra trong phạm vi một trường.

| Mã | Rủi ro | Mức | Đã có | Còn phải làm |
|---|---|---|---|---|
| R-01 | Mật khẩu ban đầu là MSSV, đoán được. Cấp lại mật khẩu cũng về MSSV (BR-46, quy trình của trường): từ lúc cấp lại tới lúc sinh viên đổi, ai biết MSSV đều đăng nhập được. Giới hạn đăng nhập sai **không chặn được** kiểu thử mỗi MSSV một lần bằng chính MSSV đó, vì lần thử đầu đã đúng. Ai biết MSSV cũng có thể cố ý làm khóa đăng nhập người khác 15 phút | Cao | Bắt đổi ở lần đầu, backend chặn ở mọi API; sai gì cũng một câu báo; sai 5 lần khóa 15 phút (BR-49), chặn dò mật khẩu sau khi đã đổi; Admin cấp lại mật khẩu thì gỡ khóa; MH-11 lọc được tài khoản chưa đổi | Cấp tài khoản sát ngày dùng, cấp lại khi sinh viên đang có mặt, nhắc đổi ngay, rà danh sách chưa đổi. Hướng phát triển: mật khẩu ban đầu ngẫu nhiên, gửi riêng cho từng người |
| R-02 | Mất mạng ở địa điểm ngoài trời: check-in khuôn mặt và thủ công đều cần mạng | Trung bình | Check-in thủ công vẫn làm được khi phiên đã đóng, chỉ khóa sau khi xác nhận | Ghi giấy, có mạng thì nhập lại **trước** khi bấm xác nhận (xem mục vận hành) |
| R-03 | Lệnh xóa dữ liệu sau 12 tháng **chưa được đặt lịch** (04/11/2026, máy phát triển không có tác vụ `DAU_DonKhuonMat`) | Trung bình | Lệnh và hướng dẫn đặt lịch ở `backend/README.md` mục 23 | Đặt lịch trên máy chạy thật. Lệnh không ghi `audit_logs`, nên phải giữ file log |
| R-04 | Máy đang chạy bằng `postgres` thì quyền hẹp của ADR-07 chưa có tác dụng | Trung bình | Đã có migration, lệnh tạo tài khoản, test | Làm 3 bước ở `backend/README.md` mục 4.1 |
| R-05 | Biểu mẫu công khai: biết email và họ tên là đăng ký hộ được, người bị đăng ký sẽ thành vắng. Câu "Họ tên không khớp" cũng xác nhận email đó là tài khoản trường | Trung bình | Giới hạn 30 lượt mỗi IP trong 10 phút, đếm trước mọi bước so; quản trị viên và tài khoản khóa chỉ nhận một câu chung | Hướng phát triển: email tài khoản trường phải đăng nhập mới đăng ký được |
| R-06 | Khách mất đường quay lại (GH-03) | Trung bình | Quản trị viên cấp lại mật khẩu, xóa hồ sơ theo yêu cầu | Ghi kênh liên hệ lên màn hình đồng ý |
| R-07 | HTTPS trên điện thoại chưa thử trên máy thật qua Wi-Fi trường và hotspot | Trung bình | `docs/HUONG_DAN_THU_DIEN_THOAI.md` | Cài chứng chỉ gốc mkcert, thử camera **trước** buổi đo |
| R-08 | Xếp hàng sát nhau: hơn một khuôn mặt trong khung bị từ chối, pha thử thách trượt, người dùng bị đẩy sang thủ công | Trung bình | Chưa có trong code: mặt ở bất kỳ đâu trong khung, đạt ngưỡng phát hiện, đều bị tính | Kẻ vạch chờ cách camera 1,5–2 m và đo tình huống này. Số liệu xấu thì làm B7 |
| R-09 | Kiểm trùng so 1:N với toàn trường, nếu đặt ngưỡng quá thấp sẽ dễ báo trùng oan, dồn việc cho người quản lý | Thấp ở quy mô thử nghiệm | Đã tách riêng `FACE_DUPLICATE_THRESHOLD` (B8); người bị báo trùng vẫn được xác nhận tại sự kiện (BR-36) | Chốt giá trị sau khi có số liệu đo phân bố độ giống (`do_nguong_trung`) |
| R-10 | Đồng ý nhận email (BR-56) bật hộ được: biểu mẫu `/dk` không gửi mã xác minh email (docs/05), nên ai biết email và họ tên của một người **chưa đăng ký** sự kiện có thể tạo lượt đăng ký mới có tick đồng ý, email đó lọt vào Danh sách liên hệ | Trung bình | Lượt `ALREADY_REGISTERED` **không** đổi đồng ý (người đã đăng ký không bị bật hộ); chỉ Trưởng ban và Nhóm Mời khách xuất được danh sách, mỗi lần xuất ghi `CONTACT_EXPORT`; người nhận thư báo ban tổ chức thì Trưởng ban / Nhóm Mời khách gỡ đồng ý, bắt buộc lý do, có nhật ký | Chỉ gửi thư cho người **có mặt** ở sự kiện. Hướng phát triển: gửi mã xác minh tới email trước khi đưa vào Danh sách liên hệ |
| R-11 | Danh sách khách mời lưu họ tên, email, đơn vị của người **chưa đồng ý** gì với hệ thống (Nhóm Mời khách nhập tay hoặc nhập CSV) | Trung bình | Chỉ ban tổ chức sự kiện xem; Nhóm Check-in thấy email rỗng; khách mời không chiếm chỗ, không vào nhận diện (BR-54); tự xóa sau 12 tháng kể từ giờ kết thúc (BR-57, cùng lệnh dọn dữ liệu) | Lệnh dọn dữ liệu **chưa đặt lịch** (R-03) nên BR-57 chưa tự chạy: phải đặt lịch trước khi dùng thật. Chỉ nhập người thật sự được mời |
| R-12 | **Mã QR ghép trạm bị chụp lại** trong 10 phút còn hiệu lực: người khác quét trước thì có một "trạm" trên máy của họ (docs/09 mục 3) | Thấp | Mã dùng một lần, hết hạn sau 10 phút, chỉ lưu bản băm; trạm chỉ gửi ảnh, danh tính vẫn do máy chủ nhận diện và vẫn qua thử thách; laptop thấy danh sách trạm đang chạy và gỡ được ngay; phiên đóng thì mọi mã trạm hết hiệu lực | Chỉ hiện mã QR khi điện thoại đã sẵn sàng quét; trạm lạ trong danh sách thì gỡ |
| R-13 | **Nhiều trạm cùng gửi làm chậm nhận diện**: backend chạy mô hình tuần tự, các trạm xếp hàng chờ nhau | Trung bình, chưa có số đo thật | Mỗi trạm vẫn chỉ gửi một khung tại một thời điểm; file đo ghi nguồn từng lượt, `tong_hop_do_tre` tách độ trễ theo số nguồn gửi cùng lúc | Đo ở buổi tập N7 (`docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md`), chốt số trạm cho sự kiện thật theo bảng đó |
| R-14 | **Câu trả lời biểu mẫu là thêm dữ liệu cá nhân** (BR-86): lớp, khoa, chức vụ, câu hỏi riêng do ban tổ chức tự đặt | Trung bình | Chỉ Trưởng ban + Nhóm Mời khách xem; Nhóm Check-in nhận `null`; màn check-in không bao giờ hiện; xuất CSV ghi `CONTACT_EXPORT`; lệnh dọn dữ liệu xóa câu trả lời cùng thời hạn khách mời (thêm ở N9) | Lệnh dọn **chưa đặt lịch** (R-03). Ban tổ chức chỉ bật ô thật sự cần |
| R-15 | **Sinh viên trong ban tổ chức** (BR-51 sửa) thấy dữ liệu của bạn cùng trường trong sự kiện mình phụ trách; ở Nhóm Mời khách thì thấy cả email và câu trả lời | Trung bình | Quyền chỉ trong đúng sự kiện, theo bảng docs/08 mục 4; không tạo sự kiện; không tự ghi tay cho mình (BR-53); bị gỡ khỏi ban thì mất quyền ngay ở request kế tiếp; mỗi lần xuất danh sách có nhật ký | Ưu tiên xếp sinh viên vào Nhóm Check-in (không thấy email); gỡ khỏi ban sau sự kiện |
| R-16 | **Không check-out vẫn tính Có mặt**, ngưỡng đủ thời lượng (BR-66) chỉ là nhãn: người vào rồi về ngay không qua trạm RA vẫn "Có mặt" | Thấp — đúng quyết định Q4 (26/11) | Báo cáo gắn nhãn "Không ghi giờ ra", "Về sớm", đủ / thiếu ngưỡng; Trưởng ban sửa kết quả kèm lý do được | Muốn bắt buộc thì phải đặt trạm RA ở mọi lối ra; ghi rõ trong báo cáo đây là nhãn, không phải điều kiện |
| R-17 | **Cửa tắt chống giả mạo thì ảnh / video của người đã đăng ký có thể được ghi nhận thay** (BR-74) — đánh đổi để người đi qua cửa không phải dừng | Cao khi tắt | Mặc định bật; chỉ Trưởng ban tắt được, mỗi lần đổi có nhật ký; mọi màn hình hiện nhãn cảnh báo bằng chữ; lượt ghi khi tắt có `livenessPassed = false`, báo cáo lọc được; vẫn chỉ so trong danh sách đã đăng ký (BR-12) | Chỉ tắt ở cửa có người của ban tổ chức đứng cạnh (nhất là cửa RA, nơi rủi ro thấp hơn). Hướng phát triển: chống giả mạo thụ động bằng mô hình riêng, không cần động tác |
| R-18 | **Khung hình của trạm điện thoại hiện trên màn quản lý** (BR-76): người đứng cạnh laptop thấy hình người ở cửa kia | Thấp | Chỉ Trưởng ban + Nhóm Check-in của đúng sự kiện; khung chỉ trong bộ nhớ máy chủ, 15 giây là hết, gỡ trạm là xóa; trình duyệt giữ dạng object URL trong bộ nhớ và thu hồi ngay. Giới hạn: chạy **nhiều tiến trình** uvicorn thì mỗi tiến trình một bộ nhớ riêng (bản hiện tại chạy một tiến trình) | Đặt laptop quay về phía ban tổ chức, không quay ra đám đông |
| R-19 | **Chống giả mạo thụ động không chặn được 100 %** (BR-77): mô hình bắt dấu hiệu của ảnh in / màn hình (vân lưới, viền, phản chiếu), không chứng minh "có người"; video nét trên màn hình lớn, ảnh in chất lượng cao có thể lọt; thử ảnh nhiễu ngẫu nhiên mô hình vẫn cho là "thật" | Trung bình | Chấm TRƯỚC khi so khớp (lọt cũng không lộ giống ai); cần đủ 2 khung đạt trong 3 giây; vẫn chỉ so trong danh sách đăng ký (BR-12); cửa cần chặt chuyển sang "Có động tác"; mô hình dùng tạm, chừa chỗ thay mô hình tự train | Đo ở buổi tập N7 (ảnh in, ảnh điện thoại, video) và ghi tỉ lệ chặn vào báo cáo; chỉnh `PASSIVE_LIVENESS_THRESHOLD` theo số đo |

## Cách vận hành để tránh rủi ro

- **Người đến mà chưa đăng ký.** Đặt hạn đăng ký bằng giờ kết thúc và dán QR ở cửa. Người đến quét QR, đăng ký trên điện
  thoại, hệ thống tự tạo bản ghi điểm danh, rồi check-in bằng khuôn mặt nếu đã có hồ sơ. Không có hồ sơ thì người quản lý
  check-in thủ công. Không có điện thoại thì ghi giấy, nằm ngoài phạm vi hệ thống.
- **Sự kiện kéo dài.** Đặt giờ kết thúc dư khoảng 30 phút. Phiên tự đóng đúng giờ kết thúc; lượt chờ xác minh còn treo khi
  đó phải check-in thủ công.
- **Mất mạng.** Ghi giấy, có mạng thì nhập lại bằng check-in thủ công. Danh sách nguyên nhân chưa có "Mất mạng": chọn
  **"Người quản lý chủ động chọn"** và ghi "Mất mạng" vào lý do, không chọn "Lỗi camera" để thống kê nguyên nhân không bị lẫn.
- **Số liệu thực nghiệm.** Bật `MEASURE_LOG_DIR` trước buổi đo; file CSV không có nhãn đúng / sai nên vẫn phải ghi bảng tay.
