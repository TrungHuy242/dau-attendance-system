import { Typography } from 'antd';
import { DEMO_ACCOUNTS, MOCK_PASSWORD } from '@/mocks/data';
import { isMockEnabled } from '@/mocks/env';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';

/** Tat mock (noi backend that) thi chi hien tai khoan ma seed cua backend cung co. */
const taiKhoanHien = () => DEMO_ACCOUNTS.filter((acc) => isMockEnabled() || !acc.chiCoTrongMock);

/**
 * Danh sach tai khoan mock in duoi form dang nhap, chi o moi truong dev.
 *
 * File nay CHI duoc nap qua `React.lazy` sau cong `import.meta.env.DEV` trong
 * `LoginPage`. O ban production nhanh do la hang so `false`, Rollup cat bo ca
 * import dong — nen du lieu mau khong di vao bundle. Da kiem lai bang cach tim
 * chuoi trong `dist/` sau khi build.
 */
export function DevAccountHint({ onPick }: { onPick: (email: string) => void }) {
  return (
    <div
      style={{
        marginTop: SPACE.lg,
        paddingTop: SPACE.base,
        borderTop: `1px dashed ${PALETTE.border}`,
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        Tài khoản thử nghiệm (chỉ hiện khi chạy ở máy phát triển)
      </Typography.Text>

      <div style={{ marginTop: SPACE.sm, display: 'grid', gap: SPACE.xs }}>
        {taiKhoanHien().map((acc) => (
          <button
            key={acc.email}
            type="button"
            onClick={() => onPick(acc.email)}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: SPACE.sm,
              padding: `${SPACE.xs}px ${SPACE.sm}px`,
              border: `1px solid ${PALETTE.border}`,
              borderRadius: RADIUS.sm,
              background: PALETTE.bgContainer,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span
              style={{
                fontFamily: FONT.mono,
                fontSize: FONT_SIZE.xs,
                color: PALETTE.textSecondary,
              }}
            >
              {acc.email}
            </span>
            <span style={{ fontSize: FONT_SIZE.xs, color: PALETTE.textTertiary }}>
              {acc.label}
            </span>
          </button>
        ))}
      </div>

      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        Mật khẩu chung:{' '}
        <span style={{ fontFamily: FONT.mono, color: PALETTE.textSecondary }}>
          {MOCK_PASSWORD}
        </span>
      </Typography.Text>
    </div>
  );
}
