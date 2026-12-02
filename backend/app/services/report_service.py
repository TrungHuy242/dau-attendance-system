"""Service tạo báo cáo sự kiện và xuất danh sách CSV (Chức năng 14 - UC-18, BR-20, BR-21)."""

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.core.constants import (
    ATTENDANCE_SOURCE_LABEL,
    ATTENDANCE_STATUS_LABEL,
    MANUAL_REASON_LABEL,
)
from app.core.time import utcnow
from app.models.event import Event
from app.models.registration import Registration
from app.models.session import (
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    ALL_MANUAL_REASONS,
    AttendanceChange,
    AttendanceRecord,
    CheckinSession,
    FACE_CORRECTION_MISIDENTIFIED,
)
from app.models.user import User
from app.models.station import CheckinStation
from app.schemas.report import (
    MovementLogRow,
    EventFlowBucket,
    EventFlowResponse,
    EventReportResponse,
    EventReportRow,
    EventReportSummary,
)
from app.services.ra_vao import dong_thoi_gian, tom_tat_ra_vao
from app.services.session_service import tu_dong_dong_phien


VN_TZ = timezone(timedelta(hours=7))


def tinh_bao_cao(db: Session, event: Event) -> EventReportResponse:
    """Tính toán số liệu báo cáo của một sự kiện (hàm tính duy nhất, dùng chung cho API và xuất file).
    
    Quy tắc nghiệp vụ:
    - Lấy phiên của sự kiện (có thể chưa có). Có phiên thì gọi tu_dong_dong_phien trước.
    - Danh sách dòng: các bản ghi điểm danh của phiên, join users, sắp theo họ tên tăng dần.
    - Số liệu:
      + registeredCount = số dòng registrations của sự kiện.
      + presentCount = số bản ghi PRESENT; absentCount = số bản ghi ABSENT.
      + byFace / byManual = trong số bản ghi PRESENT, có source là FACE / MANUAL.
      + Tỷ lệ thủ công (BR-21): đơn vị là cặp (người, sự kiện), mỗi cặp đếm đúng một lần.
        totalParticipations = presentCount; manualParticipations = byManual;
        manualRatePercent = manual / total * 100, làm tròn 2 chữ số thập phân; total = 0 thì trả 0.
        Người đăng ký mà không đến không vào mẫu số (mẫu số là presentCount, không phải registeredCount).
      + manualByReason: đếm bản ghi PRESENT + MANUAL theo manual_reason, trả đủ cả 6 khóa của
        MANUAL_REASON, kể cả khóa bằng 0, vì frontend vẽ biểu đồ theo đủ 6 nguyên nhân.
      + faceFalseAcceptCount: số dòng attendance_changes thuộc các bản ghi của phiên, có field = 'status'
        và face_correction_kind = 'MISIDENTIFIED'. Đây là số lần người quản lý phát hiện AI nhận nhầm
        người và sửa lại (chức năng 9). Ghi chú: chỉ là số đã được phát hiện, những lần nhận nhầm
        không ai thấy thì không nằm trong số này.
      + BR-20: bản ghi thủ công hoặc đã sửa không được tính là AI nhận đúng. Con số này chỉ đếm,
        không tính "tỷ lệ nhận đúng".
      + sessionStatus = trạng thái phiên, hoặc null nếu chưa có phiên.
      + generatedAt = utcnow().
    - Sự kiện chưa có phiên -> mọi số đếm bằng 0, manualByReason đủ 6 khóa bằng 0, rows = [].
    """
    now = utcnow()

    # 1. Số người đăng ký sự kiện
    registered_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.event_id == event.id)
        .scalar()
        or 0
    )

    # 2. Lấy phiên check-in của sự kiện
    session = (
        db.query(CheckinSession)
        .filter(CheckinSession.event_id == event.id)
        .first()
    )

    # Khởi tạo từ điển manualByReason luôn có đủ 6 khóa bằng 0
    manual_by_reason: Dict[str, int] = {reason: 0 for reason in ALL_MANUAL_REASONS}

    # Trường hợp 1: Sự kiện chưa có phiên check-in
    if not session:
        summary = EventReportSummary(
            event_id=event.id,
            event_code=event.code,
            event_name=event.name,
            session_status=None,
            generated_at=now,
            registered_count=registered_count,
            present_count=0,
            absent_count=0,
            by_face=0,
            by_manual=0,
            total_participations=0,
            manual_participations=0,
            manual_rate_percent=0.0,
            manual_by_reason=manual_by_reason,
            face_false_accept_count=0,
            min_presence_percent=event.min_presence_percent,
        )
        return EventReportResponse(summary=summary, rows=[])

    # Trường hợp 2: Sự kiện đã có phiên -> tự động đóng phiên nếu quá giờ kết thúc
    session = tu_dong_dong_phien(db, session)

    # Lấy danh sách điểm danh join với bảng users, sắp xếp theo họ tên tăng dần
    records = (
        db.query(AttendanceRecord, User)
        .join(User, AttendanceRecord.participant_id == User.id)
        .options(selectinload(AttendanceRecord.movements))
        .filter(AttendanceRecord.session_id == session.id)
        .order_by(User.full_name.asc(), AttendanceRecord.id.asc())
        .all()
    )

    rows: List[EventReportRow] = []
    present_count = 0
    absent_count = 0
    by_face = 0
    by_manual = 0
    # Ra / vào (docs/09 mục 5)
    inside_count = checked_out_count = early_leave_count = no_checkout_count = 0
    tong_co_mat_giay = 0
    du_thoi_luong: List[bool] = []

    for record, user in records:
        tt = tom_tat_ra_vao(record, list(record.movements), event, session.status, now, session.checkout_enabled)
        if record.status == ATTENDANCE_STATUS_PRESENT:
            if tt.inside:
                inside_count += 1
            else:
                checked_out_count += 1
            early_leave_count += int(tt.early_leave)
            no_checkout_count += int(tt.no_checkout)
            tong_co_mat_giay += tt.presence_seconds
            if tt.enough_presence is not None:
                du_thoi_luong.append(tt.enough_presence)
        if record.status == ATTENDANCE_STATUS_PRESENT:
            present_count += 1
            if record.source == ATTENDANCE_SOURCE_FACE:
                by_face += 1
            elif record.source == ATTENDANCE_SOURCE_MANUAL:
                by_manual += 1
                if record.manual_reason and record.manual_reason in manual_by_reason:
                    manual_by_reason[record.manual_reason] += 1
        elif record.status == ATTENDANCE_STATUS_ABSENT:
            absent_count += 1

        rows.append(
            EventReportRow(
                record_id=record.id,
                participant_id=user.id,
                full_name=user.full_name,
                organization=user.organization,
                student_code=user.student_code,
                status=record.status,
                source=record.source,
                manual_reason=record.manual_reason,
                recorded_at=record.recorded_at,
                last_out_at=tt.last_out_at,
                movement_count=tt.movement_count,
                presence_seconds=tt.presence_seconds,
                presence_estimated=tt.presence_estimated,
                early_leave=tt.early_leave,
                no_checkout=tt.no_checkout,
                enough_presence=tt.enough_presence,
            )
        )

    # Tỷ lệ thủ công (BR-21): đơn vị là cặp (người, sự kiện).
    # Mẫu số là presentCount (totalParticipations), người đăng ký mà không đến không vào mẫu số.
    total_participations = present_count
    manual_participations = by_manual
    manual_rate_percent = (
        round((manual_participations / total_participations) * 100, 2)
        if total_participations > 0
        else 0.0
    )

    # Đếm số ca AI nhận nhầm đã được phát hiện và sửa (BR-20, Chức năng 9)
    face_false_accept_count = (
        db.query(func.count(AttendanceChange.id))
        .join(AttendanceRecord, AttendanceChange.record_id == AttendanceRecord.id)
        .filter(
            AttendanceRecord.session_id == session.id,
            AttendanceChange.field == "status",
            AttendanceChange.face_correction_kind == FACE_CORRECTION_MISIDENTIFIED,
        )
        .scalar()
        or 0
    )

    summary = EventReportSummary(
        event_id=event.id,
        event_code=event.code,
        event_name=event.name,
        session_status=session.status,
        generated_at=now,
        registered_count=registered_count,
        present_count=present_count,
        absent_count=absent_count,
        by_face=by_face,
        by_manual=by_manual,
        total_participations=total_participations,
        manual_participations=manual_participations,
        manual_rate_percent=manual_rate_percent,
        manual_by_reason=manual_by_reason,
        face_false_accept_count=face_false_accept_count,
        inside_count=inside_count,
        checked_out_count=checked_out_count,
        early_leave_count=early_leave_count,
        no_checkout_count=no_checkout_count,
        checkout_enabled=session.checkout_enabled,
        avg_presence_seconds=tong_co_mat_giay // present_count if present_count else 0,
        min_presence_percent=event.min_presence_percent,
        enough_presence_count=sum(du_thoi_luong) if du_thoi_luong else None,
    )

    return EventReportResponse(summary=summary, rows=rows)


