import { useRef } from "react";
import { Button, Card, Space, Typography } from "antd";
import { Download } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";

/** Mã QR của phiếu khám: một mã dùng cho check-in và mọi phòng. */
export default function VisitQrCard({ code, appointmentId, plain }: {
  code: string;
  appointmentId: string;
  /** Bỏ khung thẻ, dùng khi đặt trong hộp thoại. */
  plain?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const download = () => {
    const canvas = box.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `QR-${appointmentId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };
  const content = (
    <Space direction="vertical" align="center" style={{ width: "100%" }}>
      <div ref={box}>
        <QRCodeCanvas value={code} size={200} level="M" marginSize={2} aria-label="Mã QR phiếu khám" />
      </div>
      <Typography.Text type="secondary">
        Đưa mã này cho lễ tân khi đến khám và tại mỗi phòng.
      </Typography.Text>
      <Button icon={<Download size={15} />} onClick={download}>Tải mã QR</Button>
    </Space>
  );
  return plain ? content : <Card title="Mã QR phiếu khám">{content}</Card>;
}
