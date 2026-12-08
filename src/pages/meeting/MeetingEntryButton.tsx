import { useEffect, useState } from "react";
import { Button, Tooltip } from "antd";
import { Video } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { getMeetingContext } from "../../api/meetings";
import { appointmentRepository } from "../../domain/repositories";
import type { MeetingContext } from "../../features/meeting/logic";
import { BUILD_PORTAL } from "../../security/buildPortal";
import { useAppState } from "../../state/useAppState";
import { useStore } from "../../state/useStore";

/**
 * Shown only to the patient or the doctor of an upcoming video appointment, and
 * only while the server has video calls switched on. This only decides whether
 * to ask; the server decides who may join.
 */
export default function MeetingEntryButton({
  appointmentId,
  compact,
  fallback = null,
}: {
  appointmentId: string;
  /** For a chat header: a camera icon, with words only while a call is waiting. */
  compact?: boolean;
  /** Shown instead when this appointment has no call this person can enter now. */
  fallback?: ReactNode;
}) {
  const [context, setContext] = useState<MeetingContext>();
  const { currentUser } = useAppState();
  const appointment = useStore(appointmentRepository).find((item) => item.id === appointmentId);
  const mayCall =
    appointment?.mode === "video" &&
    appointment.status === "upcoming" &&
    (BUILD_PORTAL === "admin"
      ? currentUser.role === "doctor" && appointment.doctorId === currentUser.id
      : currentUser.role === "patient");

  useEffect(() => {
    if (!mayCall) return;
    let active = true;
    getMeetingContext(appointmentId).then(
      (value) => {
        if (active) setContext(value);
      },
      // A server without video calls, or a caller it refuses: no button.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [appointmentId, mayCall]);

  if (!mayCall) return fallback;
  if (context?.appointmentId !== appointmentId || context.unavailableReason === "disabled") return fallback;
  if (compact && context.unavailableReason && context.meeting?.status !== "in_progress") return fallback;
  const running = context.meeting?.status === "in_progress";
  const label = running ? "Cuộc gọi đang mở — Vào" : "Gọi video";
  const button = (
    <Button type={running ? "primary" : "default"} icon={<Video size={compact ? 18 : 15} />} aria-label={label}>
      {compact ? running && "Vào cuộc gọi" : label}
    </Button>
  );
  return (
    <Link to={`/app/appointments/${appointmentId}/meeting`} className="meeting-entry">
      {compact ? <Tooltip title={label}>{button}</Tooltip> : button}
    </Link>
  );
}
