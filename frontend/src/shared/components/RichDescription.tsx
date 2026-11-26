import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { SPACE } from '@/shared/theme/tokens';

/** `**chu dam**` -> <strong>. Khong dung HTML tu nguoi dung (khong dangerouslySetInnerHTML): chi tach chuoi. */
function chuDam(dong: string): ReactNode[] {
  return dong.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
}

/**
 * Mo ta su kien nhieu doan nhu bieu mau that cua truong (docs/09 muc 4): xuong dong giu nguyen, dong bat dau
 * bang "- " hoac "• " thanh gach dau dong, `**...**` thanh chu dam. KHONG nhan HTML — an toan voi noi dung nguoi
 * tao su kien go vao.
 */
export function RichDescription({ text }: { text: string }) {
  const khoi: ReactNode[] = [];
  let ds: string[] = [];
  const dongDs = () => {
    if (ds.length) {
      khoi.push(
        <ul key={`ul-${khoi.length}`} style={{ margin: 0, paddingInlineStart: SPACE.lg }}>
          {ds.map((d, i) => (
            <li key={i}>{chuDam(d)}</li>
          ))}
        </ul>,
      );
      ds = [];
    }
  };
  for (const dong of text.split(/\r?\n/)) {
    const gach = /^\s*[-•]\s+(.*)$/.exec(dong);
    if (gach) {
      ds.push(gach[1]!);
      continue;
    }
    dongDs();
    khoi.push(
      dong.trim() ? (
        <Typography.Paragraph key={`p-${khoi.length}`} style={{ margin: 0 }}>
          {chuDam(dong)}
        </Typography.Paragraph>
      ) : (
        <div key={`gap-${khoi.length}`} style={{ height: SPACE.sm }} />
      ),
    );
  }
  dongDs();
  return <div>{khoi}</div>;
}
