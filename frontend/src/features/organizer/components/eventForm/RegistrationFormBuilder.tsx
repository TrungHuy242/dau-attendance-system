import { Button, ConfigProvider, Flex, Form, Input, Segmented, Switch, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { Controller, useFormState, type Control } from 'react-hook-form';
import {
  FIELD_MODE,
  FIELD_MODE_LABEL,
  FORM_LIMIT,
  QUESTION_TYPE,
  STANDARD_FIELD_LABEL,
  STANDARD_FIELD_ORDER,
  type FieldMode,
} from '@/shared/constants/registrationForm';
import type { EventForm, FormQuestion, RegistrationFormConfig } from '@/shared/schemas';
import { congTacTheme } from '@/shared/theme/antdTheme';
import { FONT_SIZE, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { idCauHoiMoi } from '@/shared/utils/registrationForm';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';
import { QuestionEditor, type LoiCauHoi } from './QuestionEditor';

const BIEU_MAU_RONG: RegistrationFormConfig = { fields: {}, questions: [], thankYou: null, version: 1 };
/** Be rong cot nhan o chuan — du cho "CLB / Doi, nhom". */
const COT_NHAN = 160;

interface Props {
  control: Control<EventForm>;
  disabled: boolean;
  /** BR-81: id cac cau da co VA su kien da co nguoi dang ky — khong xoa / doi kieu, chi an. */
  lockedIds: ReadonlySet<string>;
}

/**
 * Trinh dung bieu mau dang ky theo mau that cua truong (docs/09 muc 4): bat / tat 6 o co san, them toi da 10 cau
 * hoi rieng (tra loi ngan, doan van, chon mot, chon nhieu co "Muc khac"), loi cam on. Gia tri la
 * `registrationForm` cua form su kien; null = chi cac o co dinh nhu truoc.
 */
export function RegistrationFormBuilder({ control, disabled, lockedIds }: Props) {
  const { errors } = useFormState({ control, name: 'registrationForm' });
  const loi = errors.registrationForm;

  return (
    <Controller
      control={control}
      name="registrationForm"
      render={({ field }) => {
        const cfg = field.value;
        const dat = (v: RegistrationFormConfig) => field.onChange(v);
        const datCau = (qs: FormQuestion[]) => cfg && dat({ ...cfg, questions: qs });
        const coCauKhoa = cfg?.questions.some((q) => lockedIds.has(q.id)) ?? false;
        return (
          <section style={{ borderTop: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingTop: SPACE.base, marginBottom: SPACE.base }}>
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              {L.formTitle}
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.formIntro}
            </Typography.Paragraph>
            <Flex gap={SPACE.sm} align="center" style={{ marginBottom: SPACE.base }}>
              <Switch
                id="bm-bat"
                checked={cfg !== null}
                // Da co cau bi khoa (BR-81) thi khong go ca bieu mau duoc — may chu cung chan.
                disabled={disabled || coCauKhoa}
                onChange={(on) => field.onChange(on ? BIEU_MAU_RONG : null)}
              />
              <label htmlFor="bm-bat">{L.formEnable}</label>
            </Flex>

            {cfg ? (
              <Flex vertical gap={SPACE.base}>
                <Typography.Text strong>{L.formFieldsTitle}</Typography.Text>
                {/* design.md muc 2: o chon dang bat dung primary / primaryBg, khong do bong (nhu cong tac Cua VAO / RA). */}
                <ConfigProvider theme={congTacTheme}>
                <Flex vertical gap={SPACE.sm}>
                {STANDARD_FIELD_ORDER.map((k) => (
                  <Flex key={k} gap={SPACE.sm} align="center" wrap>
                    <Typography.Text style={{ width: COT_NHAN }}>{STANDARD_FIELD_LABEL[k]}</Typography.Text>
                    <Segmented<FieldMode>
                      size="small"
                      disabled={disabled}
                      value={cfg.fields[k] ?? FIELD_MODE.OFF}
                      onChange={(m) => dat({ ...cfg, fields: { ...cfg.fields, [k]: m } })}
                      options={(Object.keys(FIELD_MODE_LABEL) as FieldMode[]).map((m) => ({ value: m, label: FIELD_MODE_LABEL[m] }))}
                    />
                  </Flex>
                ))}
                </Flex>
                </ConfigProvider>

                <Typography.Text strong>{L.formQuestionsTitle}</Typography.Text>
                {cfg.questions.map((q, i) => (
                  <QuestionEditor
                    key={q.id}
                    q={q}
                    index={i}
                    total={cfg.questions.length}
                    locked={lockedIds.has(q.id)}
                    disabled={disabled}
                    error={loi?.questions?.[i] as LoiCauHoi | undefined}
                    onChange={(moi) => datCau(cfg.questions.map((x) => (x.id === q.id ? moi : x)))}
                    onMove={(huong) => {
                      const ds = [...cfg.questions];
                      const j = i + huong;
                      [ds[i], ds[j]] = [ds[j]!, ds[i]!];
                      datCau(ds);
                    }}
                    onDelete={() => datCau(cfg.questions.filter((x) => x.id !== q.id))}
                  />
                ))}
                <Button
                  icon={<PlusOutlined />}
                  disabled={disabled || cfg.questions.length >= FORM_LIMIT.questions}
                  onClick={() =>
                    datCau([
                      ...cfg.questions,
                      { id: idCauHoiMoi(cfg.questions.map((x) => x.id)), type: QUESTION_TYPE.SHORT, label: '', required: false, options: [], allowOther: false, hidden: false },
                    ])
                  }
                  style={{ alignSelf: 'flex-start' }}
                >
                  {cfg.questions.length >= FORM_LIMIT.questions ? L.formMax(FORM_LIMIT.questions) : L.formAddQuestion}
                </Button>

                <Form.Item
                  htmlFor="bm-cam-on"
                  label={L.formThankYou}
                  validateStatus={loi?.thankYou?.message ? 'error' : undefined}
                  help={loi?.thankYou?.message}
                  style={{ marginBottom: 0 }}
                >
                  <Input.TextArea
                    id="bm-cam-on"
                    autoSize={{ minRows: 2, maxRows: 4 }}
                    maxLength={FORM_LIMIT.thankYou}
                    placeholder={L.formThankYouPlaceholder}
                    disabled={disabled}
                    value={cfg.thankYou ?? ''}
                    onChange={(e) => dat({ ...cfg, thankYou: e.target.value || null })}
                  />
                </Form.Item>
              </Flex>
            ) : null}
          </section>
        );
      }}
    />
  );
}
