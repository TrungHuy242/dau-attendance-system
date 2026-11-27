import { Button, Card, Checkbox, Flex, Form, Input, Select, Switch, Typography } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { FORM_LIMIT, QUESTION_TYPE, QUESTION_TYPE_LABEL, type QuestionType } from '@/shared/constants/registrationForm';
import type { FormQuestion } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';

/** Loi tu zod cho MOT cau hoi (useFormState). Chi doc message. */
export interface LoiCauHoi {
  label?: { message?: string };
  options?: { message?: string; root?: { message?: string } } | Array<{ message?: string } | undefined>;
}

interface Props {
  q: FormQuestion;
  index: number;
  total: number;
  /** BR-81: cau da co tu truoc va su kien da co nguoi dang ky -> khong xoa / doi kieu, chi an. */
  locked: boolean;
  disabled: boolean;
  error?: LoiCauHoi;
  onChange: (q: FormQuestion) => void;
  onMove: (huong: -1 | 1) => void;
  onDelete: () => void;
}

const CO_LUA_CHON = (t: QuestionType) => t === QUESTION_TYPE.SINGLE || t === QUESTION_TYPE.MULTI;

/** Sua MOT cau hoi rieng cua bieu mau dang ky (docs/09 muc 4). */
export function QuestionEditor({ q, index, total, locked, disabled, error, onChange, onMove, onDelete }: Props) {
  const loiLuaChon = Array.isArray(error?.options) ? undefined : (error?.options?.message ?? error?.options?.root?.message);
  const doiKieu = (t: QuestionType) =>
    onChange({ ...q, type: t, options: CO_LUA_CHON(t) ? (q.options.length >= 2 ? q.options : ['', '']) : [], allowOther: CO_LUA_CHON(t) ? q.allowOther : false });

  return (
    <Card size="small" title={`${index + 1}. ${q.label || L.formQuestionLabel}`} style={q.hidden ? { opacity: 0.6 } : undefined}
      extra={
        <Flex gap={SPACE.xs}>
          <Button size="small" icon={<ArrowUpOutlined />} aria-label={L.formMoveUp} disabled={disabled || index === 0} onClick={() => onMove(-1)} />
          <Button size="small" icon={<ArrowDownOutlined />} aria-label={L.formMoveDown} disabled={disabled || index === total - 1} onClick={() => onMove(1)} />
          {locked ? null : (
            <Button size="small" icon={<DeleteOutlined />} disabled={disabled} onClick={onDelete}>
              {L.formDelete}
            </Button>
          )}
        </Flex>
      }
    >
      <Form.Item
        htmlFor={`bm-cau-${q.id}`}
        label={L.formQuestionLabel}
        required
        validateStatus={error?.label?.message ? 'error' : undefined}
        help={error?.label?.message}
      >
        <Input id={`bm-cau-${q.id}`} value={q.label} maxLength={FORM_LIMIT.label} placeholder={L.formQuestionPlaceholder} disabled={disabled} onChange={(e) => onChange({ ...q, label: e.target.value })} />
      </Form.Item>
      <Flex gap={SPACE.base} wrap align="center" style={{ marginBottom: SPACE.sm }}>
        <Flex gap={SPACE.xs} align="center">
          <Typography.Text>{L.formType}</Typography.Text>
          <Select<QuestionType>
            value={q.type}
            disabled={disabled || locked}
            onChange={doiKieu}
            style={{ minWidth: SPACE.xxl * 4 }}
            options={(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => ({ value: t, label: QUESTION_TYPE_LABEL[t] }))}
          />
        </Flex>
        <Flex gap={SPACE.xs} align="center">
          <Switch size="small" checked={q.required} disabled={disabled} onChange={(v) => onChange({ ...q, required: v })} />
          <Typography.Text>{L.formRequired}</Typography.Text>
        </Flex>
        {locked ? (
          <Flex gap={SPACE.xs} align="center">
            <Switch size="small" checked={q.hidden} disabled={disabled} onChange={(v) => onChange({ ...q, hidden: v })} />
            <Typography.Text>{L.formHidden}</Typography.Text>
          </Flex>
        ) : null}
      </Flex>
      {locked ? (
        <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.xs, margin: 0, marginBottom: SPACE.sm }}>
          {L.formLockedHint}
        </Typography.Paragraph>
      ) : null}

      {CO_LUA_CHON(q.type) ? (
        <Form.Item label={L.formOptions} validateStatus={loiLuaChon ? 'error' : undefined} help={loiLuaChon} style={{ marginBottom: 0 }}>
          <Flex vertical gap={SPACE.xs}>
            {q.options.map((o, i) => (
              <Flex key={i} gap={SPACE.xs}>
                <Input
                  aria-label={L.formOptionPlaceholder(i + 1)}
                  placeholder={L.formOptionPlaceholder(i + 1)}
                  value={o}
                  maxLength={FORM_LIMIT.option}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })}
                />
                <Button icon={<DeleteOutlined />} aria-label={L.formDelete} disabled={disabled || q.options.length <= 2} onClick={() => onChange({ ...q, options: q.options.filter((_, j) => j !== i) })} />
              </Flex>
            ))}
            <Flex gap={SPACE.base} wrap align="center">
              <Button size="small" icon={<PlusOutlined />} disabled={disabled || q.options.length >= FORM_LIMIT.options} onClick={() => onChange({ ...q, options: [...q.options, ''] })}>
                {L.formAddOption}
              </Button>
              <Checkbox checked={q.allowOther} disabled={disabled} onChange={(e) => onChange({ ...q, allowOther: e.target.checked })}>
                {L.formAllowOther}
              </Checkbox>
            </Flex>
          </Flex>
        </Form.Item>
      ) : null}
    </Card>
  );
}
