import { useCallback, useState } from "react";
import { Alert, Input, Select, Space, Table, Tag, Typography } from "antd";
import { Link } from "react-router-dom";
import { listVisits, type VisitStatus, type VisitSummary } from "../../api/visit";
import { formatDateTime, today, usePolled, VISIT_STATUS } from "./shared";

export default function VisitList() {
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<VisitStatus>();
  const load = useCallback(() => listVisits(status ? { date, status } : { date }), [date, status]);
  const { data, error, loading } = usePolled(load);

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Lượt khám trong ngày</Typography.Title>
      <Space wrap>
        <Input type="date" aria-label="Ngày khám" value={date} onChange={(event) => setDate(event.target.value || today())} />
        <Select
          allowClear
          placeholder="Mọi trạng thái"
          style={{ minWidth: 200 }}
          value={status}
          onChange={setStatus}
          options={Object.entries(VISIT_STATUS).map(([value, meta]) => ({ value: value as VisitStatus, label: meta.label }))}
        />
      </Space>
      {error && <Alert type="warning" showIcon message={error} />}
      <Table<VisitSummary>
        rowKey="appointmentId"
        loading={loading}
        dataSource={data ?? []}
        scroll={{ x: 760 }}
        locale={{ emptyText: "Không có lượt khám." }}
        columns={[
          { title: "Giờ hẹn", render: (_, row) => formatDateTime(row.startAt) },
          { title: "Bệnh nhân", render: (_, row) => <Link to={`/app/visits/${row.appointmentId}`}>{row.patientName}</Link> },
          { title: "Bác sĩ", dataIndex: "doctorName" },
          { title: "Phòng", render: (_, row) => row.roomName ?? "—" },
          { title: "Thứ tự", render: (_, row) => row.queuePosition ?? "—" },
          { title: "Đến muộn", render: (_, row) => (row.lateMinutes ? `${row.lateMinutes} phút` : "—") },
          { title: "Trạng thái", render: (_, row) => <Tag color={VISIT_STATUS[row.status]?.color}>{VISIT_STATUS[row.status]?.label ?? row.status}</Tag> },
        ]}
      />
    </Space>
  );
}
