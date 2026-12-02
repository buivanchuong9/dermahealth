import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Avatar, Button, Card, Empty, Input, Segmented, Space, Table, Typography } from "antd";
import { FileHeart, Search, Stethoscope } from "lucide-react";
import { listDoctorPatients, type DoctorPatientPage, type DoctorPatientRow } from "../api/doctor";

const { Title, Text } = Typography;
const PAGE_SIZE = 20;

const fmt = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN") : "—");

/** Doctor's entry point to a chart, served by GET /api/v1/doctors/me/patients. */
export default function DoctorPatients() {
  const navigate = useNavigate();
  const [scope, setScope] = useState<"mine" | "organization">("mine");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DoctorPatientPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  // Debounce typing so each keystroke doesn't hit the API.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const id = ++request.current;
    listDoctorPatients({ search, scope, page, limit: PAGE_SIZE, sort: "lastEncounterAt:desc" })
      .then((result) => {
        if (id !== request.current) return;
        setData(result);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (id !== request.current) return;
        setError(cause instanceof Error ? cause.message : "Không tải được danh sách bệnh nhân.");
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
  }, [search, scope, page]);

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <div>
        <Title level={3} style={{ margin: 0 }}>Danh sách bệnh nhân</Title>
        <Text type="secondary">Tìm bệnh nhân theo tên, mã hoặc số điện thoại để mở bệnh án và theo dõi tổn thương.</Text>
      </div>
      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Input
            allowClear
            prefix={<Search size={15} />}
            placeholder="Tên, mã bệnh nhân hoặc số điện thoại"
            value={query}
            onChange={(e) => {
              setLoading(true);
              setQuery(e.target.value);
            }}
            style={{ width: 380, maxWidth: "100%" }}
          />
          <Segmented
            value={scope}
            onChange={(value) => {
              setLoading(true);
              setScope(value as "mine" | "organization");
              setPage(1);
            }}
            options={[
              { label: "Của tôi", value: "mine" },
              { label: "Toàn tổ chức", value: "organization" },
            ]}
          />
        </Space>
        {error && <Alert type="error" showIcon message="Không tải được danh sách bệnh nhân" description={error} style={{ marginBottom: 12 }} />}
        <Table<DoctorPatientRow>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={data?.items ?? []}
          scroll={{ x: "max-content" }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? (data ? (page - 1) * PAGE_SIZE + data.items.length : 0),
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: (next) => {
              setLoading(true);
              setPage(next);
            },
          }}
          locale={{ emptyText: <Empty description="Chưa có bệnh nhân nào" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          columns={[
            {
              title: "Bệnh nhân",
              render: (_: unknown, p) => (
                <Space>
                  <Avatar src={p.avatarUrl ?? undefined}>{p.name.slice(-1)}</Avatar>
                  <div>
                    <Text strong>{p.name}</Text>
                    <br />
                    <Text type="secondary" style={{ fontSize: 12 }}>{p.code ?? "—"}</Text>
                  </div>
                </Space>
              ),
            },
            { title: "Giới tính", render: (_: unknown, p) => p.gender ?? "—" },
            { title: "Ngày sinh", render: (_: unknown, p) => fmt(p.dob) },
            { title: "Điện thoại", render: (_: unknown, p) => p.phone ?? "—" },
            { title: "Lần khám gần nhất", render: (_: unknown, p) => fmt(p.lastEncounterAt) },
            {
              title: "",
              render: (_: unknown, p) => (
                <Space>
                  <Button size="small" type="primary" icon={<FileHeart size={13} />} onClick={() => navigate(`/app/patients/${p.id}/clinical-workspace`)}>
                    Mở bệnh án
                  </Button>
                  <Button
                    size="small"
                    icon={<Stethoscope size={13} />}
                    onClick={() => navigate(p.activeEncounterId ? `/app/doctor-review?encounterId=${p.activeEncounterId}` : "/app/doctor-review")}
                  >
                    Khám
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}
