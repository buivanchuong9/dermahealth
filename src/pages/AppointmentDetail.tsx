import { useCallback } from "react";
import {
  Button,
  Card,
  Descriptions,
  Result,
  Space,
  Steps,
  Tag,
  Typography,
} from "antd";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ClipboardList,
  Clock3,
  MapPinned,
  QrCode,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useStore } from "../state/useStore";
import { useAppState } from "../state/useAppState";
import {
  appointmentRepository,
  patientRepository,
  queueRepository,
  userRepository,
} from "../domain/repositories";
import { hasRoleAccess } from "../domain/core/role";
import { getVisit } from "../api/visit";
import type { Appointment } from "../domain/core/entities";
import { usePolled } from "./visits/shared";
import VisitQrCard from "./visits/VisitQrCard";
import "./AppointmentDetail.css";

const { Title, Text } = Typography;

const appointmentStatusLabel: Record<Appointment["status"], string> = {
  upcoming: "Sắp tới",
  done: "Đã hoàn tất",
  cancelled: "Đã hủy",
  missed: "Vắng mặt",
};

export default function AppointmentDetail({
  consultation = false,
}: {
  consultation?: boolean;
}) {
  const { appointmentId } = useParams();
  const { currentUser } = useAppState();
  const loadVisit = useCallback(() => getVisit(appointmentId ?? ""), [appointmentId]);
  const { data: visit } = usePolled(loadVisit);
  const appointments = useStore(appointmentRepository);
  const tickets = useStore(queueRepository);
  const users = useStore(userRepository);
  const patients = useStore(patientRepository);

  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment) {
    return (
      <Result
        status="404"
        title="Không tìm thấy lịch hẹn"
        extra={<Button href="/app/appointments">Về danh sách lịch hẹn</Button>}
      />
    );
  }

  const ticket = tickets.find((item) => item.appointmentId === appointment.id);
  const doctor = users.find((item) => item.id === appointment.doctorId);
  const patient = patients.find((item) => item.id === appointment.patientId);
  const shortCode = appointment.id.slice(0, 8).toUpperCase();
  const journeyStep = ticket
    ? ["in_service", "completed"].includes(ticket.status)
      ? 2
      : 1
    : 0;

  return (
    <div className="appointment-detail-page">
      <Link to="/app/appointments" className="appointment-back-link">
        <ArrowLeft size={14} /> Quay lại lịch hẹn
      </Link>

      <header className="appointment-detail-header">
        <div>
          <Space size={10} wrap>
            <Title level={3}>
              {consultation ? "Chuẩn bị lượt khám" : "Chi tiết lịch hẹn"}
            </Title>
            <Tag color="blue">#{shortCode}</Tag>
          </Space>
          <Text type="secondary">
            {patient?.name ?? "Bệnh nhân"} · {appointmentStatusLabel[appointment.status]}
          </Text>
        </div>
        <Tag
          className="appointment-status-tag"
          color={
            appointment.status === "upcoming"
              ? "processing"
              : appointment.status === "done"
                ? "success"
                : "default"
          }
        >
          {appointmentStatusLabel[appointment.status]}
        </Tag>
      </header>

      <Card className="appointment-journey-card">
        <Steps
          current={journeyStep}
          items={[
            {
              title: "Đã đặt lịch",
              description: "Lễ tân đã nhận lịch",
            },
            {
              title: "Đã check-in",
              description: ticket ? `Số thứ tự ${ticket.number}` : "Thực hiện khi đến",
            },
            {
              title: "Vào phòng khám",
              description:
                journeyStep === 2
                  ? ticket?.room ?? "Đang phục vụ"
                  : "Chờ lễ tân điều phối",
            },
          ]}
        />
      </Card>

      <div className="appointment-detail-grid">
        <Card
          className="appointment-info-card"
          title="Thông tin lịch khám"
        >
          <div className="appointment-time-hero">
            <div className="appointment-calendar-icon">
              <CalendarDays size={24} />
            </div>
            <div>
              <Text type="secondary">Thời gian khám</Text>
              <Title level={4}>{appointment.time}</Title>
              <Text>{appointment.date}</Text>
            </div>
          </div>
          <Descriptions
            column={1}
            colon={false}
            items={[
              {
                key: "patient",
                label: <span><UserRound size={14} /> Bệnh nhân</span>,
                children: patient?.name ?? appointment.patientId,
              },
              {
                key: "doctor",
                label: <span><Stethoscope size={14} /> Bác sĩ</span>,
                children: doctor?.name ?? appointment.doctorId,
              },
              {
                key: "clinic",
                label: <span><Building2 size={14} /> Cơ sở khám</span>,
                children: appointment.clinicName ?? "DermaHealth TP.HCM",
              },
              {
                key: "department",
                label: <span><MapPinned size={14} /> Chuyên khoa</span>,
                children: appointment.department ?? "Da liễu",
              },
              {
                key: "mode",
                label: <span><Clock3 size={14} /> Hình thức</span>,
                children:
                  appointment.consultationType ??
                  (appointment.mode === "in_person"
                    ? "Khám tại phòng khám"
                    : "Khám trực tuyến"),
              },
            ]}
          />
          <Space wrap className="appointment-actions">
            <Button
              type="primary"
              icon={<MapPinned size={15} />}
              href={`/app/visits/${appointment.id}`}
            >
              Tiến trình khám bệnh
            </Button>
            {appointment.encounterId && (
              <Button
                icon={<MapPinned size={15} />}
                href={`/app/patient-journey/${appointment.encounterId}`}
              >
                Theo dõi tiến trình
              </Button>
            )}
            <Button
              icon={<ClipboardList size={15} />}
              href={`/app/appointments/${appointment.id}/consultation`}
            >
              Chuẩn bị lượt khám
            </Button>
          </Space>
        </Card>

        {ticket ? (
          <Card className="queue-ticket-card" title="Hàng đợi khám">
            <Text type="secondary">Số thứ tự</Text>
            <div className="queue-number">{ticket.number}</div>
            <div className="queue-stats">
              <div>
                <strong>{ticket.peopleAhead}</strong>
                <span>người phía trước</span>
              </div>
              <div>
                <strong>{ticket.estimatedWaitMinutes}</strong>
                <span>phút dự kiến</span>
              </div>
            </div>
            <Text>
              {ticket.department} · {ticket.room ?? ticket.waitingArea}
            </Text>
          </Card>
        ) : (
          <Card className="checkin-card" title="Check-in tại phòng khám">
            <div className="checkin-icon"><QrCode size={26} /></div>
            <Title level={5}>Chưa check-in</Title>
            <Text type="secondary">
              Khi đến phòng khám, đưa mã QR bên dưới cho lễ tân quét.
            </Text>
            {hasRoleAccess(currentUser.role, ["receptionist"]) && (
              <Button
                block
                type="primary"
                icon={<QrCode size={15} />}
                href="/app/visits/scan"
              >
                Quét QR check-in
              </Button>
            )}
          </Card>
        )}
      </div>

      {visit?.qrCode && <VisitQrCard code={visit.qrCode} appointmentId={appointment.id} />}
    </div>
  );
}
