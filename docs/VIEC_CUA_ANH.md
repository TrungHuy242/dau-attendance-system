# Việc của anh trước 15/11/2026

Đợt A đã xong. Các việc dưới đây cần người thật, máy thật hoặc quyết định của anh, nên Claude và Antigravity không làm thay được.
Làm theo thứ tự. Xong mỗi việc thì gửi Claude phần ghi ở cột "Gửi Claude".

| # | Việc | Làm theo | Gửi Claude |
|---|---|---|---|
| 1 | Đẩy code lên GitHub: `git push origin main` | | Không cần |
| 2 | Gửi địa chỉ liên hệ chính thức của ban tổ chức | Dùng cho việc A5 | Địa chỉ đó |
| 3 | Hỏi cô 2 câu (mục dưới) | | Câu trả lời của cô |
| 4 | Chuyển ứng dụng sang tài khoản CSDL `dau_app`, chạy thử đăng nhập và check-in | `backend/README.md` mục 4.1 | Báo xong, hoặc lỗi nếu có |
| 5 | Đặt lịch chạy lệnh xóa dữ liệu mỗi ngày | `backend/README.md` mục 23.3 | Báo xong |
| 6 | Thử trên điện thoại, điền bảng kết quả cuối tài liệu | `docs/HUONG_DAN_THU_DIEN_THOAI.md` | Bảng đã điền |
| 7 | Tổ chức buổi đo | `docs/do-so-lieu/HUONG_DAN_BUOI_DO.md` | Mục dưới |

Việc 4 làm trước buổi đo để số liệu đo trên đúng cấu hình cuối, và nếu lỗi thì còn thời gian sửa. Việc 2 và 3 không chặn các việc sau, cứ làm song song.

## Hỏi cô

1. **BR-08 (đang là đề xuất):** không có quầy đăng ký tại chỗ. Người đến mà chưa đăng ký thì quét QR ở cửa, đăng ký trên điện thoại rồi check-in. Cô có đồng ý không?
2. **Đề cương:** repo chỉ có biểu mẫu `BM02`, chưa có đề cương thật. Anh đối chiếu đề cương với `docs/QUYET_DINH_THIET_KE.md`, nhất là chỗ đề cương ghi "đăng ký tài khoản" và so sánh FaceNet, ArcFace.

## Chuẩn bị cho buổi đo

- 10 tình nguyện viên và vài người lạ không đăng ký.
- Phiếu đồng ý in sẵn: `HUONG_DAN_BUOI_DO.md` mục 2.
- Ảnh in màu, ảnh trên điện thoại và video khuôn mặt của tình nguyện viên, làm sau khi họ đã ký phiếu.
- Một tài khoản Người quản lý sự kiện không phải tình nguyện viên.
- Điện thoại để bấm giờ, chỗ có cửa sổ hoặc nguồn sáng mạnh cho phần ngược sáng.

## Gửi Claude sau buổi đo

Gửi trước khi tắt máy, để nếu thiếu số còn đo lại được:

- Kết quả các lệnh ở `HUONG_DAN_BUOI_DO.md` mục 8, gồm `do_lieu/nguong_trung.txt`.
- Số người bị báo trùng oan lúc gửi khuôn mặt.
- Số lượt `MULTIPLE_FACES` ở 1 m và 2 m.
- Ca nào ở Phần 0 sai, nếu có.

Chỉ gửi số và mã TNV. Không gửi ảnh, video, tên thật hay file phiếu đồng ý.

## Sau đó Claude làm gì

Từ số liệu, Claude cùng anh chốt `FACE_DUPLICATE_THRESHOLD`, quyết định có cần làm B7 không (A6), rồi gắn tag `v1.0-do-so-lieu`. Đợt T chỉ bắt đầu sau khi có tag này.

Báo cáo Word là việc của anh, viết song song được, theo `docs/THONG_SO_CHO_BAO_CAO.md` mục 1. Hạn nộp 09/12/2026, bảo vệ 31/12/2026.
