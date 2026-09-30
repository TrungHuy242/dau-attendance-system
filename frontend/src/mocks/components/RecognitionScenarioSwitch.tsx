import { useState } from 'react';
import { Button, Flex, Popconfirm, Select, Tooltip, Typography } from 'antd';
import { CloseOutlined, ExperimentOutlined, ReloadOutlined } from '@ant-design/icons';
import { FONT_SIZE, PALETTE, RADIUS, SHADOW, SPACE } from '@/shared/theme/tokens';
import { khoiPhucSeed } from '../db';
import { isMockEnabled } from '../env';
import {
  ENROLLMENT_SCENARIO_OPTIONS,
  SCENARIO_OPTIONS,
  SPEED_OPTIONS,
  getEnrollmentScenario,
  getRecognitionSpeed,
  getScenario,
  setEnrollmentScenario,
  setRecognitionSpeed,
  setScenario,
  type EnrollmentScenario,
  type RecognitionScenario,
  type RecognitionSpeed,
} from '../scenario';

/**
 * Bo chuyen kich ban nhan dien — CHI CO O MOI TRUONG DEV (STEP5 muc 5).
 * Man hinh S-23 can thu du 6 outcome ma chua co model AI nao.
 *
 * Phai XOA khoi ban demo cuoi cung: chi render khi DEV va mock dang bat.
 */
export function RecognitionScenarioSwitch() {
  const [value, setValue] = useState<RecognitionScenario>(() => getScenario());
  const [speed, setSpeed] = useState<RecognitionSpeed>(() => getRecognitionSpeed());
  const [chup, setChup] = useState<EnrollmentScenario>(() => getEnrollmentScenario());
  /**
   * Mac dinh THU GON. Bang du lieu cua cac man hinh quan tri chay sat mep phai,
   * va o dang mo rong widget nay che mat cot cuoi — da gap dung viec do khi
   * chup man hinh S-13.
   */
  const [mo, setMo] = useState(false);

  if (!isMockEnabled()) return null;

  if (!mo) {
    return (
      <Tooltip title="Công cụ dev: kịch bản nhận diện và khôi phục dữ liệu mẫu" placement="right">
        <Button
          shape="circle"
          icon={<ExperimentOutlined />}
          onClick={() => setMo(true)}
          // Goc DUOI TRAI, tren vung trong cua menu trai — o goc phai no de len nut
          // "Ket thuc phien" (S-23) va goc bang (S-25). Sua 30/09/2026.
          style={{
            position: 'fixed',
            left: SPACE.base,
            bottom: SPACE.base,
            zIndex: 1000,
            boxShadow: SHADOW.subtle,
          }}
        />
      </Tooltip>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        left: SPACE.base,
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
      <Flex justify="space-between" align="center" style={{ marginBottom: SPACE.xs }}>
        <Tooltip title="Chỉ có ở môi trường dev. Ép kết quả của POST /sessions/:id/recognize.">
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            <ExperimentOutlined /> Kịch bản nhận diện (mock)
          </Typography.Text>
        </Tooltip>
        <Button
          type="text"
          size="small"
          icon={<CloseOutlined />}
          onClick={() => setMo(false)}
          aria-label="Thu gọn"
        />
      </Flex>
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
        Che do "cham" de thu ca DE NHAU: khung hinh moi den trong luc request truoc
        chua xong thi phai bi BO, khong xep hang. O nhip nhanh 150ms gan nhu khong
        bao gio dung vao tinh huong do.
      */}
      <Typography.Text
        type="secondary"
        style={{ fontSize: FONT_SIZE.xs, display: 'block', marginTop: SPACE.sm }}
      >
        Tốc độ trả lời nhận diện
      </Typography.Text>
      <Select<RecognitionSpeed>
        size="small"
        style={{ width: '100%', marginTop: SPACE.xs }}
        value={speed}
        options={[...SPEED_OPTIONS]}
        onChange={(next) => {
          setSpeed(next);
          setRecognitionSpeed(next);
        }}
      />

      {/* S-29 — ep ket qua chup dang ky khuon mat: dat / khong dat / trung cung lop / trung lop khac. */}
      <Typography.Text
        type="secondary"
        style={{ fontSize: FONT_SIZE.xs, display: 'block', marginTop: SPACE.sm }}
      >
        Kết quả chụp đăng ký
      </Typography.Text>
      <Select<EnrollmentScenario>
        size="small"
        style={{ width: '100%', marginTop: SPACE.xs }}
        value={chup}
        options={[...ENROLLMENT_SCENARIO_OPTIONS]}
        onChange={(next) => {
          setChup(next);
          setEnrollmentScenario(next);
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
