import { useCallback, useState } from "react";
import { Alert, App, Button, Card, Input, Space, Table, Tabs, Tag, Typography } from "antd";
import {
  listPharmacyVisits,
  listProducts,
  scanPharmacyVisit,
  type PharmacyStatus,
  type PharmacyVisit,
} from "../../api/pharmacy";
import QrScanner from "../../components/scan/QrScanner";
import { errorText, formatDateTime, usePolled } from "../visits/shared";
import { PHARMACY_STATUS } from "./meta";
import PharmacyVisitModal from "./PharmacyVisitModal";

const TABS: PharmacyStatus[] = ["pending", "suggested", "sold"];

/** Phiếu đã khám xong tự về đây, mới nhất ở trên; hoặc quét QR trên phiếu của khách. */
export default function PharmacyVisits() {
  const { message } = App.useApp();
  const [tab, setTab] = useState<PharmacyStatus>("pending");
  const [search, setSearch] = useState("");
  const [opened, setOpened] = useState<PharmacyVisit>();
  const [scanning, setScanning] = useState(false);

  const { data, error, loading, reload } = usePolled(useCallback(() => listPharmacyVisits(), []));
  const products = usePolled(useCallback(() => listProducts(), []), 60_000);
  const visits = data ?? [];
  const needle = search.trim().toLowerCase();
  const visible = visits.filter(
    (visit) =>
      visit.status === tab &&
      (!needle || [visit.patientName, visit.patientCode, visit.diagnosis ?? ""].some((v) => v.toLowerCase().includes(needle))),
  );

  const scan = async (code: string) => {
    setScanning(true);
    try {
      const visit = await scanPharmacyVisit(code);
      setOpened(visit);
      setTab(visit.status);
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setScanning(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Phiếu khám & gợi ý sản phẩm</Typography.Title>

      <Card size="small" title="Quét QR phiếu khám của khách">
        <QrScanner busy={scanning} onCode={(code) => void scan(code)} />
      </Card>

      <Input.Search allowClear style={{ maxWidth: 320 }} placeholder="Tên, mã bệnh nhân, chẩn đoán" enterButton="Tìm" onSearch={setSearch} />
      {error && <Alert type="error" showIcon message="Không tải được phiếu khám" description={error} />}
      {products.error && <Alert type="error" showIcon message="Không tải được danh mục sản phẩm" description={products.error} />}

      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as PharmacyStatus)}
        items={TABS.map((status) => ({
          key: status,
          label: data ? `${PHARMACY_STATUS[status].label} (${visits.filter((v) => v.status === status).length})` : PHARMACY_STATUS[status].label,
        }))}
      />
      <Table<PharmacyVisit>
        rowKey="appointmentId"
        loading={loading}
        dataSource={visible}
        scroll={{ x: 760 }}
        locale={{ emptyText: "Chưa có phiếu nào." }}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        onRow={(row) => ({ onClick: () => setOpened(row), style: { cursor: "pointer" } })}
        columns={[
          { title: "Khám xong lúc", render: (_, row) => formatDateTime(row.signedAt) },
          {
            title: "Bệnh nhân",
            render: (_, row) => (
              <span>{row.patientName} <Typography.Text type="secondary">({row.patientCode})</Typography.Text></span>
            ),
          },
          { title: "Chẩn đoán", render: (_, row) => row.diagnosis ?? "—" },
          { title: "Bác sĩ", dataIndex: "doctorName" },
          { title: "Trạng thái", render: (_, row) => <Tag color={PHARMACY_STATUS[row.status]?.color}>{PHARMACY_STATUS[row.status]?.label ?? row.status}</Tag> },
          { title: "", width: 120, render: () => <Button>Mở phiếu</Button> },
        ]}
      />

      {opened && (
        <PharmacyVisitModal
          key={opened.appointmentId}
          initial={opened}
          products={products.data ?? []}
          onClose={() => setOpened(undefined)}
          onChanged={() => {
            void reload();
            void products.reload();
          }}
        />
      )}
    </Space>
  );
}