# Khoảng của biểu đồ lượt vào / ra. Sự kiện dài quá 12 giờ thì gộp theo giờ để không quá ~150 cột.
FLOW_BUCKET_MINUTES = 10
FLOW_BUCKET_MINUTES_DAI = 60
FLOW_KHOANG_DAI_GIO = 12


def _lam_tron_xuong(dt: datetime, phut: int) -> datetime:
    dt = dt.astimezone(timezone.utc).replace(second=0, microsecond=0)
    return dt - timedelta(minutes=dt.minute % phut)


def tinh_luong_ra_vao(db: Session, event: Event) -> EventFlowResponse:
    """Lượt vào / ra theo từng khoảng (docs/09 mục 5): lượt VÀO đầu (recorded_at) + mọi lượt sau, của người Có mặt.

    `inside` là số người đang ở trong ở CUỐI mỗi khoảng (cộng dồn VÀO +1, RA -1). Không có lượt nào -> rỗng.
    """
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if not session:
        return EventFlowResponse(bucket_minutes=FLOW_BUCKET_MINUTES, buckets=[])
    tu_dong_dong_phien(db, session)
    records = (
        db.query(AttendanceRecord)
        .options(selectinload(AttendanceRecord.movements))
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT)
        .all()
    )
    su_kien_luot = sorted(
        (luc, huong) for r in records for huong, luc in dong_thoi_gian(r, list(r.movements))
    )
    if not su_kien_luot:
        return EventFlowResponse(bucket_minutes=FLOW_BUCKET_MINUTES, buckets=[])

    dau = min(su_kien_luot[0][0], event.starts_at)
    cuoi = max(su_kien_luot[-1][0], min(event.ends_at, utcnow()))
    phut = FLOW_BUCKET_MINUTES_DAI if (cuoi - dau) > timedelta(hours=FLOW_KHOANG_DAI_GIO) else FLOW_BUCKET_MINUTES
    moc = _lam_tron_xuong(dau, phut)
    buoc = timedelta(minutes=phut)

    buckets: List[EventFlowBucket] = []
    i, dang_trong = 0, 0
    while moc <= cuoi:
        ket = moc + buoc
        vao = ra = 0
        while i < len(su_kien_luot) and su_kien_luot[i][0] < ket:
            if su_kien_luot[i][1] == MOVEMENT_DIRECTION_IN:
                vao += 1
            else:
                ra += 1
            i += 1
        dang_trong += vao - ra
        buckets.append(EventFlowBucket(start=moc, in_count=vao, out_count=ra, inside=dang_trong))
        moc = ket
    return EventFlowResponse(bucket_minutes=phut, buckets=buckets)


