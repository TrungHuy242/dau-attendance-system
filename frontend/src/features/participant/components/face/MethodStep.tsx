import { Alert, Button, Card, Flex, Typography } from 'antd';
import { CameraOutlined, CloudUploadOutlined } from '@ant-design/icons';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { FACE_LABEL as L } from '../../constants/labels';

/**
 * Chon cach gui (BR-24): chup truc tiep (khuyen khich) hoac tai anh len. Ca hai deu da qua o dong y
 * (BR-23) o buoc truoc. Cau nhac ve viec doi chieu giay to hien RO tren man, khong giau trong tooltip.
 */
export function MethodStep({ onLive, onUpload, onCancel }: { onLive: () => void; onUpload: () => void; onCancel: () => void }) {
  return (
    <Card size="small" title={L.methodTitle}>
      <Flex vertical gap={SPACE.base}>
        <Alert type="info" showIcon message={L.methodNote} />
        <Flex vertical gap={SPACE.xs}>
          <Button type="primary" icon={<CameraOutlined />} onClick={onLive} style={{ alignSelf: 'flex-start' }}>
            {L.methodLive}
          </Button>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.methodLiveDesc}
          </Typography.Text>
        </Flex>
        <Flex vertical gap={SPACE.xs}>
          <Button icon={<CloudUploadOutlined />} onClick={onUpload} style={{ alignSelf: 'flex-start' }}>
            {L.methodUpload}
          </Button>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.methodUploadDesc}
          </Typography.Text>
        </Flex>
        <Button onClick={onCancel} style={{ alignSelf: 'flex-start' }}>
          {L.cancel}
        </Button>
      </Flex>
    </Card>
  );
}
