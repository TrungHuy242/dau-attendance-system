import { Card, Empty, Typography } from 'antd';

export function Placeholder({ title }: { title: string }) {
  return (
    <Card>
      <Typography.Title level={4}>{title}</Typography.Title>
      <Empty description="Màn hình sẽ làm ở bước sau" />
    </Card>
  );
}