def _phut_co_mat(row: EventReportRow) -> str:
    if row.status != ATTENDANCE_STATUS_PRESENT:
        return ""
    return str(round(row.presence_seconds / 60))


def _ghi_chu_ra_vao(row: EventReportRow) -> str:
    """Nhãn ra / vào bằng chữ cho file xuất (docs/09 BR-64..BR-66)."""
    if row.status != ATTENDANCE_STATUS_PRESENT:
        return ""
    nhan: List[str] = []
    if row.early_leave:
        nhan.append("Về sớm")
    if row.no_checkout:
        nhan.append("Không ghi giờ ra")
    if row.enough_presence is True:
        nhan.append("Đủ thời lượng")
    elif row.enough_presence is False:
        nhan.append("Chưa đủ thời lượng")
    if row.presence_estimated:
        nhan.append("Thời gian có mặt là ước tính")
    return "; ".join(nhan)


def sanitize_csv_cell(value: Optional[str]) -> str:
    """Chống CSV injection (chèn công thức vào Excel).
    
    Ô văn bản do người dùng nhập (họ tên, đơn vị) mà bắt đầu bằng =, +, -, @,
    ký tự tab (\t) hoặc xuống dòng (\r) thì thêm dấu ' ở đầu.
    """
    if not value:
        return ""
    if value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def dinh_dang_gio_vn(dt: Optional[datetime]) -> str:
    """Định dạng thời gian theo giờ Việt Nam (UTC+7), dạng dd/MM/yyyy HH:mm; rỗng nếu None."""
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    dt_vn = dt.astimezone(VN_TZ)
    return dt_vn.strftime("%d/%m/%Y %H:%M")


