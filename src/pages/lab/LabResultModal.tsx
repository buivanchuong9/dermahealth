import { useEffect, useState } from "react";
import { App, Descriptions, Form, Input, Modal, Select, Upload } from "antd";
import {
  amendLabResult,
  recordLabResult,
  rejectLabSample,
  uploadLabAttachment,
  type LabResultFlag,
  type LabTest,
} from "../../api/lab";
import { errorText } from "../visits/shared";
import { FLAG_META } from "./labMeta";

interface Props {
  test?: LabTest;
  onClose: () => void;
  onDone: () => void;
}

interface ResultValues {
  value: string;
  unit?: string;
  referenceRange?: string;
  flag?: LabResultFlag;
  note?: string;
  reason?: string;
}

/** Nhập hoặc sửa kết quả. Gửi xong là bác sĩ nhận được ngay. */
export default function LabResultModal({ test, onClose, onDone }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ResultValues>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const amending = test?.status === "resulted";

  useEffect(() => {
    if (!test) return;
    form.resetFields();
    if (test.result) {
      form.setFieldsValue({
        value: test.result.value,
        unit: test.result.unit ?? undefined,
        referenceRange: test.result.referenceRange ?? undefined,
        flag: test.result.flag ?? undefined,
        note: test.result.note ?? undefined,
      });
    }
  }, [test, form]);

  const submit = async (values: ResultValues) => {
    if (!test) return;
    setBusy(true);
    try {
      const uploaded = await Promise.all(files.map((file) => uploadLabAttachment(test.id, file)));
      const payload = {
        value: values.value.trim(),
        unit: values.unit?.trim() || undefined,
        referenceRange: values.referenceRange?.trim() || undefined,
        flag: values.flag,
        note: values.note?.trim() || undefined,
        attachmentIds: uploaded.map((file) => file.id),
      };
      if (amending) await amendLabResult(test.id, test.version, { ...payload, reason: values.reason?.trim() ?? "" });
      else await recordLabResult(test.id, test.version, payload);
      void message.success(amending ? "Đã sửa kết quả." : "Đã trả kết quả cho bác sĩ.");
      onClose();
      onDone();
    } catch (error) {
      void message.error(errorText(error));
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!test}
      title={amending ? "Sửa kết quả xét nghiệm" : "Nhập kết quả xét nghiệm"}
      okText={amending ? "Lưu bản sửa" : "Trả kết quả"}
      cancelText="Đóng"
      confirmLoading={busy}
      onCancel={onClose}
      afterClose={() => setFiles([])}
      onOk={() => form.submit()}
      destroyOnClose
    >
      {test && (
        <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="Xét nghiệm">{test.name}</Descriptions.Item>
          <Descriptions.Item label="Mã mẫu">{test.sampleCode ?? "—"}</Descriptions.Item>
          <Descriptions.Item label="Bệnh nhân">{test.patientName} ({test.patientCode})</Descriptions.Item>
          <Descriptions.Item label="Bác sĩ nhận kết quả">{test.doctorName}</Descriptions.Item>
          {test.orderNote && <Descriptions.Item label="Ghi chú chỉ định">{test.orderNote}</Descriptions.Item>}
        </Descriptions>
      )}
      <Form form={form} layout="vertical" onFinish={(values) => void submit(values)}>
        <Form.Item name="value" label="Kết quả" rules={[{ required: true, whitespace: true, message: "Nhập kết quả." }]}>
          <Input maxLength={500} placeholder="Ví dụ 5.2 hoặc Dương tính" />
        </Form.Item>
        <Form.Item name="unit" label="Đơn vị"><Input maxLength={40} /></Form.Item>
        <Form.Item name="referenceRange" label="Khoảng tham chiếu"><Input maxLength={120} placeholder="Ví dụ 4.0 – 10.0" /></Form.Item>
        <Form.Item name="flag" label="Đánh giá">
          <Select
            allowClear
            options={Object.entries(FLAG_META).map(([value, meta]) => ({ value, label: meta.label }))}
          />
        </Form.Item>
        <Form.Item name="note" label="Ghi chú cho bác sĩ"><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item>
        <Form.Item label="Tệp đính kèm (phiếu in từ máy, ảnh)">
          <Upload
            multiple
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
        {amending && (
          <Form.Item name="reason" label="Lý do sửa" rules={[{ required: true, whitespace: true, message: "Nhập lý do sửa." }]}>
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

/** Báo mẫu hỏng: xét nghiệm quay về "chờ lấy mẫu" để lấy lại. */
export function RejectModal({ test, onClose, onDone }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ reason: string }>();
  const [busy, setBusy] = useState(false);

  const submit = async ({ reason }: { reason: string }) => {
    if (!test) return;
    setBusy(true);
    try {
      await rejectLabSample(test.id, test.version, reason.trim());
      void message.success("Đã báo mẫu hỏng, cần lấy mẫu lại.");
      form.resetFields();
      onClose();
      onDone();
    } catch (error) {
      void message.error(errorText(error));
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!test}
      title={`Mẫu hỏng${test ? `: ${test.name}` : ""}`}
      okText="Báo mẫu hỏng"
      okButtonProps={{ danger: true }}
      cancelText="Đóng"
      confirmLoading={busy}
      onCancel={onClose}
      onOk={() => form.submit()}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={(values) => void submit(values)}>
        <Form.Item name="reason" label="Lý do" rules={[{ required: true, whitespace: true, message: "Nhập lý do." }]}>
          <Input.TextArea rows={3} maxLength={500} showCount placeholder="Ví dụ: mẫu đông, không đủ lượng" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
