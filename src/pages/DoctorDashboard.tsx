import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Col, Empty, Row, Space, Statistic, Table, Tag, Typography } from "antd";
import { CalendarClock, ClipboardCheck, FileSignature, FlaskConical, Stethoscope, Users } from "lucide-react";
import { useAppState } from "../state/useAppState";
import { useStore } from "../state/useStore";
import {
  appointmentRepository,
  encounterRepository,
  patientRepository,
} from "../domain/repositories";
import { ENCOUNTER_STATUS_LABEL, type EncounterStatus } from "../domain/core/enums";
import type { MedicalEncounter } from "../domain/core/entities";

const { Title, Text } = Typography;

const REVIEW_STATUSES: EncounterStatus[] = ["checked_in", "ai_assessed", "under_doctor_review"];
const RESULT_STATUSES: EncounterStatus[] = ["awaiting_results", "results_complete"];
const SIGN_STATUSES: EncounterStatus[] = ["final_review", "discharge_ready"];

const time = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

/**
 * Doctor's working day: patients waiting for them, results to look at,
 * records to sign and today's appointments — not clinic-wide operations KPIs.
 */
export default function DoctorDashboard() {
  const navigate = useNavigate();
  const { currentUser } = useAppState();
  const encounters = useStore(encounterRepository);
  const appointments = useStore(appointmentRepository);
  const patients = useStore(patientRepository);

  const patientName = (id: string) => patients.find((p) => p.id === id)?.name ?? "Bệnh nhân";

  // Encounters assigned to this doctor, plus ones nobody has claimed yet.
  const mine = useMemo(
    () =>
      encounters
        .filter((e) => !e.currentDoctorId || e.currentDoctorId === currentUser.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [encounters, currentUser.id],
  );
  const waiting = mine.filter((e) => REVIEW_STATUSES.includes(e.status));
  const results = mine.filter((e) => RESULT_STATUSES.includes(e.status));
  const toSign = mine.filter((e) => SIGN_STATUSES.includes(e.status));

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayAppointments = appointments
    .filter(
      (a) =>
        a.status === "upcoming" &&
        a.date.slice(0, 10) === todayKey &&
        (!a.doctorId || a.doctorId === currentUser.id || currentUser.role !== "doctor"),
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  const encounterColumns = [
    { title: "Bệnh nhân", render: (_: unknown, e: MedicalEncounter) => <Text strong>{patientName(e.patientId)}</Text> },
    { title: "Khoa / Phòng", render: (_: unknown, e: MedicalEncounter) => [e.department, e.room].filter(Boolean).join(" · ") || "—" },
    { title: "Trạng thái", render: (_: unknown, e: MedicalEncounter) => <Tag color="processing">{ENCOUNTER_STATUS_LABEL[e.status]}</Tag> },
    { title: "Cập nhật", render: (_: unknown, e: MedicalEncounter) => time(e.updatedAt) },
    {
      title: "",
      render: (_: unknown, e: MedicalEncounter) => (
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

  const section = (title: string, icon: React.ReactNode, rows: MedicalEncounter[], empty: string) => (
    <Card title={<Space>{icon}{title}</Space>} size="small">
      <Table<MedicalEncounter>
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

  return (
    <Space direction="vertical" size={18} style={{ width: "100%" }}>
      <div>
        <Title level={3} style={{ margin: 0 }}>Xin chào, {currentUser.name}</Title>
        <Text type="secondary">Công việc khám bệnh của bạn hôm nay.</Text>
      </div>

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Chờ khám / xem xét" value={waiting.length} prefix={<Stethoscope size={16} />} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Có kết quả / chờ kết quả" value={results.length} prefix={<FlaskConical size={16} />} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Chờ ký hồ sơ" value={toSign.length} prefix={<FileSignature size={16} />} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Lịch hẹn hôm nay" value={todayAppointments.length} prefix={<CalendarClock size={16} />} /></Card></Col>
      </Row>

      <Space wrap>
        <Button type="primary" icon={<ClipboardCheck size={15} />} onClick={() => navigate("/app/clinic-queue")}>Gọi số & điều phối</Button>
        <Button icon={<Users size={15} />} onClick={() => navigate("/app/patients")}>Danh sách bệnh nhân</Button>
        <Button icon={<CalendarClock size={15} />} onClick={() => navigate("/app/practitioner-schedule")}>Lịch làm việc</Button>
      </Space>

      {section("Bệnh nhân chờ khám / xem xét", <Stethoscope size={16} />, waiting, "Không có bệnh nhân đang chờ")}
      {section("Chờ kết quả cận lâm sàng", <FlaskConical size={16} />, results, "Không có ca nào chờ kết quả")}
      {section("Hồ sơ chờ ký", <FileSignature size={16} />, toSign, "Không có hồ sơ chờ ký")}

      <Card title={<Space><CalendarClock size={16} />Lịch hẹn hôm nay</Space>} size="small">
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={todayAppointments}
          locale={{ emptyText: <Empty description="Hôm nay không có lịch hẹn" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          columns={[
            { title: "Giờ", dataIndex: "time", width: 90 },
            { title: "Bệnh nhân", render: (_: unknown, a) => patientName(a.patientId) },
            { title: "Hình thức", render: (_: unknown, a) => (a.mode === "video" ? "Khám video" : "Tại phòng khám") },
            { title: "Khoa", render: (_: unknown, a) => a.department ?? "—" },
            {
              title: "",
              render: (_: unknown, a) => (
                <Button size="small" onClick={() => navigate(`/app/patients/${a.patientId}/clinical-workspace`)}>Bệnh án</Button>
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}
