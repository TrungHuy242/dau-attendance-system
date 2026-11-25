# Kế hoạch tự huấn luyện mô hình nhận diện khuôn mặt

> 25/11/2026. **Anh quyết định bắt đầu ngay** (train trên máy khác, không ảnh hưởng máy đang demo); buổi demo 26/11 vẫn
> hỏi cô câu ở mục 0. Nộp báo cáo **09/12/2026**, bảo vệ **31/12/2026**.
>
> Cách làm giống phần backend: tài liệu này chỉ mô tả và đặt tiêu chí. **Anh tự viết code**, xong mỗi bước thì báo lại,
> Claude chấm theo thang ở mục 9. Dưới 8 điểm phải sửa.

## 0. Hỏi cô trước

*"Phần AI em có bắt buộc tự huấn luyện mô hình không, hay dùng mô hình mã nguồn mở có ghi nguồn rồi tự hiệu chỉnh và đánh
giá là được ạ?"*

- **Cô nói phải tự huấn luyện:** làm theo kế hoạch này.
- **Cô chấp nhận mô hình có sẵn:** bỏ kế hoạch này, chỉ làm hiệu chỉnh ngưỡng bằng số liệu buổi đo (lệnh `do_nguong_trung`).

## 1. Làm phần nào, không làm phần nào

| Phần | Hiện tại | Kế hoạch |
|---|---|---|
| Tìm khuôn mặt trong khung hình | YuNet (OpenCV Zoo) | **Giữ nguyên.** Coi là bước tiền xử lý, giống như dùng OpenCV để đọc ảnh |
| **Trích đặc trưng khuôn mặt** | SFace (OpenCV Zoo), vector 128 chiều | **Tự huấn luyện MobileFaceNet + ArcFace loss**, vector **128 chiều** như SFace |
| Chống giả mạo | MediaPipe cho điểm mốc, **luật chớp mắt và quay đầu do anh viết** | Giữ nguyên, nhấn mạnh phần tự viết trong báo cáo |

**Không làm:**
- Không train trên ảnh sinh viên DAU. Quá ít người, và ô đồng ý ghi khuôn mặt "chỉ để nhận diện bạn khi check-in".
- Không train lại YuNet.

Sau khi xong, hệ thống chạy được bằng **cả hai mô hình** qua một tham số cấu hình. Báo cáo so sánh mô hình tự train với
SFace. Đây cũng là phần "so sánh mô hình" mà đề cương đã dự định.

## 2. Train ở đâu

Không cần IDE. Có hai chỗ train, chọn một chỗ chính và một chỗ dự phòng.

| | **Kaggle Notebook (khuyên dùng làm chính)** | Máy GTX 1060 6 GB (dự phòng) |
|---|---|---|
| Cần cài gì | Không cài gì, chạy trên trình duyệt | Miniconda + PyTorch bản CUDA. Viết code bằng Jupyter Lab mở trên trình duyệt hoặc Notepad, chạy bằng dòng lệnh |
| GPU | **Chọn "GPU T4 x2"**, không chọn P100: PyTorch cài sẵn trên Kaggle đã bỏ P100 (sm_60), chạy sẽ báo "no kernel image" | GTX 1060 6 GB (sm_61). **Cài PyTorch bản cu126**: bản cu128 trở lên đã bỏ đời Pascal |
| Giới hạn | Khoảng **30 giờ GPU/tuần**, mỗi phiên tối đa **12 giờ**. Phải xác minh số điện thoại mới bật được GPU | Không giới hạn giờ |
| Dữ liệu | Gắn sẵn bộ dữ liệu có trên Kaggle, không phải tải về | Tải về ổ SSD. Không đặt trên ổ HDD vì đọc ảnh sẽ chậm |
| Lưu ý | Dùng **"Save Version → Save & Run All"** để chạy nền, tắt trình duyệt vẫn chạy. Kết quả nằm ở `/kaggle/working`. Code **bắt buộc** chạy tiếp được từ checkpoint, vì 12 giờ có thể không đủ | Tắt chế độ ngủ (Power & sleep → Never). Ngắt UltraViewer thì quá trình train vẫn chạy |

Google Colab bản miễn phí hay bị ngắt giữa chừng, không nên dùng để train dài.

Claude **không điều khiển được UltraViewer**. Muốn Claude giúp trực tiếp trên máy 1060 thì phải cài Claude Code trên máy đó.
Nếu không, anh chạy lệnh rồi dán kết quả về đây.

## 3. Dữ liệu

