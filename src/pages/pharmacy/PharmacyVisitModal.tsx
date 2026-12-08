import { useEffect, useState } from "react";
import { App, Button, Descriptions, Form, InputNumber, Modal, Space, Tag, Typography } from "antd";
import {
  recordCounterSale,
  saveSuggestions,
  type PharmacyVisit,
  type Product,
  type SuggestionInput,
} from "../../api/pharmacy";
import { errorText, formatDateTime } from "../visits/shared";
import { formatPrice, PHARMACY_STATUS } from "./meta";
import SuggestionFields from "./SuggestionFields";

const joined = (items: string[]) => (items.length ? items.join(", ") : "Chưa ghi nhận");

const toInputs = (visit: PharmacyVisit): SuggestionInput[] =>
  visit.suggestions.map(({ productId, quantity, note }) => ({ productId, quantity, note: note ?? undefined }));

/**
 * Phiếu rút gọn của dược sĩ: xem bệnh, chọn sản phẩm gợi ý, ghi nhận bán.
 * Cha đặt `key` theo mã lịch hẹn; bản đang mở không bị làm mới đè lên lúc đang chọn.
 */
export default function PharmacyVisitModal({ initial, products, onClose, onChanged }: {
  initial: PharmacyVisit;
  products: Product[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ items: SuggestionInput[] }>();
  const [visit, setVisit] = useState(initial);
  const [busy, setBusy] = useState(false);
  // Số lượng khách mua theo từng sản phẩm; undefined là chưa mở hộp bán.
  const [sale, setSale] = useState<Record<string, number>>();

  useEffect(() => form.setFieldsValue({ items: toInputs(visit) }), [form, visit]);

  const run = async (task: () => Promise<PharmacyVisit>, done: string) => {
    setBusy(true);
    try {
      setVisit(await task());
      setSale(undefined);
      void message.success(done);
    } catch (error) {
      void message.error(errorText(error));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const save = ({ items = [] }: { items?: SuggestionInput[] }) =>
    void run(() => saveSuggestions(visit.appointmentId, visit.version, items), "Đã gửi gợi ý lên phiếu của khách.");

  const saleItems = Object.entries(sale ?? {}).flatMap(([productId, quantity]) =>
    quantity ? [{ productId, quantity }] : [],
  );
  const saleTotal = saleItems.reduce(
    (sum, item) => sum + item.quantity * (visit.suggestions.find((s) => s.productId === item.productId)?.price ?? 0),
    0,
  );
  const meta = PHARMACY_STATUS[visit.status];

  return (
    <Modal
      open
      width={760}
      title={<Space>{visit.patientName} ({visit.patientCode})<Tag color={meta?.color}>{meta?.label ?? visit.status}</Tag></Space>}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Đóng</Button>
          <Button
            disabled={!visit.suggestions.some((item) => item.available) || busy}
            onClick={() => setSale(Object.fromEntries(visit.suggestions.filter((s) => s.available).map((s) => [s.productId, s.quantity])))}
          >
            Khách mua
          </Button>
          <Button type="primary" loading={busy} onClick={() => form.submit()}>Lưu gợi ý</Button>
        </Space>
      }
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Descriptions
          column={1}
          size="small"
          items={[
            { key: "doctor", label: "Bác sĩ ký", children: `${visit.doctorName} · ${formatDateTime(visit.signedAt)}` },
            { key: "dob", label: "Ngày sinh", children: visit.dateOfBirth?.split("-").reverse().join("/") ?? "—" },
            { key: "allergy", label: "Dị ứng", children: <Typography.Text type={visit.allergies.length ? "danger" : undefined}>{joined(visit.allergies)}</Typography.Text> },
            { key: "chronic", label: "Bệnh nền", children: joined(visit.chronicConditions) },
            { key: "drugs", label: "Thuốc đang dùng", children: joined(visit.currentMedications) },
            { key: "diagnosis", label: "Chẩn đoán", children: visit.diagnosis ?? "—" },
            { key: "advice", label: "Dặn dò", children: visit.advice ?? "—" },
            {
              key: "prescription",
              label: "Đơn thuốc",
              children: visit.medications.length ? (
                <div>
                  {visit.medications.map((item, index) => (
                    <div key={index}>
                      {[`${item.name} ${item.dose}`, item.frequency, `${item.durationDays} ngày`, item.instructions].filter(Boolean).join(" · ")}
                    </div>
                  ))}
                </div>
              ) : "Không kê đơn",
            },
          ]}
        />
        <div>
          <Typography.Title level={5}>Sản phẩm gợi ý cho khách</Typography.Title>
          <Form form={form} onFinish={save}>
            <SuggestionFields name="items" products={products} />
          </Form>
        </div>
      </Space>

      <Modal
        open={Boolean(sale)}
        title="Khách mua tại quầy"
        okText="Xác nhận đã bán"
        cancelText="Đóng"
        confirmLoading={busy}
        okButtonProps={{ disabled: !saleItems.length }}
        onCancel={() => setSale(undefined)}
        onOk={() => void run(() => recordCounterSale(visit.appointmentId, visit.version, saleItems), "Đã ghi nhận bán hàng.")}
      >
        <Space direction="vertical" style={{ width: "100%" }}>
          {visit.suggestions.filter((item) => sale && item.productId in sale).map((item) => (
            <Space key={item.productId} wrap>
              <InputNumber
                min={0}
                precision={0}
                aria-label={`Số lượng ${item.name}`}
                value={sale?.[item.productId]}
                onChange={(value) => setSale({ ...sale, [item.productId]: value ?? 0 })}
              />
              <span>{item.name} · {formatPrice(item.price)} / {item.unit}</span>
            </Space>
          ))}
          <Typography.Text strong>Tổng: {formatPrice(saleTotal)}</Typography.Text>
        </Space>
      </Modal>
    </Modal>
  );
}
