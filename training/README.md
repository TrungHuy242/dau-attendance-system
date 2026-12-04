# Tự huấn luyện mô hình nhận diện khuôn mặt (MobileFaceNet + ArcFace)

Thư mục này chứa mã nguồn chuẩn bị dữ liệu, huấn luyện và đánh giá mô hình trích xuất đặc trưng khuôn mặt 128 chiều (MobileFaceNet + ArcFace loss). Thư viện huấn luyện được tách riêng tại đây, **không** cài vào `backend/` — khi vận hành thật, backend chỉ nạp tệp ONNX bằng `cv2.dnn` sẵn có.

> **An toàn dữ liệu:** Không đưa ảnh khuôn mặt thật, tệp gói dữ liệu, checkpoint (`.pt`, `.pth`) hay tệp `.onnx` vào kho mã git. Đặt dữ liệu tải về trong `training/data/` và kết quả chạy / tệp gói trong `training/runs/` (đã được chặn trong `.gitignore`).

---

## 1. Cài đặt trên máy GTX 1060 6 GB (Windows)

Yêu cầu: Driver NVIDIA có **CUDA Version ≥ 12.6** (kiểm tra bằng `nvidia-smi`), Python 3.12 cài qua Windows Python Launcher (`py`).

Mở PowerShell tại thư mục gốc kho mã:

```powershell
cd training
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1

# Cài riêng PyTorch bản cu126 hỗ trợ kiến trúc Pascal (sm_61 của GTX 1060).
# KHÔNG nâng cấp lên bản cu128 trở lên vì các bản đó đã bỏ hỗ trợ sm_61.
pip install torch --index-url https://download.pytorch.org/whl/cu126

# Cài các thư viện phụ trợ (requirements.txt chủ đích không ghi torch để tránh ghi đè bản cu126).
pip install -r requirements.txt
```

Kiểm tra nhanh nhận diện GPU và kiến trúc `sm_61`:

```powershell
python -c "import torch; print(torch.__version__, torch.cuda.is_available(), 'sm_61' in torch.cuda.get_arch_list(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU')"
```

---

## 2. Đưa mã nguồn lên Kaggle khi kho mã ở chế độ riêng tư

Trên Kaggle Notebook, chọn Accelerator **GPU T4 x2** (không chọn P100 vì PyTorch cài sẵn trên Kaggle đã bỏ kiến trúc `sm_60`). Do kho mã GitHub ở chế độ riêng tư, đưa mã nguồn lên qua **Dataset riêng tư**:

