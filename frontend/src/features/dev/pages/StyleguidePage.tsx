import { useState } from 'react';
import { Button, Card, Col, Divider, Flex, Row, Space, Tag, Typography } from 'antd';
import type { CSSProperties } from 'react';
import { PageHeader } from '@/shared/components/PageHeader';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { SourceTag } from '@/shared/components/SourceTag';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { AbsenceLevelTag } from '@/shared/components/AbsenceLevelTag';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import {
  ATTENDANCE_SOURCE,
  FACE_PROFILE_STATUS,
  MANUAL_REASON,
  MANUAL_REASON_LABEL,
} from '@/shared/constants/attendance';

/** Dòng thử dấu: đủ 6 thanh điệu trên cùng một nguyên âm + 7 chữ cái riêng của tiếng Việt. */
const TONE_LINE = 'a à á ả ã ạ — ă â ê ô ơ ư đ — Ă Â Ê Ô Ơ Ư Đ';
/** Dấu chồng lên nhau, chỗ dễ lỗi nhất khi font thiếu glyph tổ hợp. */
const STACKED_LINE = 'ệ ộ ợ ự ỹ ẩ ẫ ắ ằ ẳ ẵ ặ ế ề ể ễ ướ ượ ỉ ĩ';
const SENTENCE_LINE = 'Nguyễn Thị Quỳnh Như đã điểm danh lúc 07h05 — vắng 2 tiết.';
const DIGIT_LINE = '0123456789 Il1 O0 — MSSV 2100000001 · 27/10/2026 · 1.234.567 ₫';

const SECTION: CSSProperties = { marginBottom: SPACE.lg };

function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <Flex align="center" gap={SPACE.sm} style={{ marginBottom: SPACE.sm }}>
      <div
        style={{
          width: 40,
          height: 24,
          background: value,
          border: `1px solid ${PALETTE.border}`,
          borderRadius: RADIUS.sm,
          flex: 'none',
        }}
      />
      <Typography.Text style={{ fontSize: FONT_SIZE.xs }}>{name}</Typography.Text>
      <Typography.Text type="secondary" style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.xs }}>
        {value}
      </Typography.Text>
    </Flex>
  );
}

/** Một dòng chữ thử, in ở cả hai cỡ để soi dấu. */
function SpecimenRow({ label, text, family }: { label: string; text: string; family: string }) {
  return (
    <div style={{ marginBottom: SPACE.base }}>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {label}
      </Typography.Text>
      <div style={{ fontFamily: family, fontSize: 12, lineHeight: 1.6, marginTop: SPACE.xs }}>
        {text}
      </div>
      <div style={{ fontFamily: family, fontSize: 24, lineHeight: 1.4 }}>{text}</div>
    </div>
  );
}

interface DemoRow {
  key: string;
  code: string;
  name: string;
  source: 'FACE' | 'MANUAL';
  status: keyof typeof FACE_PROFILE_STATUS;
}

const DEMO_ROWS: DemoRow[] = [
  { key: '1', code: '2100000001', name: 'Lê Minh Sinh', source: 'FACE', status: 'ACTIVE' },
  { key: '2', code: '2100000002', name: 'Trần Thị Bích Ngọc', source: 'MANUAL', status: 'PENDING' },
  { key: '3', code: '2100000003', name: 'Phạm Quốc Hưng', source: 'FACE', status: 'DISABLED' },
];

