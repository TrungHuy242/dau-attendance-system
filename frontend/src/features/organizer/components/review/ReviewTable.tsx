import { useState } from 'react';
import { Flex, Input, Segmented } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DataTable } from '@/shared/components/DataTable';
import type { AttendanceRecord } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { REVIEW_FILTER, locKetQua, summarize, type ReviewFilter } from './reviewLogic';

/** Be ngang o tim. Nam ngoai thang SPACE vi day la kich thuoc bo cuc. */
const O_TIM_WIDTH = 280;

/**
 * Bang ket qua MH-24 dung chung cho ca 3 trang thai phien (dang mo, da dong, da xac nhan).
 * Ra soat 24/11/2026: truoc day 3 bang deu TAT phan trang — 88 nguoi la mot trang dai 6.200px, khong tim duoc ai.
 * Nay: o tim (ho ten khong dau / MSSV), nut loc nhanh co dem, phan trang 20 dong nhu moi bang khac.
 */
export function ReviewTable({ columns, records }: { columns: ColumnsType<AttendanceRecord>; records: AttendanceRecord[] }) {
  const [loc, setLoc] = useState<ReviewFilter>(REVIEW_FILTER.ALL);
  const [tim, setTim] = useState('');
  const dem = summarize(records);
  const hien = locKetQua(records, loc, tim);

  return (
    <Flex vertical gap={SPACE.sm}>
      <Flex gap={SPACE.sm} wrap align="center">
        <Input.Search
          allowClear
          placeholder={L.searchPlaceholder}
          aria-label={L.searchPlaceholder}
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          style={{ width: O_TIM_WIDTH, maxWidth: '100%' }}
        />
        <Segmented<ReviewFilter>
          value={loc}
          onChange={setLoc}
          options={[
            { value: REVIEW_FILTER.ALL, label: `${L.filterAll} ${dem.total}` },
            { value: REVIEW_FILTER.PRESENT, label: `${L.present} ${dem.present}` },
            { value: REVIEW_FILTER.ABSENT, label: `${L.absent} ${dem.absent}` },
            { value: REVIEW_FILTER.MANUAL, label: `${L.byManual} ${dem.byManual}` },
          ]}
        />
      </Flex>
      <DataTable<AttendanceRecord>
        rowKey="id"
        columns={columns}
        dataSource={hien}
        pageSize={20}
        emptyDescription={records.length > 0 ? L.filterEmpty : undefined}
      />
    </Flex>
  );
}
