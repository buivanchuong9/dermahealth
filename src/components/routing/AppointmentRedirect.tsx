import { Navigate, useParams } from "react-router-dom";

/** Đường dẫn cũ `/app/appointments/:id` không còn trang riêng; chuyển sang trang tiến trình của lượt khám. */
export default function AppointmentRedirect({ to }: { to: (appointmentId: string) => string }) {
  const { appointmentId = "" } = useParams();
  return <Navigate to={to(appointmentId)} replace />;
}
