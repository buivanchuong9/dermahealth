import { useEffect, useState } from "react";
import { Alert, Drawer, Spin, Tag, Typography } from "antd";
import { getPractitionerSchedule, type ApiPractitioner, type ScheduleWindow } from "../../api/clinical";
import { http } from "../../api/http";
import { formatWorkingHours } from "../chat/logic";
import "./doctorProfile.css";

const { Title, Paragraph, Text } = Typography;

interface Place {
  name: string;
  department: string;
  minutes: number;
  /** null: the schedule could not be read. */
  hours: ScheduleWindow[] | null;
}

/** A doctor's public profile. Shows only what the clinic has actually recorded. */
export default function DoctorProfile({ doctorId, onClose }: { doctorId: string; onClose: () => void }) {
  const [doctor, setDoctor] = useState<ApiPractitioner | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const rows = await http.get<ApiPractitioner[]>("/api/v1/practitioners?limit=100");
        const found = rows.find((row) => row.id === doctorId);
        if (!found) throw new Error("Chưa có hồ sơ của bác sĩ này.");
        const today = new Date().toISOString().slice(0, 10);
        const loaded = await Promise.all(
          found.clinicAssignments.map(async (item) => ({
            name: item.clinicName,
            department: item.departmentName,
            minutes: item.slotDurationMinutes,
            hours: await getPractitionerSchedule(doctorId, item.clinicLocationId).then(
              (config) =>
                config.weeklySchedule.filter(
                  (window) => !window.effectiveTo || window.effectiveTo.slice(0, 10) >= today,
                ),
              () => null,
            ),
          })),
        );
        if (!active) return;
        setDoctor(found);
        setPlaces(loaded);
      } catch (cause) {
        if (active) setError((cause as Error).message);
      }
    })();
    return () => {
      active = false;
    };
  }, [doctorId]);

  return (
    <Drawer open onClose={onClose} title="Hồ sơ bác sĩ" width="min(520px, 100vw)">
      {error && <Alert type="error" showIcon message={error} />}
      {!doctor && !error && <Spin />}
      {doctor && (
        <div className="doctor-profile">
          <div className="doctor-profile__cover" />
          <div className="doctor-profile__avatar" aria-hidden="true">
            {doctor.displayName.trim().split(/\s+/).at(-1)?.charAt(0)}
          </div>
          <Title level={4}>{doctor.displayName}</Title>
          {doctor.title && <Text type="secondary">{doctor.title}</Text>}
          <div className="doctor-profile__tags">
            {doctor.specialties.map((item) => (
              <Tag key={item.id} color={item.primary ? "blue" : "default"}>{item.name}</Tag>
            ))}
          </div>
          <section>
            <Title level={5}>Giới thiệu</Title>
            <Paragraph>{doctor.bio || "Phòng khám chưa cập nhật phần giới thiệu."}</Paragraph>
          </section>
          <section>
            <Title level={5}>Nơi khám và lịch làm việc</Title>
            {places.map((place) => (
              <div key={`${place.name}-${place.department}`} className="doctor-profile__place">
                <Text strong>{place.name}</Text>
                <Text type="secondary">{place.department} · {place.minutes} phút mỗi lượt</Text>
                <Text>
                  {place.hours === null
                    ? "Chưa xem được lịch. Chọn ngày khám để biết giờ trống."
                    : place.hours.length
                      ? formatWorkingHours(place.hours)
                      : "Chưa đăng ký lịch làm việc."}
                </Text>
              </div>
            ))}
          </section>
        </div>
      )}
    </Drawer>
  );
}
