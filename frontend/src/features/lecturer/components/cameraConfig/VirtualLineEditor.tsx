import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Flex, Typography } from 'antd';
import { INSIDE_SIDE, type InsideSide } from '@/shared/constants/presence';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import {
  enterDirection,
  insideRegion,
  moveByKey,
  toNormalized,
  type Line,
  type Point,
} from '@/shared/utils/virtualLine';
import { CAMERA_CONFIG_LABEL as L } from '../../constants/labels';

/** He toa do ve: 16:9, doi tu 0..1 bang cach nhan. Chi la don vi cua SVG, khong phai px. */
const VB_W = 1600;
const VB_H = 900;
/** Kich thuoc tay nam va mui ten, theo don vi viewBox. */
const TAY_NAM = 18;
const VUNG_BAM = 40;
const DAI_MUI_TEN = 0.08;
/** Nhan vung dat cach xa vach hon tam vung, de khong de len mui ten "Vao". */
const DAY_NHAN = 0.6;
const NET_VACH = 4;

const sx = (x: number) => x * VB_W;
const sy = (y: number) => y * VB_H;
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

interface Props {
  value: Line;
  inside: InsideSide;
  onChange: (line: Line) => void;
  invalid: boolean;
}

/**
 * Ve vach ao — UC-20, file 02 muc 3.2. Hai dau mut keo bang chuot HOAC di bang phim
 * mui ten (Shift = buoc lon): khong ai bi bat buoc dung chuot.
 *
 * Nen la khung trung tinh co luoi 10%, KHONG co hinh camera: hop dong chua co
 * endpoint anh chup tu camera phong (bao cao 25/09/2026). Nhan "Trong phong" /
 * "Ngoai phong" va mui ten "Vao" ve bang HTML de dung dung co chu cua token.
 */
