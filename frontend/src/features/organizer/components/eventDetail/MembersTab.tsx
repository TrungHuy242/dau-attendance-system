/*
 * The Ban to chuc cua MH-22.
 * Hien thi Truong ban, danh sach thanh vien ban to chuc.
 * Truong ban co quyen them thanh vien, doi nhom va xoa khoi ban to chuc.
 */
import { useState } from 'react';
import { App, Button, Card, Flex, Select, Skeleton, Typography } from 'antd';
import { DeleteOutlined, UserOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { EVENT_STATUS, EVENT_TEAM, EVENT_TEAM_LABEL, type EventTeam } from '@/shared/constants/events';
import type { Event, EventMember } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { MEMBERS_TAB_LABEL as L } from '../../constants/labels';
import {
  useEventMembers,
  useRemoveEventMember,
  useUpdateEventMember,
} from '../../hooks/useEventMembers';
import { AddMemberForm } from './AddMemberForm';

/** Vua nhan dai nhat "Nhom Quan ly su kien" o co chu nho cua bang. */
const O_NHOM_WIDTH = 190;

const mono = (v: string) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

export function MembersTab({
  event,
  permissions,
}: {
  event: Event;
  permissions: EventPermissions;
}) {
  const { message } = App.useApp();
  const membersQuery = useEventMembers(event.id);
  const updateMember = useUpdateEventMember(event.id);
  const removeMember = useRemoveEventMember(event.id);

  const [memberToRemove, setMemberToRemove] = useState<EventMember | null>(null);

  const isEnded = event.status === EVENT_STATUS.ENDED;
  const canManage = permissions.canManageMembers;

  const teamOptions = [
    { value: EVENT_TEAM.OPERATIONS, label: EVENT_TEAM_LABEL[EVENT_TEAM.OPERATIONS] },
    { value: EVENT_TEAM.GUESTS, label: EVENT_TEAM_LABEL[EVENT_TEAM.GUESTS] },
  ];

  const handleTeamChange = (member: EventMember, newTeam: EventTeam) => {
    if (newTeam === member.team) return;
    updateMember.mutate(
      { memberId: member.id, body: { team: newTeam } },
      {
        onSuccess: () => {
          message.success(L.updateSuccess);
        },
        onError: (err) => {
          message.error(apiErrorMessage(err));
        },
      },
    );
  };

  const handleConfirmRemove = () => {
    if (!memberToRemove) return;
    removeMember.mutate(memberToRemove.id, {
      onSuccess: () => {
        setMemberToRemove(null);
        message.success(L.removeSuccess);
      },
      onError: (err) => {
        setMemberToRemove(null);
        message.error(apiErrorMessage(err));
      },
    });
  };

  const columns: ColumnsType<EventMember> = [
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
    },
    {
      title: L.colTeam,
      key: 'team',
      render: (_, m) =>
        canManage ? (
          <Select
            size="small"
            disabled={isEnded}
            value={m.team}
            onChange={(val) => handleTeamChange(m, val)}
            options={teamOptions}
            style={{ width: O_NHOM_WIDTH }}
          />
        ) : (
          <span>{EVENT_TEAM_LABEL[m.team]}</span>
        ),
    },
    {
      title: L.colAddedAt,
      dataIndex: 'addedAt',
      key: 'addedAt',
      render: (v: string) => mono(dayjs(v).format('HH:mm DD/MM/YYYY')),
    },
  ];

  if (canManage) {
    columns.push({
      title: L.colActions,
      key: 'actions',
      align: 'right',
      render: (_, m) => (
        <Button
          danger
          size="small"
          type="link"
          icon={<DeleteOutlined />}
          disabled={isEnded}
          onClick={() => setMemberToRemove(m)}
        >
          {L.removeOk}
        </Button>
      ),
    });
  }

  let tableContent;
  if (membersQuery.isPending) {
    tableContent = (
      <Card size="small">
        <Skeleton active paragraph={{ rows: 4 }} />
      </Card>
    );
  } else if (membersQuery.isError) {
    tableContent = (
      <ErrorState
        title={L.errorTitle}
        description={apiErrorMessage(membersQuery.error, L.errorDescription)}
        onRetry={() => void membersQuery.refetch()}
      />
    );
  } else if (membersQuery.data.length === 0) {
    tableContent = <EmptyState description={L.empty} />;
  } else {
    tableContent = (
      <DataTable<EventMember>
        rowKey="id"
        columns={columns}
        dataSource={membersQuery.data}
        pageSize={20}
      />
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      <Card size="small">
        <Flex gap={SPACE.xs} align="center">
          <UserOutlined />
          <Typography.Text strong>{L.leadTitle(event.organizerName)}</Typography.Text>
        </Flex>
      </Card>

      {canManage ? <AddMemberForm eventId={event.id} isEnded={isEnded} /> : null}

      <Card size="small" title={L.tabTitle}>
        {tableContent}
      </Card>

      <ConfirmDialog
        open={memberToRemove !== null}
        title={L.removeConfirmTitle}
        content={memberToRemove ? L.removeConfirmContent(memberToRemove.fullName) : ''}
        okText={L.removeOk}
        danger
        confirmLoading={removeMember.isPending}
        onCancel={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
      />
    </Flex>
  );
}