1. **Nén thư mục `training/`** trên máy cá nhân (**bỏ qua** `data/`, `runs/`, `.venv/`, `__pycache__/`). Chạy tại thư mục gốc kho mã:
   ```powershell
   python -c "import zipfile,pathlib; g=pathlib.Path('.'); b={'data','runs','.venv','__pycache__','.pytest_cache'}; z=zipfile.ZipFile('dau-training.zip','w',zipfile.ZIP_DEFLATED); [z.write(p, p.relative_to(g).as_posix()) for p in sorted((g/'training').rglob('*')) if p.is_file() and not b & set(p.relative_to(g).parts)]; z.close()"
   ```
   **Không dùng `Compress-Archive`** của PowerShell 5.1: lệnh này ghi tên tệp trong zip bằng dấu `\`, Kaggle từ chối với lỗi
   *"contains a forbidden character in name ('\\')"* (gặp 02/12/2026). Lệnh trên luôn ghi `/`.
2. Vào Kaggle Notebook → cột bên phải chọn **Add Input → Upload → New Dataset**, đặt tên (ví dụ `dau-training`), giữ chế độ **Private**, tải tệp `dau-training.zip` lên.
3. Gắn thêm hai bộ dữ liệu công khai vào Notebook qua **Add Input**:
   - `ntl0601/casia-webface`
   - `jessicali9530/lfw-dataset`
4. **Kiểm tra cấu trúc thư mục thực tế trong `/kaggle/input`** trước khi chạy (tên thư mục con có thể thay đổi tùy cách nén hoặc phiên bản dataset):
   ```python
   !ls /kaggle/input
   !ls /kaggle/input/dau-training
   !ls /kaggle/input/casia-webface
   !ls /kaggle/input/lfw-dataset
   ```
5. Chép mã nguồn sang `/kaggle/working` rồi chạy script với đúng đường dẫn vừa xác nhận:
   ```python
   !cp -r /kaggle/input/dau-training/training/* /kaggle/working/
   !python /kaggle/working/scripts/kiem_m1.py \
       --casia /kaggle/input/casia-webface/casia-webface \
       --lfw /kaggle/input/lfw-dataset \
       --out /kaggle/working/runs/m1
   ```
   *(Nếu `!ls /kaggle/input/dau-training` hiện thẳng `dau_train/`, `scripts/` mà không có cấp `training/`, đổi dòng đầu thành `!cp -r /kaggle/input/dau-training/* /kaggle/working/`.)*
6. **Mỗi lần sửa mã nguồn:** nén lại tệp `.zip` mới, mở trang Dataset `dau-training` trên Kaggle → bấm **New Version** để tải phiên bản mới lên, rồi cập nhật Input trong Notebook.

---

## 3. Lệnh chạy kiểm tra dữ liệu bước M1 (`kiem_m1.py`)

### Trên Kaggle Notebook (Linux, Python 3.13)

Đọc trực tiếp từ `/kaggle/input` (không cần đóng gói):

```bash
python /kaggle/working/scripts/kiem_m1.py \
  --casia /kaggle/input/casia-webface/casia-webface \
  --lfw /kaggle/input/lfw-dataset \
  --out /kaggle/working/runs/m1 \
  --batch 256 \
  --so-batch 100 \
  --workers 2,4 \
  --seed 42
```

Nếu muốn thử chế độ tệp gói `memmap` trên Kaggle, đặt `--tep-goi` vào `/kaggle/temp/casia_goi.bin` hoặc `/kaggle/working/runs/casia_goi.bin` (thư mục `/kaggle/input` chỉ cho phép đọc).

### Trên máy GTX 1060 (Windows PowerShell, Python 3.12)

Dùng `--tep-goi` để gom tuần tự toàn bộ byte nén JPEG vào một tệp gói kèm mảng chỉ số `.chi_so.npy` và `.meta.json` (kiểm toàn vẹn SHA-256). Hệ điều hành tự giữ tệp gói trong bộ nhớ đệm trang (64 GB RAM) dùng chung cho mọi tiến trình worker qua `np.memmap`, tránh nghẽn đầu đọc ổ HDD và không phải pickle dữ liệu ảnh qua `spawn`:

```powershell
cd training
.\.venv\Scripts\Activate.ps1
python scripts/kiem_m1.py `
  --casia data/casia-webface/casia-webface `
  --lfw data/lfw-dataset `
  --out runs/m1 `
  --tep-goi runs/casia_goi.bin `
  --batch 256 `
  --so-batch 100 `
  --workers 2,4 `
  --seed 42
```

Nếu dữ liệu đã đặt trên ổ SSD và không muốn tạo tệp gói, bỏ tham số `--tep-goi`:

```powershell
python scripts/kiem_m1.py `
  --casia data/casia-webface/casia-webface `
  --lfw data/lfw-dataset `
  --out runs/m1 `
  --batch 256 `
  --so-batch 100 `
  --workers 2,4 `
  --seed 42
```

Kết quả xuất ra tại thư mục `--out` gồm `m1_tom_tat.json` (số người, số ảnh, đối chiếu `casia-webface.txt`, kiểm 1.000 ảnh ngẫu nhiên, 6.000 cặp LFW, thời gian ra batch đầu và tốc độ ổn định từ batch thứ 2 theo từng `num_workers`, thông tin phần cứng/phiên bản) và ảnh lưới kiểm tra `luoi_16.png` (4×4 ảnh kèm nhãn).

### Chạy bộ kiểm thử tự động (CPU, chỉ dùng ảnh giả tự sinh)

Từ thư mục gốc kho mã:

```powershell
python -m pytest training/tests -q
```

---

## 3a. Chọn tập con CASIA vừa đủ & Tăng cường ảnh kiểu camera cửa (TR2)

### Chọn tập con (`scripts/chon_tap_con.py`)

Bộ CASIA-WebFace đầy đủ có gần 490.000 ảnh nhưng phân bố số ảnh mỗi người rất lệch (vài người có hàng trăm ảnh, phần đông vài chục). Để rút ngắn thời gian huấn luyện mà vẫn giữ khả năng phân tách lớp của ArcFace, tập con được lọc **trước khi đóng gói**: giữ phần lớn số người (bỏ người có dưới `toi_thieu` ảnh) và cắt trần `toi_da` ảnh mỗi người bằng `default_rng(seed)` trên đường dẫn đã sắp xếp, rồi đánh lại nhãn liên tục `0..K-1`.

1. **Chạy thử để xem thống kê `casia-webface.txt`, đối chiếu với thư mục và xem bảng 10 mức cắt** (không ghi tệp danh sách):
   ```powershell
   # Trên máy 1060 (PowerShell, tại thư mục gốc kho mã):
   python training/scripts/chon_tap_con.py `
     --goc training/data/casia-webface/casia-webface `
     --txt training/data/casia-webface/casia-webface.txt `
     --thu `
     --luoi-du training/runs/luoi_16_chi_thu_muc.png
   ```
   ```bash
   # Trên Kaggle Notebook:
   python /kaggle/working/scripts/chon_tap_con.py \
     --goc /kaggle/input/casia-webface/casia-webface \
     --txt /kaggle/input/casia-webface/casia-webface.txt \
     --thu \
     --luoi-du /kaggle/working/runs/luoi_16_chi_thu_muc.png
   ```
   *(Bỏ `--luoi-du` nếu không cần xuất lưới 16 ảnh chỉ có ở thư mục.)*

2. **Chốt mức cắt, ghi tệp danh sách TSV và (tùy chọn) đóng gói luôn tệp `memmap`:**
   ```powershell
   python training/scripts/chon_tap_con.py `
     --goc training/data/casia-webface/casia-webface `
     --txt training/data/casia-webface/casia-webface.txt `
     --nguon txt `
     --toi-thieu 10 `
     --toi-da 40 `
     --seed 42 `
     --ra training/runs/tap_con.tsv `
     --tep-goi training/runs/casia_con.bin
   ```
   Vòng huấn luyện và bước đóng gói đều đọc cùng tệp `tap_con.tsv` qua `doc_danh_sach`, không bao giờ tính lại tập con ngầm ở hai nơi.

### Tăng cường ảnh kiểu camera cửa (`dau_train/tang_cuong.py`)

Tại cửa sự kiện (khoảng cách ~1 m trên khung hình 640 px), khuôn mặt thực tế chỉ chiếm ~48–70 px, người đang bước đi và ảnh được nén JPEG chất lượng 0,7 trước khi gửi lên máy chủ. Khi `CasiaDataset(..., train=True, tang_cuong=True)`, sau bước lật ngang ngẫu nhiên, ảnh đi qua `tang_cuong_camera` theo đúng thứ tự vật lý (dùng `torch.rand` / `torch.randint`):

1. **Sáng / tương phản** (xác suất `0,3`): `anh * a + b` với `a ∈ [0,7; 1,3]`, `b ∈ [-25; 25]`.
2. **Nhòe chuyển động** (xác suất `0,2`): tích chập nhân đường thẳng dài `3–9 px`, góc ngẫu nhiên (`cv2.filter2D`).
3. **Thu nhỏ rồi phóng lại** (xác suất `0,4`): `112 → s` (`s ∈ [24; 64]`, `INTER_AREA`) rồi `s → 112` (`INTER_LINEAR`).
4. **Nén JPEG** (xác suất `0,3`): chất lượng `30–80` (`cv2.imencode` / `cv2.imdecode`).

Ngoài ra, hàm `suy_giam_co_dinh(anh, canh, chat_luong=70)` (không ngẫu nhiên) được dùng ở bước đánh giá M5 để tạo bộ *"LFW kiểu camera"* (`canh = 48` và `64`) đối chiếu công bằng mô hình tự huấn luyện với SFace. Đặt `tang_cuong=False` trên `CasiaDataset` nếu muốn chạy thí nghiệm đối chứng không tăng cường.

---

## 3b. Mạng MobileFaceNet + lớp ArcFace (bước M2, M3 — TR3)

- `dau_train/mo_hinh.py`: MobileFaceNet theo Bảng 1 của bài báo (Chen và cộng sự, 2018). Ảnh 112×112 BGR đã chuẩn hóa
  bằng `tien_xu_ly.anh_sang_tensor` → vector **128 chiều chưa chuẩn hóa L2** (backend tự chuẩn hóa, như SFace).
  1.003.136 tham số (bài báo 0,99 triệu).
- `dau_train/arcface.py`: ArcFace s = 64, m = 0,5. Trả logit để đưa vào `F.cross_entropy`. Khi θ + m > π dùng
  cos θ − (1 − cos m) — liên tục và giảm đơn điệu (cách của mã InsightFace nhảy ≈ 7,5 logit tại điểm nối).
  Tính ở float32 kể cả khi train AMP.

```powershell
python training/scripts/kiem_m2_m3.py            # in kích thước, số tham số, kiểm m = 0, thời gian trích 1 mặt trên CPU
python -m pytest training/tests/test_mo_hinh.py training/tests/test_arcface.py -q
```

Test xuất ONNX rồi đọc bằng `cv2.dnn` (đường của backend ở M6) cần gói `onnx`; chưa cài thì test tự bỏ qua kèm lý do.
Cài khi tới M6: `pip install onnx`.

## 3c. Vòng train (bước M4 — TR4)

`scripts/train.py` + `dau_train/huan_luyen.py` + `dau_train/lfw.py`:

- SGD momentum 0,9, weight decay 5e-4 (**không** áp cho BatchNorm / PReLU), lr 0,1 khởi động tuyến tính 1.000 bước
  rồi giảm x0,1 ở 40 %, 70 %, 90 % tổng số bước.
- AMP tự bật khi GPU từ Volta trở lên (Kaggle T4); GTX 1060 tự tắt. ArcFace luôn tính float32.
- Checkpoint `ckpt_cuoi.pt` sau mỗi epoch **và** mỗi 30 phút giữa epoch; `--tiep` chạy tiếp đúng mẫu đang dở (không đọc
  lại batch đã train). Checkpoint thuộc tập train khác thì từ chối chạy tiếp.
- Mỗi epoch: dòng `log.csv` (loss, độ chính xác train, LFW 10 phần ± lệch chuẩn, ngưỡng, thời gian), `bieu_do.png`,
  `mang_tot_nhat.pt` (chỉ mạng — dùng cho M6) khi LFW tốt hơn.
- LFW căn chỉnh **một lần** bằng YuNet + `alignCrop` như backend, cache ở `<ra>/lfw_can_chinh.npy`.

**Trên Kaggle** (T4 x2, sau khi có tập con của TR2):

```bash
# Mô hình YuNet + SFace (chỉ để căn chỉnh LFW như backend; nguồn và SHA-256 giống backend/app/commands/tai_mo_hinh.py)
mkdir -p /kaggle/working/mo_hinh && cd /kaggle/working/mo_hinh
wget -q https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx
wget -q https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx
sha256sum *.onnx   # yunet 8f2383e4..., sface 0ba9fbfa...
cd /kaggle/working

# 1) Chạy thử 200 bước: loss phải giảm, in số giây/bước và đề xuất --epoch cho 11 giờ
python training/scripts/train.py --goc <casia> --danh-sach runs/tap_con.tsv --tep-goi runs/casia_con.bin \
  --lfw <lfw> --mo-hinh /kaggle/working/mo_hinh --ra runs/m4 --nhieu-gpu --thu-buoc 200

# 2) Chạy thật với số epoch vừa đề xuất; tự lưu và dừng ở 11,5 giờ
python training/scripts/train.py --goc <casia> --danh-sach runs/tap_con.tsv --tep-goi runs/casia_con.bin \
  --lfw <lfw> --mo-hinh /kaggle/working/mo_hinh --ra runs/m4 --nhieu-gpu --epoch <N> --dung-sau-gio 11.5

# 3) Phiên sau (lưu runs/m4 làm dataset đầu ra rồi gắn lại): thêm --tiep, giữ nguyên các tham số khác
```

Chưa có TR2 thì bỏ `--danh-sach` / `--tep-goi`: script quét cả thư mục CASIA (đọc ảnh lẻ, chậm hơn).

## 4. Nguồn và giấy phép dữ liệu

| Bộ dữ liệu | Nguồn tải sử dụng | Trích dẫn học thuật gốc | Giấy phép & phạm vi sử dụng |
|---|---|---|---|
| **CASIA-WebFace** (bản căn chỉnh 112×112) | Kaggle: [`ntl0601/casia-webface`](https://www.kaggle.com/datasets/ntl0601/casia-webface) | Dong Yi, Zhen Lei, Shengcai Liao, Stan Z. Li (2014), *"Learning Face Representation from Scratch"*, arXiv:1411.7923 | Trang Kaggle ghi giấy phép *"Unknown"* (bản tải lên lại). Bộ dữ liệu gốc gồm ảnh người nổi tiếng thu thập từ Internet, **chỉ sử dụng cho nghiên cứu học thuật phi thương mại** trong khuôn khổ đồ án tốt nghiệp |
| **LFW — Labeled Faces in the Wild** (deep-funneled 250×250 & `pairs.csv`) | Kaggle: [`jessicali9530/lfw-dataset`](https://www.kaggle.com/datasets/jessicali9530/lfw-dataset) | Gary B. Huang, Manu Ramesh, Tamara Berg, Erik Learned-Miller (2007), *"Labeled Faces in the Wild: A Database for Studying Face Recognition in Unconstrained Environments"*, UMass Amherst; bản deep-funneled: Gary B. Huang, Marwan Mattar, Honglak Lee, Erik Learned-Miller (2012) | Trang Kaggle ghi giấy phép *"Other (specified in description)"*, trong đó phần mô tả không nêu tên giấy phép cụ thể. Bộ dữ liệu gốc do Đại học Massachusetts Amherst công bố cho mục đích nghiên cứu học thuật về nhận diện khuôn mặt |

Hệ thống **không** huấn luyện trên ảnh khuôn mặt của sinh viên hay người dùng Trường Đại học Kiến trúc Đà Nẵng.
