import { useState } from 'react';
import { Button, Flex, Popconfirm, Select, Tooltip, Typography } from 'antd';
import { CloseOutlined, ExperimentOutlined, ReloadOutlined } from '@ant-design/icons';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SHADOW, SPACE } from '@/shared/theme/tokens';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useNow } from '@/shared/hooks/useNow';
import { db, khoiPhucSeed } from '../db';
import { isMockEnabled } from '../env';
import {
  ENROLL_SCENARIO_OPTIONS,
  UPLOAD_SCENARIO_OPTIONS,
  SCENARIO_OPTIONS,
  getEnrollScenario,
  getUploadScenario,
  setEnrollScenario,
  setUploadScenario,
  type EnrollScenario,
  type UploadScenario,
  SPEED_OPTIONS,
  getRecognitionSpeed,
  getScenario,
  setRecognitionSpeed,
  setScenario,
  type RecognitionScenario,
  type RecognitionSpeed,
} from '../scenario';

/**
 * Bo chuyen kich ban nhan dien — CHI CO O MOI TRUONG DEV .
 * Man hinh check-in can thu du cac outcome ma chua co model AI nao.
 *
 * Phai XOA khoi ban demo cuoi cung: chi render khi DEV va mock dang bat.
 */
export function RecognitionScenarioSwitch() {
  const [value, setValue] = useState<RecognitionScenario>(() => getScenario());
  const [speed, setSpeed] = useState<RecognitionSpeed>(() => getRecognitionSpeed());
  const [enroll, setEnroll] = useState<EnrollScenario>(() => getEnrollScenario());
  const [upload, setUpload] = useState<UploadScenario>(() => getUploadScenario());
  // Doc lai ma xac nhan moi giay khi dang mo — ma do handler phat ra, khong qua React.
  useNow(1000);
  /**
   * Mac dinh THU GON. Bang du lieu cua cac man hinh quan tri chay sat mep phai,
   * va o dang mo rong widget nay che mat cot cuoi — da gap dung viec do khi
   * chup mot man quan tri.
   */
  const [mo, setMo] = useState(false);
  /**
   * Dien thoai (bo cuc doc MH-23): menu trai da an, nut dieu khien xep ben TRAI va xuong
   * dong — goc duoi trai de len "Check-in thu cong". Hang cuoi chi co mot nut nen goc PHAI trong.
   */
  const hep = useMediaQuery('(max-width: 767.98px)');
  const goc = hep ? { right: SPACE.base } : { left: SPACE.base };

  if (!isMockEnabled()) return null;

  if (!mo) {
    return (
      <Tooltip title="Công cụ dev: kịch bản nhận diện và khôi phục dữ liệu mẫu" placement="right">
        <Button
          shape="circle"
          icon={<ExperimentOutlined />}
          onClick={() => setMo(true)}
          // Goc DUOI TRAI, tren vung trong cua menu trai — o goc phai no de len nut
          // "Ket thuc phien" (MH-23) va goc bang (MH-24). Sua 30/09/2026.
          style={{
            position: 'fixed',
            ...goc,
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
        ...goc,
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

      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs, display: 'block', marginTop: SPACE.sm }}>
        Kịch bản gửi khuôn mặt
      </Typography.Text>
      <Select<EnrollScenario>
        size="small"
        style={{ width: '100%', marginTop: SPACE.xs }}
        value={enroll}
        options={[...ENROLL_SCENARIO_OPTIONS]}
        onChange={(next) => {
          setEnroll(next);
          setEnrollScenario(next);
        }}
      />

      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs, display: 'block', marginTop: SPACE.sm }}>
        Chất lượng ảnh tải lên
      </Typography.Text>
      <Select<UploadScenario>
        size="small"
        style={{ width: '100%', marginTop: SPACE.xs }}
        value={upload}
        options={[...UPLOAD_SCENARIO_OPTIONS]}
        onChange={(next) => {
          setUpload(next);
          setUploadScenario(next);
        }}
      />

      {/* MH-03 — mock khong gui email that: ma vua phat hien o day de nguoi thu nhap vao. */}
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs, display: 'block', marginTop: SPACE.sm }}>
        Mã xác nhận email gần nhất
      </Typography.Text>
      {db.lastVerifyCode ? (
        <Typography.Text data-testid="ma-xac-nhan-dev" copyable={{ text: db.lastVerifyCode.code }} style={{ fontSize: FONT_SIZE.sm }}>
          <span style={{ fontFamily: FONT.mono }}>{db.lastVerifyCode.code}</span> · {db.lastVerifyCode.email}
        </Typography.Text>
      ) : (
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs, display: 'block' }}>
          Chưa phát mã nào
        </Typography.Text>
      )}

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
