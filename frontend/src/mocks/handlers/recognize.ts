import { HttpResponse, http } from 'msw';
import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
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
import { maskStudentCode } from '@/shared/utils/studentCode';
import { db, findSession, recomputeSessionStats, type ChallengeState } from '../db';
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
 * POST /sessions/:id/recognize — HAI PHA tren cung mot endpoint (Phu luc A.13).
 *
 *   Pha 1 (khong co challengeId): so khop. Khop mot SV trong lop, chua diem danh
 *     -> tao thu thach, tra CHALLENGE_PENDING. KHONG tao ban ghi.
 *   Pha 2 (co challengeId): kiem han, KIEM LAI DANH TINH o MOI khung, roi moi
 *     kiem thu thach. Qua het -> ghi ban ghi, tra ACCEPTED.
 *
 * FE KHONG BAO GIO gui studentId (CLAUDE.md muc 6). Ung vien la ai chi may chu biet.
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
    student: null,
    similarityScore: null,
    livenessPassed: null,
    message: outcome,
    record: null,
    challenge: null,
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

function thuThachGuiFE(tt: ChallengeState): Challenge {
  const sv = db.attendance.find((r) => r.sessionId === tt.sessionId && r.studentId === tt.studentId)!;
  return {
    challengeId: tt.challengeId,
    type: tt.type,
    expiresAt: isoTu(tt.expiresAtMs),
    // CHI ho ten + MSSV da che. KHONG studentId, KHONG record (A.13 muc 6.3).
    candidate: { fullName: sv.fullName, maskedCode: maskStudentCode(sv.studentCode) },
  };
}

export const recognizeHandlers = [
  http.post('*/api/sessions/:id/recognize', async ({ request, params }) => {
    const batDau = Date.now();
    // Nhip rieng, khong dung mockDelay() 400-900ms — xem scenario.ts va Phu luc A.9.
    await delayMs(recognizeDelayMs());

    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;

    const session = findSession(sessionId)!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.SESSION_CLOSED, 'Buổi điểm danh đã đóng, không ghi nhận thêm được.');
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
       * Khong ton tai, da dung, hoac cua buoi khac -> 422. Vong lap FE chi gui mot
       * request tai mot thoi diem va bo thu thach ngay khi nhan ket qua cuoi, nen
       * mot challengeId cu chi den tu client loi hoac co tinh.
       */
      if (!tt || tt.sessionId !== sessionId || tt.usedAt !== null) {
        return errorResponse(
          API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
          'Mã thử thách không hợp lệ cho buổi này hoặc đã được dùng.',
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
       * KIEM DANH TINH LIEN TUC — A.13 muc 6.3.
       *
       * Khong co dong nay: mot nguoi that dung chop mat thay cho tam anh cua nguoi
       * khac vua duoc so khop la qua. Day la kich ban gia mao cu the nhat cua cach
       * xep thu tu "so khop truoc, liveness sau".
       */
      const nguoiDangThay =
        thay === CHALLENGE_PERCEPTION.OTHER_PERSON
          ? (db.attendance.find((r) => r.sessionId === sessionId && r.studentId !== tt.studentId)?.studentId ??
            'nguoi-la')
          : tt.studentId;
      if (nguoiDangThay !== tt.studentId) {
        tt.usedAt = Date.now();
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.LIVENESS_FAILED, batDau, {
            livenessPassed: false,
            message: 'Khuôn mặt không còn là người vừa được nhận ra.',
          }),
        );
      }

      if (thay === CHALLENGE_PERCEPTION.SAME_WAITING) {
        // Khung hinh truoc luc SV chop mat / quay dau — van cho, cung thu thach.
        return HttpResponse.json(
          phanHoi(RECOGNIZE_OUTCOME.CHALLENGE_PENDING, batDau, { challenge: thuThachGuiFE(tt) }),
        );
      }

      tt.usedAt = Date.now();
      const banGhi = db.attendance.find((r) => r.sessionId === sessionId && r.studentId === tt.studentId)!;
      const similarity = Number((0.78 + Math.random() * 0.2).toFixed(3));
      ghiNhan(banGhi, sessionId, similarity);

      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.ACCEPTED, batDau, {
          student: { id: banGhi.studentId, studentCode: banGhi.studentCode, fullName: banGhi.fullName },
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
     * so khop, bang CUNG hang so `CENTER_ZONE` ma S-23 dung de ve khung huong dan.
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
    if (thay === PERCEPTION.OTHER_CLASS) {
      // KHONG noi ten nguoi duoc nhan ra o lop khac — RBAC 4.2.
      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.NOT_IN_CLASS, batDau, { message: 'Không thuộc danh sách lớp.' }),
      );
    }

    // MATCH — mot SV trong lop. Ai thi do "mo hinh" chon, trong so con lai.
    const cacDong = db.attendance.filter((r) => r.sessionId === sessionId);
    const chuaDiemDanh = cacDong.filter((r) => r.source === null);
    const daDiemDanh = cacDong.filter((r) => r.source !== null);
    const nguoi =
      kichBan === 'ALREADY_RECORDED'
        ? (daDiemDanh[0] ?? chuaDiemDanh[0])
        : (chuaDiemDanh[Math.floor(Math.random() * chuaDiemDanh.length)] ?? daDiemDanh[0]);

    if (!nguoi) {
      return HttpResponse.json(phanHoi(RECOGNIZE_OUTCOME.NO_FACE, batDau, { message: 'Không thấy khuôn mặt.' }));
    }

    // BR-05 — da co ban ghi thi dung o day, khong mo thu thach.
    if (nguoi.source !== null) {
      return HttpResponse.json(
        phanHoi(RECOGNIZE_OUTCOME.ALREADY_RECORDED, batDau, {
          student: { id: nguoi.studentId, studentCode: nguoi.studentCode, fullName: nguoi.fullName },
          similarityScore: nguoi.similarityScore,
          livenessPassed: nguoi.livenessPassed,
          message: 'Đã điểm danh trước đó.',
          record: { ...nguoi },
        }),
      );
    }

    // Chua diem danh -> mo thu thach. KHONG ghi ban ghi o day (BR-04).
    const tt: ChallengeState = {
      challengeId: `ch-${crypto.randomUUID()}`,
      sessionId,
      studentId: nguoi.studentId,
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
