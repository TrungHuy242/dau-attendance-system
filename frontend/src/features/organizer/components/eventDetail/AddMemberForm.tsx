/*
 * Bieu mau them thanh vien ban to chuc su kien danh cho Truong ban.
 * Tim ung vien qua member-candidates?search= (BR-51), chon nhom va gui len.
 * BR-51 sua (docs/09 muc 6): ung vien gom ca sinh vien — hien MSSV de chon dung nguoi (Bi thu, Lop truong chi doan).
 */
import { useEffect, useState } from 'react';
import { App, Button, Card, Flex, Select, Typography } from 'antd';
import { UserAddOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { EVENT_TEAM, EVENT_TEAM_LABEL, type EventTeam } from '@/shared/constants/events';
import { SPACE } from '@/shared/theme/tokens';
import { MEMBERS_TAB_LABEL as L } from '../../constants/labels';
import { useAddEventMember, useMemberCandidates } from '../../hooks/useEventMembers';

/** O tim du rong de doc ten + email + don vi; o chon nhom vua nhan dai nhat "Nhom Moi khach". */
const O_TIM_MIN_WIDTH = 240; // vua man 320px: 320 - le trang 32 - le the 24 = 264
const O_NHOM_WIDTH = 220;

export function AddMemberForm({
  eventId,
  isEnded,
}: {
  eventId: string;
  isEnded: boolean;
}) {
  const { message } = App.useApp();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<EventTeam>(EVENT_TEAM.OPERATIONS);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const candidatesQuery = useMemberCandidates(eventId, debouncedSearch, !isEnded);
  const addMember = useAddEventMember(eventId);

  const teamOptions = [
    { value: EVENT_TEAM.OPERATIONS, label: EVENT_TEAM_LABEL[EVENT_TEAM.OPERATIONS] },
    { value: EVENT_TEAM.GUESTS, label: EVENT_TEAM_LABEL[EVENT_TEAM.GUESTS] },
  ];

  const candidateOptions = (candidatesQuery.data ?? []).map((c) => ({
    value: c.id,
    label: c.studentCode
      ? `${c.fullName} · ${L.candidateStudent(c.studentCode)} (${c.organization})`
      : `${c.fullName} · ${c.email} (${c.organization})`,
  }));

  const handleAdd = () => {
    if (!selectedUserId) return;
    addMember.mutate(
      { userId: selectedUserId, team: selectedTeam },
      {
        onSuccess: () => {
          setSelectedUserId(null);
          setSearch('');
          message.success(L.addSuccess);
        },
        onError: (err) => {
          message.error(apiErrorMessage(err));
        },
      },
    );
  };

  return (
    <Card size="small" title={L.addMemberTitle}>
      <Flex vertical gap={SPACE.sm}>
        <Flex gap={SPACE.sm} wrap>
          <Select
            showSearch
            allowClear
            disabled={isEnded}
            placeholder={L.candidatePlaceholder}
            style={{ minWidth: O_TIM_MIN_WIDTH, flex: 1 }}
            value={selectedUserId}
            onChange={(val) => setSelectedUserId(val ?? null)}
            onSearch={setSearch}
            filterOption={false}
            loading={candidatesQuery.isPending}
            options={candidateOptions}
            notFoundContent={
              candidatesQuery.isPending
                ? undefined
                : candidatesQuery.isError
                  ? L.candidateError
                  : L.candidateEmpty
            }
          />
          <Select
            disabled={isEnded}
            style={{ width: O_NHOM_WIDTH }}
            value={selectedTeam}
            onChange={setSelectedTeam}
            options={teamOptions}
          />
          <Button
            type="primary"
            icon={<UserAddOutlined />}
            disabled={isEnded || !selectedUserId}
            loading={addMember.isPending}
            onClick={handleAdd}
          >
            {L.addMember}
          </Button>
        </Flex>
        {isEnded ? (
          <Typography.Text type="secondary">{L.endedLocked}</Typography.Text>
        ) : null}
      </Flex>
    </Card>
  );
}

