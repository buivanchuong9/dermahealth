import { useCallback, useState } from "react";
import { Alert, App, Button, Input, Modal, Space, Table, Tabs, Tag, Typography } from "antd";
import {
  listProductOrders,
  runOrderAction,
  type ProductOrder,
  type ProductOrderAction,
  type ProductOrderStatus,
} from "../../api/pharmacy";
import { errorText, formatDateTime, usePolled } from "../visits/shared";
import { formatPrice, FULFILLMENT, ORDER_ACTION, ORDER_STATUS } from "./meta";

const TABS = Object.keys(ORDER_STATUS) as ProductOrderStatus[];

/** Đơn khách đặt online và đơn bán tại quầy. */
export default function ProductOrders() {
  const { message, modal } = App.useApp();
  const [tab, setTab] = useState<ProductOrderStatus>("new");
  const [busyId, setBusyId] = useState<string>();
  const [cancelling, setCancelling] = useState<ProductOrder>();
  const [reason, setReason] = useState("");
  const { data, error, loading, reload } = usePolled(useCallback(() => listProductOrders(), []));
  const orders = data ?? [];

  const send = async (order: ProductOrder, action: ProductOrderAction, why?: string) => {
    setBusyId(order.id);
    try {
      await runOrderAction(order, action, why);
      setCancelling(undefined);
      void message.success("Đã cập nhật đơn.");
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setBusyId(undefined);
      await reload();
    }
  };

  const start = (order: ProductOrder, action: ProductOrderAction) => {
    if (action === "cancel") {
      setReason("");
      setCancelling(order);
      return;
    }
    modal.confirm({
      title: `${ORDER_ACTION[action]} ${order.code}?`,
      okText: "Đồng ý",
      cancelText: "Đóng",
      onOk: () => send(order, action),
    });
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Đơn đặt online</Typography.Title>
      {error && <Alert type="error" showIcon message="Không tải được đơn hàng" description={error} />}
      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as ProductOrderStatus)}
        items={TABS.map((status) => ({
          key: status,
          label: data ? `${ORDER_STATUS[status].label} (${orders.filter((o) => o.status === status).length})` : ORDER_STATUS[status].label,
        }))}
      />
      <Table<ProductOrder>
        rowKey="id"
        loading={loading}
        dataSource={orders.filter((order) => order.status === tab)}
        scroll={{ x: 960 }}
        locale={{ emptyText: "Chưa có đơn nào." }}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        columns={[
          {
            title: "Đơn",
            render: (_, row) => (
              <>
                <div>{row.code} <Tag>{row.channel === "online" ? "Online" : "Tại quầy"}</Tag></div>
                <Typography.Text type="secondary">{formatDateTime(row.createdAt)}</Typography.Text>
              </>
            ),
          },
          {
            title: "Khách",
            render: (_, row) => (
              <>
                <div>{row.patientName} ({row.patientCode})</div>
                <div>{row.phone}</div>
              </>
            ),
          },
          {
            title: "Sản phẩm",
            render: (_, row) => row.items.map((item) => <div key={item.productId}>{item.name} × {item.quantity} {item.unit}</div>),
          },
          {
            title: "Nhận hàng",
            render: (_, row) => (
              <>
                <div>{row.fulfillment ? FULFILLMENT[row.fulfillment] : "—"}</div>
                {row.address && <div>{row.address}</div>}
                {row.note && <Typography.Text type="secondary">{row.note}</Typography.Text>}
                {row.cancelReason && <Typography.Text type="danger">Lý do hủy: {row.cancelReason}</Typography.Text>}
              </>
            ),
          },
          { title: "Tổng tiền", render: (_, row) => formatPrice(row.total) },
          {
            title: "Thao tác",
            render: (_, row) => (
              <Space wrap>
                {row.allowedActions.map((action) => (
                  <Button key={action} danger={action === "cancel"} loading={busyId === row.id} onClick={() => start(row, action)}>
                    {ORDER_ACTION[action] ?? action}
                  </Button>
                ))}
              </Space>
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(cancelling)}
        title={`Hủy đơn ${cancelling?.code ?? ""}`}
        okText="Hủy đơn"
        cancelText="Đóng"
        okButtonProps={{ danger: true, disabled: !reason.trim() }}
        confirmLoading={Boolean(busyId)}
        onCancel={() => setCancelling(undefined)}
        onOk={() => cancelling && void send(cancelling, "cancel", reason.trim())}
      >
        <Input.TextArea rows={3} maxLength={300} placeholder="Lý do hủy" value={reason} onChange={(event) => setReason(event.target.value)} />
      </Modal>
    </Space>
  );
}