export function StyleguidePage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [lastReason, setLastReason] = useState<string>('');

  return (
    <div style={{ padding: SPACE.lg, background: PALETTE.bgLayout, minHeight: '100vh' }}>
      <PageHeader
        title="Styleguide (chỉ hiện ở môi trường dev)"
        description="Soát nhanh token và component dùng chung. Route này chỉ đăng ký ở môi trường dev."
      />

      <Card title="Thử dấu tiếng Việt" style={SECTION}>
        <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          Soi bằng mắt xem dấu có bị chồng lên chữ, lệch vị trí, hay biến thành ô vuông rỗng
          không. Mỗi dòng in ở 12px và 24px.
        </Typography.Paragraph>

        <Row gutter={[SPACE.lg, 0]}>
          <Col xs={24} lg={12}>
            <Divider orientation="left" style={{ marginTop: 0 }}>
              Inter — chữ giao diện
            </Divider>
            <SpecimenRow label="6 thanh điệu + 7 chữ riêng" text={TONE_LINE} family={FONT.sans} />
            <SpecimenRow label="Dấu chồng" text={STACKED_LINE} family={FONT.sans} />
            <SpecimenRow label="Câu thật" text={SENTENCE_LINE} family={FONT.sans} />
            <SpecimenRow label="Chữ số" text={DIGIT_LINE} family={FONT.sans} />
          </Col>
          <Col xs={24} lg={12}>
            <Divider orientation="left" style={{ marginTop: 0 }}>
              JetBrains Mono — MSSV, mã lớp, số liệu
            </Divider>
            <SpecimenRow label="6 thanh điệu + 7 chữ riêng" text={TONE_LINE} family={FONT.mono} />
            <SpecimenRow label="Dấu chồng" text={STACKED_LINE} family={FONT.mono} />
            <SpecimenRow label="Câu thật" text={SENTENCE_LINE} family={FONT.mono} />
            <SpecimenRow label="Chữ số" text={DIGIT_LINE} family={FONT.mono} />
          </Col>
        </Row>
      </Card>

      <Row gutter={[SPACE.lg, SPACE.lg]} style={SECTION}>
        <Col xs={24} lg={12}>
          <Card title="Bảng màu" style={{ height: '100%' }}>
            <Typography.Text strong>Nền và viền</Typography.Text>
            <div style={{ marginTop: SPACE.sm }}>
              <Swatch name="bgContainer" value={PALETTE.bgContainer} />
              <Swatch name="bgLayout" value={PALETTE.bgLayout} />
              <Swatch name="bgMuted" value={PALETTE.bgMuted} />
              <Swatch name="border" value={PALETTE.border} />
            </div>
            <Divider />
            <Typography.Text strong>Chữ và màu chính</Typography.Text>
            <div style={{ marginTop: SPACE.sm }}>
              <Swatch name="textPrimary" value={PALETTE.textPrimary} />
              <Swatch name="textSecondary" value={PALETTE.textSecondary} />
              <Swatch name="textTertiary" value={PALETTE.textTertiary} />
              <Swatch name="primary (xanh DAU)" value={PALETTE.primary} />
            </div>
            <Divider />
            <Typography.Text strong>Ngữ nghĩa</Typography.Text>
            <div style={{ marginTop: SPACE.sm }}>
              <Swatch name="success" value={PALETTE.success} />
              <Swatch name="warning" value={PALETTE.warning} />
              <Swatch name="error" value={PALETTE.error} />
              <Swatch name="violet (thủ công)" value={PALETTE.violet} />
              <Swatch name="slate (trung tính)" value={PALETTE.slate} />
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Nhãn trạng thái" style={{ height: '100%' }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              Chụp phần này rồi chuyển sang thang xám — vẫn phải đọc được. Kênh cứu là chữ, hình
              icon, và kiểu viền liền/đứt; không phải màu.
            </Typography.Paragraph>

            <Typography.Text strong>Nguồn điểm danh</Typography.Text>
            <div style={{ margin: `${SPACE.sm}px 0 ${SPACE.base}px` }}>
              <Space wrap>
                <SourceTag source={ATTENDANCE_SOURCE.FACE} />
                <SourceTag source={ATTENDANCE_SOURCE.MANUAL} />
              </Space>
              <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.xs, margin: 0 }}>
                Viền liền = khuôn mặt · viền đứt = thủ công
              </Typography.Paragraph>
            </div>

            <Typography.Text strong>Hồ sơ khuôn mặt</Typography.Text>
            <div style={{ margin: `${SPACE.sm}px 0 ${SPACE.base}px` }}>
              <Space wrap>
                <FaceProfileStatusTag status={FACE_PROFILE_STATUS.NOT_ENROLLED} />
                <FaceProfileStatusTag status={FACE_PROFILE_STATUS.PENDING} />
                <FaceProfileStatusTag status={FACE_PROFILE_STATUS.ACTIVE} />
                <FaceProfileStatusTag status={FACE_PROFILE_STATUS.DISABLED} />
                <FaceProfileStatusTag status={FACE_PROFILE_STATUS.REPLACED} />
              </Space>
            </div>

            <Typography.Text strong>Ngưỡng vắng</Typography.Text>
            <div style={{ marginTop: SPACE.sm }}>
              <Space wrap>
                <AbsenceLevelTag level="SAFE" />
                <AbsenceLevelTag level="NEAR" />
                <AbsenceLevelTag level="OVER" />
              </Space>
            </div>
          </Card>
        </Col>
      </Row>

      <Card title="Nút và cỡ chữ" style={SECTION}>
        <Space wrap style={{ marginBottom: SPACE.base }}>
          <Button type="primary">Nút chính</Button>
          <Button>Nút thường</Button>
          <Button danger>Hành động nguy hiểm</Button>
          <Button type="link">Liên kết</Button>
          <Button type="primary" disabled>
            Bị khóa
          </Button>
          <Button type="primary" loading>
            Đang xử lý
          </Button>
        </Space>
        <Divider />
        {Object.entries(FONT_SIZE).map(([key, size]) => (
          <div key={key} style={{ fontSize: size, marginBottom: SPACE.xs }}>
            {size}px · {key} — Điểm danh khuôn mặt tại Trường Đại học Kiến trúc Đà Nẵng
          </div>
        ))}
      </Card>

      <Card title="DataTable — có dữ liệu" style={SECTION}>
        <DataTable<DemoRow>
          rowKey="key"
          dataSource={DEMO_ROWS}
          pageSize={false}
          columns={[
            {
              title: 'MSSV',
              dataIndex: 'code',
              render: (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>,
            },
            { title: 'Họ tên', dataIndex: 'name' },
            {
              title: 'Nguồn',
              dataIndex: 'source',
              render: (v: DemoRow['source']) => <SourceTag source={v} />,
            },
            {
              title: 'Hồ sơ',
              dataIndex: 'status',
              render: (v: DemoRow['status']) => <FaceProfileStatusTag status={v} />,
            },
          ]}
        />
      </Card>

      <Row gutter={[SPACE.lg, SPACE.lg]} style={SECTION}>
        <Col xs={24} lg={8}>
          <Card title="Trạng thái: đang tải" style={{ height: '100%' }}>
            <DataTable<DemoRow> rowKey="key" isLoading columns={[]} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Trạng thái: rỗng" style={{ height: '100%' }}>
            <EmptyState description="Chưa có buổi điểm danh nào" />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Trạng thái: lỗi" style={{ height: '100%' }}>
            <ErrorState onRetry={() => undefined} />
          </Card>
        </Col>
      </Row>

      <Card title="Hộp thoại">
        <Space wrap>
          <Button onClick={() => setConfirmOpen(true)}>Mở ConfirmDialog</Button>
          <Button danger onClick={() => setReasonOpen(true)}>
            Mở ReasonModal
          </Button>
        </Space>
        {lastReason ? (
          <Typography.Paragraph style={{ marginTop: SPACE.base, marginBottom: 0 }}>
            Lý do vừa nhập: <Tag>{lastReason}</Tag>
          </Typography.Paragraph>
        ) : null}

        <ConfirmDialog
          open={confirmOpen}
          title="Đóng buổi điểm danh?"
          content="Sau khi đóng, sinh viên không điểm danh được nữa. Bạn vẫn sửa được kết quả trước khi xác nhận."
          okText="Đóng buổi"
          onConfirm={() => setConfirmOpen(false)}
          onCancel={() => setConfirmOpen(false)}
        />

        <ReasonModal
          open={reasonOpen}
          title="Điểm danh thủ công"
          hint="Nút xác nhận chỉ mở khi đã chọn nguyên nhân và nhập lý do tối thiểu 5 ký tự."
          categoryOptions={Object.values(MANUAL_REASON).map((value) => ({
            value,
            label: MANUAL_REASON_LABEL[value],
          }))}
          okText="Ghi nhận"
          onSubmit={(values) => {
            setLastReason(values.reason);
            setReasonOpen(false);
          }}
          onCancel={() => setReasonOpen(false)}
        />
      </Card>

    </div>
  );
}