export function VirtualLineEditor({ value, inside, onChange, invalid }: Props) {
  const khung = useRef<SVGSVGElement>(null);
  const [dangKeo, setDangKeo] = useState<0 | 1 | null>(null);

  const doi = (i: 0 | 1, p: Point) => onChange(i === 0 ? [p, value[1]] : [value[0], p]);

  const khiDi = (e: PointerEvent<SVGSVGElement>) => {
    if (dangKeo === null || !khung.current) return;
    doi(dangKeo, toNormalized(e.clientX, e.clientY, khung.current.getBoundingClientRect()));
  };

  const khiPhim = (i: 0 | 1) => (e: KeyboardEvent<SVGGElement>) => {
    const moi = moveByKey(value[i], e.key, e.shiftKey);
    if (!moi) return;
    e.preventDefault();
    doi(i, moi);
  };

  const vung = insideRegion(value, inside);
  const ngoai = insideRegion(value, inside === INSIDE_SIDE.ABOVE ? INSIDE_SIDE.BELOW : INSIDE_SIDE.ABOVE);
  const { origin, dir } = enterDirection(value, inside);
  const kep = (v: number) => Math.min(0.92, Math.max(0.08, v));
  const tam = (ds: Point[]) => {
    const c = {
      x: ds.reduce((t, p) => t + p.x, 0) / (ds.length || 1),
      y: ds.reduce((t, p) => t + p.y, 0) / (ds.length || 1),
    };
    return { x: kep(c.x + (c.x - origin.x) * DAY_NHAN), y: kep(c.y + (c.y - origin.y) * DAY_NHAN) };
  };
  const dau = { x: origin.x + dir.x * DAI_MUI_TEN, y: origin.y + dir.y * DAI_MUI_TEN * (VB_W / VB_H) };
  /**
   * Vach TRANG vien TOI 1px (30/09/2026): vach se ve de len HINH CAMERA THAT — nen
   * sang hay toi deu phai thay. Vach sai: loi mau loi + DUT NET (khong chi doi mau).
   */
  const loi = invalid ? PALETTE.error : PALETTE.bgContainer;
  const vien = PALETTE.textPrimary;
  const dut = invalid ? '10 6' : undefined;

  const nhan = (p: Point, chu: string) => (
    <span
      style={{
        position: 'absolute',
        left: pct(p.x),
        top: pct(p.y),
        transform: 'translate(-50%, -50%)',
        fontSize: FONT_SIZE.sm,
        color: PALETTE.textSecondary,
        background: PALETTE.bgContainer,
        border: `${STROKE.hairline}px solid ${PALETTE.border}`,
        borderRadius: RADIUS.sm,
        paddingInline: SPACE.xs,
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {chu}
    </span>
  );

  return (
    <Flex vertical gap={SPACE.sm}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: `${VB_W} / ${VB_H}`,
          border: `${STROKE.hairline}px solid ${PALETTE.borderStrong}`,
          borderRadius: RADIUS.base,
          overflow: 'hidden',
          background: PALETTE.bgMuted,
          touchAction: 'none',
        }}
      >
        <svg
          ref={khung}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          width="100%"
          height="100%"
          role="group"
          aria-label={L.editorLabel}
          onPointerMove={khiDi}
          onPointerUp={() => setDangKeo(null)}
          onPointerLeave={() => setDangKeo(null)}
          style={{ display: 'block' }}
        >
          {Array.from({ length: 9 }, (_, i) => (i + 1) / 10).map((t) => (
            <g key={t} stroke={PALETTE.border} strokeWidth={1} vectorEffect="non-scaling-stroke">
              <line x1={sx(t)} y1={0} x2={sx(t)} y2={VB_H} vectorEffect="non-scaling-stroke" />
              <line x1={0} y1={sy(t)} x2={VB_W} y2={sy(t)} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {/*
            Vung trong phong: sang hon nen va KHONG co luoi — hai kenh (do sang + ket
            cau), in den trang van phan biet duoc hai phia (CLAUDE.md muc 11).
          */}
          <polygon points={vung.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} fill={PALETTE.bgContainer} />
          {/* Hai lop: vien toi day hon 2px nam DUOI, loi trang nam TREN -> vien 1px moi ben. */}
          {[
            { mau: vien, day: NET_VACH + 2 * STROKE.hairline },
            { mau: loi, day: NET_VACH },
          ].map((lop) => (
            <line
              key={lop.mau}
              x1={sx(value[0].x)}
              y1={sy(value[0].y)}
              x2={sx(value[1].x)}
              y2={sy(value[1].y)}
              stroke={lop.mau}
              strokeWidth={lop.day}
              strokeDasharray={dut}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {/* Mui ten chieu "Vao" — cung kieu trang vien toi. */}
          {[
            { mau: vien, day: NET_VACH / 2 + 2 * STROKE.hairline, dau: 'url(#mui-vien)' },
            { mau: PALETTE.bgContainer, day: NET_VACH / 2, dau: 'url(#mui-loi)' },
          ].map((lop) => (
            <line
              key={lop.dau}
              x1={sx(origin.x)}
              y1={sy(origin.y)}
              x2={sx(dau.x)}
              y2={sy(dau.y)}
              stroke={lop.mau}
              strokeWidth={lop.day}
              markerEnd={lop.dau}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <defs>
            <marker id="mui-vien" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0,0 L12,6 L0,12 z" fill={vien} />
            </marker>
            <marker id="mui-loi" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M1,1.5 L10.5,6 L1,10.5 z" fill={PALETTE.bgContainer} />
            </marker>
          </defs>
          {value.map((p, i) => (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={L.handleLabel(i === 0 ? 'A' : 'B', p.x, p.y)}
              onKeyDown={khiPhim(i as 0 | 1)}
              onPointerDown={(e) => {
                e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                setDangKeo(i as 0 | 1);
              }}
              style={{ cursor: 'grab', outline: 'none' }}
              className="dau-tay-nam"
              data-testid={`tay-nam-${i === 0 ? 'a' : 'b'}`}
            >
              <circle cx={sx(p.x)} cy={sy(p.y)} r={VUNG_BAM} fill="transparent" />
              <circle
                cx={sx(p.x)}
                cy={sy(p.y)}
                r={TAY_NAM}
                fill={invalid ? PALETTE.error : PALETTE.bgContainer}
                stroke={vien}
                strokeWidth={2 * STROKE.hairline}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
        </svg>
        <span
          style={{
            position: 'absolute',
            top: SPACE.sm,
            left: SPACE.sm,
            fontSize: FONT_SIZE.xs,
            color: PALETTE.textTertiary,
            pointerEvents: 'none',
          }}
        >
          {L.noSnapshot}
        </span>
        {nhan(tam(vung), L.insideRegion)}
        {nhan(tam(ngoai), L.outsideRegion)}
        {nhan(dau, L.enterArrow)}
      </div>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {L.editorHint}
      </Typography.Text>
      <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>
        A ({value[0].x.toFixed(3)}, {value[0].y.toFixed(3)}) · B ({value[1].x.toFixed(3)}, {value[1].y.toFixed(3)})
      </span>
    </Flex>
  );
}
