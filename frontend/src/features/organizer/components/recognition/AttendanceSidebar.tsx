import { Button, Flex, Typography } from 'antd';
import { UserAddOutlined } from '@ant-design/icons';
import { SourceTag } from '@/shared/components/SourceTag';
import { ATTENDANCE_SOURCE } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { maskStudentCode } from '@/shared/utils/studentCode';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  classCode: string;
  records: AttendanceRecord[];
  /** Bam vao SV chua diem danh -> mo modal thu cong voi SV do chon san (muc 10). */
  onPickStudent: (studentId: string) => void;
  /**
   * Buoi da khoa: khong con diem danh thu cong o day duoc (viec do sang S-25).
   * Phai KHOA HAN danh sach — de nguyen nut va dong goi y thi trong nhu bam duoc
   * ma bam vao khong co gi xay ra.
   */
  pickDisabled?: boolean;
}

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;

/**
 * Cot phai cua S-23. MSSV DA CHE — man hinh quay ve phia ca lop (dac ta muc 2).
 * KHONG hien trang thai ho so khuon mat, KHONG hien dong y, KHONG hien so tiet
 * vang: ca ba deu la thong tin rieng, xem day du o S-21 / S-25.
 */
export function AttendanceSidebar({ classCode, records, onPickStudent, pickDisabled = false }: Props) {
  const chua = records.filter((r) => r.source === null).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  const roi = records
    .filter((r) => r.source !== null)
    .sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));

  return (
    <Flex vertical gap={SPACE.base} style={{ minWidth: 0 }}>
      <div>
        <Typography.Text strong style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.lg }}>
          {classCode}
        </Typography.Text>
        <div style={{ fontSize: FONT_SIZE.xl }}>
          {L.attended}{' '}
          <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>
            {roi.length} / {records.length}
          </span>
        </div>
      </div>

      <section aria-label={L.notYet} style={{ borderTop: `1px solid ${PALETTE.border}`, paddingTop: SPACE.sm }}>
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
              disabled={pickDisabled}
              onClick={() => onPickStudent(r.studentId)}
              style={{ paddingInline: SPACE.xs }}
            >
              {/*
                Mot hang ngang TRAN nut: icon + ten sat trai, MSSV sat phai. De AntD
                tu can thi ten bi CAN GIUA, lech voi cot "Da diem danh" ben duoi.
              */}
              <Flex component="span" justify="space-between" align="center" gap={SPACE.sm} style={{ width: '100%', minWidth: 0 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <UserAddOutlined /> {r.fullName}
                </span>
                <span style={{ fontFamily: FONT.mono, color: PALETTE.textSecondary, flexShrink: 0 }}>
                  {maskStudentCode(r.studentCode)}
                </span>
              </Flex>
            </Button>
          ))}
        </Flex>
      </section>

      <section aria-label={L.attended} style={{ borderTop: `1px solid ${PALETTE.border}`, paddingTop: SPACE.sm }}>
        <Typography.Text strong>
          {L.attended} ({mono(String(roi.length))})
        </Typography.Text>
        <Flex vertical gap={SPACE.xs} style={{ marginTop: SPACE.xs }}>
          {roi.map((r) => (
            <Flex key={r.id} justify="space-between" align="center" gap={SPACE.sm}>
              {/* Ten KHONG cat: cho xuong dong thay vi "..." — GV can doc du ten de doi chieu. */}
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {r.fullName}{' '}
                <span style={{ fontFamily: FONT.mono, color: PALETTE.textSecondary, fontSize: FONT_SIZE.sm, whiteSpace: 'nowrap' }}>
                  {maskStudentCode(r.studentCode)}
                </span>
              </span>
              {/* Chi ngoai le moi mang nhan: Khuon mat la mac dinh, chi Thu cong hien nhan. */}
              {r.source === ATTENDANCE_SOURCE.MANUAL ? <SourceTag source={ATTENDANCE_SOURCE.MANUAL} /> : null}
            </Flex>
          ))}
        </Flex>
      </section>
    </Flex>
  );
}
