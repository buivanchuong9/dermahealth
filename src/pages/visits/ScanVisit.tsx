import { Card, Space, Typography } from "antd";
import VisitScanPanel from "./VisitScanPanel";

export default function ScanVisit() {
  return (
    <Space direction="vertical" size={16} style={{ width: "100%", maxWidth: 640 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Quét QR phiếu khám</Typography.Title>
      <Card>
        <VisitScanPanel />
      </Card>
    </Space>
  );
}
