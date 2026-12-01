import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Card, Col, Empty, Row, Skeleton, Space, Statistic, Table, Tag, Typography } from "antd";
import { CalendarClock, ClipboardCheck, FileSignature, FlaskConical, RefreshCw, Stethoscope, Users } from "lucide-react";
import { useAppState } from "../state/useAppState";
import { ENCOUNTER_STATUS_LABEL, type EncounterStatus } from "../domain/core/enums";
import {
  getDoctorDashboard,
  type DoctorAppointmentSummary,
  type DoctorDashboard as DashboardData,
  type DoctorEncounterSummary,
} from "../api/doctor";

const { Title, Text } = Typography;

const time = (value: string | null) =>
  value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "—";

/** Doctor's working day, served by GET /api/v1/doctors/me/dashboard. */
export default function DoctorDashboard() {
  const navigate = useNavigate();
  const { currentUser } = useAppState();
  const [data, setData] = useState<DashboardData>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    () =>
      getDoctorDashboard()
        .then((result) => {
          setData(result);
          setError(null);
        })
        .catch((cause: unknown) =>
          setError(cause instanceof Error ? cause.message : "Không tải được tổng quan bác sĩ."),
        )
        .finally(() => setLoading(false)),
    [],
  );

  const load = () => {
    setLoading(true);
    void fetchData();
  };

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const encounterColumns = [
    {
      title: "Bệnh nhân",
      render: (_: unknown, e: DoctorEncounterSummary) => (
        <Space direction="vertical" size={0}>
          <Text strong>{e.patientName}</Text>
          {e.patientCode && <Text type="secondary" style={{ fontSize: 12 }}>{e.patientCode}</Text>}
        </Space>
      ),
    },
    {
      title: "Khoa / Phòng",
      render: (_: unknown, e: DoctorEncounterSummary) => [e.department, e.room].filter(Boolean).join(" · ") || "—",
    },
    {
      title: "Trạng thái",
      render: (_: unknown, e: DoctorEncounterSummary) => (
        <Space size={4} wrap>
          {e.type === "emergency" && <Tag color="error">Cấp cứu</Tag>}
          <Tag color="processing">{ENCOUNTER_STATUS_LABEL[e.status as EncounterStatus] ?? e.status}</Tag>
          {e.aiReviewPending && <Tag color="gold">AI chờ review</Tag>}
        </Space>
      ),
    },
    {
      title: "Chờ",
      render: (_: unknown, e: DoctorEncounterSummary) =>
        e.waitingMinutes === null ? "—" : (
          <Text type={e.waitingMinutes > 30 ? "danger" : undefined}>{e.waitingMinutes} phút</Text>
        ),
    },
    { title: "Cập nhật", render: (_: unknown, e: DoctorEncounterSummary) => time(e.updatedAt) },
    {
      title: "",
      render: (_: unknown, e: DoctorEncounterSummary) => (
        <Space>
          <Button size="small" type="primary" onClick={() => navigate(`/app/doctor-review?encounterId=${e.id}`)}>
            Khám / chẩn đoán
          </Button>
          <Button size="small" onClick={() => navigate(`/app/patients/${e.patientId}/clinical-workspace`)}>
            Bệnh án
          </Button>
        </Space>
      ),
    },
  ];

  const section = (title: string, icon: React.ReactNode, rows: DoctorEncounterSummary[], empty: string) => (
    <Card title={<Space>{icon}{title}</Space>} size="small">
      <Table<DoctorEncounterSummary>
        size="small"
        rowKey="id"
        columns={encounterColumns}
        dataSource={rows}
        pagination={{ pageSize: 5, hideOnSinglePage: true }}
        scroll={{ x: "max-content" }}
        locale={{ emptyText: <Empty description={empty} image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
      />
    </Card>
  );

  const stat = (title: string, value: number | null | undefined, icon: React.ReactNode) => (
    <Card size="small">
      <Statistic title={title} value={value ?? "—"} prefix={icon} />
    </Card>
  );

  return (
    <Space direction="vertical" size={18} style={{ width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <Title level={3} style={{ margin: 0 }}>Xin chào, {currentUser.name}</Title>
          <Text type="secondary">Công việc khám bệnh của bạn hôm nay.</Text>
        </div>
        <Button icon={<RefreshCw size={14} />} loading={loading} onClick={load}>Làm mới</Button>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message="Không tải được tổng quan bác sĩ"
          description={error}
          action={<Button size="small" onClick={load}>Thử lại</Button>}
        />
      )}

      {loading && !data ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : data ? (
        <>
          <Row gutter={[12, 12]}>
            <Col xs={12} md={6}>{stat("Chờ khám / xem xét", data.counts.awaitingReview, <Stethoscope size={16} />)}</Col>
            <Col xs={12} md={6}>{stat("Chờ kết quả", data.counts.awaitingResults, <FlaskConical size={16} />)}</Col>
            <Col xs={12} md={6}>{stat("Chờ ký hồ sơ", data.counts.awaitingSignature, <FileSignature size={16} />)}</Col>
            <Col xs={12} md={6}>{stat("Lịch hẹn hôm nay", data.counts.appointmentsToday, <CalendarClock size={16} />)}</Col>
          </Row>

          <Space wrap>
            <Button type="primary" icon={<ClipboardCheck size={15} />} onClick={() => navigate("/app/clinic-queue")}>Gọi số & điều phối</Button>
            <Button icon={<Users size={15} />} onClick={() => navigate("/app/patients")}>Danh sách bệnh nhân</Button>
            <Button icon={<CalendarClock size={15} />} onClick={() => navigate("/app/practitioner-schedule")}>Lịch làm việc</Button>
          </Space>

          {section("Bệnh nhân chờ khám / xem xét", <Stethoscope size={16} />, data.awaitingReview, "Không có bệnh nhân đang chờ")}
          {section("Chờ kết quả cận lâm sàng", <FlaskConical size={16} />, data.awaitingResults, "Không có ca nào chờ kết quả")}
          {section("Hồ sơ chờ ký", <FileSignature size={16} />, data.awaitingSignature, "Không có hồ sơ chờ ký")}

          <Card title={<Space><CalendarClock size={16} />Lịch hẹn hôm nay</Space>} size="small">
            <Table<DoctorAppointmentSummary>
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={data.appointmentsToday}
              locale={{ emptyText: <Empty description="Hôm nay không có lịch hẹn" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
              columns={[
                { title: "Giờ", width: 90, render: (_: unknown, a) => a.time ?? time(a.startAt) },
                { title: "Bệnh nhân", dataIndex: "patientName" },
                { title: "Hình thức", render: (_: unknown, a) => (a.mode === "video" ? "Khám video" : a.mode === "in_person" ? "Tại phòng khám" : "—") },
                { title: "Khoa", render: (_: unknown, a) => a.department ?? "—" },
                { title: "Check-in", render: (_: unknown, a) => (a.checkedIn ? <Tag color="success">Đã check-in</Tag> : <Tag>Chưa</Tag>) },
                {
                  title: "",
                  render: (_: unknown, a) => (
                    <Button size="small" onClick={() => navigate(`/app/patients/${a.patientId}/clinical-workspace`)}>Bệnh án</Button>
                  ),
                },
              ]}
            />
          </Card>
        </>
      ) : null}
    </Space>
  );
}
