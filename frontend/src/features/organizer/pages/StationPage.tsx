/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-23b — dien thoai lam tram camera (docs/09 muc 3, BR-70..BR-73). Mo bang ma QR tren laptop, KHONG dang
 * nhap: trang doi ma ghep (dung mot lan) lay ma tram, giu ma tram trong BO NHO roi chay vong nhan dien.
 * Tai lai trang = mat ma tram (dung chu y, nhu access token): nho ban to chuc tao ma moi.
 */
import { useEffect, useRef } from 'react';
import { Flex, Result, Skeleton, Typography } from 'antd';
import { DisconnectOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import { StationRunner } from '../components/station/StationRunner';
import { STATION_LABEL as L } from '../constants/labels';
import { usePairStation } from '../hooks/useStations';

/** Be ngang toi da: man doc giu hep (mo tren laptop van nhu dien thoai); xoay ngang thi rong cho camera 16:9 (N12). */
const RONG_TOI_DA = 480;
const RONG_TOI_DA_NGANG = 1200;

export function StationPage() {
  const { code = '' } = useParams();
  const ghep = usePairStation();
  const ngang = useMediaQuery('(orientation: landscape)');
  // Ma ghep dung MOT lan: StrictMode chay effect hai lan o dev — ref giu de chi gui mot request.
  const daGui = useRef(false);

  useEffect(() => {
    if (daGui.current || !code) return;
    daGui.current = true;
    ghep.mutate(code);
  }, [code, ghep]);

  return (
    <Flex
      vertical
      style={{ minHeight: '100vh', background: PALETTE.bgLayout, padding: SPACE.base }}
      align="center"
    >
      <div style={{ width: '100%', maxWidth: ngang ? RONG_TOI_DA_NGANG : RONG_TOI_DA }}>
        {ghep.isSuccess ? (
          <StationRunner token={ghep.data.stationToken} initial={ghep.data.station} />
        ) : ghep.isError ? (
          <Result
            icon={<DisconnectOutlined style={{ color: PALETTE.textTertiary }} />}
            title={L.pairFailTitle}
            subTitle={apiErrorMessage(ghep.error)}
          />
        ) : (
          <Flex vertical gap={SPACE.base}>
            <Typography.Text type="secondary">{L.pairing}</Typography.Text>
            <Skeleton active paragraph={{ rows: 6 }} />
          </Flex>
        )}
      </div>
    </Flex>
  );
}
