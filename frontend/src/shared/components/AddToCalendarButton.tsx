import { App, Button, type ButtonProps } from 'antd';
import { CalendarOutlined } from '@ant-design/icons';
import { CALENDAR_LABEL as L, publicEventLinkOf } from '@/shared/constants/registration';
import { taoFileLich, tenFileLich, type SuKienLich } from '@/shared/utils/calendarFile';

/**
 * Tai file `.ics` cua su kien de lich dien thoai tu nhac (truoc 1 ngay, truoc 1 gio). File sinh tai cho,
 * object URL thu hoi ngay sau khi bam tai — khong luu gi xuong localStorage.
 */
export function AddToCalendarButton({ event, size, type }: { event: SuKienLich } & Pick<ButtonProps, 'size' | 'type'>) {
  const { message } = App.useApp();
  const tai = () => {
    const noiDung = taoFileLich(event, publicEventLinkOf(event.id), Date.now());
    const url = URL.createObjectURL(new Blob([noiDung], { type: 'text/calendar;charset=utf-8' }));
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = tenFileLich(event);
      a.click();
    } finally {
      URL.revokeObjectURL(url);
    }
    message.success(L.done);
  };
  return (
    <Button icon={<CalendarOutlined />} size={size} type={type} title={L.hint} onClick={tai}>
      {L.add}
    </Button>
  );
}
