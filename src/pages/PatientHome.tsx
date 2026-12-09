import StatusTag from "../components/StatusTag";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, Card, Col, Empty, List, Row, Space, Typography } from "antd";
import { AlertCircle, Calendar, Camera, ChevronRight, Plus } from "lucide-react";
import Highcharts, { HighchartsReact } from "../charts/highchartsSetup";
import type { HealthSummary } from "../api/clinical";

const { Text, Paragraph } = Typography;

const LINK_GROUPS = [
  {
    title: "Khám và điều trị",
    links: [
      { path: "/app/appointments", title: "Lịch hẹn" },
      { path: "/app/journey", title: "Tiến trình khám bệnh" },
      { path: "/app/care", title: "Chăm sóc sau khám" },
    ],
  },
  {
    title: "Hồ sơ sức khỏe",
    links: [
      { path: "/app/records", title: "Bệnh án trọn đời" },
      { path: "/app/records?tab=medications", title: "Đơn thuốc" },
      { path: "/app/progress", title: "Theo dõi tiến triển" },
      { path: "/app/ai-analysis", title: "Phân tích da bằng AI" },
    ],
  },
  {
    title: "Tài khoản",
    links: [
      { path: "/app/profile", title: "Hồ sơ cá nhân" },
      { path: "/app/settings", title: "Cài đặt" },
      { path: "/app/support", title: "Hỗ trợ" },
    ],
  },
];

export interface PatientHomeProps {
  name: string;
  code?: string;
  avatarUrl?: string;
  canBook: boolean;
  health?: HealthSummary;
  riskLabel: string;
  medicationCount: number;
  trendOptions: Highcharts.Options | null;
  appointments: Array<{ id: string; date: string; time: string; status: string; doctorLabel: string }>;
}

/** Chỉ hiển thị: dữ liệu do Dashboard tải và truyền xuống. */
export default function PatientHome({
  name, code, avatarUrl, canBook, health, riskLabel, medicationCount, trendOptions, appointments,
}: PatientHomeProps) {
  const navigate = useNavigate();
  const hasScore = health?.score !== null && health?.score !== undefined;

  return (
    <div className="patient-home">
      <header className="patient-head">
        <div>
          <h1>Lịch khám và hồ sơ của bạn</h1>
          <Space size={8} wrap>
            <Avatar size={28} src={avatarUrl}>{!avatarUrl && name?.charAt(0).toUpperCase()}</Avatar>
            <Text>{name}</Text>
            {code && <Text type="secondary">Mã hồ sơ {code}</Text>}
          </Space>
        </div>
        <Space wrap>
          <Button icon={<Camera size={16} />} onClick={() => navigate("/app/ai-analysis")}>
            Phân tích ảnh da
          </Button>
          {canBook && (
            <Button type="primary" icon={<Plus size={16} />} onClick={() => navigate("/app/appointments")}>
              Đặt lịch hẹn
            </Button>
          )}
        </Space>
      </header>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16} className="patient-main">
          <Card
            title="Lịch hẹn sắp tới"
            extra={
              <Button type="link" onClick={() => navigate("/app/appointments")} style={{ padding: 0 }}>
                Xem tất cả ({appointments.length})
              </Button>
            }
          >
            <List
              dataSource={appointments}
              locale={{
                emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch hẹn nào" />,
              }}
              renderItem={(item) => (
                <List.Item
                  actions={[
                    <Button key="detail" size="small" onClick={() => navigate(`/app/journey?visit=${item.id}`)}>
                      Chi tiết
                    </Button>,
                  ]}
                >
                  <List.Item.Meta
                    avatar={<Avatar shape="square" icon={<Calendar size={16} />} style={{ background: "#eef4fa", color: "#475467" }} />}
                    title={
                      <Space wrap>
                        <Text strong>{`${item.date} ${item.time}`}</Text>
                        <StatusTag status={item.status} />
                      </Space>
                    }
                    description={item.doctorLabel}
                  />
                </List.Item>
              )}
            />
          </Card>
          <section className="patient-stats" aria-label="Chỉ số của bạn">
            <div className="patient-stat">
              <small>Điểm sức khỏe</small>
              <b>{hasScore ? health?.score : "Chưa đánh giá"}</b>
              <small>{health?.dataAvailability?.clinicalScoringModel ? "Mô hình AI lâm sàng" : "Chưa phê duyệt công thức"}</small>
            </div>
            <div className="patient-stat">
              <small>Mức rủi ro</small>
              <b>{riskLabel}</b>
              <small>Theo dõi định kỳ</small>
            </div>
            <div className="patient-stat">
              <small>Ảnh tiến triển</small>
              <b>{health?.dataAvailability?.progressPhotos ?? 0} ảnh</b>
              <Button type="link" style={{ padding: 0, height: "auto" }} onClick={() => navigate("/app/progress")}>
                Quản lý danh mục ảnh →
              </Button>
            </div>
            <div className="patient-stat">
              <small>Đơn thuốc & Nhắc nhở</small>
              <b>{medicationCount} đơn</b>
              <Button type="link" style={{ padding: 0, height: "auto" }} onClick={() => navigate("/app/records?tab=medications")}>
                Chi tiết đơn thuốc →
              </Button>
            </div>
          </section>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Truy cập nhanh" style={{ height: "100%" }}>
            {LINK_GROUPS.map((group) => (
              <div key={group.title} className="patient-links">
                <h3>{group.title}</h3>
                {group.links.map((link) => (
                  <button key={link.path} type="button" onClick={() => navigate(link.path)}>
                    {link.title}
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}>
          <Card title="Lịch sử điểm sức khỏe da" style={{ height: "100%" }}>
            {trendOptions ? (
              <HighchartsReact highcharts={Highcharts} options={trendOptions} />
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có dữ liệu lịch sử điểm sức khỏe"
                style={{ margin: "30px 0" }}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card title="Thông báo & Ghi chú từ hệ thống" style={{ height: "100%" }}>
            {health?.notice ? (
              <Space align="start" size={10}>
                <AlertCircle size={18} style={{ color: "#1e5e9e", marginTop: 2 }} />
                <Paragraph style={{ margin: 0 }}>{health.notice}</Paragraph>
              </Space>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có thông báo mới" />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
