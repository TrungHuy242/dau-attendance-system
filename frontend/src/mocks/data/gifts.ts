import type { GiftReceiptRecord } from './types';

/**
 * Du lieu seed cho ban ghi nhan qua tang su kien (docs/08 muc 7, BR-55).
 * ev-01 co 2 ban ghi:
 * - u-sv-001: da check-in PRESENT tai ses-01.
 * - u-sv-036: dang VANG tai ses-01 — mo phong docs/08 #14 (da nhan qua roi ket qua bi sua thanh vang).
 *   May chu that van tra dong nay (nguoi da nhan qua luon co dong), nen man Qua co dong "Vang" de kiem.
 */
export const giftReceiptSeeds: GiftReceiptRecord[] = [
  {
    id: 'gift-rec-001',
    eventId: 'ev-01',
    participantId: 'u-sv-001',
    givenById: 'u-gv-01',
    givenByName: 'Nguyễn Hữu Giảng',
    givenAt: '2026-10-04T09:30:00+07:00',
  },
  {
    id: 'gift-rec-002',
    eventId: 'ev-01',
    participantId: 'u-sv-036',
    givenById: 'u-gv-01',
    givenByName: 'Nguyễn Hữu Giảng',
    givenAt: '2026-10-04T09:35:00+07:00',
  },
];
