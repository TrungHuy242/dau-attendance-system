"""Module models của ứng dụng."""

from app.models.audit_log import AuditLog
from app.models.event import Event
from app.models.face_profile import (
    FaceChallenge,
    FaceConsent,
    FaceProfile,
    FaceVerification,
    LivenessToken,
)
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_MATCHED,
    IDENTITY_VERIFICATION_STATUS_MISMATCHED,
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.registration import Registration
from app.models.registration_request import RegistrationRequest
from app.models.session import AttendanceChange, AttendanceRecord, CheckinSession
from app.models.user import User
from app.models.verification_code import EmailVerificationCode

__all__ = [
    "User",
    "EmailVerificationCode",
    "AuditLog",
    "Event",
    "Registration",
    "RegistrationRequest",
    "CheckinSession",
    "AttendanceRecord",
    "AttendanceChange",
    "FaceProfile",
    "FaceConsent",
    "FaceVerification",
    "FaceChallenge",
    "LivenessToken",
    "IdentityVerification",
    "IDENTITY_VERIFICATION_STATUS_PENDING",
    "IDENTITY_VERIFICATION_STATUS_MATCHED",
    "IDENTITY_VERIFICATION_STATUS_MISMATCHED",
]

