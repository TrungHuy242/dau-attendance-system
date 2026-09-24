import { describe, expect, it } from 'vitest';
import { CAMERA_ERROR, CAMERA_MAX_EDGE } from '@/shared/constants/camera';
import { classifyCameraError, fitWithinEdge } from '../camera';

const loi = (name: string) => Object.assign(new Error(name), { name });

describe('fitWithinEdge — canh dai toi da 640px (CLAUDE.md muc 7)', () => {
  it('webcam 1280x720 -> 640x360, giu ti le', () => {
    expect(fitWithinEdge(1280, 720, CAMERA_MAX_EDGE)).toEqual({ width: 640, height: 360 });
  });

  it('khung doc (dien thoai) — canh dai la CHIEU CAO', () => {
    expect(fitWithinEdge(720, 1280, CAMERA_MAX_EDGE)).toEqual({ width: 360, height: 640 });
  });

  it('anh nho hon tran thi GIU NGUYEN — phong to khong them thong tin', () => {
    expect(fitWithinEdge(320, 240, CAMERA_MAX_EDGE)).toEqual({ width: 320, height: 240 });
  });

  it('dung bang tran thi giu nguyen', () => {
    expect(fitWithinEdge(640, 480, CAMERA_MAX_EDGE)).toEqual({ width: 640, height: 480 });
  });

  it('video chua co kich thuoc (0x0) khong sinh ra so am hay NaN', () => {
    expect(fitWithinEdge(0, 0, CAMERA_MAX_EDGE)).toEqual({ width: 0, height: 0 });
  });
});

describe('classifyCameraError — moi ly do mot huong dan rieng', () => {
  it('khong phai HTTPS -> INSECURE, BAT KE ten loi la gi', () => {
    // Tren HTTP co trinh duyet nem SecurityError, co trinh duyet nem TypeError.
    expect(classifyCameraError(loi('SecurityError'), false)).toBe(CAMERA_ERROR.INSECURE);
    expect(classifyCameraError(new TypeError('x'), false)).toBe(CAMERA_ERROR.INSECURE);
  });

  it('tu choi quyen -> DENIED (ca ten cu cua Chrome)', () => {
    expect(classifyCameraError(loi('NotAllowedError'), true)).toBe(CAMERA_ERROR.DENIED);
    expect(classifyCameraError(loi('PermissionDeniedError'), true)).toBe(CAMERA_ERROR.DENIED);
  });

  it('khong co thiet bi -> NO_DEVICE', () => {
    expect(classifyCameraError(loi('NotFoundError'), true)).toBe(CAMERA_ERROR.NO_DEVICE);
    expect(classifyCameraError(loi('DevicesNotFoundError'), true)).toBe(CAMERA_ERROR.NO_DEVICE);
  });

  it('thiet bi bi app khac giu -> BUSY', () => {
    expect(classifyCameraError(loi('NotReadableError'), true)).toBe(CAMERA_ERROR.BUSY);
    expect(classifyCameraError(loi('TrackStartError'), true)).toBe(CAMERA_ERROR.BUSY);
  });

  it('loi la hoac khong phai Error -> UNKNOWN, khong nem tiep', () => {
    expect(classifyCameraError(loi('WeirdError'), true)).toBe(CAMERA_ERROR.UNKNOWN);
    expect(classifyCameraError('chuoi', true)).toBe(CAMERA_ERROR.UNKNOWN);
    expect(classifyCameraError(null, true)).toBe(CAMERA_ERROR.UNKNOWN);
  });
});
