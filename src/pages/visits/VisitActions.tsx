import { useState } from "react";
import { App, Button, Form, Input, InputNumber, Modal, Select, Space, Typography } from "antd";
import {
  runVisitAction,
  type VisitAction,
  type VisitActionPayload,
  type VisitDetail,
} from "../../api/visit";
import { errorText } from "./shared";
import { listProducts, type Product } from "../../api/pharmacy";
import SuggestionFields from "../pharmacy/SuggestionFields";
import DictationPanel from "./DictationPanel";
import { mergeSuggestion } from "../../features/dictation/logic";

type FormKind = "reason" | "note" | "tests" | "results" | "rejectSample" | "conclusion";

const ACTIONS: Record<VisitAction, { label: string; form?: FormKind; primary?: boolean; danger?: boolean }> = {
  cancel: { label: "Hủy lịch", form: "reason", danger: true },
  check_in: { label: "Tiếp nhận", primary: true },
  mark_no_show: { label: "Đánh dấu không đến", danger: true },
  call: { label: "Gọi vào khám", primary: true },
  save_preliminary: { label: "Ghi nhận định ban đầu", form: "note" },
  request_tests: { label: "Chỉ định xét nghiệm", form: "tests" },
  collect_sample: { label: "Đã lấy mẫu", primary: true },
  reject_sample: { label: "Mẫu hỏng, lấy lại", form: "rejectSample", danger: true },
  record_results: { label: "Nhập kết quả", form: "results", primary: true },
  submit_conclusion: { label: "Chẩn đoán và kê đơn", form: "conclusion", primary: true },
  return_to_exam: { label: "Quay lại sửa phiếu" },
  sign_electronic: { label: "Ký điện tử", primary: true },
  confirm_paper_signature: { label: "Xác nhận đã ký bản giấy" },
  add_addendum: { label: "Bổ sung phiếu", form: "note" },
};

const required = [{ required: true, whitespace: true, message: "Vui lòng nhập." }];

interface FormValues {
  reason?: string;
  note?: string;
  tests?: string[];
  results?: Record<string, string>;
  testId?: string;
  diagnosis?: string;
  advice?: string;
  medications?: VisitActionPayload["medications"];
  suggestedProducts?: VisitActionPayload["suggestedProducts"];
}

