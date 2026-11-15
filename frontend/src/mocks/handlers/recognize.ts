import { HttpResponse, http } from 'msw';
import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS, FACE_PROFILE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  CHALLENGE_TYPE,
  RECOGNIZE_OUTCOME,
  type ChallengeType,
  type RecognizeOutcome,
} from '@/shared/constants/recognition';
import type { AttendanceRecord, Challenge, RecognizeResponse } from '@/shared/schemas';
import { CENTER_ZONE } from '@/shared/constants/camera';
import { isFaceInZone } from '@/shared/utils/camera';
import { db, findFaceProfile, findSession, recomputeSessionStats, type ChallengeState } from '../db';
import { tuDongDongPhien } from '../suKien';
import {
  CHALLENGE_PERCEPTION,
  PERCEPTION,
  challengeTtlMs,
  faceBoxForScan,
  getScenario,
  perceptionForChallenge,
  perceptionForScan,
  recognizeDelayMs,
} from '../scenario';
import { guard, guardSessionScope } from '../session';
import { delayMs, errorResponse, readJson, validationError } from '../utils';

/**
 * POST /sessions/:id/recognize — HAI PHA tren cung mot endpoint (BR-13).
 *
 *   Pha 1 (khong co challengeId): so khop. Khop mot nguoi DA DANG KY su kien, chua check-in
 *     -> tao thu thach, tra CHALLENGE_PENDING. KHONG tao ban ghi.
 *   Pha 2 (co challengeId): kiem han, KIEM LAI DANH TINH o MOI khung, roi moi
 *     kiem thu thach. Qua het -> ghi ban ghi, tra ACCEPTED.
 *
 * FE KHONG BAO GIO gui id nguoi tham gia (CLAUDE.md muc 6). Ung vien la ai chi may chu biet.
 */

const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
const isoTu = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, '+00:00');

const CAC_LOAI_THU_THACH: ChallengeType[] = Object.values(CHALLENGE_TYPE);

/** Phan hoi day du truong, mac dinh "khong co gi" — moi nhanh chi dien phan cua minh. */
function phanHoi(
  outcome: RecognizeOutcome,
  batDau: number,
  them: Partial<Omit<RecognizeResponse, 'outcome' | 'latencyMs'>> = {},
): RecognizeResponse {
  return {
    outcome,
    participant: null,
    similarityScore: null,
    livenessPassed: null,
    message: outcome,
    record: null,
    challenge: null,
    verificationId: null,
    ...them,
    latencyMs: Date.now() - batDau,
  };
}

/**
 * Ghi nhan diem danh. Goi duy nhat o MOT cho: nhanh ACCEPTED cua pha 2.
 * Kiem nguoc "cho CHALLENGE_PENDING tao ban ghi" phai lam do test.
 */
function ghiNhan(banGhi: AttendanceRecord, sessionId: string, similarity: number) {
  banGhi.status = ATTENDANCE_STATUS.PRESENT;
  banGhi.source = ATTENDANCE_SOURCE.FACE;
  banGhi.similarityScore = similarity;
  banGhi.livenessPassed = true;
  banGhi.recordedAt = bayGio();
  recomputeSessionStats(sessionId);
}

/**
 * BR-36 — qua thu thach nhung ho so dang CHO XAC MINH: KHONG ghi ban ghi, chi mo (hoac dung lai)
 * mot luot cho doi chieu giay to. Nguoi do dung lai truoc camera lan nua thi KHONG sinh luot moi.
 */
function moLuotXacMinh(sessionId: string, participantId: string, similarity: number): string {
  const cu = db.identityVerifications.find(
    (v) => v.sessionId === sessionId && v.participantId === participantId && v.status === 'PENDING',
  );
  if (cu) return cu.id;
  const id = `iv-${crypto.randomUUID()}`;
  db.identityVerifications.unshift({
    id,
    sessionId,
    participantId,
    createdAt: bayGio(),
    status: 'PENDING',
    similarity,
    decidedAt: null,
    decidedById: null,
    reason: null,
  });
  return id;
}

function thuThachGuiFE(tt: ChallengeState): Challenge {
  const nguoi = db.attendance.find((r) => r.sessionId === tt.sessionId && r.participantId === tt.participantId)!;
  return {
    challengeId: tt.challengeId,
    type: tt.type,
    expiresAt: isoTu(tt.expiresAtMs),
    // CHI ho ten + don vi (BR-16). KHONG id nguoi, KHONG ban ghi.
    candidate: { fullName: nguoi.fullName, organization: nguoi.organization },
  };
}