| Bộ | Dùng để | Ghi chú |
|---|---|---|
| **CASIA-WebFace**, bản đã căn chỉnh 112×112 | Train | Khoảng 10,5 nghìn người, khoảng 490 nghìn ảnh. Có sẵn trên Kaggle (tìm "webface 112x112"). Kiểm tra số ảnh và giấy phép ngay trên trang dữ liệu |
| **LFW**, 6.000 cặp | Đánh giá chính | Số chuẩn để so với bài báo và với SFace |
| CFP-FP, AgeDB-30 (nếu có sẵn cùng bộ train) | Đánh giá phụ | Ảnh nghiêng, ảnh khác tuổi |

**Ghi vào báo cáo:**
- CASIA-WebFace chỉ dùng cho **nghiên cứu, phi thương mại**. Trích bài báo gốc *Yi và cộng sự, 2014, "Learning Face
  Representation from Scratch"*.
- Ảnh là người nổi tiếng thu thập từ Internet. Ghi rõ điều này ở mục giới hạn.

**Không commit vào git:** ảnh, checkpoint, file `.onnx` (CLAUDE.md mục 9). Thêm thư mục `training/data/` và
`training/runs/` vào `.gitignore`. Chỉ code train mới vào repo.

## 4. Các bước

Mỗi bước có **sản phẩm để chấm**. Thư mục code: `training/`, có `requirements.txt` riêng. Thư viện train **không** cài vào
backend. Lúc chạy thật, backend đọc file ONNX bằng `cv2.dnn` sẵn có, nên không thêm thư viện vào máy chủ.

### M0 · Chuẩn bị môi trường (26–27/11)

- **Kaggle:** tạo notebook, chọn Accelerator **GPU T4 x2**. In ra:
  - tên GPU;
  - `torch.__version__`;
  - `torch.cuda.is_available()`;
  - `torch.cuda.get_arch_list()`.
- **Máy 1060:**
  - Chạy `nvidia-smi`. Số "CUDA Version" ở góc phải phải từ **12.6** trở lên; thấp hơn thì cập nhật driver NVIDIA.
  - Cài Miniconda, tạo môi trường Python 3.11.
  - Cài PyTorch bản **cu126**:
    `pip install torch torchvision --index-url https://download.pytorch.org/whl/cu126`
  - In cùng các mục như trên. `get_arch_list()` **phải có `sm_61`**. Không có thì cài bản cũ hơn của cu126.
  - Chạy thử phép nhân ma trận trên GPU, không được báo lỗi.
  - Đặt chế độ ngủ thành Never.

**Sản phẩm:** ảnh chụp kết quả kiểm tra GPU ở cả hai nơi.

### M1 · Đọc dữ liệu (27/11)

- Lớp `Dataset` đọc ảnh 112×112, trả về `(ảnh, nhãn người)`.
- Chuẩn hóa `(x − 127.5) / 128`.
- Tăng cường dữ liệu **chỉ lật ngang ngẫu nhiên**.
- In số người và số ảnh. Vẽ lưới 16 ảnh kèm nhãn để thấy ảnh đã đúng chiều, đúng màu (OpenCV đọc thứ tự BGR, PyTorch
  thường dùng RGB; chọn một thứ tự và **dùng đúng thứ tự đó cả lúc chạy thật**).
- Đọc dữ liệu LFW thành 6.000 cặp kèm nhãn "cùng người / khác người".

**Sản phẩm:** số người, số ảnh, ảnh lưới 16 ảnh, số cặp LFW.

### M2 · Mạng MobileFaceNet (28/11)

- Dựng theo bảng kiến trúc trong bài báo MobileFaceNets (Chen và cộng sự, 2018):
  - đầu vào 112×112×3;
  - các khối bottleneck dùng depthwise convolution;
  - cuối mạng là lớp GDConv 7×7 thay cho pooling, rồi lớp 1×1 ra **128 chiều**, rồi BatchNorm.
- Kiểm tra:
  - đầu vào `(2, 3, 112, 112)` ra `(2, 128)`;
  - số tham số khoảng **1 triệu** (bài báo ghi 0,99M). Lệch quá 10% thì xem lại bảng.

**Sản phẩm:** file mô hình, kết quả in kích thước đầu ra và số tham số.

### M3 · Lớp ArcFace (29/11)

- Ma trận trọng số kích thước `(số người × 128)`, **chuẩn hóa** cả trọng số lẫn vector đặc trưng.
- Tính `cos θ`, cộng biên góc `m = 0.5` vào **đúng lớp của nhãn**, nhân hệ số `s = 64`, rồi đưa vào cross-entropy.
- Xử lý trường hợp `θ + m > π`. Bài báo ArcFace có cách xử lý; anh tự đọc và chọn một cách.
- Test nhỏ: khi `m = 0`, kết quả phải bằng softmax trên `s · cos θ`.

