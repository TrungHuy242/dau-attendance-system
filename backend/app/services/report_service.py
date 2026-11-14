"""Service tạo báo cáo sự kiện và xuất danh sách CSV (Chức năng 14 - UC-18, BR-20, BR-21)."""

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.constants import (
    ATTENDANCE_SOURCE_LABEL,
    ATTENDANCE_STATUS_LABEL,
    MANUAL_REASON_LABEL,
)
from app.core.time import utcnow
from app.models.event import Event
from app.models.registration import Registration
from app.models.session import (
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
from app.schemas.report import EventReportResponse, EventReportRow, EventReportSummary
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
        )
        return EventReportResponse(summary=summary, rows=[])

    # Trường hợp 2: Sự kiện đã có phiên -> tự động đóng phiên nếu quá giờ kết thúc
    session = tu_dong_dong_phien(db, session)

    # Lấy danh sách điểm danh join với bảng users, sắp xếp theo họ tên tăng dần
    records = (
        db.query(AttendanceRecord, User)
        .join(User, AttendanceRecord.participant_id == User.id)
        .filter(AttendanceRecord.session_id == session.id)
        .order_by(User.full_name.asc(), AttendanceRecord.id.asc())
        .all()
    )

    rows: List[EventReportRow] = []
    present_count = 0
    absent_count = 0
    by_face = 0
    by_manual = 0

    for record, user in records:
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
                participant_id=user.id,
                full_name=user.full_name,
                organization=user.organization,
                student_code=user.student_code,
                status=record.status,
                source=record.source,
                manual_reason=record.manual_reason,
                recorded_at=record.recorded_at,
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
    )

    return EventReportResponse(summary=summary, rows=rows)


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
