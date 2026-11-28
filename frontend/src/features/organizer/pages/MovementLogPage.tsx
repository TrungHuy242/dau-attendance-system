// Hallmark · pre-emit critique: P4 H4 E4 S4 R5 V3
import { useMemo, useState } from 'react';
import { App, Button, Flex, Input, Segmented, Select, Skeleton, Typography } from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_SOURCE_LABEL,
  MOVEMENT_DIRECTION,
  MOVEMENT_DIRECTION_LABEL,
  SESSION_STATUS,
  type AttendanceSource,
  type MovementDirection,
} from '@/shared/constants/attendance';
import type { MovementLogRow } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { getEventPermissions } from '@/shared/utils/eventAccess';
import { MovementTimeline } from '../components/report/MovementTimeline';
import { movementLogColumns, tenCua } from '../components/report/movementLogColumns';
import { MOVEMENT_LOG_LABEL as L } from '../constants/labels';
import { useEvent } from '../hooks/useEvents';
import { useEventMovements, useExportMovements } from '../hooks/useReport';

/** Rong o tim va o chon — vua mot hang tren man 1280. */
const O_TIM = 240;
const O_CHON = 180;
const TAT_CA = 'ALL';

/**
 * Nhat ky ra/vao cua MOT su kien (docs/09 muc 5b, N11) — kieu trang nhat ky thao tac: moi luot vao / ra theo thoi
 * gian, loc theo nguoi / huong / nguon / cua; bam ten mo dong thoi gian cua nguoi do (recordId lay tu chinh phan hoi).
 * Quyen nhu xem bao cao: Truong ban, Nhom Check-in, Nhom Moi khach, Admin (may chu chan).
 */
export function MovementLogPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const suKien = useEvent(eventId);
  const luot = useEventMovements(eventId);
  const xuat = useExportMovements();
  const [tim, setTim] = useState('');
  const [huong, setHuong] = useState<MovementDirection | typeof TAT_CA>(TAT_CA);
  const [nguon, setNguon] = useState<AttendanceSource | typeof TAT_CA>(TAT_CA);
  const [cua, setCua] = useState<string>(TAT_CA);
  const [xem, setXem] = useState<MovementLogRow | null>(null);

  const ds = useMemo(() => luot.data ?? [], [luot.data]);
  const cacCua = useMemo(() => [...new Set(ds.map(tenCua))].sort(), [ds]);
  const loc = useMemo(() => {
    const t = tim.trim().toLowerCase();
    return ds.filter(
      (r) =>
        (!t || r.fullName.toLowerCase().includes(t)) &&
        (huong === TAT_CA || r.direction === huong) &&
        (nguon === TAT_CA || r.source === nguon) &&
        (cua === TAT_CA || tenCua(r) === cua),
    );
  }, [ds, tim, huong, nguon, cua]);

  const ten = suKien.data ? `${suKien.data.code} · ${suKien.data.name}` : '';
  // BR-67: chi Truong ban, chi khi phien da xac nhan (may chu van kiem).
  const duocSua =
    getEventPermissions(suKien.data?.myAccess ?? null).canEditAttendance &&
    suKien.data?.checkinSession?.status === SESSION_STATUS.CONFIRMED;
  const header = (
    <PageHeader
      title={L.pageTitle}
      description={ten ? L.pageDescription(ten) : undefined}
      extra={
        <>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/organizer/events/${eventId}`)}>
            {L.back}
          </Button>
          <Button
            icon={<DownloadOutlined />}
            loading={xuat.isPending}
            disabled={ds.length === 0}
            onClick={() =>
              xuat.mutate(
                { eventId, fileName: `luot-ra-vao-${suKien.data?.code ?? eventId}.csv` },
                { onError: (e) => message.error(apiErrorMessage(e) || L.exportFailed) },
              )
            }
          >
            {L.exportCsv}
          </Button>
        </>
      }
    />
  );

  if (luot.isError || suKien.isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void luot.refetch()} />
      </>
    );
  }
  if (luot.isPending) {
    return (
      <>
        {header}
        <Skeleton active paragraph={{ rows: 8 }} />
      </>
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      {header}
      <Flex align="center" gap={SPACE.sm} wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={L.searchPlaceholder}
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          style={{ width: O_TIM }}
          aria-label={L.searchPlaceholder}
        />
        <Segmented<MovementDirection | typeof TAT_CA>
          value={huong}
          onChange={setHuong}
          options={[
            { value: TAT_CA, label: L.directionAll },
            { value: MOVEMENT_DIRECTION.IN, label: MOVEMENT_DIRECTION_LABEL.IN },
            { value: MOVEMENT_DIRECTION.OUT, label: MOVEMENT_DIRECTION_LABEL.OUT },
          ]}
        />
        <Select<AttendanceSource | typeof TAT_CA>
          value={nguon}
          onChange={setNguon}
          style={{ width: O_CHON }}
          aria-label={L.colSource}
          options={[
            { value: TAT_CA, label: L.sourceAll },
            ...(Object.values(ATTENDANCE_SOURCE) as AttendanceSource[]).map((s) => ({ value: s, label: ATTENDANCE_SOURCE_LABEL[s] })),
          ]}
        />
        <Select<string>
          value={cua}
          onChange={setCua}
          style={{ width: O_CHON }}
          aria-label={L.colDoor}
          options={[{ value: TAT_CA, label: L.doorAll }, ...cacCua.map((c) => ({ value: c, label: c }))]}
        />
        <Typography.Text type="secondary">{L.count(loc.length, ds.length)}</Typography.Text>
      </Flex>
      <DataTable<MovementLogRow>
        rowKey={(r) => `${r.recordId}-${r.at}-${r.direction}`}
        columns={movementLogColumns(setXem)}
        dataSource={loc}
        emptyDescription={ds.length === 0 ? L.empty : L.emptyFiltered}
        pageSize={20}
      />
      <MovementTimeline
        recordId={xem?.recordId ?? null}
        fullName={xem?.fullName ?? ''}
        onClose={() => setXem(null)}
        canEdit={duocSua}
      />
    </Flex>
  );
}
