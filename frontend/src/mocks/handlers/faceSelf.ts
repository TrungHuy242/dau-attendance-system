import { HttpResponse, http } from 'msw';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import {
  ENROLL_LIVENESS_OUTCOME,
  FACE_ENROLL_METHOD,
  FACE_VERIFICATION_REASON,
  UPLOAD_MAX_BYTES,
  UPLOAD_QUALITY_ISSUE_LABEL,
  type EnrollLivenessOutcome,
  type FaceEnrollMethod,
} from '@/shared/constants/face';
import { CHALLENGE_TYPE, type ChallengeType } from '@/shared/constants/recognition';
import { ROLE } from '@/shared/constants/roles';
import type { EnrollLivenessResponse, User } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, boChoXacMinh, datChoXacMinh, db, findFaceProfile } from '../db';
import {
  CHALLENGE_PERCEPTION,
  ENROLL_SCENARIO,
  PERCEPTION,
  challengeTtlMs,
  UPLOAD_SCENARIO,
  getEnrollScenario,
  getScenario,
  getUploadScenario,
  perceptionForChallenge,
  perceptionForScan,
  recognizeDelayMs,
} from '../scenario';
import { guard } from '../session';
import { businessRuleViolation, delayMs, errorResponse, mockDelay, readJson, validationError } from '../utils';

const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
const isoTu = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, '+00:00');
/** Ve "da qua thu thach" song bao lau — du de chup, xem truoc va bam Gui. */
const VE_TTL_MS = 3 * 60_000;
/** Thu thach luc gui gan voi "phien" rieng cua nguoi gui, khong lan voi phien check-in. */
const phienGui = (userId: string) => `enroll:${userId}`;
const CAC_LOAI: ChallengeType[] = Object.values(CHALLENGE_TYPE);

function phanHoi(outcome: EnrollLivenessOutcome, batDau: number, them: Partial<EnrollLivenessResponse> = {}): EnrollLivenessResponse {
  return { outcome, challenge: null, livenessToken: null, message: outcome, ...them, latencyMs: Date.now() - batDau };
}

/**
 * Dieu kien CHUNG truoc khi cho gui khuon mat. Tra Response loi, hoac null neu duoc.
 * BR-02: chi tai khoan co vai tro Nguoi tham gia (Admin khong co ho so).
 * BR-03: phai xac nhan email truoc. BR-27: ho so bi vo hieu hoa thi khong tu gui lai duoc.
 */
function chanGui(user: User): Response | null {
  // Khach (docs/05 v0.2) khong co email da xac nhan: danh tinh doi chieu bang giay to tai su kien thay the.
  if (!user.emailVerified && !user.isGuest) return businessRuleViolation('Cần xác nhận email trước khi gửi khuôn mặt.');
  const hs = findFaceProfile(user.id);
  if (!hs) return errorResponse(API_ERROR_CODE.NOT_FOUND, 'Không tìm thấy hồ sơ khuôn mặt.');
  if (hs.status === FACE_PROFILE_STATUS.DISABLED) {
    return businessRuleViolation('Hồ sơ khuôn mặt đang bị vô hiệu hóa. Liên hệ quản trị viên.');
  }
  return null;
}

/** BR-23 — dong y phai la `true` tuong minh, kem phien ban noi dung. */
function chanDongY(body: { consentAccepted?: unknown; consentVersion?: string } | null): Response | null {
  if (body?.consentAccepted !== true || !body.consentVersion) {
    return businessRuleViolation('Cần đồng ý rõ ràng trước khi gửi khuôn mặt.', { consentAccepted: 'Đánh dấu ô đồng ý' });
  }
  return null;
}

/**
 * Luu ho so sau khi anh DA DAT (chung cho hai cach). Ghi ban ghi dong y, roi quyet trang thai:
 *   - trung ho so ACTIVE cua tai khoan khac (ca hai cach) -> PENDING_VERIFICATION, ly do DUPLICATE;
 *   - TAI ANH LEN -> PENDING_VERIFICATION, ly do UPLOAD — KHONG BAO GIO thang ACTIVE (BR-26);
 *   - chup truc tiep, khong trung -> ACTIVE.
 * Phan hoi la ho so cua chinh nguoi gui: KHONG co ly do, KHONG noi trung voi ai.
 */
