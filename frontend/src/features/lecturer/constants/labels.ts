/** Chuoi tieng Viet cua khoi Giang vien. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const CLASS_SECTION_LABEL = {
  pageTitle: 'Lớp phụ trách',
  pageDescription: 'Các lớp học phần bạn được phân công trong học kỳ này',
  /**
   * Dong phu khi da co du lieu. Ham chu khong phai chuoi, vi con so o giua
   * phai duoc boc bang font mono (CLAUDE.md muc 11).
   */
  countPrefix: 'Bạn đang phụ trách',
  countSuffix: 'lớp học phần trong học kỳ này',

  code: 'Mã lớp',
  name: 'Tên học phần',
  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  absenceThreshold: 'Ngưỡng vắng',
  actions: '',

  detail: 'Xem chi tiết',
  noStudent: 'Chưa có sinh viên',

  /** Trang thai rong: giang vien chua duoc phan cong lop nao. */
  empty: 'Bạn chưa được phân công lớp học phần nào trong học kỳ này.',
  emptyHint: 'Liên hệ quản trị viên của khoa nếu bạn cho rằng đây là nhầm lẫn.',

  errorTitle: 'Không tải được danh sách lớp',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',

  /**
   * BR-09 — he thong CHI CANH BAO, khong tu ket luan cam thi (Phu luc A.1).
   * Cau chu phai noi ro "canh bao" de GV khong hieu nham la ket luan cua he thong.
   */
  thresholdHint:
    'Ngưỡng vắng là mức cảnh báo, tính trên tổng số tiết của học phần. Hệ thống chỉ cảnh báo, không tự kết luận điều kiện dự thi.',
} as const;

/** S-21 — Chi tiet lop hoc phan. */
export const CLASS_DETAIL_LABEL = {
  back: 'Lớp phụ trách',

  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  absenceThreshold: 'Ngưỡng vắng',

  /** Buoi dang mo — dai bang tren dau trang. */
  openBannerTitle: 'Lớp đang có một buổi điểm danh mở',
  openBannerDesc: (openedAt: string, periods: number) =>
    `Mở lúc ${openedAt} · ${periods} tiết. Buổi này chưa đóng nên chưa thể mở buổi mới (BR-02).`,
  goRecognition: 'Vào phiên nhận diện',
  openSession: 'Mở buổi điểm danh',

  tabStudents: 'Sinh viên & hồ sơ khuôn mặt',
  tabSessions: 'Buổi điểm danh',

  // --- Tab sinh vien ---
  studentCode: 'MSSV',
  fullName: 'Họ và tên',
  email: 'Email',
  faceStatus: 'Hồ sơ khuôn mặt',
  faceUpdatedAt: 'Cập nhật',
  verifiedBy: 'Người xác nhận',
  notEnrolledYet: 'Chưa đăng ký',
  studentsEmpty: 'Lớp chưa có sinh viên nào.',
  studentsEmptyHint: 'Danh sách sinh viên do quản trị viên nhập từ file Excel.',
  studentsError: 'Không tải được danh sách sinh viên',
  faceHint:
    'Màn hình này chỉ hiện TRẠNG THÁI hồ sơ. Không có ảnh, không có dữ liệu sinh trắc, không có nút tải ảnh lên (RBAC 4.2).',

  // --- Tab buoi diem danh ---
  openedAt: 'Mở lúc',
  periods: 'Số tiết',
  status: 'Trạng thái',
  present: 'Có mặt',
  absent: 'Vắng',
  byFace: 'Khuôn mặt',
  byManual: 'Thủ công',
  presenceTracking: 'Ra/vào',
  presenceOn: 'Bật',
  presenceOff: 'Tắt',
  lecturerName: 'Giảng viên mở buổi',
  /** Loi vao S-25 tu lich su buoi. */
  reviewSession: 'Xác nhận buổi',
  viewSession: 'Xem kết quả',
  sessionsEmpty: 'Lớp chưa có buổi điểm danh nào.',
  sessionsEmptyHint: 'Mở buổi đầu tiên để bắt đầu ghi nhận chuyên cần.',
  sessionsError: 'Không tải được lịch sử buổi điểm danh',

  notFoundTitle: 'Không tìm thấy lớp học phần',
  notFoundDesc:
    'Lớp này không nằm trong danh sách bạn được phân công, hoặc mã lớp trên đường dẫn không đúng.',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',

  /**
   * Ten GV mo buoi chup lai tai thoi diem mo, khong doc qua phan cong hien tai.
   * Cau nay de GV khong ngac nhien khi thay ten nguoi khac o buoi cu.
   */
  lecturerSnapshotHint:
    'Tên giảng viên là người đã mở buổi tại thời điểm đó, không đổi theo phân công hiện tại.',
} as const;