**Sản phẩm:** file ArcFace, kết quả test `m = 0`.

### M4 · Vòng train (30/11–03/12, gồm 2–3 đêm chạy máy)

| Tham số | Giá trị khởi điểm |
|---|---|
| Bộ tối ưu | SGD, momentum 0.9, weight decay 5e-4 |
| Tốc độ học | 0.1, giảm ×0.1 ở khoảng 40%, 70%, 90% số epoch |
| Batch | 256 trên Kaggle, 128–256 trên 1060 (giảm nếu báo hết bộ nhớ) |
| Số epoch | Khoảng 25–30. **Đo thời gian epoch đầu rồi tính lại lịch** |
| Seed | Cố định, ghi vào log |

**Bắt buộc có:**
- Lưu checkpoint sau mỗi epoch, gồm mô hình, ArcFace, bộ tối ưu, epoch và tốc độ học.
- Chạy tiếp được từ checkpoint. Thiếu cái này là mất trắng khi Kaggle hết 12 giờ.
- Ghi log mỗi epoch ra CSV: loss, độ chính xác trên tập train, độ chính xác LFW, thời gian.
- Chạy thử 200 bước trước khi chạy thật. Loss phải giảm, không ra `nan`.

**Sản phẩm:** file log CSV, biểu đồ loss và độ chính xác LFW theo epoch, checkpoint tốt nhất.

### M5 · Đánh giá (03–04/12)

1. **LFW, 10 phần (10-fold):**
   - Mỗi ảnh lấy đặc trưng của ảnh gốc cộng ảnh lật, rồi chuẩn hóa.
   - So cosine. Chọn ngưỡng trên 9 phần, thử trên phần còn lại.
   - Báo độ chính xác trung bình ± độ lệch chuẩn, kèm ngưỡng tốt nhất.
2. **TAR @ FAR = 0,1%:** tỷ lệ nhận đúng khi chỉ cho phép nhận nhầm 1/1000. Con số này sát với rủi ro thật của hệ thống hơn
   độ chính xác.
3. **Chạy đúng đường của hệ thống:**
   - Lấy ảnh LFW **gốc** (chưa căn chỉnh), cho qua **YuNet + `alignCrop`** như backend đang làm, rồi đánh giá cả mô hình tự
     train lẫn SFace trên cùng đường này.
   - Nếu mô hình tự train tụt mạnh ở đây so với bước 1 thì cách căn chỉnh lúc train khác lúc chạy thật. Phải sửa trước khi
     đưa vào hệ thống.

| Mức | Độ chính xác LFW (bước 1) |
|---|---|
| Tốt | ≥ 99% (bài báo: 99,28%) |
| Đạt | ≥ 98% |
| Chưa đạt | < 97%. Xem mục 7 |

**Sản phẩm:** bảng so sánh *mô hình tự train · SFace · số trong bài báo*, đường ROC.

### M6 · Xuất ONNX (04/12)

- Xuất mô hình (chỉ phần mạng, không kèm ArcFace) ra ONNX.
- Đọc lại bằng `cv2.dnn.readNetFromONNX`, so với PyTorch trên 100 ảnh. Chênh lệch lớn nhất phải dưới 1e-4.
- Đo thời gian trích đặc trưng mỗi khuôn mặt trên **CPU**, so với SFace. Nếu được thì đo trên VPS, vì đó là máy chạy thật.

**Sản phẩm:** file ONNX, kết quả so sánh, bảng thời gian.

### M7 · Đưa vào hệ thống (05–06/12)

Làm như một chức năng backend, chấm theo thang backend.

- Thêm lớp engine mới theo giao diện `BaseFaceEngine` ([face_engine.py](../backend/app/ai/face_engine.py)): `phan_tich`,
  `do_giong`. Giữ YuNet và các bước kiểm chất lượng ảnh.
- Thêm tham số cấu hình chọn mô hình (`SFACE` hoặc mô hình mới). **Ngưỡng riêng cho từng mô hình**, lấy từ M5. Không dùng
  0.363 cho mô hình mới.
- **Vector của hai mô hình không so được với nhau.** Hồ sơ khuôn mặt cần ghi mô hình nào tạo ra nó (thêm cột và migration).
  Nhận diện và kiểm trùng chỉ so các hồ sơ cùng mô hình. Đổi mô hình thì mọi người gửi lại khuôn mặt. Link demo dùng dữ liệu
  giả nên không sao.