function luuHoSo(user: User, consentVersion: string, method: FaceEnrollMethod) {
  const luc = bayGio();
  db.faceConsents.push({ userId: user.id, version: consentVersion, acceptedAt: luc });
  const hs = findFaceProfile(user.id)!;
  hs.hasConsent = true;
  hs.version += 1;
  hs.updatedAt = luc;

  const trung = getEnrollScenario() === ENROLL_SCENARIO.DUPLICATE
    ? db.faceProfiles.find((p) => p.userId !== user.id && p.status === FACE_PROFILE_STATUS.ACTIVE)
    : undefined;
  if (trung) {
    datChoXacMinh({
      userId: user.id,
      reason: FACE_VERIFICATION_REASON.DUPLICATE,
      method,
      submittedAt: luc,
      matchedUserId: trung.userId,
      similarity: Number((0.88 + Math.random() * 0.1).toFixed(3)),
    });
  } else if (user.isGuest) {
    // Anh cua khach luon cho xac minh, ke ca chup truc tiep: khong ai chung minh nguoi do dung ten da khai.
    datChoXacMinh({ userId: user.id, reason: FACE_VERIFICATION_REASON.GUEST, method, submittedAt: luc, matchedUserId: null, similarity: null });
  } else if (method === FACE_ENROLL_METHOD.UPLOAD) {
    datChoXacMinh({ userId: user.id, reason: FACE_VERIFICATION_REASON.UPLOAD, method, submittedAt: luc, matchedUserId: null, similarity: null });
  } else {
    boChoXacMinh(user.id);
    hs.status = FACE_PROFILE_STATUS.ACTIVE;
  }
  return hs;
}

/** Anh gui len la data URL JPEG / PNG (trinh duyet da ve lai qua canvas). */
const DATA_URL = /^data:image\/(jpeg|png);base64,/;

