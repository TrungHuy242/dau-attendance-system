import { Button, Flex, Tag, Typography } from 'antd';
import { LogoutOutlined, UserAddOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { SourceTag } from '@/shared/components/SourceTag';
import { ATTENDANCE_SOURCE, MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { useAuthStore } from '@/shared/stores/authStore';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  eventCode: string;
  records: AttendanceRecord[];
  /** Bam vao nguoi chua check-in -> mo modal thu cong voi nguoi do chon san. */
  onPickParticipant: (participantId: string) => void;
  /**
   * Phien da khoa: khong con check-in thu cong o day duoc (viec do sang MH-24).
   * Phai KHOA HAN danh sach — de nguyen nut va dong goi y thi trong nhu bam duoc
   * ma bam vao khong co gi xay ra.
   */
  pickDisabled?: boolean;
  /**
   * Ra / vao (docs/09): huong cua tram. Tram RA: bam nguoi DANG TRONG -> check-out thu cong. Tram VAO:
   * bam nguoi DA RA -> ghi vao lai thu cong. Khong truyen = khong co thao tac tren nguoi da check-in.
   */
  direction?: MovementDirection;
  onPickMovement?: (participantId: string) => void;
}

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;

/**
 * Cot phai cua MH-23. Ho ten + don vi — man hinh quay ve phia dam dong (BR-16): khong
 * email, khong so dien thoai, khong MSSV, khong trang thai ho so khuon mat.
 * BR-18: dong cua chinh nguoi quan ly khong bam duoc (khong tu check-in thu cong).
 */
export function AttendanceSidebar({
  eventCode,
  records,
  onPickParticipant,
  pickDisabled = false,
  direction,
  onPickMovement,
}: Props) {
  const selfId = useAuthStore((s) => s.user?.id);
  const chua = records.filter((r) => r.source === null).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  const roi = records
    .filter((r) => r.source !== null)
    .sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));
  // Ai bam duoc trong danh sach da check-in: tram RA -> nguoi dang trong; tram VAO -> nguoi da ra.
  const bamDuoc = (r: AttendanceRecord) =>
    !pickDisabled &&
    onPickMovement !== undefined &&
    r.participantId !== selfId &&
    (direction === MOVEMENT_DIRECTION.OUT ? r.inside : !r.inside);
  const goiYRaVao = direction === MOVEMENT_DIRECTION.OUT ? L.pickToMoveOut : L.pickToMoveIn;

  return (
    <Flex vertical gap={SPACE.base} style={{ minWidth: 0 }}>
      <div>
        <Typography.Text strong style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.lg }}>
          {eventCode}
        </Typography.Text>
        <div style={{ fontSize: FONT_SIZE.xl }}>
          {L.attended}{' '}
          <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>
            {roi.length} / {records.length}
          </span>
        </div>
      </div>

      <section aria-label={L.notYet} style={{ borderTop: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingTop: SPACE.sm }}>
        <Typography.Text strong>
          {L.notYet} ({mono(String(chua.length))})
        </Typography.Text>
        {pickDisabled ? null : (
          <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: FONT_SIZE.xs }}>
            {L.pickToManual}
          </Typography.Paragraph>
        )}
        <Flex vertical style={{ marginTop: SPACE.xs }}>
          {chua.map((r) => (
            <Button
              key={r.id}
              type="text"
              size="small"
              block
              disabled={pickDisabled || r.participantId === selfId}
              onClick={() => onPickParticipant(r.participantId)}
              style={{ paddingInline: SPACE.xs, paddingBlock: SPACE.xs, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }}
            >
              {/*
                Ten dong tren, DAY DU (cho xuong dong) — can doc du ten de doi chieu nguoi
                dang dung truoc may; don vi dong duoi, nho hon, duoc cat "..." neu qua dai.
                Can trai, thang hang voi cot "Da check-in" ben duoi.
              */}
              <Flex component="span" vertical align="flex-start" style={{ width: '100%', minWidth: 0 }}>
                <span style={{ overflowWrap: 'anywhere' }}>
                  <UserAddOutlined /> {r.fullName}
                </span>
                <span
                  style={{
                    color: PALETTE.textSecondary,
                    fontSize: FONT_SIZE.xs,
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {r.organization}
                </span>
              </Flex>
            </Button>
          ))}
        </Flex>
      </section>

      <section aria-label={L.attended} style={{ borderTop: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingTop: SPACE.sm }}>
        <Typography.Text strong>
          {L.attended} ({mono(String(roi.length))})
        </Typography.Text>
        {onPickMovement && !pickDisabled ? (
          <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: FONT_SIZE.xs }}>
            {goiYRaVao}
          </Typography.Paragraph>
        ) : null}
        <Flex vertical gap={SPACE.xs} style={{ marginTop: SPACE.xs }}>
          {roi.map((r) => {
            const dong = (
              <Flex justify="space-between" align="center" gap={SPACE.sm} style={{ width: '100%' }}>
                {/* Ten KHONG cat: cho xuong dong thay vi "..." — can doc du ten de doi chieu. */}
                <span style={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'left' }}>
                  {r.fullName}{' '}
                  <span style={{ color: PALETTE.textSecondary, fontSize: FONT_SIZE.sm }}>{r.organization}</span>
                </span>
                <Flex gap={SPACE.xs} style={{ flexShrink: 0 }}>
                  {/* Da ra: CHU + bieu tuong, mau trung tinh — khong phai loi, cung khong phai vang. */}
                  {!r.inside && r.lastOutAt ? (
                    <Tag icon={<LogoutOutlined />} style={{ marginInlineEnd: 0 }}>
                      {L.leftAt(dayjs(r.lastOutAt).format('HH:mm'))}
                    </Tag>
                  ) : null}
                  {/* Chi ngoai le moi mang nhan: Khuon mat la mac dinh, chi Thu cong hien nhan. */}
                  {r.source === ATTENDANCE_SOURCE.MANUAL ? <SourceTag source={ATTENDANCE_SOURCE.MANUAL} /> : null}
                </Flex>
              </Flex>
            );
            return bamDuoc(r) ? (
              <Button
                key={r.id}
                type="text"
                size="small"
                block
                onClick={() => onPickMovement?.(r.participantId)}
                style={{ paddingInline: SPACE.xs, height: 'auto', whiteSpace: 'normal' }}
              >
                {dong}
              </Button>
            ) : (
              <div key={r.id}>{dong}</div>
            );
          })}
        </Flex>
      </section>
    </Flex>
  );
}