def tao_file_csv_bao_cao(report: EventReportResponse, emails: Optional[Dict[str, str]] = None) -> str:
    """Tạo nội dung CSV từ kết quả báo cáo (mở đầu bằng BOM UTF-8 \\ufeff).
    
    Quy tắc định dạng:
    - Nếu emails is not None: Dòng tiêu đề có thêm Email ngay sau Họ tên.
    - Dòng tiêu đề: Họ tên,[Email,]Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc
    - Nhãn tiếng Việt lấy từ ATTENDANCE_*_LABEL trong app/core/constants.py
    - MSSV ghi dạng ="2100000001" để Excel giữ là chuỗi
    - Chống CSV injection cho họ tên, email (nếu có), đơn vị
    - Dùng csv.writer trong bộ nhớ qua io.StringIO
    """
    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")

    # Dòng tiêu đề
    headers = ["Họ tên"]
    if emails is not None:
        headers.append("Email")
    headers.extend([
        "Đơn vị",
        "MSSV",
        "Trạng thái",
        "Nguồn",
        "Nguyên nhân thủ công",
        "Ghi nhận lúc",
        "Giờ ra cuối",
        "Số lượt ra/vào",
        "Thời gian có mặt (phút)",
        "Ghi chú ra/vào",
    ])
    writer.writerow(headers)

    for row in report.rows:
        status_label = ATTENDANCE_STATUS_LABEL.get(row.status, row.status)
        source_label = ATTENDANCE_SOURCE_LABEL.get(row.source, "") if row.source else ""
        reason_label = MANUAL_REASON_LABEL.get(row.manual_reason, "") if row.manual_reason else ""
        mssv_str = f'="{row.student_code}"' if row.student_code else ""
        recorded_at_str = dinh_dang_gio_vn(row.recorded_at)

        row_data = [sanitize_csv_cell(row.full_name)]
        if emails is not None:
            row_data.append(sanitize_csv_cell(emails.get(row.participant_id, "")))
        row_data.extend([
            sanitize_csv_cell(row.organization),
            mssv_str,
            status_label,
            source_label,
            reason_label,
            recorded_at_str,
            dinh_dang_gio_vn(row.last_out_at),
            str(row.movement_count) if row.status == ATTENDANCE_STATUS_PRESENT else "",
            _phut_co_mat(row),
            _ghi_chu_ra_vao(row),
        ])
        writer.writerow(row_data)

    return "\ufeff" + output.getvalue()


