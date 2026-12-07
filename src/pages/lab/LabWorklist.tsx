import { useCallback, useState } from "react";
import { Alert, App, Button, Card, Col, Input, Row, Space, Statistic, Table, Tabs, Tag, Typography } from "antd";
import { listLabOrders, scanLabOrder, type LabOrder, type LabOrderStatus } from "../../api/labWork";
import QrScanner from "../../components/scan/QrScanner";
import { errorText, formatDateTime, today, usePolled } from "../visits/shared";
import LabOrderModal from "./LabOrderModal";
import { STATUS_META } from "./labMeta";

const TABS: LabOrderStatus[] = ["pending", "received", "processing", "completed"];

/** Màn của phòng xét nghiệm: phiếu từ bác sĩ tự về đây; quét QR để mở phiếu, rồi tiếp nhận, xử lý, trả kết quả. */
export default function LabWorklist() {
  const { message } = App.useApp();
  const [tab, setTab] = useState<LabOrderStatus>("pending");
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [openedId, setOpenedId] = useState<string>();
  const [scanned, setScanned] = useState<LabOrder>();
  const [scanning, setScanning] = useState(false);

  const load = useCallback(() => listLabOrders(date), [date]);
  const { data, error, loading, reload } = usePolled(load);
  const orders = data ?? [];
  // Phiếu đang mở lấy từ danh sách mới nhất để nút thao tác luôn đúng; phiếu quét về nhưng chưa có trong danh sách thì dùng bản quét.
  const opened = orders.find((order) => order.id === openedId) ?? (scanned?.id === openedId ? scanned : undefined);

  const needle = search.trim().toLowerCase();
  const matches = (order: LabOrder) =>
    !needle ||
    [order.patientName, order.patientCode, order.doctorName, ...order.tests.map((test) => test.name)].some((value) =>
      value.toLowerCase().includes(needle),
    );
  const count = (status: LabOrderStatus) => orders.filter((order) => order.status === status).length;
  const visible = orders.filter((order) => order.status === tab && matches(order));

  const scan = async (code: string) => {
    setScanning(true);
    try {
      const order = await scanLabOrder(code);
      setScanned(order);
      setOpenedId(order.id);
      setTab(order.status);
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setScanning(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Phòng xét nghiệm</Typography.Title>

      <Card size="small" title="Quét QR phiếu khám để mở phiếu xét nghiệm">
        <QrScanner busy={scanning} onCode={(code) => void scan(code)} />
      </Card>

      <Row gutter={[12, 12]}>
        {TABS.map((status) => (
          <Col key={status} xs={12} md={6}>
            <Card size="small" hoverable onClick={() => setTab(status)} style={status === tab ? { borderColor: "#1e5e9e" } : undefined}>
              <Statistic title={STATUS_META[status].label} value={data ? count(status) : "—"} />
            </Card>
          </Col>
        ))}
      </Row>

      <Space wrap>
        <Input type="date" aria-label="Ngày trả kết quả" value={date} onChange={(event) => setDate(event.target.value || today())} />
        <Input.Search allowClear style={{ width: 320 }} placeholder="Tên, mã bệnh nhân, xét nghiệm" enterButton="Tìm" onSearch={setSearch} />
      </Space>

      {error && <Alert type="error" showIcon message="Không tải được phiếu xét nghiệm" description={error} />}

      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as LabOrderStatus)}
        items={TABS.map((status) => ({ key: status, label: data ? `${STATUS_META[status].label} (${count(status)})` : STATUS_META[status].label }))}
      />
      <Table<LabOrder>
        rowKey="id"
        loading={loading}
        dataSource={visible}
        scroll={{ x: 860 }}
        locale={{ emptyText: "Chưa có phiếu nào." }}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        onRow={(row) => ({ onClick: () => setOpenedId(row.id), style: { cursor: "pointer" } })}
        columns={[
          {
            title: "Bệnh nhân",
            render: (_, row) => (
              <span>
                {row.patientName} <Typography.Text type="secondary">({row.patientCode})</Typography.Text>
              </span>
            ),
          },
          { title: "Xét nghiệm", render: (_, row) => row.tests.map((test) => <Tag key={test.id}>{test.name}</Tag>) },
          { title: "Bác sĩ chỉ định", dataIndex: "doctorName" },
          { title: "Chỉ định lúc", render: (_, row) => formatDateTime(row.orderedAt) },
          { title: "Trạng thái", render: (_, row) => <Tag color={STATUS_META[row.status].color}>{STATUS_META[row.status].label}</Tag> },
          { title: "", width: 120, render: () => <Button>Mở phiếu</Button> },
        ]}
      />

      <LabOrderModal
        order={opened}
        onClose={() => setOpenedId(undefined)}
        onChanged={(order) => {
          setScanned(order);
          void reload();
        }}
      />
    </Space>
  );
}
