import { HttpResponse, http } from 'msw';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { ENROLL_LIVENESS_OUTCOME, type EnrollLivenessOutcome } from '@/shared/constants/face';
import { CHALLENGE_TYPE, type ChallengeType } from '@/shared/constants/recognition';
import { ROLE } from '@/shared/constants/roles';
import type { EnrollLivenessResponse, User } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findFaceProfile } from '../db';
import {
  CHALLENGE_PERCEPTION,
  ENROLL_SCENARIO,
  PERCEPTION,
  challengeTtlMs,
  getEnrollScenario,
  getScenario,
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
  if (!user.emailVerified) return businessRuleViolation('Cần xác nhận email trước khi gửi khuôn mặt.');
  const hs = findFaceProfile(user.id);
  if (!hs) return errorResponse(API_ERROR_CODE.NOT_FOUND, 'Không tìm thấy hồ sơ khuôn mặt.');
  if (hs.status === FACE_PROFILE_STATUS.DISABLED) {
    return businessRuleViolation('Hồ sơ khuôn mặt đang bị vô hiệu hóa. Liên hệ quản trị viên.');
  }
  return null;
}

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
   * BR-03 email da xac nhan · BR-23 dong y ro rang, luu ban ghi · BR-25 co ve thu thach ·
   * BR-26 giong ho so ACTIVE cua TAI KHOAN KHAC -> PENDING_REVIEW, KHONG tu kich hoat,
   * va phan hoi KHONG noi trung voi ai.
   */
  http.post('*/api/me/face-profile', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const chan = chanGui(g.user);
    if (chan) return chan;

    const body = await readJson<{ imageBase64?: string; livenessToken?: string; consentAccepted?: unknown; consentVersion?: string }>(request);
    if (body?.consentAccepted !== true || !body.consentVersion) {
      return businessRuleViolation('Cần đồng ý rõ ràng trước khi gửi khuôn mặt.', { consentAccepted: 'Đánh dấu ô đồng ý' });
    }
    if (!body.imageBase64) return validationError('Thiếu ảnh chụp.', { imageBase64: 'Bắt buộc' });
    const ve = body.livenessToken ? db.livenessTokens.get(body.livenessToken) : undefined;
    if (!ve || ve.userId !== g.user.id || Date.now() > ve.expiresAtMs) {
      return businessRuleViolation('Thử thách đã hết hạn — làm lại thử thách rồi chụp lại.', { livenessToken: 'Làm lại thử thách' });
    }
    db.livenessTokens.delete(body.livenessToken!);

    const luc = bayGio();
    db.faceConsents.push({ userId: g.user.id, version: body.consentVersion, acceptedAt: luc });
    const hs = findFaceProfile(g.user.id)!;
    hs.hasConsent = true;
    hs.version += 1;
    hs.updatedAt = luc;

    const trung = getEnrollScenario() === ENROLL_SCENARIO.DUPLICATE
      ? db.faceProfiles.find((p) => p.userId !== g.user.id && p.status === FACE_PROFILE_STATUS.ACTIVE)
      : undefined;
    if (trung) {
      hs.status = FACE_PROFILE_STATUS.PENDING_REVIEW;
      // Rut cac ban cho cu cua chinh nguoi nay — moi nguoi toi da mot ban dang cho.
      for (const r of db.faceReviews) if (r.userId === g.user.id && r.status === 'PENDING') r.status = 'WITHDRAWN';
      db.faceReviews.unshift({
        id: `fr-${String(db.faceReviews.length + 1).padStart(3, '0')}-${Date.now().toString(36)}`,
        userId: g.user.id,
        matchedUserId: trung.userId,
        similarity: Number((0.88 + Math.random() * 0.1).toFixed(3)),
        submittedAt: luc,
        status: 'PENDING',
        decidedAt: null,
        decidedByName: null,
        reason: null,
      });
    } else {
      hs.status = FACE_PROFILE_STATUS.ACTIVE;
    }
    return HttpResponse.json(hs);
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
    for (const r of db.faceReviews) if (r.userId === g.user.id && r.status === 'PENDING') r.status = 'WITHDRAWN';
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

