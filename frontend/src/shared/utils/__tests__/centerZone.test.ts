import { describe, expect, it } from 'vitest';
import { CENTER_ZONE } from '@/shared/constants/camera';
import {
  containedMediaRect,
  guideRectOnScreen,
  isFaceInZone,
  zoneBounds,
  type Rect,
} from '../camera';

/**
 * Vung trung tam — luat 2 cua man check-in MH-23. Khung FE ve va vung may chu loc PHAI
 * trung nhau. Lech thi SV dung dung khung ma van bi bao NO_FACE.
 */
describe('Vung trung tam — mot hang so, FE va may chu dung chung', () => {
  it('can giua: bien trai + bien phai = 1, bien tren + bien duoi = 1', () => {
    const b = zoneBounds(CENTER_ZONE);
    expect(b.left + b.right).toBeCloseTo(1, 10);
    expect(b.top + b.bottom).toBeCloseTo(1, 10);
  });

  it('DOI XUNG ngang: lat guong (x -> 1 - x) cho lai dung vung cu', () => {
    const b = zoneBounds(CENTER_ZONE);
    expect(1 - b.right).toBeCloseTo(b.left, 10);
    expect(1 - b.left).toBeCloseTo(b.right, 10);
  });

  it('mot khuon mat trong vung van trong vung sau khi lat guong', () => {
    const mat: Rect = { x: 0.3, y: 0.3, width: 0.15, height: 0.2 };
    const lat: Rect = { ...mat, x: 1 - mat.x - mat.width };
    expect(isFaceInZone(mat, CENTER_ZONE)).toBe(true);
    expect(isFaceInZone(lat, CENTER_ZONE)).toBe(true);
  });

  it('mat o mep khung hinh -> ngoai vung', () => {
    expect(isFaceInZone({ x: 0.02, y: 0.4, width: 0.1, height: 0.15 }, CENTER_ZONE)).toBe(false);
    expect(isFaceInZone({ x: 0.88, y: 0.4, width: 0.1, height: 0.15 }, CENTER_ZONE)).toBe(false);
  });

  it('xet TAM mat: tam dung tren bien van tinh la trong', () => {
    const b = zoneBounds(CENTER_ZONE);
    expect(isFaceInZone({ x: b.left - 0.05, y: 0.45, width: 0.1, height: 0.1 }, CENTER_ZONE)).toBe(true);
  });
});

describe('object-fit: contain — ve theo ANH THAT, khong theo the video', () => {
  it('video 16:9 trong hop 4:3: dai trong TREN DUOI, anh phu kin chieu ngang', () => {
    const anh = containedMediaRect({ width: 480, height: 360 }, { width: 1280, height: 720 });
    expect(anh.width).toBeCloseTo(480);
    expect(anh.height).toBeCloseTo(270);
    expect(anh.x).toBeCloseTo(0);
    expect(anh.y).toBeCloseTo(45);
  });

  it('video 4:3 trong hop 16:9: dai trong HAI BEN', () => {
    const anh = containedMediaRect({ width: 1280, height: 720 }, { width: 640, height: 480 });
    expect(anh.height).toBeCloseTo(720);
    expect(anh.width).toBeCloseTo(960);
    expect(anh.x).toBeCloseTo(160);
  });

  /**
   * Chinh la loi se xay ra neu ve theo the: khung lech ra ngoai phan anh that
   * dung bang be rong dai trong.
   */
  it('khung huong dan nam TRON trong phan anh that, KHONG trung voi khung tinh theo the', () => {
    const hop = { width: 1280, height: 720 };
    const video = { width: 640, height: 480 };
    const khung = guideRectOnScreen(hop, video, CENTER_ZONE);
    const anh = containedMediaRect(hop, video);

    expect(khung.x).toBeGreaterThanOrEqual(anh.x);
    expect(khung.x + khung.width).toBeLessThanOrEqual(anh.x + anh.width + 1e-9);

    const theoThe = zoneBounds(CENTER_ZONE).left * hop.width;
    expect(Math.abs(khung.x - theoThe)).toBeGreaterThan(1);
  });

  it('khung chiem dung ty le cua vung tren phan anh that', () => {
    const hop = { width: 480, height: 360 };
    const video = { width: 1280, height: 720 };
    const khung = guideRectOnScreen(hop, video, CENTER_ZONE);
    const anh = containedMediaRect(hop, video);
    expect(khung.width / anh.width).toBeCloseTo(CENTER_ZONE.widthRatio);
    expect(khung.height / anh.height).toBeCloseTo(CENTER_ZONE.heightRatio);
  });

  it('video chua co kich thuoc -> khung rong, khong NaN', () => {
    const khung = guideRectOnScreen({ width: 480, height: 360 }, { width: 0, height: 0 }, CENTER_ZONE);
    expect(Number.isNaN(khung.x)).toBe(false);
    expect(khung.width).toBe(0);
  });
});
