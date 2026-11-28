"""N12 (28/11/2026): lý do chữ của check-in / check-out / vào lại THỦ CÔNG là tùy chọn — nguyên nhân vẫn bắt buộc.

Đi đúng đường màn hình (CLAUDE.md mục 12): danh sách điểm danh của phiên -> lấy participantId từ phản hồi -> check-in
thủ công không ghi lý do -> check-out thủ công không ghi lý do -> dòng thời gian lấy recordId từ chính phản hồi.
"""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.audit_log import ACTION_ATTENDANCE_MANUAL, ACTION_ATTENDANCE_MOVEMENT_MANUAL, AuditLog
from tests.test_recognize import (
    FakeFaceEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401 — fixture dùng lại
    setup_event_va_session,
)


def test_thu_cong_khong_ghi_ly_do_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    organizer, _, _, _, session_id = setup_event_va_session(session_test)
    headers = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=organizer.email)}"}

    # 1. Màn check-in lấy danh sách điểm danh -> chọn một người CHƯA check-in, lấy id từ phản hồi
    ds = client.get(f"/api/sessions/{session_id}/attendance", headers=headers)
    assert ds.status_code == 200
    chua = [r for r in ds.json() if r["status"] != "PRESENT"]
    assert chua, "phải có người chưa check-in để thử"
    pid = chua[0]["participantId"]

    # 2. Check-in thủ công: chỉ chọn nguyên nhân, KHÔNG có reasonNote -> được ghi
    vao = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": pid, "manualReason": "CAMERA_ERROR"},
        headers=headers,
    )
    assert vao.status_code in (200, 201), vao.text
    ban_ghi = vao.json()
    assert ban_ghi["source"] == "MANUAL"
    assert ban_ghi["manualReason"] == "CAMERA_ERROR"
    assert ban_ghi["reasonNote"] is None

    # 3. Check-out thủ công, lý do để chuỗi rỗng -> cũng được ghi
    ra = client.post(
        f"/api/sessions/{session_id}/attendance/manual-movement",
        json={"participantId": pid, "direction": "OUT", "manualReason": "FORGOT_CHECKOUT", "reasonNote": "  "},
        headers=headers,
    )
    assert ra.status_code in (200, 201), ra.text

    # 4. Dòng thời gian theo recordId lấy từ phản hồi ở bước 2: lượt Ra thủ công, ghi chú rỗng = null
    dong = client.get(f"/api/attendance/{ban_ghi['id']}/movements", headers=headers)
    assert dong.status_code == 200
    luot = dong.json()
    assert [m["direction"] for m in luot] == ["IN", "OUT"]
    assert luot[1]["source"] == "MANUAL" and luot[1]["reasonNote"] is None

    # 5. Nguyên nhân vẫn bắt buộc
    thieu = client.post(
        f"/api/sessions/{session_id}/attendance/manual-movement",
        json={"participantId": pid, "direction": "IN"},
        headers=headers,
    )
    assert thieu.status_code == 400
    assert set(thieu.json()["details"].keys()) == {"manualReason"}

    # 6. Nhật ký không bao giờ trống lý do: dùng tên nguyên nhân thay cho ghi chú
    with session_test() as db:
        nk = {
            a.action: a.reason
            for a in db.query(AuditLog).filter(
                AuditLog.action.in_([ACTION_ATTENDANCE_MANUAL, ACTION_ATTENDANCE_MOVEMENT_MANUAL])
            )
        }
    assert nk[ACTION_ATTENDANCE_MANUAL] == "Lỗi camera"
    assert nk[ACTION_ATTENDANCE_MOVEMENT_MANUAL] == "Quên check-out"