export const recognizeHandlers = [
  http.post('*/api/sessions/:id/recognize', async ({ request, params }) => {
    const batDau = Date.now();
    // Nhip rieng, khong dung mockDelay() 400-900ms — xem scenario.ts.
    await delayMs(recognizeDelayMs());

    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    // docs/08 muc 6: nhan dien la thao tac GHI — chi OPERATIONS, KHONG cho GUESTS (du GUESTS doc duoc phien).
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    tuDongDongPhien(sessionId);
    const session = findSession(sessionId)!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.SESSION_CLOSED, 'Phiên check-in đã đóng, không ghi nhận thêm được.');
    }

    const body = await readJson<{ imageBase64?: string; challengeId?: string }>(request);
    if (!body?.imageBase64) {
      return validationError('Thiếu khung hình gửi lên.', { imageBase64: 'Bắt buộc' });
    }

    const kichBan = getScenario();

    // ======================= PHA 2: trong thu thach =======================
    if (body.challengeId) {
      const tt = db.challenges.get(body.challengeId);
      /**
       * Khong ton tai, da dung, hoac cua phien khac -> 422. Vong lap FE chi gui mot
       * request tai mot thoi diem va bo thu thach ngay khi nhan ket qua cuoi, nen
       * mot challengeId cu chi den tu client loi hoac co tinh.
       */
      if (!tt || tt.sessionId !== sessionId || tt.usedAt !== null) {
        return errorResponse(
          API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
          'Mã thử thách không hợp lệ cho phiên này hoặc đã được dùng.',
        );
      }

      if (Date.now() > tt.expiresAtMs) {
        tt.usedAt = Date.now();
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.LIVENESS_FAILED, batDau, {
            livenessPassed: false,
            message: 'Hết thời gian thử thách.',
          }),
        );
      }

      const thay = perceptionForChallenge(kichBan);
      /**
       * KIEM DANH TINH LIEN TUC giua hai pha.
       *
       * Khong co dong nay: mot nguoi that dung chop mat thay cho tam anh cua nguoi
       * khac vua duoc so khop la qua. Day la kich ban gia mao cu the nhat cua cach
       * xep thu tu "so khop truoc, liveness sau".
       */
      const nguoiDangThay =
        thay === CHALLENGE_PERCEPTION.OTHER_PERSON
          ? (db.attendance.find((r) => r.sessionId === sessionId && r.participantId !== tt.participantId)
            ?.participantId ?? 'nguoi-la')
          : tt.participantId;
      if (nguoiDangThay !== tt.participantId) {
        tt.usedAt = Date.now();
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.LIVENESS_FAILED, batDau, {
            livenessPassed: false,
            message: 'Khuôn mặt không còn là người vừa được nhận ra.',
          }),
        );
      }

      /**
       * Khop backend _pha_2_thu_thach: kiem lai trang thai ho so o MOI khung, khong tin pha 1. Thieu dong nay,
       * nguoi vua bi bam "Khong dung nguoi" (ho so ve NOT_ENROLLED) trong luc thu thach dang do se roi xuong
       * nhanh ghi nhan va duoc check-in — lo ra o e2e checkin-xac-minh chap chon (15/11/2026).
       */
      const trangThaiHoSo = findFaceProfile(tt.participantId)?.status;
      if (trangThaiHoSo !== FACE_PROFILE_STATUS.ACTIVE && trangThaiHoSo !== FACE_PROFILE_STATUS.PENDING_VERIFICATION) {
        tt.usedAt = Date.now();
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.LIVENESS_FAILED, batDau, {
            livenessPassed: false,
            message: 'Hồ sơ khuôn mặt không còn hiệu lực — gặp ban tổ chức.',
          }),
        );
      }

      if (thay === CHALLENGE_PERCEPTION.SAME_WAITING) {
        // Khung hinh truoc luc nguoi tham gia chop mat / quay dau — van cho, cung thu thach.
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.CHALLENGE_PENDING, batDau, { challenge: thuThachGuiFE(tt) }),
        );
      }

      tt.usedAt = Date.now();
      const banGhi = db.attendance.find((r) => r.sessionId === sessionId && r.participantId === tt.participantId)!;
      const similarity = Number((0.78 + Math.random() * 0.2).toFixed(3));

      // BR-36 — ho so cho xac minh: qua thu thach van CHUA ghi nhan, cho nguoi quan ly doi chieu giay to.
      if (findFaceProfile(tt.participantId)?.status === FACE_PROFILE_STATUS.PENDING_VERIFICATION) {
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.NEEDS_VERIFICATION, batDau, {
            participant: { id: banGhi.participantId, fullName: banGhi.fullName, organization: banGhi.organization },
            similarityScore: similarity,
            livenessPassed: true,
            message: 'Mời gặp ban tổ chức để xác nhận.',
            verificationId: moLuotXacMinh(sessionId, tt.participantId, similarity),
          }),
        );
      }
      ghiNhan(banGhi, sessionId, similarity);

      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.ACCEPTED, batDau, {
          participant: { id: banGhi.participantId, fullName: banGhi.fullName, organization: banGhi.organization },
          similarityScore: similarity,
          livenessPassed: true,
          message: 'Đã ghi nhận',
          record: { ...banGhi },
        }),
      );
    }

    // ======================= PHA 1: nhan dien =======================
    const thay = perceptionForScan(kichBan);

    // Luat 1 — nhieu khuon mat: khong so khop, khong quyet gi.
    if (thay === PERCEPTION.MULTIPLE) {
      return HttpResponse.json(phanHoi(RECOGNIZE_OUTCOME.MULTIPLE_FACES, batDau, { message: 'Nhiều khuôn mặt trong khung.' }));
    }
    /**
     * Luat 2 — chi xet khuon mat LON NHAT va NAM TRONG VUNG TRUNG TAM. Loc TRUOC khi
     * so khop, bang CUNG hang so `CENTER_ZONE` ma MH-23 dung de ve khung huong dan.
     */
    if (thay !== PERCEPTION.NONE && !isFaceInZone(faceBoxForScan(kichBan), CENTER_ZONE)) {
      return HttpResponse.json(phanHoi(RECOGNIZE_OUTCOME.NO_FACE, batDau, { message: 'Không thấy khuôn mặt.' }));
    }
    if (thay === PERCEPTION.NONE) {
      return HttpResponse.json(phanHoi(RECOGNIZE_OUTCOME.NO_FACE, batDau, { message: 'Không thấy khuôn mặt.' }));
    }
    if (thay === PERCEPTION.LOW) {
      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.LOW_CONFIDENCE, batDau, {
          similarityScore: Number((0.35 + Math.random() * 0.2).toFixed(3)),
          message: 'Độ tương đồng thấp.',
        }),
      );
    }
    if (thay === PERCEPTION.UNREGISTERED) {
      // B4 (01/11/2026) — khop backend: chi so trong danh sach dang ky; nguoi ngoai danh sach nhan cau chung, khong
      // co ket qua "chua dang ky", khong kem danh tinh, khong kem do giong voi ai ngoai danh sach.
      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.LOW_CONFIDENCE, batDau, {
          message: 'Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức.',
        }),
      );
    }

    /**
     * MATCH — BR-12: chi so khop trong danh sach DA DANG KY cua DUNG su kien nay (ban ghi
     * cua chinh phien) va co ho so khuon mat ACTIVE hoac PENDING_VERIFICATION. Khong so voi toan
     * he thong. Kich ban chi chon AI dung truoc camera: CHAIN_VERIFY la nguoi co ho so cho xac minh.
     */
    const trangThaiCanTim =
      kichBan === 'CHAIN_VERIFY' ? FACE_PROFILE_STATUS.PENDING_VERIFICATION : FACE_PROFILE_STATUS.ACTIVE;
    const cacDong = db.attendance.filter(
      (r) => r.sessionId === sessionId && findFaceProfile(r.participantId)?.status === trangThaiCanTim,
    );
    const chuaDiemDanh = cacDong.filter((r) => r.source === null);
    const daDiemDanh = cacDong.filter((r) => r.source !== null);
    const nguoi =
      kichBan === 'ALREADY_RECORDED'
        ? (daDiemDanh[0] ?? chuaDiemDanh[0])
        : (chuaDiemDanh[Math.floor(Math.random() * chuaDiemDanh.length)] ?? daDiemDanh[0]);

    if (!nguoi) {
      return HttpResponse.json(phanHoi(RECOGNIZE_OUTCOME.NO_FACE, batDau, { message: 'Không thấy khuôn mặt.' }));
    }

    // BR-14 — da co ban ghi thi dung o day, khong mo thu thach.
    if (nguoi.source !== null) {
      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.ALREADY_RECORDED, batDau, {
          participant: { id: nguoi.participantId, fullName: nguoi.fullName, organization: nguoi.organization },
          similarityScore: nguoi.similarityScore,
          livenessPassed: nguoi.livenessPassed,
          message: 'Đã check-in trước đó.',
          record: { ...nguoi },
        }),
      );
    }

    // Chua check-in -> mo thu thach. KHONG ghi ban ghi o day (BR-13).
    const tt: ChallengeState = {
      challengeId: `ch-${crypto.randomUUID()}`,
      sessionId,
      participantId: nguoi.participantId,
      type: CAC_LOAI_THU_THACH[Math.floor(Math.random() * CAC_LOAI_THU_THACH.length)]!,
      expiresAtMs: Date.now() + challengeTtlMs(kichBan),
      usedAt: null,
    };
    db.challenges.set(tt.challengeId, tt);

    return HttpResponse.json(
      phanHoi(RECOGNIZE_OUTCOME.CHALLENGE_PENDING, batDau, {
        similarityScore: Number((0.78 + Math.random() * 0.2).toFixed(3)),
        message: 'Đang chờ thử thách.',
        challenge: thuThachGuiFE(tt),
      }),
    );
  }),
];
