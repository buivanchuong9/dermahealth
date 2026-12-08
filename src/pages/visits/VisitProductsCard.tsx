import { useState } from "react";
import { Alert, App, Button, Card, Form, Image, Input, InputNumber, List, Modal, Radio, Space, Tag, Typography } from "antd";
import { createOnlineOrder, runOrderAction, type Fulfillment, type ProductOrder } from "../../api/pharmacy";
import type { VisitDetail } from "../../api/visit";
import { formatPrice, FULFILLMENT, ORDER_STATUS } from "../pharmacy/meta";
import { errorText, formatDateTime } from "./shared";

interface OrderValues {
  quantities: Record<string, number | null>;
  fulfillment: Fulfillment;
  phone: string;
  address?: string;
  note?: string;
}

/** Phần "Sản phẩm phòng khám gợi ý" trên phiếu: nơi mua và đặt online. Mua hay không tùy bệnh nhân. */
export default function VisitProductsCard({ visit, onChanged }: { visit: VisitDetail; onChanged: () => void }) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<OrderValues>();
  const fulfillment = Form.useWatch("fulfillment", form);
  const [ordering, setOrdering] = useState(false);
  const [busy, setBusy] = useState(false);

  const suggestions = visit.productSuggestions ?? [];
  const orders = visit.productOrders ?? [];
  const counter = visit.pharmacyCounter;
  const available = suggestions.filter((item) => item.available);

  // Chỉ gợi ý sau khi bác sĩ đã ký.
  if (!visit.signature || (!suggestions.length && !orders.length)) return null;

  const openOrder = () => {
    form.resetFields();
    form.setFieldsValue({
      quantities: Object.fromEntries(available.map((item) => [item.productId, item.quantity])),
      fulfillment: "pickup",
      phone: visit.patient.phone ?? "",
      address: visit.patient.address ?? "",
    });
    setOrdering(true);
  };

  const submit = async (values: OrderValues) => {
    const items = Object.entries(values.quantities).flatMap(([productId, quantity]) =>
      quantity ? [{ productId, quantity }] : [],
    );
    if (!items.length) {
      void message.warning("Chọn ít nhất một sản phẩm.");
      return;
    }
    setBusy(true);
    try {
      await createOnlineOrder(visit.appointmentId, {
        items,
        fulfillment: values.fulfillment,
        phone: values.phone.trim(),
        address: values.fulfillment === "delivery" ? values.address?.trim() : undefined,
        note: values.note?.trim() || undefined,
      });
      setOrdering(false);
      void message.success("Đã gửi đơn. Phòng khám sẽ xác nhận.");
      onChanged();
    } catch (error) {
      void message.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const cancel = (order: ProductOrder) =>
    modal.confirm({
      title: `Hủy đơn ${order.code}?`,
      okText: "Hủy đơn",
      cancelText: "Đóng",
      onOk: async () => {
        try {
          await runOrderAction(order, "cancel");
        } catch (error) {
          void message.error(errorText(error));
        }
        onChanged();
      },
    });

  return (
    <Card title="Sản phẩm phòng khám gợi ý cho bạn">
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <List
          dataSource={suggestions}
          locale={{ emptyText: "Chưa có gợi ý." }}
          renderItem={(item) => (
            <List.Item extra={<Typography.Text strong>{formatPrice(item.price)} / {item.unit}</Typography.Text>}>
              <List.Item.Meta
                avatar={item.imageUrl ? <Image src={item.imageUrl} alt={item.name} width={72} height={72} style={{ objectFit: "cover" }} /> : undefined}
                title={<Space wrap>{item.name} <Tag>SL {item.quantity}</Tag>{!item.available && <Tag color="red">Tạm hết hàng</Tag>}</Space>}
                description={
                  <>
                    <div>Công dụng: {item.uses}</div>
                    <div>Cách dùng: {item.note || item.usage}</div>
                    <div>Người gợi ý: {item.suggestedBy}</div>
                  </>
                }
              />
            </List.Item>
          )}
        />

        {suggestions.length > 0 && (
          <Alert
            type="info"
            showIcon
            message={
              counter
                ? `Mua tại phòng khám: ${counter.floor}, ${counter.room}${counter.note ? ` (${counter.note})` : ""}`
                : "Hỏi lễ tân để biết nơi mua tại phòng khám."
            }
            description="Việc mua là tùy chọn, không ảnh hưởng đến kết quả khám."
          />
        )}

        {visit.canOrderProducts && available.length > 0 && (
          <Button type="primary" onClick={openOrder}>Đặt mua online</Button>
        )}

        {orders.length > 0 && (
          <List
            header={<Typography.Text strong>Đơn đã đặt</Typography.Text>}
            dataSource={orders}
            renderItem={(order) => (
              <List.Item
                actions={
                  order.allowedActions.includes("cancel")
                    ? [<Button key="cancel" type="link" danger onClick={() => cancel(order)}>Hủy đơn</Button>]
                    : undefined
                }
              >
                <Space wrap>
                  <Typography.Text>{order.code}</Typography.Text>
                  <Tag color={ORDER_STATUS[order.status]?.color}>{ORDER_STATUS[order.status]?.label ?? order.status}</Tag>
                  <span>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(", ")}</span>
                  <Typography.Text strong>{formatPrice(order.total)}</Typography.Text>
                  <Typography.Text type="secondary">
                    {order.fulfillment ? FULFILLMENT[order.fulfillment] : "Mua tại quầy"} · {formatDateTime(order.createdAt)}
                  </Typography.Text>
                </Space>
              </List.Item>
            )}
          />
        )}
      </Space>

      <Modal
        open={ordering}
        title="Đặt mua online"
        okText="Gửi đơn"
        cancelText="Đóng"
        confirmLoading={busy}
        onOk={() => form.submit()}
        onCancel={() => setOrdering(false)}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={(values) => void submit(values)}>
          {available.map((item) => (
            <Form.Item key={item.productId} name={["quantities", item.productId]} label={`${item.name} · ${formatPrice(item.price)} / ${item.unit}`} extra="Để 0 nếu không mua.">
              <InputNumber min={0} precision={0} />
            </Form.Item>
          ))}
          <Form.Item name="fulfillment" label="Nhận hàng">
            <Radio.Group options={Object.entries(FULFILLMENT).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item name="phone" label="Số điện thoại" rules={[{ required: true, whitespace: true, message: "Nhập số điện thoại." }]}>
            <Input maxLength={20} />
          </Form.Item>
          {fulfillment === "delivery" && (
            <Form.Item name="address" label="Địa chỉ giao" rules={[{ required: true, whitespace: true, message: "Nhập địa chỉ." }]}>
              <Input.TextArea rows={2} maxLength={300} />
            </Form.Item>
          )}
          <Form.Item name="note" label="Ghi chú"><Input maxLength={300} /></Form.Item>
          <Typography.Text type="secondary">Thanh toán khi nhận hàng.</Typography.Text>
        </Form>
      </Modal>
    </Card>
  );
}
