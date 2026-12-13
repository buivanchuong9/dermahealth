import { useState } from "react";
import { App, Button, Card, Space, Tag, Typography } from "antd";
import { useNavigate } from "react-router-dom";
import { resolveVisitCode, runVisitAction, type VisitDetail } from "../../api/visit";
import QrScanner from "../../components/scan/QrScanner";
import { parseRecordQr } from "../../domain/recordQr";
import { errorText, formatDateTime, VISIT_STATUS } from "./shared";

/**
 * Quét QR của phiếu, hiện thông tin lượt khám. Lễ tân bấm "Tiếp nhận"
 * để check-in, kể cả khi khách đến sớm; máy chủ từ chối thì hiện lý do.
 */
export default function VisitScanPanel() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [visit, setVisit] = useState<VisitDetail>();

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      void message.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const scan = (code: string) => {
    setVisit(undefined);
    // Mã hồ sơ bệnh án của bệnh nhân: mở hồ sơ, quyền xem do trang đích kiểm tra.
    const patientId = parseRecordQr(code);
    if (patientId) {
      navigate(`/app/patients/${patientId}/clinical-workspace`);
      return;
    }
    void run(async () => setVisit(await resolveVisitCode(code)));
  };

  const checkIn = (target: VisitDetail) =>
    void run(async () => {
      setVisit(await runVisitAction(target.appointmentId, "check_in", target.version));
      void message.success(`Đã tiếp nhận ${target.patientName}.`);
    });

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <QrScanner busy={busy} onCode={scan} />
      {visit && (
        <Card size="small">
          <Space direction="vertical" size={10} style={{ width: "100%" }}>
            <Space wrap>
              <Typography.Text strong>{visit.patientName}</Typography.Text>
              <Tag color={VISIT_STATUS[visit.status]?.color}>
                {VISIT_STATUS[visit.status]?.label ?? visit.status}
              </Tag>
            </Space>
            <Typography.Text type="secondary">
              {formatDateTime(visit.startAt)} · {visit.doctorName}
              {visit.roomName ? ` · ${visit.roomName}` : ""}
            </Typography.Text>
            <Space wrap>
              {visit.status === "confirmed" && (
                <Button type="primary" loading={busy} onClick={() => checkIn(visit)}>
                  Tiếp nhận
                </Button>
              )}
              <Button onClick={() => navigate(`/app/visits/${visit.appointmentId}`)}>Mở phiếu</Button>
            </Space>
          </Space>
        </Card>
      )}
    </Space>
  );
}
