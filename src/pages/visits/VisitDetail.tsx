import { useCallback } from "react";
import { Alert, App, Button, Card, Descriptions, List, Space, Spin, Table, Tag, Timeline, Typography, Upload } from "antd";
import { Link, useParams } from "react-router-dom";
import {
  downloadVisitAttachment,
  getVisit,
  uploadVisitAttachment,
  type VisitAttachment,
} from "../../api/visit";
import VisitActions from "./VisitActions";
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
      </Space>
      {error && <Alert type="warning" showIcon message={error} />}
      {visit.reason && <Alert type="info" showIcon message={`Lý do: ${visit.reason}`} />}
      <VisitActions visit={visit} onDone={setData} onFailed={() => void reload()} />

      <div className="visit-sheet">
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Card title="Phiếu khám">
            <Descriptions
              column={{ xs: 1, md: 2 }}
              items={[
                { key: "patient", label: "Bệnh nhân", children: visit.patientName },
                { key: "doctor", label: "Bác sĩ", children: visit.doctorName },
                { key: "time", label: "Giờ hẹn", children: formatDateTime(visit.startAt) },
                { key: "room", label: "Phòng", children: visit.roomName ?? "—" },
                { key: "queue", label: "Thứ tự chờ", children: visit.queuePosition ?? "—" },
                { key: "late", label: "Đến muộn", children: visit.lateMinutes ? `${visit.lateMinutes} phút` : "—" },
                { key: "note", label: "Nhận định ban đầu", span: "filled", children: visit.preliminaryNote ?? "—" },
                { key: "diagnosis", label: "Chẩn đoán", span: "filled", children: visit.diagnosis ?? "—" },
                { key: "advice", label: "Dặn dò", span: "filled", children: visit.advice ?? "—" },
              ]}
            />
          </Card>

          {visit.tests.length > 0 && (
            <Card title="Xét nghiệm">
              <List
                dataSource={visit.tests}
                renderItem={(test) => (
                  <List.Item>
                    <List.Item.Meta
                      title={`${test.name}${test.sampleCode ? ` · mã mẫu ${test.sampleCode}` : ""}`}
                      description={test.result ?? (test.rejectedReason ? `Mẫu hỏng: ${test.rejectedReason}` : "Chưa có kết quả")}
                    />
                  </List.Item>
                )}
              />
            </Card>
          )}

          {visit.medications.length > 0 && (
            <Card title="Đơn thuốc">
              <Table
                rowKey={(row) => `${row.name}-${row.dose}-${row.frequency}`}
                pagination={false}
                scroll={{ x: 600 }}
                dataSource={visit.medications}
                columns={[
                  { title: "Thuốc", dataIndex: "name" },
                  { title: "Liều", dataIndex: "dose" },
                  { title: "Số lần", dataIndex: "frequency" },
                  { title: "Số ngày", dataIndex: "durationDays" },
                  { title: "Cách dùng", dataIndex: "instructions" },
                ]}
              />
            </Card>
          )}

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
                {item.kind === "photo" ? "Ảnh bệnh" : "Bản đã ký"} · {item.fileName} · {formatDateTime(item.uploadedAt)}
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