- Test:
  - chọn mô hình theo cấu hình;
  - không so chéo hai mô hình;
  - bộ 600 test cũ vẫn xanh;
  - thử webcam thật trên cả hai mô hình.

**Sản phẩm:** diff, kết quả pytest, ghi lại một lượt check-in bằng webcam với mô hình mới.

### M8 · Viết chương báo cáo (06–09/12)

- Kiến trúc MobileFaceNet và lý do chọn (nhẹ, chạy CPU).
- ArcFace loss.
- Dữ liệu và giấy phép.
- Cấu hình train.
- Biểu đồ loss và độ chính xác.
- Bảng so sánh với SFace.
- Thời gian chạy trên CPU.
- Giới hạn.

**Không viết số nào không có trong log.**

## 5. Lịch

| Ngày | Việc |
|---|---|
| 26/11 | Demo, hỏi cô câu ở mục 0 |
| 26–27/11 | M0, M1 |
| 28–29/11 | M2, M3 |
| 30/11–03/12 | M4: chạy thử, rồi 2–3 đêm train |
| 03–04/12 | M5, M6 |
| 05–06/12 | M7 |
| 06–09/12 | M8, nộp báo cáo |

Mốc khóa code 09/12 trùng ngày nộp, nên M7 phải xong trước 07/12.

## 6. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Train chậm hơn dự tính | Đo epoch đầu, giảm số epoch hoặc dùng Kaggle thay 1060 |
| Kaggle hết 12 giờ giữa chừng | Checkpoint mỗi epoch, chạy tiếp từ bản cuối |
| Căn chỉnh lúc train khác lúc chạy thật | M5 bước 3 phát hiện. Sửa căn chỉnh trước M7 |
| Bộ dữ liệu trên Kaggle bị gỡ hoặc sai số ảnh | Kiểm tra ngay ở M1. Có bộ dự phòng trước khi train |
| Không kịp M7 | Xem mục 7 |

## 7. Phương án lùi

Nếu đến **03/12** độ chính xác LFW dưới 97%, hoặc không kịp M7:

- Hệ thống chạy thật **giữ SFace**.
- Mô hình tự train vẫn vào báo cáo dưới dạng **thực nghiệm**: quá trình train, kết quả, so sánh với SFace, và lý do chưa đưa
  vào chạy thật.
- Như vậy phần "tự huấn luyện" vẫn có, chỉ không thay mô hình đang chạy.

## 8. Câu hội đồng có thể hỏi

- Vì sao dùng ArcFace mà không dùng softmax thường?
- `s` và `m` ảnh hưởng thế nào?
- Vì sao vector 128 chiều?
- Vì sao chọn ngưỡng đó?
- Vì sao mô hình tự train thấp hơn SFace? Gợi ý trả lời: ít dữ liệu hơn; SFace train trên tập lớn hơn.
- Thêm sinh viên mới có phải train lại không? Không: chỉ lưu vector, không train lại.

## 9. Thang chấm mỗi bước (M1–M6)

| Tiêu chí | Điểm |
|---|---|
| Đúng yêu cầu của bước | 4 |
| Có kết quả đo được (số, biểu đồ, log) | 2 |
| Tái lập được (seed, cấu hình ghi lại, chạy tiếp từ checkpoint) | 2 |
| Cấu trúc code rõ | 1 |
| An toàn dữ liệu (không commit ảnh hay checkpoint, ghi giấy phép) | 1 |

M7 chấm theo thang backend: đúng chức năng 4, khớp hợp đồng 2, test 2, cấu trúc 1, an toàn 1.

## Nguồn

- [MobileFaceNets, Chen và cộng sự, 2018](https://arxiv.org/abs/1804.07573): kiến trúc, 99,28% LFW khi train trên
  CASIA-WebFace bằng ArcFace
- [Learning Face Representation from Scratch, Yi và cộng sự, 2014](https://arxiv.org/abs/1411.7923): bộ CASIA-WebFace
- [Pytorch_Face_Recognition](https://github.com/XinWangg/Pytorch_Face_Recognition-): một bản cài đặt tham khảo, chỉ đọc để
  đối chiếu, không chép
- Hạn mức GPU Kaggle: [The Kaggle Book](https://packtpub.com/en-bg/product/the-kaggle-book-9781801817479/chapter/working-and-learning-with-kaggle-notebooks-4/section/getting-the-most-out-of-notebooks-ch04lvl1sec17),
  [gpuperhour.com](https://gpuperhour.com/blog/free-cloud-gpus-and-credits). Hạn mức thật xem trong cài đặt tài khoản Kaggle
