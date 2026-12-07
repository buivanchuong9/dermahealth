import { useCallback, useMemo, useState } from "react";
import { Alert, App, Badge, Button, Card, Col, Input, Row, Space, Statistic, Table, Tabs, Tag, Typography } from "antd";
import { Link } from "react-router-dom";
import {
  collectLabSample,
  findLabTestBySample,
  getLabSummary,
  listLabTests,
  type LabTest,
  type LabTestStatus,
} from "../../api/lab";
import { errorText, formatDateTime, today, usePolled } from "../visits/shared";
import LabResultModal, { RejectModal } from "./LabResultModal";
import { FLAG_META, STATUS_META } from "./labMeta";

type Tab = LabTestStatus;

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "awaiting_sample", label: "Chờ lấy mẫu" },
  { key: "awaiting_result", label: "Chờ kết quả" },
  { key: "resulted", label: "Đã trả kết quả" },
  { key: "rejected", label: "Mẫu hỏng" },
];

/** Màn của phòng xét nghiệm: lấy mẫu, nhập kết quả, trả kết quả cho bác sĩ. */
export default function LabWorklist() {
  const { message } = App.useApp();
  const [tab, setTab] = useState<Tab>("awaiting_sample");
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [entering, setEntering] = useState<LabTest>();
  const [rejecting, setRejecting] = useState<LabTest>();
  const [busyId, setBusyId] = useState<string>();

  const loadList = useCallback(() => listLabTests({ status: tab, date, search: search.trim() }), [tab, date, search]);
  const list = usePolled(loadList);
  const loadSummary = useCallback(() => getLabSummary(date), [date]);
  const summary = usePolled(loadSummary);

  const refresh = () => {
    void list.reload();
    void summary.reload();
  };

  const collect = async (test: LabTest) => {
    setBusyId(test.id);
    try {
      const updated = await collectLabSample(test.id, test.version);
      void message.success(`Đã lấy mẫu${updated.sampleCode ? `, mã ${updated.sampleCode}` : ""}.`);
      refresh();
    } catch (error) {
      void message.error(errorText(error));
      refresh();
    } finally {
      setBusyId(undefined);
    }
  };

  /** Quét hoặc gõ mã mẫu: chuyển sang tab của mẫu đó và mở nhập kết quả nếu được phép. */
  const lookup = async (code: string) => {
    const value = code.trim();
    if (!value) return;
    try {
      const test = await findLabTestBySample(value);
      setTab(test.status);
      if (test.allowedActions.includes("record_result")) setEntering(test);
      else void message.info(`${test.name} · ${test.patientName}: ${STATUS_META[test.status].label}.`);
    } catch (error) {
      void message.error(errorText(error));
    }
  };

  const columns = useMemo(
    () => [
      {
        title: "Mã mẫu",
        width: 120,
        render: (_: unknown, row: LabTest) => (row.sampleCode ? <Typography.Text strong>{row.sampleCode}</Typography.Text> : "—"),
      },
      {
        title: "Xét nghiệm",
        render: (_: unknown, row: LabTest) => (
          <Space direction="vertical" size={0}>
            <span>
              {row.urgent && <Tag color="red">Khẩn</Tag>}
              {row.name}
            </span>
            {row.orderNote && <Typography.Text type="secondary">{row.orderNote}</Typography.Text>}
          </Space>
        ),
      },
      {
        title: "Bệnh nhân",
        render: (_: unknown, row: LabTest) => (
          <Link to={`/app/visits/${row.appointmentId}`}>
            {row.patientName} <Typography.Text type="secondary">({row.patientCode})</Typography.Text>
          </Link>
        ),
      },
      { title: "Bác sĩ chỉ định", dataIndex: "doctorName" },
      { title: "Chỉ định lúc", render: (_: unknown, row: LabTest) => formatDateTime(row.orderedAt) },
      {
        title: tab === "resulted" ? "Kết quả" : "Trạng thái",
        render: (_: unknown, row: LabTest) => {
          if (row.result) {
            const flag = row.result.flag ? FLAG_META[row.result.flag] : undefined;
            return (
              <Space direction="vertical" size={0}>
                <span>
                  {row.result.value} {row.result.unit}
                  {flag && <Tag color={flag.color} style={{ marginLeft: 6 }}>{flag.label}</Tag>}
                </span>
                {row.resultedAt && <Typography.Text type="secondary">{formatDateTime(row.resultedAt)} · {row.resultedBy}</Typography.Text>}
              </Space>
            );
          }
          if (row.rejectedReason) return <Typography.Text type="danger">{row.rejectedReason}</Typography.Text>;
          return <Tag color={STATUS_META[row.status].color}>{STATUS_META[row.status].label}</Tag>;
        },
      },
      {
        title: "",
        width: 260,
        render: (_: unknown, row: LabTest) => (
          <Space wrap>
            {row.allowedActions.includes("collect") && (
              <Button type="primary" loading={busyId === row.id} onClick={() => void collect(row)}>Lấy mẫu</Button>
            )}
            {row.allowedActions.includes("record_result") && (
              <Button type="primary" onClick={() => setEntering(row)}>Nhập kết quả</Button>
            )}
            {row.allowedActions.includes("amend_result") && <Button onClick={() => setEntering(row)}>Sửa kết quả</Button>}
            {row.allowedActions.includes("reject") && <Button danger onClick={() => setRejecting(row)}>Mẫu hỏng</Button>}
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- collect only reads stable setters
    [tab, busyId],
  );

  const counts: Record<Tab, number | undefined> = {
    awaiting_sample: summary.data?.awaitingSample,
    awaiting_result: summary.data?.awaitingResult,
    resulted: summary.data?.resultedToday,
    rejected: summary.data?.rejectedToday,
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Phòng xét nghiệm</Typography.Title>

      <Row gutter={[12, 12]}>
        {TABS.map((item) => (
          <Col key={item.key} xs={12} md={6}>
            <Card size="small" hoverable onClick={() => setTab(item.key)} style={item.key === tab ? { borderColor: "#1e5e9e" } : undefined}>
              <Statistic title={item.label} value={counts[item.key] ?? "—"} />
            </Card>
          </Col>
        ))}
      </Row>

      <Space wrap>
        <Input type="date" aria-label="Ngày chỉ định" value={date} onChange={(event) => setDate(event.target.value || today())} />
        <Input.Search
          allowClear
          style={{ width: 320 }}
          placeholder="Quét hoặc nhập mã mẫu, tên bệnh nhân"
          enterButton="Tìm"
          onSearch={(value) => (/^XN-/i.test(value.trim()) ? void lookup(value) : setSearch(value))}
        />
        {summary.data && summary.data.urgent > 0 && <Badge count={`${summary.data.urgent} chỉ định khẩn`} color="red" />}
      </Space>

      {list.error && <Alert type="warning" showIcon message={list.error} />}

      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as Tab)}
        items={TABS.map((item) => ({
          key: item.key,
          label: counts[item.key] === undefined ? item.label : `${item.label} (${counts[item.key]})`,
        }))}
      />
      <Table<LabTest>
        rowKey="id"
        loading={list.loading}
        dataSource={list.data ?? []}
        columns={columns}
        scroll={{ x: 980 }}
        locale={{ emptyText: "Không có xét nghiệm." }}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
      />

      <LabResultModal test={entering} onClose={() => setEntering(undefined)} onDone={refresh} />
      <RejectModal test={rejecting} onClose={() => setRejecting(undefined)} onDone={refresh} />
    </Space>
  );
}
