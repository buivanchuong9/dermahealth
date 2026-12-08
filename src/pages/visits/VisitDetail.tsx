import { useCallback } from "react";
import { Alert, App, Button, Card, List, Space, Spin, Tag, Timeline, Typography, Upload } from "antd";
import { Link, useParams } from "react-router-dom";
import {
  downloadVisitAttachment,
  getVisit,
  uploadVisitAttachment,
  type VisitAttachment,
} from "../../api/visit";
import MeetingEntryButton from "../meeting/MeetingEntryButton";
import VisitActions from "./VisitActions";
import VisitPatientCard from "./VisitPatientCard";
import VisitProductsCard from "./VisitProductsCard";
import VisitProgressCard from "./VisitProgressCard";
import VisitQrCard from "./VisitQrCard";
import { errorText, formatDateTime, usePolled, VISIT_STATUS } from "./shared";
import "./visits.css";

export default function VisitDetail() {
  const { appointmentId = "" } = useParams();
  const { message } = App.useApp();
  const load = useCallback(() => getVisit(appointmentId), [appointmentId]);
  const { data: visit, error, loading, reload, setData } = usePolled(load);

  if (loading) return <Spin />;
  if (!visit) return <Alert type="warning" showIcon message={error ?? "Không có dữ liệu."} />;

  const meta = VISIT_STATUS[visit.status];
  const canUploadPhoto = visit.allowedActions.includes("save_preliminary");
  const canUploadScan = visit.allowedActions.includes("confirm_paper_signature");

  const upload = async (kind: VisitAttachment["kind"], file: File) => {
    try {
      setData(await uploadVisitAttachment(visit.appointmentId, kind, file));
      void message.success("Đã tải tệp lên.");
    } catch (reason) {
      void message.error(errorText(reason));
    }
  };

  const uploadButton = (kind: VisitAttachment["kind"], label: string) => (
    <Upload
      accept={kind === "photo" ? "image/*" : "image/*,application/pdf"}
      showUploadList={false}
      beforeUpload={(file) => {
        void upload(kind, file);
        return false;
      }}
    >
      <Button>{label}</Button>
    </Upload>
  );

  const download = async (attachment: VisitAttachment) => {
    try {
      const href = URL.createObjectURL(await downloadVisitAttachment(attachment.url));
      const link = document.createElement("a");
      link.href = href;
      link.download = attachment.fileName;
      link.click();
      URL.revokeObjectURL(href);
    } catch (reason) {
      void message.error(errorText(reason));
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Space wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>Tiến trình khám bệnh</Typography.Title>
        <Tag color={meta?.color}>{meta?.label ?? visit.status}</Tag>
        <Link to={`/app/appointments/${visit.appointmentId}`}>Xem lịch hẹn</Link>
        <MeetingEntryButton appointmentId={visit.appointmentId} />
      </Space>
      {error && <Alert type="warning" showIcon message={error} />}
      {visit.reason && <Alert type="info" showIcon message={`Lý do: ${visit.reason}`} />}
      <VisitActions visit={visit} onDone={setData} onFailed={() => void reload()} />

      <VisitProductsCard visit={visit} onChanged={() => void reload()} />

      {visit.qrCode && <VisitQrCard code={visit.qrCode} appointmentId={visit.appointmentId} />}

      <div className="visit-sheet">
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <VisitPatientCard visit={visit} />
          <VisitProgressCard visit={visit} />

          <Card title="Chữ ký">
            {visit.signature ? (
              <Typography.Text>
                {visit.signature.method === "electronic" ? "Ký điện tử" : "Ký bản giấy"} · {visit.signature.signedBy} · {formatDateTime(visit.signature.signedAt)}
              </Typography.Text>
            ) : (
              <div className="visit-signature-line">Bác sĩ ký và ghi rõ họ tên</div>
            )}
            {visit.addenda.map((item) => (
              <Typography.Paragraph key={item.at}>Bổ sung ({item.by}, {formatDateTime(item.at)}): {item.text}</Typography.Paragraph>
            ))}
          </Card>
        </Space>
      </div>

      <Space wrap>
        {(visit.status === "awaiting_signature" || visit.signature) && (
          <Button onClick={() => window.print()}>In phiếu</Button>
        )}
        {canUploadPhoto && uploadButton("photo", "Thêm ảnh bệnh")}
        {canUploadScan && uploadButton("signed_scan", "Tải bản đã ký (không bắt buộc)")}
      </Space>

      {visit.attachments.length > 0 && (
        <Card title="Tệp đính kèm">
          <List
            dataSource={visit.attachments}
            renderItem={(item) => (
              <List.Item actions={[<Button key="get" type="link" onClick={() => void download(item)}>Tải về</Button>]}>
                {item.kind === "photo" ? "Ảnh bệnh" : item.kind === "lab_result" ? "Phiếu xét nghiệm" : "Bản đã ký"} · {item.fileName} · {formatDateTime(item.uploadedAt)}
              </List.Item>
            )}
          />
        </Card>
      )}

      <Card title="Lịch sử">
        <Timeline
          items={visit.history.map((item) => ({
            key: `${item.status}-${item.at}`,
            content: `${formatDateTime(item.at)} · ${VISIT_STATUS[item.status]?.label ?? item.status} · ${item.by}${item.note ? ` · ${item.note}` : ""}`,
          }))}
        />
      </Card>
    </Space>
  );
}