export default function VisitActions({ visit, onDone, onFailed }: {
  visit: VisitDetail;
  onDone: (next: VisitDetail) => void;
  onFailed: () => void;
}) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  // Giữ version lúc mở hộp thoại: người khác sửa trong lúc đang nhập thì máy chủ trả 409.
  const [open, setOpen] = useState<{ action: VisitAction; version: number }>();
  const [busy, setBusy] = useState(false);
  // undefined: chưa tải được danh mục, khi đó không gửi gợi ý sản phẩm.
  const [products, setProducts] = useState<Product[]>();
  const kind = open && ACTIONS[open.action].form;

  const send = async (action: VisitAction, version: number, payload?: VisitActionPayload) => {
    setBusy(true);
    try {
      onDone(await runVisitAction(visit.appointmentId, action, version, payload));
      setOpen(undefined);
      void message.success("Đã cập nhật lượt khám.");
    } catch (error) {
      void message.error(errorText(error));
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  const start = (action: VisitAction) => {
    if (ACTIONS[action].form) {
      form.resetFields();
      if (action === "submit_conclusion") {
        form.setFieldsValue({
          diagnosis: visit.diagnosis ?? "",
          advice: visit.advice ?? "",
          medications: visit.medications,
          suggestedProducts: (visit.productSuggestions ?? []).map(({ productId, quantity, note }) => ({
            productId,
            quantity,
            note: note ?? undefined,
          })),
        });
        listProducts().then(setProducts, () => setProducts(undefined));
      }
      setOpen({ action, version: visit.version });
      return;
    }
    modal.confirm({
      title: `${ACTIONS[action].label}?`,
      okText: "Đồng ý",
      cancelText: "Đóng",
      onOk: () => send(action, visit.version),
    });
  };

  const submit = (values: FormValues) => {
    if (!open) return;
    const results = values.results
      ? Object.entries(values.results)
          .filter(([, result]) => result?.trim())
          .map(([testId, result]) => ({ testId, result }))
      : undefined;
    const { suggestedProducts, ...rest } = values;
    void send(open.action, open.version, {
      ...rest,
      results,
      ...(open.action === "submit_conclusion" && products ? { suggestedProducts: suggestedProducts ?? [] } : {}),
    });
  };

  return (
    <>
      <Space wrap>
        {visit.allowedActions.filter((action) => ACTIONS[action]).map((action) => (
          <Button
            key={action}
            type={ACTIONS[action].primary ? "primary" : "default"}
            danger={ACTIONS[action].danger}
            disabled={busy}
            onClick={() => start(action)}
          >
            {ACTIONS[action].label}
          </Button>
        ))}
      </Space>
      <Modal
        open={Boolean(open)}
        title={open && ACTIONS[open.action].label}
        width={kind === "conclusion" ? 720 : 520}
        okText="Lưu"
        cancelText="Đóng"
        confirmLoading={busy}
        onOk={() => form.submit()}
        onCancel={() => setOpen(undefined)}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={submit}>
          {(kind === "reason" || kind === "rejectSample") && (
            <>
              {kind === "rejectSample" && (
                <Form.Item name="testId" label="Mẫu bị hỏng" rules={[{ required: true, message: "Chọn mẫu." }]}>
                  <Select options={visit.tests.map((test) => ({ value: test.id, label: test.name }))} />
                </Form.Item>
              )}
              <Form.Item name="reason" label="Lý do" rules={required}><Input.TextArea rows={3} /></Form.Item>
            </>
          )}
          {kind === "note" && (
            <>
              {/* Chỉ ghi nhận định ban đầu: bước này cùng trạng thái "đang khám" với phiếu kết luận. */}
              {open?.action === "save_preliminary" && (
                <DictationPanel
                  appointmentId={visit.appointmentId}
                  hint="Đọc nhận định ban đầu. Không đọc tên người bệnh."
                  onTranscript={(transcript) =>
                    form.setFieldValue(
                      "note",
                      [form.getFieldValue("note")?.trim(), transcript.trim()].filter(Boolean).join("\n"),
                    )
                  }
                />
              )}
              <Form.Item name="note" label="Nội dung" rules={required}><Input.TextArea rows={5} /></Form.Item>
            </>
          )}
          {kind === "tests" && (
            <Form.Item name="tests" label="Xét nghiệm (gõ tên rồi nhấn Enter)" rules={[{ required: true, message: "Nhập ít nhất một xét nghiệm." }]}>
              <Select mode="tags" open={false} suffixIcon={null} />
            </Form.Item>
          )}
          {kind === "results" && visit.tests.filter((test) => !test.result).map((test) => (
            <Form.Item key={test.id} name={["results", test.id]} label={`${test.name}${test.sampleCode ? ` · mã mẫu ${test.sampleCode}` : ""}`}>
              <Input.TextArea rows={2} />
            </Form.Item>
          ))}
          {kind === "conclusion" && (
            <>
              <DictationPanel
                appointmentId={visit.appointmentId}
                onSuggestion={(suggestion) =>
                  form.setFieldsValue(mergeSuggestion(form.getFieldsValue(), suggestion) as FormValues)
                }
              />
              <Form.Item name="diagnosis" label="Chẩn đoán" rules={required}><Input.TextArea rows={3} /></Form.Item>
              <Form.Item name="advice" label="Dặn dò"><Input.TextArea rows={2} /></Form.Item>
              <Form.List name="medications">
                {(fields, { add, remove }) => (
                  <Space direction="vertical" style={{ width: "100%" }}>
                    {fields.map((field) => (
                      <Space key={field.key} wrap align="start">
                        <Form.Item name={[field.name, "name"]} rules={required} noStyle><Input placeholder="Tên thuốc" /></Form.Item>
                        <Form.Item name={[field.name, "dose"]} rules={required} noStyle><Input placeholder="Liều" /></Form.Item>
                        <Form.Item name={[field.name, "frequency"]} rules={required} noStyle><Input placeholder="Số lần/ngày" /></Form.Item>
                        <Form.Item name={[field.name, "durationDays"]} rules={[{ required: true, message: "Nhập số ngày." }]} noStyle><InputNumber min={1} placeholder="Số ngày" /></Form.Item>
                        <Form.Item name={[field.name, "instructions"]} noStyle><Input placeholder="Cách dùng" /></Form.Item>
                        <Button type="link" danger onClick={() => remove(field.name)}>Xóa</Button>
                      </Space>
                    ))}
                    <Button onClick={() => add()}>Thêm thuốc</Button>
                  </Space>
                )}
              </Form.List>
              {products && (
                <>
                  <Typography.Title level={5}>Gợi ý sản phẩm của phòng khám (không bắt buộc)</Typography.Title>
                  <SuggestionFields name="suggestedProducts" products={products} />
                </>
              )}
            </>
          )}
        </Form>
      </Modal>
    </>
  );
}