/** S-22 — Mo buoi diem danh. */
export const OPEN_SESSION_LABEL = {
  pageTitle: 'Mở buổi điểm danh',
  pageDescription: 'Tạo một buổi mới cho lớp bạn phụ trách',

  classSection: 'Lớp học phần',
  classSectionPlaceholder: 'Chọn lớp học phần',
  classSectionRequired: 'Chọn một lớp học phần',

  periods: 'Số tiết của buổi',
  periodsHint: 'Từ 3 đến 5 tiết. Số tiết vắng của sinh viên sẽ tính trong phạm vi này (BR-08).',

  presenceTracking: 'Theo dõi ra/vào',
  presenceTrackingHint:
    'Mặc định tắt (BR-25). Khi bật, hệ thống ghi thời điểm ra/vào để ƯỚC TÍNH thời lượng có mặt — không tự quy đổi thành số tiết vắng.',

  roomId: 'Phòng học',
  roomIdPlaceholder: 'Chọn phòng học',
  roomIdHint: 'Phòng phải đã được cấu hình vạch ảo ở màn hình Cấu hình camera.',
  roomNotConfigured: 'chưa cấu hình vạch ảo',
  roomsError: 'Không tải được danh sách phòng',
  roomIdRequired: 'Chọn phòng học khi bật theo dõi ra/vào',

  submit: 'Mở buổi điểm danh',
  cancel: 'Hủy',
  /**
   * Duong quay lai o dau trang goi TEN NOI DEN, khong goi la "Huy".
   * Truoc do ca duong dan nay lan nut duoi form deu ghi "Huy" nhung di hai noi
   * khac nhau — cung mot chu, hai hanh vi, la mot cau do khong can thiet.
   */
  backToClass: 'Chi tiết lớp',
  backToList: 'Lớp phụ trách',

  successTitle: 'Đã mở buổi điểm danh',
  successDesc: 'Chuyển sang phiên nhận diện.',

  /**
   * Tieu de TRUNG TINH cho moi loi may chu tra ve khi mo buoi.
   *
   * Truoc day o day ghi cung "Lop nay dang co mot buoi chua dong" (BR-02). Nhung
   * endpoint con tu choi vi ly do khac — phong chua cau hinh vach ao (A.11) —
   * va khi do tieu de noi NGUOC lai noi dung ngay ben duoi no. Tieu de khong
   * duoc doan ly do; ly do la viec cua thong diep may chu.
   */
  submitErrorTitle: 'Không mở được buổi điểm danh',

  noClassTitle: 'Bạn chưa được phân công lớp nào',
  noClassDesc: 'Không có lớp học phần nào để mở buổi điểm danh.',
  errorTitle: 'Không tải được danh sách lớp',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-29 — Dang ky khuon mat (UC-14, UC-18). */
export const ENROLLMENT_LABEL = {
  pageTitle: 'Đăng ký khuôn mặt',
  pageDescription: 'Giám sát sinh viên đăng ký lần đầu hoặc đăng ký lại',

  classSection: 'Lớp học phần',
  classSectionPlaceholder: 'Chọn lớp học phần',
  pickClassHint: 'Chọn một lớp để xem danh sách sinh viên.',

  studentCode: 'MSSV',
  fullName: 'Họ và tên',
  faceStatus: 'Hồ sơ khuôn mặt',
  consent: 'Đồng ý',
  consentYes: 'Đã đồng ý',
  consentNo: 'Chưa đồng ý',

  enroll: 'Đăng ký',
  reEnroll: 'Đăng ký lại',
  selected: 'Đang chọn',
  blockedNoConsent: 'Chưa đồng ý (BR-11)',
  blockedDisabled: 'Liên hệ quản trị viên',

  pickStudentTitle: 'Chưa chọn sinh viên',
  pickStudentHint: 'Chọn một sinh viên ở danh sách để bắt đầu.',

  /** BR-14 — ba buoc, dung thu tu cua UC-14. */
  steps: 'Đối chiếu thẻ sinh viên với người trước camera · Chụp · Xác nhận',

  capture: 'Chụp ảnh',
  recapture: 'Chụp lại',
  qualityPass: (q: string) => `Ảnh đạt yêu cầu · chất lượng ${q}`,
  qualityFail: (q: string) => `Ảnh chưa đạt · chất lượng ${q}`,

  dupTitle: 'Khuôn mặt rất giống một hồ sơ đã có',
  dupSameClass: (ten: string, mssv: string, sim: string) =>
    `Giống hồ sơ của ${ten} (${mssv}), cùng lớp, độ tương đồng ${sim}. Kiểm tra kỹ thẻ sinh viên trước khi xác nhận.`,
  /** RBAC 4.2 — GV khong duoc xem SV lop khac, nen noi ro VI SAO khong co ten. */
  dupOtherClass: (sim: string) =>
    `Giống hồ sơ của một sinh viên ở lớp khác, độ tương đồng ${sim}. Không hiển thị danh tính vì bạn không phụ trách lớp đó. Kiểm tra kỹ thẻ sinh viên trước khi xác nhận.`,

  /** BR-14 — xac minh CA anh se vao ho so, khong chi nguoi dang dung truoc may. */
  verifyCheckbox: (ten: string, mssv: string) =>
    `Tôi đã đối chiếu ảnh vừa chụp và người đứng trước camera với thẻ sinh viên của ${ten} (${mssv}).`,
  previewCaption: 'Ảnh vừa chụp — đây là ảnh sẽ đi vào hồ sơ',
  previewAlt: (ten: string) => `Ảnh vừa chụp của ${ten}`,
  cancel: 'Hủy',
  confirm: 'Xác nhận kích hoạt',
  confirmNeedCapture: 'Chụp một ảnh đạt yêu cầu trước khi xác nhận.',

  doneTitle: (ten: string) => `Đã kích hoạt hồ sơ khuôn mặt cho ${ten}`,
  doneHint: 'Sinh viên có thể điểm danh bằng khuôn mặt từ buổi tiếp theo.',
  pickAnother: 'Chọn sinh viên khác',

  noClassTitle: 'Bạn chưa được phân công lớp nào',
  noClassDesc: 'Không có sinh viên nào để đăng ký khuôn mặt.',
  studentsEmpty: 'Lớp chưa có sinh viên nào.',
  errorTitle: 'Không tải được dữ liệu',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',

  /** CLAUDE.md muc 8 + BR-18 — noi thang ra, khong de GV tim nut tai anh len. */
  noUploadNote:
    'Ảnh chỉ được chụp trực tiếp qua webcam khi có giảng viên giám sát. Hệ thống không nhận ảnh tải lên (BR-18).',
} as const;

/**
 * S-23 — Phien nhan dien. Banner noi voi SINH VIEN, xung "ban" (dac ta muc 7).
 * Ngan, doc duoc trong mot cai liec, tu khoang cach 1,5-2 m.
 */
export const RECOGNITION_LABEL = {
  bannerIdle: 'Mời bạn tiếp theo đứng vào khung',
  bannerMultiple: 'Mỗi lượt một bạn thôi nhé',
  bannerLow: 'Chưa nhận ra bạn — nhìn thẳng vào camera',
  bannerNotInClass: 'Bạn không có trong danh sách lớp này. Gặp giảng viên nhé',
  bannerGreeting: 'Chào',
  challengeBlink: 'hãy chớp mắt',
  challengeLeft: 'quay đầu sang trái',
  challengeRight: 'quay đầu sang phải',
  bannerLiveness: 'Chưa xác minh được. Thử lại nhé',
  bannerAccepted: 'Đã điểm danh',
  bannerAlready: (gio: string) => `đã điểm danh lúc ${gio}`,
  bannerPaused: 'Đang tạm dừng',
  bannerLocked: 'Buổi điểm danh đã kết thúc',
  bannerOffline: 'Mất kết nối, đang thử lại',

  recentTitle: '5 lượt gần nhất',
  recentEmpty: 'Chưa có ai',

  attended: 'Đã điểm danh',
  notYet: 'Chưa điểm danh',
  sourceFace: 'Khuôn mặt',
  sourceManual: 'Thủ công',
  /** Bam vao mot SV chua diem danh la mo luon modal thu cong (muc 10). */
  pickToManual: 'Bấm vào tên để điểm danh thủ công',

  pause: 'Tạm dừng',
  resume: 'Tiếp tục',
  spaceHint: 'Phím Space',
  manual: 'Điểm danh thủ công',
  soundOn: 'Âm thanh: bật',
  soundOff: 'Âm thanh: tắt',
  end: 'Kết thúc phiên',

  manualTitle: 'Điểm danh thủ công',
  manualStudent: 'Sinh viên',
  manualStudentPlaceholder: 'Chọn sinh viên chưa điểm danh',
  manualReasonLabel: 'Nguyên nhân',
  manualHint: 'Bắt buộc chọn nguyên nhân và nhập lý do (BR-06). Bản ghi sẽ mang nhãn "Thủ công".',
  manualOk: 'Ghi nhận',

  /** Nguyen van, chot 24/09/2026. */
  endTitle: 'Kết thúc phiên nhận diện?',
  endContent:
    'Sau khi kết thúc, camera dừng nhận diện. Sinh viên đến muộn sẽ được điểm danh thủ công ở màn hình xác nhận buổi.',
  endOk: 'Kết thúc phiên',

  lockedHint: 'Buổi này không còn mở, camera không bật. Rà soát và xác nhận ở màn hình xác nhận buổi.',
  goReview: 'Sang màn hình xác nhận buổi',
  errorTitle: 'Không tải được buổi điểm danh',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-25 — Dong & xac nhan buoi (UC-11, UC-12). Noi voi GIANG VIEN, man hinh rieng. */
export const REVIEW_LABEL = {
  pageTitle: (code: string) => `Xác nhận buổi · ${code}`,
  backToClass: 'Chi tiết lớp',
  openedAt: 'Mở lúc',
  periods: 'Số tiết',

  present: 'Có mặt',
  absent: 'Vắng',
  byFace: 'Khuôn mặt',
  byManual: 'Thủ công',

  // --- Buoi con MO ---
  openTitle: 'Buổi vẫn đang mở',
  openDesc: 'Kết thúc phiên nhận diện trước khi xác nhận. Bảng dưới đây là kết quả tạm thời.',
  goRecognition: 'Về phiên nhận diện',
  end: 'Kết thúc phiên',

  // --- Buoi DA DONG, chua xac nhan ---
  closedTitle: 'Rà soát và nhập số tiết vắng',
  closedDesc:
    'Số tiết vắng điền sẵn: vắng = đủ số tiết của buổi, có mặt = 0. Sinh viên đến muộn hay về sớm: bạn tự nhập số tiết (BR-08). Hệ thống không tự quy đổi thời lượng có mặt thành số tiết vắng.',
  excusedHint: 'Vắng có phép vẫn tính vào tổng tiết vắng và vào ngưỡng (BR-10).',
  manual: 'Điểm danh thủ công',
  manualHint: 'Sinh viên đến muộn sau khi kết thúc phiên',
  manualStudentPlaceholder: 'Chọn sinh viên đang vắng',
  confirm: 'Xác nhận buổi',
  confirmTitle: 'Xác nhận kết quả buổi này?',
  confirmSummary: 'Kết quả sẽ được chốt:',
  confirmAfter: 'Sau khi xác nhận, mọi thay đổi đều bắt buộc có lý do và được lưu lịch sử (BR-07).',
  confirmFailTitle: 'Chưa xác nhận được buổi',
  totalAbsentPeriods: 'Tổng số tiết vắng',

  // --- Buoi DA XAC NHAN ---
  confirmedTitle: (luc: string) => `Buổi đã được xác nhận lúc ${luc}`,
  confirmedDesc: 'Mọi lần sửa đều bắt buộc có lý do, lưu người sửa và thời điểm (BR-07).',

  // --- Cot bang ---
  studentCode: 'MSSV',
  fullName: 'Họ và tên',
  status: 'Trạng thái',
  source: 'Nguồn',
  recordedAt: 'Ghi nhận lúc',
  /** BR-29 — "uoc tinh" nam ngay trong tieu de cot, khong bao gio tach roi con so. */
  presence: 'Thời lượng có mặt (ước tính)',
  presenceValue: (phut: number) => `~${phut} phút`,
  presenceCorrected: (n: number) => `${n} sự kiện đã hiệu chỉnh`,
  presenceNone: 'Không ghi nhận ra/vào',
  presenceError: 'Không tải được thời lượng ước tính.',
  presenceRetry: 'Thử lại',
  /** BR-24 — chi la can cu cho GV doc, khong dien san so tiet vang. */
  presenceHint:
    'Thời lượng có mặt chỉ là căn cứ để bạn đọc. Hệ thống không dùng nó để điền số tiết vắng (BR-24).',
  absentPeriods: 'Số tiết vắng',
  excused: 'Có phép',
  excusedYes: 'Có phép',
  actions: '',
  edit: 'Sửa',
  history: 'Lịch sử',
  corrected: 'Đã sửa',
  notRecorded: 'Chưa ghi nhận',

  // --- Modal sua ---
  editTitle: (ten: string) => `Sửa kết quả · ${ten}`,
  editHint: 'Buổi đã xác nhận. Lý do, người sửa và thời điểm sẽ được lưu vào lịch sử (BR-07).',
  editToManual:
    'Chuyển sang Có mặt: bản ghi sẽ mang nhãn "Thủ công" với nguyên nhân bạn chọn, như điểm danh thủ công (BR-06).',
  editManualReasonLabel: 'Nguyên nhân',
  editFaceHint:
    'Bản ghi này do hệ thống nhận diện ghi. Chọn vì sao sửa — "Hệ thống nhận nhầm người" được thống kê riêng là ca nhận nhầm.',
  editFaceKindLabel: 'Vì sao sửa?',
  editFaceKindPlaceholder: 'Chọn vì sao sửa',
  editNoChange: 'Chưa thay đổi trường nào.',
  editOk: 'Lưu thay đổi',
  editDone: 'Đã lưu thay đổi',
  editFailTitle: 'Chưa lưu được thay đổi',

  // --- Lich su ---
  historyTitle: (ten: string) => `Lịch sử thay đổi · ${ten}`,
  historyEmpty: 'Bản ghi này chưa được sửa lần nào.',
  historyError: 'Không tải được lịch sử thay đổi',
  historyBy: (ten: string) => `bởi ${ten}`,
  historyReason: 'Lý do',
  historyFaceKind: 'Vì sao sửa',
  fieldLabel: {
    status: 'Trạng thái',
    source: 'Nguồn',
    absentPeriods: 'Số tiết vắng',
    excused: 'Có phép',
    manualReason: 'Nguyên nhân',
  } as Record<string, string>,
  valueNone: 'Chưa điểm danh',
  valueYes: 'Có',
  valueNo: 'Không',

  empty: 'Buổi này chưa có sinh viên nào.',
  emptyHint: 'Danh sách sinh viên do quản trị viên nhập từ file Excel.',
  errorTitle: 'Không tải được buổi điểm danh',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-30 — Cau hinh camera & vach ao (UC-20, file 02 muc 3.2). */
export const CAMERA_CONFIG_LABEL = {
  pageTitle: 'Cấu hình camera & vạch ảo',
  pageDescription:
    'Mỗi phòng một camera hướng ra cửa. Vạch ảo quyết định khi nào hệ thống ghi sinh viên vào hay ra phòng.',

  roomId: 'Phòng',
  roomIdPlaceholder: 'Chọn phòng học',
  notConfigured: 'chưa cấu hình',
  roomsError: 'Không tải được danh sách phòng',
  pickTitle: 'Chưa chọn phòng',
  pickHint: 'Chọn một phòng để xem hoặc tạo cấu hình. Phòng chưa cấu hình thì chưa mở được buổi có theo dõi ra/vào (S-22).',

  newTitle: (phong: string) => `Phòng ${phong} chưa có cấu hình`,
  newDesc:
    'Vẽ vạch ảo và lưu để tạo mới. Chưa có cấu hình thì chưa mở được buổi có theo dõi ra/vào ở phòng này.',

  lineLabel: 'Vạch ảo',
  editorLabel: 'Khung vẽ vạch ảo',
  /** Chot 25/09/2026 — chua co endpoint anh chup camera; xem TODO backend. */
  noSnapshot: 'Hình camera sẽ hiện khi nối backend.',
  editorHint:
    'Kéo hai đầu mút A, B cho vạch nằm ngang khung cửa. Hoặc bấm Tab vào một đầu mút rồi dùng phím mũi tên (giữ Shift để đi nhanh).',
  handleLabel: (ten: string, x: number, y: number) =>
    `Đầu mút ${ten}, x ${x.toFixed(2)}, y ${y.toFixed(2)}. Dùng phím mũi tên để di chuyển.`,
  insideRegion: 'Trong phòng',
  outsideRegion: 'Ngoài phòng',
  enterArrow: 'Vào',
  lineError: {
    TOO_SHORT: 'Vạch quá ngắn — kéo dài ít nhất 15% khung hình để một bước chân không cắt vạch hai lần.',
    TOO_STEEP:
      'Vạch dốc quá 45 độ — "phía trên / phía dưới" không còn xác định được. Đặt camera để khung cửa nằm ngang trong hình.',
  } as Record<string, string>,

  cameraSource: 'Nguồn camera',
  cameraSourcePlaceholder: 'rtsp://… hoặc số thiết bị, ví dụ 0',
  cameraSourceHint: 'Địa chỉ luồng camera hướng cửa mà máy chủ đọc. Không ghi mật khẩu vào đây.',
  cameraSourceRequired: 'Nhập nguồn camera',

  insideSide: 'Phía trong phòng',
  insideSideHint: 'Mũi tên "Vào" trên khung vẽ chỉ về phía này. Cắt vạch theo chiều mũi tên là VÀO, ngược lại là RA.',

  awayAlert: 'Cảnh báo rời phòng',
  awayAlertHint: 'Nhắc bạn khi một sinh viên ra khỏi phòng quá số phút này (UC-25). Chỉ là nhắc, không tự ghi vắng.',
  awayAlertOff: 'Đang tắt',
  awayAlertInvalid: 'Từ 1 đến 240 phút',
  minutes: 'phút',

  noticeBr27: 'Dán thông báo "Phòng có theo dõi ra/vào" tại cửa trước khi bật theo dõi (BR-27).',
  noticeBr26: 'Hệ thống không lưu hình ảnh hay video — chỉ lưu sự kiện vào/ra và thời điểm (BR-26).',

  save: 'Lưu cấu hình',
  create: 'Tạo cấu hình',
  saved: (phong: string) => `Đã lưu cấu hình phòng ${phong}`,
  saveFailed: 'Chưa lưu được cấu hình',
  createdBy: (ten: string) => `Cấu hình lần cuối bởi ${ten}`,

  errorTitle: 'Không tải được cấu hình phòng',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-31 — Thong ke & bao cao (UC-13, A.6.3). */
export const REPORT_LABEL = {
  pageTitle: 'Thống kê & báo cáo',
  pageDescription: 'Chuyên cần theo lớp, tính trên các buổi đã xác nhận',
  classSection: 'Lớp học phần',
  classSectionPlaceholder: 'Chọn lớp học phần',
  pickTitle: 'Chưa chọn lớp',
  pickHint: 'Chọn một lớp bạn phụ trách để xem thống kê.',
  export: 'Xuất file',
  exportFailed: 'Chưa xuất được file',

  manualRate: 'Tỷ lệ thủ công (NFR-01)',
  manualRateHint: (m: number, t: number) => `${m} / ${t} lượt sinh viên–buổi có tham gia điểm danh`,
  manualRateNote: '20% là tín hiệu cần phân tích, không tự kết luận.',
  falseAccept: 'Ca "nhận nhầm người" GV phát hiện',
  falseAcceptHint: 'Chỉ đếm ca giảng viên phát hiện và sửa. Ca không ai phát hiện không nằm ở đây.',
  generatedAt: 'Tính lúc',

  byReasonTitle: 'Nguyên nhân điểm danh thủ công',
  reason: 'Nguyên nhân',
  count: 'Số lượt',

  rowsTitle: 'Chuyên cần từng sinh viên',
  rowsHint: (t: number, p: number) =>
    `Tỷ lệ vắng tính trên tổng ${t} tiết của học phần. Ngưỡng ${p}% chỉ để cảnh báo, hệ thống không kết luận điều kiện dự thi (BR-09). Vắng có phép vẫn tính vào ngưỡng (BR-10).`,
  studentCode: 'MSSV',
  fullName: 'Họ và tên',
  sessions: 'Số buổi',
  present: 'Có mặt',
  absent: 'Vắng',
  absentPeriods: 'Tiết vắng',
  excused: (n: number) => `${n} có phép`,
  percent: 'Tỷ lệ vắng',
  warning: 'Cảnh báo',
  byFace: 'Khuôn mặt',
  byManual: 'Thủ công',

  empty: 'Lớp này chưa có buổi nào được xác nhận.',
  emptyHint: 'Số liệu chỉ có sau khi bạn xác nhận buổi ở màn hình Đóng & xác nhận buổi.',
  errorTitle: 'Không tải được báo cáo',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-27 — Timeline ra/vao (UC-22, UC-23). Ban toi gian: timeline chi xem, sua o bang. */
export const PRESENCE_LABEL = {
  pageTitle: 'Timeline ra/vào',
  pageDescription: 'Khoảng thời gian sinh viên ở trong phòng, ghi từ camera cửa',
  classSection: 'Lớp học phần',
  classPlaceholder: 'Chọn lớp',
  session: 'Buổi có theo dõi',
  sessionPlaceholder: 'Chọn buổi',
  noTrackedSession: 'Lớp này chưa có buổi nào bật theo dõi ra/vào',
  pickTitle: 'Chưa chọn buổi',
  pickHint: 'Chọn lớp rồi chọn một buổi có bật theo dõi ra/vào, hoặc buổi đang mở.',
  openTag: 'đang mở',

  /** UC-21 — bat/tat giua buoi (Phu luc A.11). */
  trackingTitle: 'Theo dõi ra/vào trong buổi đang mở',
  trackingOn: 'Đang bật',
  trackingOff: 'Đang tắt',
  trackingRoom: 'Phòng',
  trackingRoomPlaceholder: 'Chọn phòng đã cấu hình vạch ảo',
  trackingHint:
    'Bật: chỉ tính từ lúc bật, không tính ngược về đầu buổi. Tắt: các khoảng đang mở đóng ngay tại lúc tắt (A.11). Nhớ dán thông báo tại cửa (BR-27).',
  trackingOffTitle: 'Tắt theo dõi ra/vào?',
  trackingOffContent:
    'Các khoảng "trong phòng" đang mở sẽ đóng ngay tại thời điểm này. Bật lại sau thì chỉ tính từ lúc bật lại.',
  trackingOffOk: 'Tắt theo dõi',
  trackingDoneOn: 'Đã bật theo dõi ra/vào',
  trackingDoneOff: 'Đã tắt theo dõi ra/vào',
  trackingFailed: 'Chưa đổi được trạng thái theo dõi',

  timelineTitle: 'Timeline',
  estimatedNote:
    'Thời lượng là ƯỚC TÍNH từ camera cửa, kèm số sự kiện đã hiệu chỉnh (BR-29). Không tự quy đổi thành số tiết vắng (BR-24).',
  unidentified: (n: number) =>
    `${n} lượt đi qua cửa không nhận ra được ai — hệ thống chỉ đếm, không lưu danh tính (BR-23).`,
  minutes: (phut: number) => `~${phut} phút`,
  corrected: (n: number) => `${n} hiệu chỉnh`,
  inside: 'Trong phòng',

  eventsTitle: 'Sự kiện ra/vào',
  time: 'Thời điểm',
  student: 'Sinh viên',
  unknownStudent: 'Không nhận ra',
  type: 'Loại',
  origin: 'Nguồn',
  confidence: 'Độ tin cậy',
  correctedTag: 'Đã hiệu chỉnh',
  edit: 'Sửa',
  history: 'Lịch sử',

  editTitle: 'Hiệu chỉnh sự kiện ra/vào',
  editHint: 'Mọi hiệu chỉnh lưu giá trị cũ → mới, lý do, người sửa và thời điểm (BR-28). Timeline sẽ được tính lại.',
  editOk: 'Lưu hiệu chỉnh',
  editDone: 'Đã lưu hiệu chỉnh',
  editFailed: 'Chưa lưu được hiệu chỉnh',
  editNoChange: 'Chưa thay đổi gì.',
  historyTitle: 'Lịch sử hiệu chỉnh',
  historyEmpty: 'Sự kiện này chưa được hiệu chỉnh.',
  fieldLabel: { eventType: 'Loại', occurredAt: 'Thời điểm' } as Record<string, string>,

  empty: 'Buổi này chưa ghi nhận sự kiện ra/vào nào.',
  errorTitle: 'Không tải được dữ liệu ra/vào',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
