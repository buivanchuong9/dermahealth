import { Card, Table, Tag } from "antd";
import type { VisitDetail } from "../../api/visit";
import { buildVisitSheet, type SheetStep, type StepState } from "../../domain/visitSheet";
import { formatDateTime } from "./shared";

const STATE: Record<StepState, { label: string; color: string }> = {
  pending: { label: "Chưa làm", color: "default" },
  current: { label: "Đang chờ", color: "processing" },
  done: { label: "Xong", color: "success" },
  skipped: { label: "Bỏ qua", color: "default" },
};

export default function VisitProgressCard({ visit }: { visit: VisitDetail }) {
  return (
    <Card title="Quá trình khám">
      <Table<SheetStep>
        rowKey="key"
        pagination={false}
        scroll={{ x: 640 }}
        dataSource={buildVisitSheet(visit)}
        columns={[
          { title: "Bước", dataIndex: "title", width: 170 },
          {
            title: "Nội dung",
            render: (_, row) => row.lines.map((line, index) => <div key={index}>{line}</div>),
          },
          {
            title: "Người thực hiện",
            width: 180,
            render: (_, row) => (
              <>
                <div>{row.by}</div>
                <div>{row.at && formatDateTime(row.at)}</div>
              </>
            ),
          },
          { title: "Trạng thái", width: 110, render: (_, row) => <Tag color={STATE[row.state].color}>{STATE[row.state].label}</Tag> },
        ]}
      />
    </Card>
  );
}
