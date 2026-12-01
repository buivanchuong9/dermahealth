import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, Card, Empty, Input, Space, Table, Typography } from "antd";
import { FileHeart, Search, Stethoscope } from "lucide-react";
import { useStore } from "../state/useStore";
import { encounterRepository, patientRepository } from "../domain/repositories";
import type { Patient } from "../domain/core/entities";

const { Title, Text } = Typography;

const fmt = (value?: string) => (value ? new Date(value).toLocaleDateString("vi-VN") : "—");

/** Doctor's entry point to a patient's chart: search → clinical workspace. */
export default function DoctorPatients() {
  const navigate = useNavigate();
  const patients = useStore(patientRepository);
  const encounters = useStore(encounterRepository);
  const [query, setQuery] = useState("");

  const lastVisit = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of encounters) {
      const prev = map.get(e.patientId);
      if (!prev || e.createdAt > prev) map.set(e.patientId, e.createdAt);
    }
    return map;
  }, [encounters]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.profile.phone.toLowerCase().includes(q),
    );
  }, [patients, query]);

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <div>
        <Title level={3} style={{ margin: 0 }}>Danh sách bệnh nhân</Title>
        <Text type="secondary">Tìm bệnh nhân theo tên, mã hoặc số điện thoại để mở bệnh án và theo dõi tổn thương.</Text>
      </div>
      <Card size="small">
        <Input
          allowClear
          prefix={<Search size={15} />}
          placeholder="Tên, mã bệnh nhân hoặc số điện thoại"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 420, marginBottom: 12 }}
        />
        <Table<Patient>
          size="small"
          rowKey="id"
          dataSource={rows}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          scroll={{ x: "max-content" }}
          locale={{ emptyText: <Empty description="Chưa có dữ liệu bệnh nhân" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          columns={[
            {
              title: "Bệnh nhân",
              render: (_: unknown, p) => (
                <Space>
                  <Avatar src={p.avatarUrl}>{p.name.slice(-1)}</Avatar>
                  <div>
                    <Text strong>{p.name}</Text>
                    <br />
                    <Text type="secondary" style={{ fontSize: 12 }}>{p.code}</Text>
                  </div>
                </Space>
              ),
            },
            { title: "Giới tính", render: (_: unknown, p) => p.profile.gender || "—" },
            { title: "Ngày sinh", render: (_: unknown, p) => fmt(p.profile.dob) },
            { title: "Điện thoại", render: (_: unknown, p) => p.profile.phone || "—" },
            { title: "Lần khám gần nhất", render: (_: unknown, p) => fmt(lastVisit.get(p.id)) },
            {
              title: "",
              render: (_: unknown, p) => (
                <Space>
                  <Button size="small" type="primary" icon={<FileHeart size={13} />} onClick={() => navigate(`/app/patients/${p.id}/clinical-workspace`)}>
                    Mở bệnh án
                  </Button>
                  <Button size="small" icon={<Stethoscope size={13} />} onClick={() => navigate("/app/doctor-review")}>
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
