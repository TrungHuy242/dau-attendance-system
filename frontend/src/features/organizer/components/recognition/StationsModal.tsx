import { useState } from 'react';
import { Button, ConfigProvider, Flex, Input, Modal, QRCode, Segmented, Skeleton, Tag, Typography } from 'antd';
import { LoginOutlined, LogoutOutlined, MobileOutlined, QrcodeOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import { STATION_STATUS, STATION_STATUS_LABEL, stationLinkOf } from '@/shared/constants/station';
import type { Station } from '@/shared/schemas';
import { congTacTheme } from '@/shared/theme/antdTheme';
import { FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as RL, STATION_LABEL as L } from '../../constants/labels';
import { useCreateStation, useRevokeStation, useStations } from '../../hooks/useStations';

/** Canh ma QR — du lon de camera dien thoai bat duoc tu ~40 cm. */
const CO_QR = 200;
/** Be rong toi thieu cua o ten tram va dong chu canh QR truoc khi xuong dong. */
const RONG_TOI_THIEU = 180;

interface Props {
  sessionId: string;
  /** Phien chi check-in (BR-79): chi tao duoc tram cua VAO, cua RA khoa kem ly do bang chu. */
  checkoutEnabled: boolean;
  onClose: () => void;
}

/** Trang thai mot tram: CHU + mau ngu nghia (khong chi mau, CLAUDE.md muc 11). */
function NhanTrangThai({ t }: { t: Station }) {
  if (t.status === STATION_STATUS.ACTIVE) {
    return t.online ? <Tag color="success">{L.online}</Tag> : <Tag color="warning">{L.offline}</Tag>;
  }
  return <Tag>{STATION_STATUS_LABEL[t.status]}</Tag>;
}

/**
 * Hop quan ly tram camera dien thoai cua MH-23 (docs/09 muc 3, BR-70..BR-73). Ma ghep chi nam trong state
 * cua hop (bo nho) va chi hien ngay sau khi tao — may chu chi giu ban bam, mo lai hop la khong con thay.
 */
export function StationsModal({ sessionId, checkoutEnabled, onClose }: Props) {
  const ds = useStations(sessionId, true);
  const tao = useCreateStation(sessionId);
  const go = useRevokeStation(sessionId);
  const [huong, setHuong] = useState<MovementDirection>(checkoutEnabled ? MOVEMENT_DIRECTION.OUT : MOVEMENT_DIRECTION.IN);
  const [ten, setTen] = useState('');
  const [maMoi, setMaMoi] = useState<{ code: string; het: string } | null>(null);
  const [dangGo, setDangGo] = useState<Station | null>(null);
  const hetHan = maMoi !== null && dayjs().isAfter(maMoi.het);

  const taoMa = () =>
    tao.mutate(
      { direction: huong, label: ten.trim() || undefined },
      {
        onSuccess: (r) => {
          setMaMoi({ code: r.pairCode, het: r.station.pairExpiresAt });
          setTen('');
        },
      },
    );

  return (
    <Modal open title={L.modalTitle} onCancel={onClose} footer={null} width={640} destroyOnHidden>
      <Flex vertical gap={SPACE.base}>
        <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
          {L.intro}
        </Typography.Paragraph>

        <Flex gap={SPACE.sm} wrap align="end">
          <Flex vertical gap={SPACE.xs}>
            <Typography.Text>{L.directionLabel}</Typography.Text>
            <ConfigProvider theme={congTacTheme}>
              <Segmented<MovementDirection>
                value={huong}
                onChange={setHuong}
                options={[
                  { value: MOVEMENT_DIRECTION.IN, label: RL.stationIn, icon: <LoginOutlined /> },
                  { value: MOVEMENT_DIRECTION.OUT, label: RL.stationOut, icon: <LogoutOutlined />, disabled: !checkoutEnabled },
                ]}
              />
            </ConfigProvider>
          </Flex>
          <Flex vertical gap={SPACE.xs} style={{ flex: 1, minWidth: RONG_TOI_THIEU }}>
            <label htmlFor="tram-ten">{L.labelLabel}</label>
            <Input id="tram-ten" value={ten} maxLength={60} placeholder={L.labelPlaceholder} onChange={(e) => setTen(e.target.value)} />
          </Flex>
          <Button type="primary" icon={<QrcodeOutlined />} loading={tao.isPending} onClick={taoMa}>
            {L.create}
          </Button>
        </Flex>
        {checkoutEnabled ? null : (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.outLocked}
          </Typography.Text>
        )}

        {maMoi ? (
          <Flex
            gap={SPACE.base}
            align="center"
            wrap
            style={{ border: `${STROKE.hairline}px solid ${PALETTE.border}`, borderRadius: RADIUS.lg, padding: SPACE.base }}
          >
            <QRCode value={stationLinkOf(maMoi.code)} size={CO_QR} status={hetHan ? 'expired' : 'active'} onRefresh={taoMa} />
            <Typography.Text style={{ flex: 1, minWidth: RONG_TOI_THIEU }}>
              {hetHan ? L.qrExpired : L.qrHint(dayjs(maMoi.het).format('HH:mm'))}
            </Typography.Text>
          </Flex>
        ) : null}

        <Typography.Text strong style={{ borderTop: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingTop: SPACE.sm }}>
          {L.listTitle}
        </Typography.Text>
        {ds.isError ? (
          <ErrorState title={L.errorTitle} description={RL.errorDescription} onRetry={() => void ds.refetch()} />
        ) : ds.isPending ? (
          <Skeleton active paragraph={{ rows: 2 }} />
        ) : ds.data.length === 0 ? (
          <EmptyState description={L.empty} />
        ) : (
          <Flex vertical gap={SPACE.xs}>
            {ds.data.map((t) => (
              <Flex key={t.id} align="center" justify="space-between" gap={SPACE.sm} wrap>
                <span style={{ minWidth: 0 }}>
                  <MobileOutlined /> {t.label}{' '}
                  <span style={{ color: PALETTE.textSecondary, fontSize: FONT_SIZE.sm }}>
                    {t.direction === MOVEMENT_DIRECTION.OUT ? RL.stationOut : RL.stationIn}
                  </span>
                </span>
                <Flex align="center" gap={SPACE.xs}>
                  <NhanTrangThai t={t} />
                  {t.status !== STATION_STATUS.REVOKED ? (
                    <Button size="small" onClick={() => setDangGo(t)}>
                      {L.revoke}
                    </Button>
                  ) : null}
                </Flex>
              </Flex>
            ))}
          </Flex>
        )}
      </Flex>

      <ConfirmDialog
        open={dangGo !== null}
        title={L.revokeTitle}
        content={L.revokeContent}
        okText={L.revoke}
        confirmLoading={go.isPending}
        onConfirm={() => dangGo && go.mutate(dangGo.id, { onSuccess: () => setDangGo(null) })}
        onCancel={() => setDangGo(null)}
      />
    </Modal>
  );
}
