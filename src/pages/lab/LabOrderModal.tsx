import { useState } from "react";
import { App, Button, Descriptions, Form, Modal, Space, Tag, Typography, Upload } from "antd";
import {
  receiveLabOrder,
  returnLabResults,
  downloadLabAttachment,
  startLabProcessing,
  uploadLabOrderFile,
  type LabOrder,
} from "../../api/labWork";
import { errorText, formatDateTime } from "../visits/shared";
import { STATUS_META } from "./labMeta";
import DictationTextArea from "../visits/DictationTextArea";
import { useDictationPending } from "../../features/dictation/pending";

interface Props {
  order?: LabOrder;
  onClose: () => void;
  /** Phiếu mới nhất sau mỗi thao tác. */
  onChanged: (order: LabOrder) => void;
}

/** Phiếu xét nghiệm: thông tin từ bác sĩ, và các bước tiếp nhận, xử lý, trả kết quả kèm phiếu. */
export default function LabOrderModal({ order, onClose, onChanged }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ results: Record<string, string> }>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const dictating = useDictationPending();

  const run = async (task: () => Promise<LabOrder>, done: string) => {
    setBusy(true);
    try {
      onChanged(await task());
      void message.success(done);
    } catch (error) {
      void message.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const giveBack = async (values: { results: Record<string, string> }) => {
    if (!order) return;
    const results = order.tests.map((test) => ({ testId: test.id, result: values.results[test.id].trim() }));
    await run(async () => {
      // Mỗi tệp tải lên đổi `version` của phiếu, nên dùng bản trả về cho lần sau.
      let current = order;
      for (const file of files) current = await uploadLabOrderFile(current, file);
      return returnLabResults(current, results);
    }, "Đã trả kết quả cho bác sĩ.");
  };

  const download = async (file: LabOrder["attachments"][number]) => {
    try {
      const href = URL.createObjectURL(await downloadLabAttachment(file.url));
      const link = document.createElement("a");
      link.href = href;
      link.download = file.fileName;
      link.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      void message.error(errorText(error));
    }
  };

  const actions = order?.allowedActions ?? [];

  return (
    <Modal
      open={!!order}
      title="Phiếu xét nghiệm"
      onCancel={onClose}
      afterClose={() => {
        setFiles([]);
        form.resetFields();
      }}
      footer={
        <Space>
          <Button onClick={onClose}>Đóng</Button>
          {actions.includes("receive") && (
            <Button type="primary" loading={busy} onClick={() => order && void run(() => receiveLabOrder(order), "Đã tiếp nhận mẫu.")}>
              Tiếp nhận mẫu
            </Button>
          )}
          {actions.includes("start_processing") && (
            <Button type="primary" loading={busy} onClick={() => order && void run(() => startLabProcessing(order), "Phiếu đang được xử lý.")}>
              Bắt đầu xử lý
            </Button>
          )}
          {actions.includes("return_results") && (
            <Button type="primary" loading={busy} disabled={dictating} onClick={() => form.submit()}>Trả kết quả cho bác sĩ</Button>
          )}
        </Space>
      }
      destroyOnClose
      width={640}
    >
      {order && (
        <>
          <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
            <Descriptions.Item label="Trạng thái"><Tag color={STATUS_META[order.status].color}>{STATUS_META[order.status].label}</Tag></Descriptions.Item>
            <Descriptions.Item label="Bệnh nhân">{order.patientName} ({order.patientCode})</Descriptions.Item>
            <Descriptions.Item label="Bác sĩ chỉ định">{order.doctorName}</Descriptions.Item>
            <Descriptions.Item label="Chỉ định lúc">{formatDateTime(order.orderedAt)}</Descriptions.Item>
            {order.visitReason && <Descriptions.Item label="Lý do khám">{order.visitReason}</Descriptions.Item>}
            {order.note && <Descriptions.Item label="Ghi chú của bác sĩ">{order.note}</Descriptions.Item>}
            {order.receivedAt && <Descriptions.Item label="Tiếp nhận">{formatDateTime(order.receivedAt)} · {order.receivedBy}</Descriptions.Item>}
            {order.processingAt && <Descriptions.Item label="Bắt đầu xử lý">{formatDateTime(order.processingAt)} · {order.processingBy}</Descriptions.Item>}
            {order.completedAt && <Descriptions.Item label="Trả kết quả">{formatDateTime(order.completedAt)} · {order.completedBy}</Descriptions.Item>}
          </Descriptions>

          {actions.includes("return_results") ? (
            <Form form={form} layout="vertical" onFinish={(values) => void giveBack(values)}>
              {order.tests.map((test) => (
                <Form.Item
                  key={test.id}
                  name={["results", test.id]}
                  label={test.name}
                  rules={[{ required: true, whitespace: true, message: "Nhập kết quả." }]}
                >
                  <DictationTextArea appointmentId={order.appointmentId} rows={2} maxLength={500} showCount placeholder="Kết quả, đơn vị, nhận xét" />
                </Form.Item>
              ))}
              <Form.Item label="Phiếu kết quả đính kèm (ảnh, PDF)">
                <Upload
                  multiple
                  accept="image/*,application/pdf"
                  fileList={files.map((file, index) => ({ uid: String(index), name: file.name, status: "done" as const }))}
                  beforeUpload={(file) => {
                    setFiles((previous) => [...previous, file]);
                    return false;
                  }}
                  onRemove={(file) => setFiles((previous) => previous.filter((_, index) => String(index) !== file.uid))}
                >
                  <a>Chọn tệp</a>
                </Upload>
              </Form.Item>
            </Form>
          ) : (
            <Space direction="vertical" size={4}>
              {order.tests.map((test) => (
                <span key={test.id}>
                  <Tag>{test.name}</Tag>
                  {test.result ? <Typography.Text>{test.result}</Typography.Text> : <Typography.Text type="secondary">Chưa có kết quả</Typography.Text>}
                </span>
              ))}
              {order.attachments.map((file) => (
                <Button key={file.id} type="link" size="small" style={{ padding: 0, height: "auto" }} onClick={() => void download(file)}>Phiếu đính kèm: {file.fileName}</Button>
              ))}
            </Space>
          )}
        </>
      )}
    </Modal>
  );
}
