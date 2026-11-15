/**
 * Than request gui len cua bieu mau /dk (MH-08). Bo test mock goi thang handler nen khong di qua ham nay —
 * loi "tick dong y nhung gui thieu contactConsent" chi lo ra khi chay backend that (T7, 15/11/2026).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axiosClient } from '@/shared/api/axiosClient';
import { createGuestRegistration } from '../publicApi';

afterEach(() => vi.restoreAllMocks());

describe('createGuestRegistration gui dung o dong y (BR-56)', () => {
  for (const coTick of [true, false]) {
    it(`contactConsent = ${coTick} di dung vao than request`, async () => {
      // Phan hoi rong -> parse loi; chi can bat than request da gui.
      const gui = vi.spyOn(axiosClient, 'post').mockResolvedValue({ data: {} });
      await createGuestRegistration('ev-01', {
        fullName: 'Đại Biểu Giả',
        email: 'dai.bieu@co-quan-gia.test',
        organization: 'Cơ quan giả lập',
        phone: '',
        contactConsent: coTick,
      }).catch(() => undefined);
      expect(gui).toHaveBeenCalledTimes(1);
      const [duong, than] = gui.mock.calls[0]!;
      expect(duong).toBe('/public/events/ev-01/guest-registrations');
      expect(than).toMatchObject({ contactConsent: coTick, phone: null });
    });
  }
});