export const faceSelfHandlers = [
  /** POST /me/face-profile/liveness — BR-25: thu thach chong gia mao ngay luc gui. */
  http.post('*/api/me/face-profile/liveness', async ({ request }) => {
    const batDau = Date.now();
    await delayMs(recognizeDelayMs());
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const chan = chanGui(g.user);
    if (chan) return chan;

    const body = await readJson<{ imageBase64?: string; challengeId?: string }>(request);
    if (!body?.imageBase64) return validationError('Thiếu khung hình gửi lên.', { imageBase64: 'Bắt buộc' });
    const kichBan = getScenario();

    if (body.challengeId) {
      const tt = db.challenges.get(body.challengeId);
      if (!tt || tt.sessionId !== phienGui(g.user.id) || tt.usedAt !== null) {
        return businessRuleViolation('Mã thử thách không hợp lệ hoặc đã được dùng.');
      }
      if (Date.now() > tt.expiresAtMs) {
        tt.usedAt = Date.now();
        return HttpResponse.json(phanHoi(ENROLL_LIVENESS_OUTCOME.LIVENESS_FAILED, batDau, { message: 'Hết thời gian thử thách.' }));
      }
      const thay = perceptionForChallenge(kichBan);
      if (thay === CHALLENGE_PERCEPTION.OTHER_PERSON) {
        tt.usedAt = Date.now();
        return HttpResponse.json(phanHoi(ENROLL_LIVENESS_OUTCOME.LIVENESS_FAILED, batDau, { message: 'Khuôn mặt đã đổi giữa thử thách.' }));
      }
      if (thay === CHALLENGE_PERCEPTION.SAME_WAITING) {
        return HttpResponse.json(
          phanHoi(ENROLL_LIVENESS_OUTCOME.CHALLENGE_PENDING, batDau, {
            challenge: { challengeId: tt.challengeId, type: tt.type, expiresAt: isoTu(tt.expiresAtMs), candidate: { fullName: g.user.fullName, organization: g.user.organization } },
          }),
        );
      }
      tt.usedAt = Date.now();
      const ve = `lv-${crypto.randomUUID()}`;
      db.livenessTokens.set(ve, { userId: g.user.id, expiresAtMs: Date.now() + VE_TTL_MS });
      return HttpResponse.json(phanHoi(ENROLL_LIVENESS_OUTCOME.PASSED, batDau, { livenessToken: ve, message: 'Đã qua thử thách.' }));
    }

    const thay = perceptionForScan(kichBan);
    if (thay === PERCEPTION.MULTIPLE) {
      return HttpResponse.json(phanHoi(ENROLL_LIVENESS_OUTCOME.MULTIPLE_FACES, batDau, { message: 'Nhiều khuôn mặt trong khung.' }));
    }
    if (thay === PERCEPTION.NONE) {
      return HttpResponse.json(phanHoi(ENROLL_LIVENESS_OUTCOME.NO_FACE, batDau, { message: 'Không thấy khuôn mặt.' }));
    }
    const challengeId = `ch-${crypto.randomUUID()}`;
    const loai = CAC_LOAI[Math.floor(Math.random() * CAC_LOAI.length)]!;
    const het = Date.now() + challengeTtlMs(kichBan);
    db.challenges.set(challengeId, { challengeId, sessionId: phienGui(g.user.id), participantId: g.user.id, type: loai, expiresAtMs: het, usedAt: null });
    return HttpResponse.json(
      phanHoi(ENROLL_LIVENESS_OUTCOME.CHALLENGE_PENDING, batDau, {
        challenge: { challengeId, type: loai, expiresAt: isoTu(het), candidate: { fullName: g.user.fullName, organization: g.user.organization } },
        message: 'Đang chờ thử thách.',
      }),
    );
  }),

  /**
   * POST /me/face-profile — gui khuon mat (UC-06, UC-07).
   * Cach CHUP TRUC TIEP. BR-03 email da xac nhan · BR-23 dong y ro rang, luu ban ghi · BR-25 co ve
   * thu thach · BR-26 giong ho so ACTIVE cua TAI KHOAN KHAC -> PENDING_VERIFICATION, KHONG tu kich
   * hoat, va phan hoi KHONG noi trung voi ai.
   */
  http.post('*/api/me/face-profile', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const chan = chanGui(g.user);
    if (chan) return chan;

    const body = await readJson<{ imageBase64?: string; livenessToken?: string; consentAccepted?: unknown; consentVersion?: string }>(request);
    const dongY = chanDongY(body);
    if (dongY) return dongY;
    if (!body?.imageBase64) return validationError('Thiếu ảnh chụp.', { imageBase64: 'Bắt buộc' });
    const ve = body.livenessToken ? db.livenessTokens.get(body.livenessToken) : undefined;
    if (!ve || ve.userId !== g.user.id || Date.now() > ve.expiresAtMs) {
      return businessRuleViolation('Thử thách đã hết hạn — làm lại thử thách rồi chụp lại.', { livenessToken: 'Làm lại thử thách' });
    }
    db.livenessTokens.delete(body.livenessToken!);
    return HttpResponse.json(luuHoSo(g.user, body.consentVersion!, FACE_ENROLL_METHOD.LIVE));
  }),

  /**
   * POST /me/face-profile/upload — gui khuon mat bang ANH TAI LEN (BR-24, 08/10/2026). Chi cho
   * chinh minh (danh tinh tu token). Kiem chat luong: dung mot khuon mat, du ro, du co — khong dat
   * thi bao ly do cu the va KHONG LUU GI (ca ban ghi dong y). Dat -> PENDING_VERIFICATION, khong
   * bao gio ACTIVE (BR-26).
   */
  http.post('*/api/me/face-profile/upload', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const chan = chanGui(g.user);
    if (chan) return chan;

    const body = await readJson<{ imageBase64?: string; consentAccepted?: unknown; consentVersion?: string }>(request);
    const dongY = chanDongY(body);
    if (dongY) return dongY;
    if (!body?.imageBase64 || !DATA_URL.test(body.imageBase64)) {
      return validationError('Chỉ nhận ảnh JPG hoặc PNG.', { imageBase64: 'Ảnh JPG hoặc PNG' });
    }
    // Base64 dai ~4/3 so byte that.
    if (((body.imageBase64.length - body.imageBase64.indexOf(',')) * 3) / 4 > UPLOAD_MAX_BYTES) {
      return validationError('Ảnh vượt quá dung lượng cho phép.', { imageBase64: 'Tối đa 5 MB' });
    }
    const chatLuong = getUploadScenario();
    if (chatLuong !== UPLOAD_SCENARIO.OK) {
      return businessRuleViolation(UPLOAD_QUALITY_ISSUE_LABEL[chatLuong], { imageBase64: chatLuong });
    }
    return HttpResponse.json(luuHoSo(g.user, body.consentVersion!, FACE_ENROLL_METHOD.UPLOAD));
  }),

  /** DELETE /me/face-profile — BR-28: tu xoa du lieu khuon mat bat cu luc nao -> NOT_ENROLLED. */
  http.delete('*/api/me/face-profile', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const hs = findFaceProfile(g.user.id);
    if (!hs || hs.status === FACE_PROFILE_STATUS.NOT_ENROLLED) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Chưa có dữ liệu khuôn mặt để xóa.');
    }
    hs.status = FACE_PROFILE_STATUS.NOT_ENROLLED;
    hs.version = 0;
    hs.hasConsent = false;
    hs.updatedAt = bayGio();
    boChoXacMinh(g.user.id);
    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'FACE_PROFILE_SELF_DELETE',
      targetType: 'FaceProfile',
      targetId: hs.userId,
      targetLabel: `${hs.fullName} · ${hs.email}`,
      reason: null,
    });
    return HttpResponse.json(hs);
  }),
];

