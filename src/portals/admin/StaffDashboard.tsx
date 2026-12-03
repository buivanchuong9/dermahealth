import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Card,
  Col,
  Empty,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
} from "antd";
import {
  Calendar,
  ConciergeBell,
  HeartHandshake,
  ListChecks,
  RefreshCw,
  Stethoscope,
  Users,
} from "lucide-react";
import { useAppState } from "../../state/useAppState";
import {
  getOperationalKpis,
  type OperationalKpis,
} from "../../api/clinical";

const { Title, Text } = Typography;
const RADIUS = 6;

type KpiDef = {
  key: keyof OperationalKpis;
  label: string;
  /** Screen opened when the card is clicked. */
  path: string;
  /** "warn": any value above zero is a problem and is highlighted in red. */
  severity: "info" | "warn";
};

const KPI_DEFS: KpiDef[] = [
  { key: "activeEncounters", path: "/app/journey", label: "Lượt khám đang hoạt động", severity: "info" },
  { key: "awaitingDoctorReview", path: "/app/doctor-review", label: "Chờ bác sĩ xem xét", severity: "info" },
  { key: "emergencyEncounters", path: "/app/work-queue?urgency=emergency", label: "Cảnh báo khẩn cấp", severity: "warn" },
  { key: "overdueSlaTasks", path: "/app/work-queue", label: "Tác vụ quá hạn SLA", severity: "warn" },
  { key: "recordsAwaitingSignature", path: "/app/records", label: "Hồ sơ chờ ký", severity: "info" },
  { key: "openCrmAlerts", path: "/app/care", label: "Cảnh báo CRM đang mở", severity: "warn" },
  { key: "failedNotifications", path: "/app/owner", label: "Thông báo gửi thất bại", severity: "warn" },
  { key: "unhealthyIntegrations", path: "/app/owner", label: "Tích hợp gặp sự cố", severity: "warn" },
];

/** Signals where any non-zero value means something needs attention. */
const ISSUE_KEYS: Array<keyof OperationalKpis> = KPI_DEFS.filter(
  (item) => item.severity === "warn",
).map((item) => item.key);

const QUICK_ACTIONS: Array<{
  path: string;
  label: string;
  icon: React.ReactNode;
  roles: string[];
}> = [
  { path: "/app/work-queue", label: "Hàng đợi công việc", icon: <ListChecks size={22} />, roles: ["doctor", "nurse", "receptionist", "lab_technician", "imaging_technician", "pharmacist", "care_coordinator", "medical_administrator", "super_administrator"] },
  { path: "/app/reception", label: "Trung tâm lễ tân", icon: <ConciergeBell size={22} />, roles: ["receptionist", "medical_administrator", "super_administrator"] },
  { path: "/app/doctor-review", label: "Xem xét & chẩn đoán", icon: <Stethoscope size={22} />, roles: ["doctor"] },
  { path: "/app/appointments", label: "Lịch hẹn", icon: <Calendar size={22} />, roles: ["receptionist", "super_administrator"] },
  { path: "/app/care", label: "Chăm sóc sau khám", icon: <HeartHandshake size={22} />, roles: ["care_coordinator", "customer_care_employee", "medical_administrator", "super_administrator"] },
  { path: "/app/staff", label: "Quản lý nhân sự", icon: <Users size={22} />, roles: ["medical_administrator", "super_administrator"] },
];

