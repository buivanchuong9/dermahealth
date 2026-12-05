import { Card, Descriptions } from "antd";
import type { VisitDetail } from "../../api/visit";
import { formatDateTime } from "./shared";

const joined = (items: string[]) => (items.length ? items.join(", ") : "Chưa ghi nhận");

const GENDER = { male: "Nam", female: "Nữ", other: "Khác" };

const formatDate = (iso: string) => iso.split("-").reverse().join("/");

/** Phần đầu phiếu: thông tin lịch hẹn và bệnh nhân, có sẵn từ lúc tạo phiếu. */
export default function VisitPatientCard({ visit }: { visit: VisitDetail }) {
  const { patient } = visit;
  return (
    <Card title="Phiếu theo dõi quá trình khám">
      <Descriptions
        column={{ xs: 1, md: 2 }}
        items={[
          { key: "name", label: "Bệnh nhân", children: visit.patientName },
          { key: "code", label: "Mã bệnh nhân", children: patient.code },
          { key: "dob", label: "Ngày sinh", children: patient.dateOfBirth ? formatDate(patient.dateOfBirth) : "—" },
          { key: "gender", label: "Giới tính", children: patient.gender ? GENDER[patient.gender] : "—" },
          { key: "phone", label: "Điện thoại", children: patient.phone ?? "—" },
          { key: "id", label: "CCCD", children: patient.nationalId ?? "—" },
          {
            key: "insurance",
            label: "Thẻ BHYT",
            children: patient.insuranceNumber
              ? `${patient.insuranceNumber}${patient.insuranceValidUntil ? ` (hạn ${patient.insuranceValidUntil})` : ""}`
              : "—",
          },
          { key: "address", label: "Địa chỉ", span: "filled", children: patient.address ?? "—" },
          { key: "doctor", label: "Bác sĩ", children: visit.doctorName },
          { key: "time", label: "Giờ hẹn", children: formatDateTime(visit.startAt) },
          { key: "room", label: "Phòng", children: visit.roomName ?? "—" },
          { key: "queue", label: "Thứ tự chờ", children: visit.queuePosition ?? "—" },
          { key: "reason", label: "Lý do khám", span: "filled", children: visit.visitReason ?? "—" },
          { key: "allergy", label: "Dị ứng", span: "filled", children: joined(patient.allergies) },
          { key: "chronic", label: "Bệnh nền", span: "filled", children: joined(patient.chronicConditions) },
          { key: "drugs", label: "Thuốc đang dùng", span: "filled", children: joined(patient.currentMedications) },
        ]}
      />
    </Card>
  );
}
