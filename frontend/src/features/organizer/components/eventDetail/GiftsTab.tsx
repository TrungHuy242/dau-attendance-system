import { useMemo, useState } from 'react';
import { App, Button, Card, Checkbox, Col, Flex, Input, Result, Row, Skeleton, Statistic, Tooltip } from 'antd';
import { CheckOutlined, GiftOutlined, RollbackOutlined, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import type { Event, GiftRow } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { GIFTS_TAB_LABEL as L } from '../../constants/labels';
import { useGifts, useGiveGift, useRevokeGift } from '../../hooks/useGifts';
import { RevokeGiftModal } from './RevokeGiftModal';

/** Cot don vi: cung be rong voi bang ket qua (reviewColumns). */
const ORG_CELL_WIDTH = 220;
const SEARCH_BOX_WIDTH = 260;

export function GiftsTab({ event }: { event: Event }) {
  const { message } = App.useApp();
  const currentUser = useAuthStore((s) => s.user);
  const giftsQuery = useGifts(event.id);
  const giveGiftMutation = useGiveGift(event.id);
  const revokeGiftMutation = useRevokeGift(event.id);

  const [searchText, setSearchText] = useState('');
  const [onlyGuests, setOnlyGuests] = useState(false);
  const [revokingRow, setRevokingRow] = useState<GiftRow | null>(null);

  const summary = giftsQuery.data?.summary;
  const rawRows = giftsQuery.data?.rows;

  const isOutOfGifts = summary?.remaining !== null && summary?.remaining !== undefined && summary.remaining <= 0;

  const filteredRows = useMemo(() => {
    if (!rawRows) return [];
    return rawRows.filter((r) => {
      if (onlyGuests && !r.isGuest) return false;
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        const matchName = r.fullName.toLowerCase().includes(q);
        const matchOrg = r.organization.toLowerCase().includes(q);
        if (!matchName && !matchOrg) return false;
      }
      return true;
    });
  }, [rawRows, onlyGuests, searchText]);

  const handleGiveGift = (row: GiftRow) => {
    giveGiftMutation.mutate(row.participantId, {
      onSuccess: () => {
        message.success(L.giveSuccess);
      },
      onError: (err) => message.error(apiErrorMessage(err)),
    });
  };

  const handleRevokeGift = (reason: string) => {
    if (!revokingRow) return;
    revokeGiftMutation.mutate(
      { participantId: revokingRow.participantId, reason },
      {
        onSuccess: () => {
          message.success(L.revokeSuccess);
          setRevokingRow(null);
        },
        onError: (err) => message.error(apiErrorMessage(err)),
      },
    );
  };

  if (!event.hasGifts) {
    return (
      <Card size="small">
        <Result
          icon={<GiftOutlined />}
          title={L.notEnabledTitle}
          subTitle={L.notEnabledDesc}
        />
      </Card>
    );
  }

  const columns: ColumnsType<GiftRow> = [
    {
      title: L.colFullName,
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
    },
    {
      title: L.colOrganization,
      dataIndex: 'organization',
      key: 'organization',
      // Be rong co dinh -> don vi dai xuong dong, cot thao tac khong bi cat o man 1280 (ra soat 24/11/2026).
      width: ORG_CELL_WIDTH,
    },
    {
      title: L.colType,
      key: 'isGuest',
      render: (_, r) => (r.isGuest ? L.typeGuest : L.typeInternal),
    },
    {
      title: L.colAttendance,
      dataIndex: 'attendanceStatus',
      key: 'attendanceStatus',
      render: (st: GiftRow['attendanceStatus']) => (st === ATTENDANCE_STATUS.PRESENT ? L.attPresent : L.attAbsent),
    },
    {
      title: L.colGift,
      key: 'gift',
      render: (_, r) => {
        if (!r.giftReceived) return L.giftNotReceived;
        const timeStr = r.givenAt ? dayjs(r.givenAt).format('HH:mm') : '';
        return (
          <span>
            {L.giftReceivedPrefix} <span style={{ fontFamily: FONT.mono }}>{timeStr}</span>{' '}
            {L.giftReceivedBy(r.givenByName ?? '')}
          </span>
        );
      },
    },
    {
      title: L.colActions,
      key: 'actions',
      align: 'right',
      render: (_, r) => {
        if (r.giftReceived) {
          return (
            <Button
              size="small"
              type="link"
              danger
              icon={<RollbackOutlined />}
              onClick={() => setRevokingRow(r)}
            >
              {L.actionRevoke}
            </Button>
          );
        }

        // Chi nguoi CO MAT moi nhan qua (BR-55). May chu van chan (422); dong nay de khoi bam vo ich.
        if (r.attendanceStatus !== ATTENDANCE_STATUS.PRESENT) return null;

        // Dòng có mặt
        const isSelf = r.participantId === currentUser?.id;
        const disabled = isSelf || isOutOfGifts;
        const tooltipText = isSelf ? L.selfLocked : isOutOfGifts ? L.outOfGifts : '';

        const btn = (
          <Button
            size="small"
            type="primary"
            icon={<CheckOutlined />}
            disabled={disabled}
            loading={giveGiftMutation.isPending && giveGiftMutation.variables === r.participantId}
            onClick={() => handleGiveGift(r)}
          >
            {L.actionGive}
          </Button>
        );

        if (disabled && tooltipText) {
          return <Tooltip title={tooltipText}><span>{btn}</span></Tooltip>;
        }
        return btn;
      },
    },
  ];

  let tableContent;
  if (giftsQuery.isPending) {
    tableContent = (
      <Card size="small">
        <Skeleton active paragraph={{ rows: 4 }} />
      </Card>
    );
  } else if (giftsQuery.isError) {
    tableContent = (
      <ErrorState
        title={L.errorTitle}
        description={apiErrorMessage(giftsQuery.error, L.errorDescription)}
        onRetry={() => void giftsQuery.refetch()}
      />
    );
  } else if (filteredRows.length === 0) {
    tableContent = <EmptyState description={L.empty} />;
  } else {
    tableContent = (
      <DataTable<GiftRow>
        rowKey="participantId"
        columns={columns}
        dataSource={filteredRows}
        pageSize={20}
      />
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      <Card size="small">
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={8}>
            <Statistic title={L.statGiven} value={summary?.given ?? 0} />
          </Col>
          <Col xs={12} sm={8}>
            <Statistic
              title={L.statRemaining}
              value={summary?.remaining !== null && summary?.remaining !== undefined ? summary.remaining : L.unlimited}
            />
          </Col>
        </Row>
      </Card>

      <Flex justify="space-between" align="center" wrap="wrap" gap={SPACE.xs}>
        <Input
          prefix={<SearchOutlined />}
          placeholder={L.searchPlaceholder}
          allowClear
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          style={{ width: SEARCH_BOX_WIDTH }}
        />
        <Checkbox checked={onlyGuests} onChange={(e) => setOnlyGuests(e.target.checked)}>
          {L.filterGuestOnly}
        </Checkbox>
      </Flex>

      <Card size="small" title={L.tabTitle}>
        {tableContent}
      </Card>

      <RevokeGiftModal
        open={revokingRow !== null}
        participantName={revokingRow?.fullName ?? ''}
        confirmLoading={revokeGiftMutation.isPending}
        onCancel={() => setRevokingRow(null)}
        onSubmit={({ reason }) => handleRevokeGift(reason)}
      />
    </Flex>
  );
}