export default function StaffDashboard() {
  const navigate = useNavigate();
  const { role, currentUser } = useAppState();
  const [kpis, setKpis] = useState<OperationalKpis>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refreshKpis = () => {
    setRefreshing(true);
    getOperationalKpis()
      .then(setKpis)
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    getOperationalKpis().then(setKpis).finally(() => setLoading(false));
  }, [role]);

  const issueCount = ISSUE_KEYS.filter((key) => (kpis?.[key] ?? 0) > 0).length;

  if (loading) return <Spin size="large" style={{ display: "block", margin: "80px auto" }} />;

  const today = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const shortcuts = QUICK_ACTIONS.filter((item) => item.roles.includes(role));

  return (
    <Space direction="vertical" size={18} style={{ width: "100%" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          padding: "20px 24px",
          borderRadius: RADIUS,
          background: "var(--bg-surface, #fff)",
          border: "1px solid var(--border-default)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div>
          <Text
            style={{
              color: "var(--text-muted)",
              fontSize: 12,
              textTransform: "capitalize",
            }}
          >
            {today}
          </Text>
          <Title level={4} style={{ margin: "2px 0 2px", color: "var(--text-primary)" }}>
            Tổng quan vận hành
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Xin chào {currentUser.name}.{" "}
            {issueCount
              ? `Có ${issueCount} nhóm tín hiệu cần chú ý.`
              : "Các chỉ số vận hành đang ổn định."}
          </Text>
        </div>
        <Space size={10} wrap>
          <Tag
            bordered={false}
            color={issueCount ? "error" : "success"}
            style={{ margin: 0, padding: "4px 12px", fontSize: 13, fontWeight: 600 }}
          >
            {issueCount ? `${issueCount} cảnh báo` : "Hệ thống ổn định"}
          </Tag>
          <Button
            icon={<RefreshCw size={14} />}
            loading={refreshing}
            onClick={refreshKpis}
          >
            Làm mới
          </Button>
        </Space>
      </div>

      {/* KPI cards */}
      <Row gutter={[16, 16]}>
        {KPI_DEFS.map((item) => {
          const value = kpis?.[item.key] ?? 0;
          const warn = item.severity === "warn" && value > 0;
          return (
            <Col xs={24} sm={12} xl={6} key={item.key}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => navigate(item.path)}
                onKeyDown={(e) => e.key === "Enter" && navigate(item.path)}
                style={{
                  cursor: "pointer",
                  height: "100%",
                  padding: "16px 18px",
                  borderRadius: RADIUS,
                  background: "var(--bg-surface, #fff)",
                  border: "1px solid var(--border-default)",
                  boxShadow: "var(--shadow-card)",
                  transition: "box-shadow .18s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = "var(--shadow-card-hover)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = "var(--shadow-card)";
                }}
              >
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {item.label}
                </Text>
                <div
                  style={{
                    margin: "10px 0 6px",
                    fontSize: 32,
                    fontWeight: 650,
                    lineHeight: 1.1,
                    color: warn ? "var(--danger)" : "var(--text-primary)",
                  }}
                >
                  {value}
                </div>
                <Text
                  style={{
                    fontSize: 12,
                    color: warn
                      ? "var(--danger)"
                      : value > 0
                        ? "var(--text-secondary)"
                        : "var(--success)",
                  }}
                >
                  {warn
                    ? "Cần ưu tiên xử lý"
                    : value > 0
                      ? "Đang được theo dõi"
                      : "Không có tồn đọng"}
                </Text>
              </div>
            </Col>
          );
        })}
      </Row>

      {/* Shortcuts */}
      <Card title="Lối tắt nhanh" className="staff-dashboard-card" style={{ boxShadow: "var(--shadow-card)" }}>
        {shortcuts.length ? (
          <Row gutter={[10, 10]}>
            {shortcuts.map((item) => (
              <Col xs={12} md={8} xl={6} key={item.path}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(item.path)}
                  onKeyDown={(e) => e.key === "Enter" && navigate(item.path)}
                  style={{
                    cursor: "pointer",
                    height: "100%",
                    padding: "14px 12px",
                    borderRadius: RADIUS,
                    textAlign: "center",
                    border: "1px solid var(--border-default)",
                    transition: "all .15s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "var(--medical-blue-400)";
                    e.currentTarget.style.background = "var(--medical-blue-50)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "var(--border-default)";
                    e.currentTarget.style.background = "";
                  }}
                >
                  <span style={{ color: "var(--text-secondary)" }}>{item.icon}</span>
                  <Text strong style={{ display: "block", marginTop: 6, fontSize: 13 }}>
                    {item.label}
                  </Text>
                </div>
              </Col>
            ))}
          </Row>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lối tắt cho vai trò này" />
        )}
      </Card>
    </Space>
  );
}
