import { lazy, Suspense } from "react";
import { Spin } from "antd";
import { useAppState } from "../state/useAppState";

const Dashboard = lazy(() => import("./Dashboard"));
const DoctorDashboard = lazy(() => import("./DoctorDashboard"));

/** Picks the dashboard that matches the active role. */
export default function DashboardEntry() {
  const { role } = useAppState();
  return (
    <Suspense fallback={<Spin size="large" style={{ display: "block", margin: "80px auto" }} />}>
      {role === "doctor" ? <DoctorDashboard /> : <Dashboard />}
    </Suspense>
  );
}
