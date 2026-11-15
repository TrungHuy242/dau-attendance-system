/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-22 — Chi tiet su kien. Chia the AntD Tabs gom Tong quan va Ban to chuc.
 * Khoa the dong bo qua query ?tab=.
 * Nut va chuc nang an/hien theo eventAccess.
 */
import { useEffect } from 'react';
import { Button, Card, Flex, Skeleton, Tabs } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiErrorMessage, apiErrorStatus } from '@/shared/api/axiosClient';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { SPACE } from '@/shared/theme/tokens';
import { getEventPermissions } from '@/shared/utils/eventAccess';
import { GiftsTab } from '../components/eventDetail/GiftsTab';
import { InvitationsTab } from '../components/eventDetail/InvitationsTab';
import { MembersTab } from '../components/eventDetail/MembersTab';
import { NutSuKien } from '../components/eventDetail/NutSuKien';
import { OverviewTab } from '../components/eventDetail/OverviewTab';
import {
  EVENT_DETAIL_LABEL as L,
  GIFTS_TAB_LABEL,
  INVITATIONS_TAB_LABEL,
  MEMBERS_TAB_LABEL,
} from '../constants/labels';
import { useEvent } from '../hooks/useEvents';

const TAB_KEYS = ['overview', 'members', 'invitations', 'gifts'] as const;
type TabKey = (typeof TAB_KEYS)[number];

export function EventDetailPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const suKien = useEvent(eventId);

  const rawTab = searchParams.get('tab');

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate('/organizer')}>
      <LeftOutlined /> {L.back}
    </Button>
  );

  const e = suKien.data;
  const permissions = getEventPermissions(e?.myAccess ?? null);

  const canSeeMembers = e?.myAccess !== null;
  const canSeeInvitations = e?.myAccess !== null;
  const canSeeGifts = permissions.canManageGifts;

  // Xác định activeTab hợp lệ theo quyền
  let resolvedTab: TabKey = 'overview';
  if (rawTab === 'members' && canSeeMembers) {
    resolvedTab = 'members';
  } else if (rawTab === 'invitations' && canSeeInvitations) {
    resolvedTab = 'invitations';
  } else if (rawTab === 'gifts' && canSeeGifts) {
    resolvedTab = 'gifts';
  }

  // Tự động về overview nếu url trỏ tới tab không được phép xem
  useEffect(() => {
    if (!suKien.data) return;
    if (rawTab && rawTab !== 'overview' && resolvedTab === 'overview') {
      navigate(`/organizer/events/${eventId}`, { replace: true });
    }
  }, [rawTab, resolvedTab, suKien.data, navigate, eventId]);

  const handleTabChange = (key: string) => {
    setSearchParams(key === 'overview' ? {} : { tab: key });
  };

  if (suKien.isError) {
    const khongThay = [403, 404].includes(apiErrorStatus(suKien.error) ?? 0);
    return (
      <>
        {quayLai}
        <ErrorState
          title={khongThay ? L.notFoundTitle : L.errorTitle}
          description={khongThay ? L.notFoundDesc : apiErrorMessage(suKien.error, L.errorDescription)}
          onRetry={khongThay ? undefined : () => void suKien.refetch()}
        />
      </>
    );
  }

  if (suKien.isPending || !e) {
    return (
      <>
        {quayLai}
        <Flex vertical gap={SPACE.base}>
          <Card size="small">
            <Skeleton active paragraph={{ rows: 3 }} />
          </Card>
          <Card size="small">
            <Skeleton active paragraph={{ rows: 6 }} />
          </Card>
        </Flex>
      </>
    );
  }

  const tabItems = [
    {
      key: 'overview',
      label: L.tabOverview,
      children: <OverviewTab event={e} permissions={permissions} />,
    },
    ...(canSeeMembers
      ? [
          {
            key: 'members',
            label: MEMBERS_TAB_LABEL.tabTitle,
            children: <MembersTab event={e} permissions={permissions} />,
          },
        ]
      : []),
    ...(canSeeInvitations
      ? [
          {
            key: 'invitations',
            label: INVITATIONS_TAB_LABEL.tabTitle,
            children: <InvitationsTab event={e} permissions={permissions} />,
          },
        ]
      : []),
    ...(canSeeGifts
      ? [
          {
            key: 'gifts',
            label: GIFTS_TAB_LABEL.tabTitle,
            children: <GiftsTab event={e} />,
          },
        ]
      : []),
  ];

  return (
    <>
      {quayLai}
      <PageHeader
        title={e.name}
        description={
          <Flex gap={SPACE.sm} align="center" wrap>
            <span>{e.code}</span>
            <EventStatusTag status={e.status} />
          </Flex>
        }
        extra={<NutSuKien event={e} permissions={permissions} />}
      />
      <Tabs
        activeKey={resolvedTab}
        onChange={handleTabChange}
        items={tabItems}
      />
    </>
  );
}

