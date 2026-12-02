import { lazy, Suspense } from "react";
import { Spin } from "antd";
import { useAppState } from "../../state/useAppState";

const StaffDashboard = lazy(() => import("./StaffDashboard"));
const DoctorDashboard = lazy(() => import("../../pages/DoctorDashboard"));

/** Picks the dashboard that matches the active role. */
export default function AdminDashboard() {
  const { role } = useAppState();
  return (
    <Suspense fallback={<Spin size="large" style={{ display: "block", margin: "80px auto" }} />}>
      {role === "doctor" ? <DoctorDashboard /> : <StaffDashboard />}
    </Suspense>
  );
}
