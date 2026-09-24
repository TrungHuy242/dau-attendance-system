import { App, Button, Flex, Form, Input, InputNumber, Radio, Switch, Typography } from 'antd';
import { SaveOutlined, WarningOutlined } from '@ant-design/icons';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { INSIDE_SIDE, INSIDE_SIDE_LABEL, type InsideSide } from '@/shared/constants/presence';
import {
  updateRoomCameraConfigRequestSchema,
  type RoomCameraConfig,
  type UpdateRoomCameraConfigRequest,
} from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { DEFAULT_LINE, validateLine } from '@/shared/utils/virtualLine';
import { CAMERA_CONFIG_LABEL as L } from '../../constants/labels';
import { useSaveCameraConfig } from '../../hooks/useCameraConfig';
import { VirtualLineEditor } from './VirtualLineEditor';

/** UC-25 (Should) — gia tri goi y khi GV vua bat canh bao. */
const PHUT_CANH_BAO_GOI_Y = 15;

interface Props {
  roomId: string;
  /** null = phong chua co cau hinh -> form mac dinh, luu la tao moi. */
  initial: RoomCameraConfig | null;
}

const macDinh = (c: RoomCameraConfig | null): UpdateRoomCameraConfigRequest =>
  c
    ? { cameraSource: c.cameraSource, linePoints: c.linePoints, insideSide: c.insideSide, awayAlertMinutes: c.awayAlertMinutes }
    : { cameraSource: '', linePoints: [DEFAULT_LINE[0], DEFAULT_LINE[1]], insideSide: INSIDE_SIDE.BELOW, awayAlertMinutes: null };

/**
 * Form cau hinh mot phong — UC-20. Noi goi dat `key={roomId}` nen doi phong la
 * dung lai form tu dau, khong mang vach cua phong cu sang phong moi.
 */
export function CameraConfigForm({ roomId, initial }: Props) {
  const { message } = App.useApp();
  const luu = useSaveCameraConfig(roomId);
  const { control, handleSubmit, reset, formState } = useForm<UpdateRoomCameraConfigRequest>({
    resolver: zodResolver(updateRoomCameraConfigRequestSchema),
    defaultValues: macDinh(initial),
    mode: 'onChange',
  });
  const vach = useWatch({ control, name: 'linePoints' });
  const trong = useWatch({ control, name: 'insideSide' });
  const loiVach = validateLine(vach);
  // Phong chua co cau hinh thi luu luon duoc (tao moi); co roi thi chi khi da doi gi do.
  const khoaLuu = loiVach !== null || (initial !== null && !formState.isDirty);

  const gui = handleSubmit((v) =>
    luu.mutate(v, {
      onSuccess: (saved) => {
        reset(macDinh(saved));
        message.success(L.saved(roomId));
      },
      onError: (e) => message.error(apiErrorMessage(e, L.saveFailed)),
    }),
  );

  return (
    // `component="div"`: khong long <form> — phim Enter trong o nguon camera khong
    // duoc tu gui khi GV con dang keo vach. Gui CHI qua nut Luu (onClick ben duoi).
    <Form layout="vertical" component="div">
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <div style={{ flex: '2 1 480px', minWidth: 0 }}>
          <Form.Item label={L.lineLabel} required style={{ marginBottom: SPACE.sm }}>
            <Controller
              control={control}
              name="linePoints"
              render={({ field }) => (
                <VirtualLineEditor
                  value={field.value}
                  inside={trong}
                  invalid={loiVach !== null}
                  onChange={(line) => field.onChange([line[0], line[1]])}
                />
              )}
            />
          </Form.Item>
          {loiVach ? (
            <Typography.Text type="danger" role="alert">
              <WarningOutlined /> {L.lineError[loiVach]}
            </Typography.Text>
          ) : null}
        </div>

        <Flex vertical style={{ flex: '1 1 280px', minWidth: 0 }}>
          <Controller
            control={control}
            name="cameraSource"
            render={({ field, fieldState }) => (
              <Form.Item
                label={L.cameraSource}
                required
                extra={L.cameraSourceHint}
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error ? L.cameraSourceRequired : undefined}
              >
                <Input {...field} placeholder={L.cameraSourcePlaceholder} autoComplete="off" />
              </Form.Item>
            )}
          />

          <Controller
            control={control}
            name="insideSide"
            render={({ field }) => (
              <Form.Item label={L.insideSide} required extra={L.insideSideHint}>
                <Radio.Group
                  value={field.value}
                  optionType="button"
                  onChange={(e) => field.onChange(e.target.value as InsideSide)}
                  options={(Object.keys(INSIDE_SIDE_LABEL) as InsideSide[]).map((k) => ({
                    value: k,
                    label: INSIDE_SIDE_LABEL[k],
                  }))}
                />
              </Form.Item>
            )}
          />

          <Controller
            control={control}
            name="awayAlertMinutes"
            render={({ field, fieldState }) => (
              <Form.Item
                label={L.awayAlert}
                extra={L.awayAlertHint}
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error ? L.awayAlertInvalid : undefined}
              >
                <Flex gap={SPACE.sm} align="center">
                  <Switch
                    checked={field.value !== null}
                    aria-label={L.awayAlert}
                    onChange={(bat) => field.onChange(bat ? PHUT_CANH_BAO_GOI_Y : null)}
                  />
                  {field.value !== null ? (
                    <>
                      <InputNumber
                        min={1}
                        max={240}
                        precision={0}
                        value={field.value}
                        aria-label={`${L.awayAlert} (${L.minutes})`}
                        onChange={(v) => {
                          if (v !== null) field.onChange(v);
                        }}
                      />
                      <Typography.Text>{L.minutes}</Typography.Text>
                    </>
                  ) : (
                    <Typography.Text type="secondary">{L.awayAlertOff}</Typography.Text>
                  )}
                </Flex>
              </Form.Item>
            )}
          />

          {/* BR-26, BR-27 — nhac ngay tai cho cau hinh, khong de GV phai nho. */}
          <ul style={{ margin: 0, paddingInlineStart: SPACE.base, fontSize: FONT_SIZE.sm }}>
            <li>
              <Typography.Text type="secondary">{L.noticeBr27}</Typography.Text>
            </li>
            <li>
              <Typography.Text type="secondary">{L.noticeBr26}</Typography.Text>
            </li>
          </ul>

          <Flex gap={SPACE.sm} align="center" wrap style={{ marginTop: SPACE.lg }}>
            <Button type="primary" icon={<SaveOutlined />} onClick={() => void gui()} loading={luu.isPending} disabled={khoaLuu}>
              {initial ? L.save : L.create}
            </Button>
            {initial?.createdBy ? (
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {L.createdBy(initial.createdBy)}
              </Typography.Text>
            ) : null}
          </Flex>
        </Flex>
      </Flex>
    </Form>
  );
}