def tao_file_csv_lien_he(db: Session, event: Event) -> str:
    """Tạo file CSV Danh sách liên hệ (những người có contact_consent = True).

    Cột: Họ tên, Email, Đơn vị, Loại tài khoản, Đồng ý lúc
    Loại tài khoản: Khách (users.is_guest) hoặc Tài khoản trường
    Đồng ý lúc: theo giờ Việt Nam qua dinh_dang_gio_vn
    Mọi cột chữ đi qua sanitize_csv_cell, kể cả email.
    Sắp theo contact_consented_at tăng dần.
    BOM UTF-8 ở đầu.
    """
    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")

    writer.writerow([
        "Họ tên",
        "Email",
        "Đơn vị",
        "Loại tài khoản",
        "Đồng ý lúc",
    ])

    regs = (
        db.query(Registration, User)
        .join(User, Registration.participant_id == User.id)
        .filter(
            Registration.event_id == event.id,
            Registration.contact_consent == True,
        )
        .order_by(Registration.contact_consented_at.asc(), Registration.id.asc())
        .all()
    )

    for reg, u in regs:
        loai_tk = "Khách" if u.is_guest else "Tài khoản trường"
        dong_y_luc = dinh_dang_gio_vn(reg.contact_consented_at)
        writer.writerow([
            sanitize_csv_cell(u.full_name),
            sanitize_csv_cell(u.email),
            sanitize_csv_cell(u.organization),
            sanitize_csv_cell(loai_tk),
            dong_y_luc,
        ])

    return "\ufeff" + output.getvalue()


MOVEMENT_DIRECTION_LABEL = {MOVEMENT_DIRECTION_IN: "Vào", MOVEMENT_DIRECTION_OUT: "Ra"}


def lay_luot_ra_vao(db: Session, event: Event) -> List[MovementLogRow]:
    """Mọi lượt vào / ra của người Có mặt, theo thời gian (docs/09 mục 5, 5b). Lượt đầu = lượt check-in.

    Dùng chung cho trang "Nhật ký ra/vào" (JSON) và file CSV "Lượt ra vào".
    """
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if not session:
        return []
    tu_dong_dong_phien(db, session)
    records = (
        db.query(AttendanceRecord, User)
        .join(User, AttendanceRecord.participant_id == User.id)
        .options(selectinload(AttendanceRecord.movements))
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT)
        .all()
    )
    ten_tram = {t.id: t.label for t in db.query(CheckinStation).filter(CheckinStation.session_id == session.id).all()}
    dong: List[MovementLogRow] = []
    for r, u in records:
        if r.recorded_at is None or r.source is None:
            continue
        chung = dict(record_id=r.id, participant_id=u.id, full_name=u.full_name, organization=u.organization)
        dong.append(MovementLogRow(
            **chung, direction=MOVEMENT_DIRECTION_IN, at=r.recorded_at, source=r.source, first_in=True,
            manual_reason=r.manual_reason, reason_note=r.reason_note,
        ))
        for m in r.movements:
            dong.append(MovementLogRow(
                **chung, direction=m.direction, at=m.at, source=m.source, first_in=False,
                station_label=ten_tram.get(m.station_id) if m.station_id else None,
                manual_reason=m.manual_reason, reason_note=m.reason_note, actor_name=m.actor_name,
            ))
    dong.sort(key=lambda x: (x.at, x.full_name))
    return dong


def tao_file_csv_luot_ra_vao(db: Session, event: Event) -> str:
    """CSV "Lượt ra vào" (docs/09 mục 5): mỗi lượt một dòng, theo thời gian. Lượt đầu = lượt check-in.

    Cột: Họ tên, Đơn vị, Hướng, Thời điểm, Nguồn, Trạm, Nguyên nhân thủ công, Lý do, Người ghi.
    Chỉ người Có mặt. Không email / SĐT / MSSV — file này để rà dòng người, không để liên hệ.
    """
    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(["Họ tên", "Đơn vị", "Hướng", "Thời điểm", "Nguồn", "Trạm", "Nguyên nhân thủ công", "Lý do", "Người ghi"])
    for x in lay_luot_ra_vao(db, event):
        nn = x.manual_reason
        writer.writerow([
            sanitize_csv_cell(x.full_name),
            sanitize_csv_cell(x.organization),
            MOVEMENT_DIRECTION_LABEL.get(x.direction, x.direction),
            dinh_dang_gio_vn(x.at),
            ATTENDANCE_SOURCE_LABEL.get(x.source, x.source),
            sanitize_csv_cell(x.station_label or ""),
            MANUAL_REASON_LABEL.get(nn, "Quên check-out" if nn == "FORGOT_CHECKOUT" else "") if nn else "",
            sanitize_csv_cell(x.reason_note or ""),
            sanitize_csv_cell(x.actor_name or ""),
        ])
    return "\ufeff" + output.getvalue()
