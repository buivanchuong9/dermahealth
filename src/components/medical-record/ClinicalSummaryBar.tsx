import { useEffect, useState } from "react";
import { Alert, Card, Descriptions, Skeleton, Space, Tag, Typography } from "antd";
import { getClinicalSummary, type ClinicalSummary } from "../../api/doctor";

const { Text } = Typography;

/** Pre-visit summary, served by GET /api/v1/patients/:id/clinical-summary. */
export function ClinicalSummaryBar({ patientId }: { patientId: string }) {
  const [state, setState] = useState<{ id: string; data?: ClinicalSummary; error?: string }>();

  useEffect(() => {
    let active = true;
    getClinicalSummary(patientId)
      .then((data) => active && setState({ id: patientId, data }))
      .catch((cause: unknown) =>
        active &&
        setState({ id: patientId, error: cause instanceof Error ? cause.message : "Không tải được tóm tắt lâm sàng." }),
      );
    return () => {
      active = false;
    };
  }, [patientId]);

  if (!state || state.id !== patientId) return <Card size="small"><Skeleton active paragraph={{ rows: 2 }} /></Card>;
  if (state.error) return <Alert type="error" showIcon message="Không tải được tóm tắt lâm sàng" description={state.error} />;
  const s = state.data as ClinicalSummary;

  const none = <Text type="secondary">Không có</Text>;
  return (
    <Card size="small" title="Tóm tắt trước khi khám">
      <Descriptions size="small" column={{ xs: 1, md: 2, xl: 3 }}>
        <Descriptions.Item label="Dị ứng">
          {s.allergies.length ? (
            <Space size={4} wrap>
              {s.allergies.map((a) => (
                <Tag key={a.substance} color={a.severity === "high" ? "error" : "warning"}>{a.substance}</Tag>
              ))}
            </Space>
          ) : none}
        </Descriptions.Item>
        <Descriptions.Item label="Thuốc đang dùng">
          {s.activeMedications.length ? s.activeMedications.map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name)).join(", ") : none}
        </Descriptions.Item>
        <Descriptions.Item label="Chẩn đoán gần nhất">
          {s.lastDiagnosis ? `${s.lastDiagnosis.name}${s.lastDiagnosis.code ? ` · ${s.lastDiagnosis.code}` : ""}` : none}
        </Descriptions.Item>
        <Descriptions.Item label="Tổn thương đang theo dõi">{s.activeLesions ?? "—"}</Descriptions.Item>
        <Descriptions.Item label="AI chờ review">{s.pendingAiReviews ?? "—"}</Descriptions.Item>
        <Descriptions.Item label="Lượt khám gần nhất">
          {s.lastEncounters[0]?.createdAt ? new Date(s.lastEncounters[0].createdAt).toLocaleDateString("vi-VN") : none}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
}
