import { useState } from 'react';
import { Button, Popconfirm, Select, Tooltip, Typography } from 'antd';
import { ExperimentOutlined, ReloadOutlined } from '@ant-design/icons';
import { FONT_SIZE, PALETTE, RADIUS, SHADOW, SPACE } from '@/shared/theme/tokens';
import { khoiPhucSeed } from '../db';
import { isMockEnabled } from '../env';
import {
  SCENARIO_OPTIONS,
  getScenario,
  setScenario,
  type RecognitionScenario,
} from '../scenario';

/**
 * Bo chuyen kich ban nhan dien — CHI CO O MOI TRUONG DEV (STEP5 muc 5).
 * Man hinh S-23 can thu du 6 outcome ma chua co model AI nao.
 *
 * Phai XOA khoi ban demo cuoi cung: chi render khi DEV va mock dang bat.
 */
export function RecognitionScenarioSwitch() {
  const [value, setValue] = useState<RecognitionScenario>(() => getScenario());

  if (!isMockEnabled()) return null;

  return (
    <div
      style={{
        position: 'fixed',
        right: SPACE.base,
        bottom: SPACE.base,
        zIndex: 1000,
        background: PALETTE.bgContainer,
        border: `1px solid ${PALETTE.border}`,
        borderRadius: RADIUS.lg,
        boxShadow: SHADOW.subtle,
        padding: SPACE.md,
        maxWidth: 280,
      }}
    >
      <Tooltip title="Chỉ có ở môi trường dev. Ép kết quả của POST /sessions/:id/recognize.">
        <Typography.Text
          type="secondary"
          style={{ fontSize: FONT_SIZE.xs, display: 'block', marginBottom: SPACE.xs }}
        >
          <ExperimentOutlined /> Kịch bản nhận diện (mock)
        </Typography.Text>
      </Tooltip>
      <Select<RecognitionScenario>
        size="small"
        style={{ width: '100%' }}
        value={value}
        options={[...SCENARIO_OPTIONS]}
        onChange={(next) => {
          setValue(next);
          setScenario(next);
        }}
      />

      {/*
        Du lieu mock gio song qua F5 (luu trong sessionStorage cua tab). Tien khi
        thu mot luong nhieu buoc, nhung cung co nghia la mot lan thu hong se
        theo minh mai — nen phai co duong ve trang thai goc.
        Tai lai trang sau khi don: moi man hinh dang mo deu dang giu du lieu cu.
      */}
      <Popconfirm
        title="Khôi phục dữ liệu mẫu?"
        description="Mọi thay đổi trong tab này sẽ mất và trang sẽ tải lại."
        okText="Khôi phục"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        onConfirm={() => {
          khoiPhucSeed();
          window.location.reload();
        }}
      >
        <Button
          size="small"
          icon={<ReloadOutlined />}
          style={{ width: '100%', marginTop: SPACE.sm }}
        >
          Khôi phục dữ liệu mẫu
        </Button>
      </Popconfirm>
    </div>
  );
}
