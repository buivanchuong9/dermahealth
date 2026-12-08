import { useCallback, useEffect, useState } from "react";
import { App, Button, Card, Popconfirm, Space, Table, Typography } from "antd";
import { decideAiRequest, listAiPendingRequests, type AiPendingRequest } from "../api/aiEntitlement";

/** Duyệt yêu cầu mua lượt / đổi gói AI. Máy chủ chặn việc tự duyệt yêu cầu của chính mình. */
export default function AiPendingRequestsPanel() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<AiPendingRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const report = useCallback(
    (cause: unknown) => void message.error(cause instanceof Error ? cause.message : "Không thực hiện được."),
    [message],
  );

  useEffect(() => {
    let active = true;
    listAiPendingRequests()
      .then((result) => active && setRows(result))
      .catch((cause: unknown) => active && report(cause))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [report]);

  const decide = async (row: AiPendingRequest, decision: "approved" | "rejected") => {
    setLoading(true);
    try {
      await decideAiRequest(row, decision);
      void message.success(decision === "approved" ? "Đã duyệt." : "Đã từ chối.");
      setRows(await listAiPendingRequests());
    } catch (cause) {
      report(cause);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title="Yêu cầu mua lượt / đổi gói đang chờ duyệt">
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <Typography.Text type="secondary">
          Chỉ duyệt sau khi đã nhận được tiền. Yêu cầu của chính bạn phải do người quản trị khác duyệt.
        </Typography.Text>
        <Table<AiPendingRequest>
          rowKey="id"
          size="small"
          loading={loading}
          dataSource={rows}
          scroll={{ x: 720 }}
          locale={{ emptyText: "Không có yêu cầu nào đang chờ." }}
          columns={[
            {
              title: "Người yêu cầu",
              render: (_, row) => `${row.patient.name} · ${row.patient.email ?? row.patient.code}`,
            },
            {
              title: "Nội dung",
              render: (_, row) => (row.type === "plan_change" ? `Đổi sang gói ${row.planCode}` : `Mua ${row.credits} lượt`),
            },
            { title: "Số tiền", render: (_, row) => `${row.totalPriceVnd.toLocaleString("vi-VN")}đ` },
            { title: "Ngày gửi", render: (_, row) => new Date(row.createdAt).toLocaleString("vi-VN") },
            {
              title: "",
              render: (_, row) => (
                <Space>
                  <Popconfirm title="Đã nhận được tiền và duyệt yêu cầu này?" okText="Duyệt" cancelText="Huỷ" onConfirm={() => decide(row, "approved")}>
                    <Button size="small" type="primary">Duyệt</Button>
                  </Popconfirm>
                  <Popconfirm title="Từ chối yêu cầu này?" okText="Từ chối" cancelText="Huỷ" onConfirm={() => decide(row, "rejected")}>
                    <Button size="small" danger>Từ chối</Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Space>
    </Card>
  );
}
