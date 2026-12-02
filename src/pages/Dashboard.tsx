import { useEffect, useMemo, useState } from "react";
import { Spin } from "antd";
import Highcharts from "../charts/highchartsSetup";
import { useAppState } from "../state/useAppState";
import { useCan } from "../security/useCan";
import { useStore } from "../state/useStore";
import { appointmentRepository, userRepository } from "../domain/repositories";
import {
  getHealthHistory,
  getHealthSummary,
  getMedicationReminders,
  type HealthPoint,
  type HealthSummary,
  type MedicationReminder,
} from "../api/clinical";
import PatientHome from "./PatientHome";

export default function Dashboard() {
  const { currentPatient, currentUser } = useAppState();
  const canBook = useCan("appointment.book");
  const appointments = useStore(appointmentRepository);
  const users = useStore(userRepository);
  const [health, setHealth] = useState<HealthSummary>();
  const [healthHistory, setHealthHistory] = useState<HealthPoint[]>([]);
  const [medications, setMedications] = useState<MedicationReminder[]>([]);
  const [loading, setLoading] = useState(Boolean(currentPatient));

  useEffect(() => {
    if (!currentPatient) return;
    Promise.all([
      getHealthSummary(currentPatient.id).then(setHealth),
      getHealthHistory(currentPatient.id).then(setHealthHistory).catch(() => []),
      getMedicationReminders(currentPatient.id).then(setMedications).catch(() => []),
    ]).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPatient?.id]);

  const patientTrendOptions = useMemo<Highcharts.Options | null>(() => {
    if (!healthHistory || healthHistory.length === 0) return null;

    const dates = healthHistory.map((pt) =>
      new Date(pt.takenAt).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
      })
    );

    const scores = healthHistory.map((pt) => pt.aiScore ?? 0);

    return {
      chart: {
        type: "spline",
        height: 220,
        backgroundColor: "transparent",
      },
      title: { text: undefined },
      xAxis: {
        categories: dates,
        lineColor: "#e2e8f0",
        labels: { style: { color: "#64748b", fontSize: "11px" } },
      },
      yAxis: {
        title: { text: undefined },
        max: 100,
        min: 0,
        gridLineDashStyle: "Dash",
        gridLineColor: "#f1f5f9",
      },
      legend: { enabled: false },
      tooltip: {
        pointFormat: "Điểm sức khỏe: <b>{point.y}</b>",
      },
      series: [
        {
          type: "spline",
          name: "Điểm số da",
          color: "#0284c7",
          data: scores,
        },
      ],
    };
  }, [healthHistory]);

  if (loading) return <Spin size="large" style={{ display: "block", margin: "80px auto" }} />;

  // role === "patient" here always implies a resolved currentPatient — the
  // app-level provider blocks rendering otherwise — but this keeps the rest
  // of the patient dashboard type-safe against the null case.
  if (!currentPatient) return null;

  // Patient Dashboard Data Prep
  const patientAppointments = appointments
    .filter((item) => item.patientId === currentPatient.id)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const formatRiskLevel = (rawRisk?: string) => {
    if (!rawRisk || rawRisk === "not_assessed") return "Chưa đánh giá";
    if (rawRisk.toLowerCase() === "low") return "Thấp";
    if (rawRisk.toLowerCase() === "medium") return "Trung bình";
    if (rawRisk.toLowerCase() === "high") return "Cao";
    return rawRisk;
  };

  // Phần hiển thị của bệnh nhân nằm ở PatientHome
  return (
    <PatientHome
      name={currentPatient.name}
      code={currentPatient.code}
      avatarUrl={currentUser.avatarUrl}
      canBook={canBook}
      health={health}
      riskLabel={formatRiskLevel(health?.riskLevel)}
      medicationCount={medications.length}
      trendOptions={patientTrendOptions}
      appointments={patientAppointments.map((item) => {
        const doctor = users.find((user) => user.id === item.doctorId);
        return {
          id: item.id,
          date: item.date,
          time: item.time,
          status: item.status,
          doctorLabel: doctor?.name ? `Bác sĩ: ${doctor.name}` : `Mã bác sĩ: ${item.doctorId}`,
        };
      })}
    />
  );
}
