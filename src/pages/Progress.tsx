import { useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Card, Empty, Progress as ProgressBar, Space, Spin, Statistic, Table, Tabs, Tag, Upload, Typography } from "antd";
import { UploadCloud } from "lucide-react";
import Highcharts, { HighchartsReact } from "../charts/highchartsSetup";
import { DermaTimeline } from "../components/medical-record/DermaTimeline";
import { useAppState } from "../state/useAppState";
import {
  getHealthHistory,
  getHealthSummary,
  createProgressPhoto,
  type HealthPoint,
  type HealthSummary,
} from "../api/clinical";
import { uploadFile } from "../api/uploads";
import { listEncounterDetails, mapEncounter } from "../api/encounters";
import type { MedicalEncounter } from "../domain/core/entities";
import { ENCOUNTER_STATUS_LABEL } from "../domain/core/enums";
const { Title, Text } = Typography;

interface ScoreRow {
  id: string;
  index: number;
  takenAt: string;
  aiScore: number;
  delta: number | null;
}

const ENCOUNTER_TYPE_LABEL: Record<MedicalEncounter["type"], string> = {
  standard: "Khám thường",
  emergency: "Cấp cứu",
  follow_up: "Tái khám",
  remote: "Khám từ xa",
};
const ENCOUNTER_ORIGIN_LABEL: Record<MedicalEncounter["origin"], string> = {
  appointment: "Đặt lịch hẹn",
  walk_in: "Đến trực tiếp",
  follow_up_request: "Yêu cầu tái khám",
};
const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
export default function Progress() {
  const { message } = App.useApp();
  const { currentPatient, currentUser } = useAppState();
  const [history, setHistory] = useState<HealthPoint[]>([]);
  const [summary, setSummary] = useState<HealthSummary>();
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [encounters, setEncounters] = useState<MedicalEncounter[]>([]);
  const [encountersLoading, setEncountersLoading] = useState(true);
  const [encounterError, setEncounterError] = useState<string | null>(null);
  const reload = () => {
    if (!currentPatient) return Promise.resolve();
    return Promise.all([
      getHealthHistory(currentPatient.id),
      getHealthSummary(currentPatient.id),
    ])
      .then(([points, result]) => {
        setHistory(points);
        setSummary(result);
      });
  };
  useEffect(() => {
    if (!currentPatient) return;
    let active = true;
    listEncounterDetails()
      .then((rows) => {
        if (!active) return;
        setEncounterError(null);
        setEncounters(
          rows
            .filter((row) => row.patientId === currentPatient.id)
            .map((row) => mapEncounter(row))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
      })
      .catch((error: unknown) => {
        if (active) setEncounterError(error instanceof Error ? error.message : "Không tải được lịch sử khám.");
      })
      .finally(() => {
        if (active) setEncountersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentPatient]);
  useEffect(() => {
    reload().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPatient?.id]);
  const submitPhoto = async (file: File) => {
    if (!currentPatient) return false;
    setUploading(true);
    try {
      const uploaded = await uploadFile(file, "progress-photo");
      await createProgressPhoto(currentPatient.id, {
        fileId: uploaded.fileId,
        takenAt: new Date().toISOString(),
      });
      await reload();
      message.success("Đã lưu ảnh tiến triển.");
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Không tải được ảnh.",
      );
    } finally {
      setUploading(false);
    }
    return false;
  };
  const scored = history.filter(
    (item): item is HealthPoint & { aiScore: number } => item.aiScore !== null,
  );
  const options = useMemo<Highcharts.Options>(
    () => ({
      chart: { type: "line", height: 320 },
      xAxis: {
        categories: scored.map((item) =>
          new Date(item.takenAt).toLocaleDateString("vi-VN"),
        ),
      },
      yAxis: { min: 0, max: 100, title: { text: "Điểm" } },
      series: [
        {
          type: "line",
          name: "Điểm AI",
          data: scored.map((item) => item.aiScore),
        },
      ],
    }),
    [scored],
  );
  const scoreRows = useMemo<ScoreRow[]>(
    () =>
      [...scored]
        .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
        .map((item, i, arr) => ({
          id: item.id,
          index: i + 1,
          takenAt: item.takenAt,
          aiScore: item.aiScore,
          delta: i === 0 ? null : item.aiScore - arr[i - 1].aiScore,
        }))
        .reverse(),
    [scored],
  );
  if (loading) return <Spin />;
  if (!currentPatient) return <Empty description="Chưa có hồ sơ bệnh nhân liên kết với tài khoản này" />;
  return (
    <Space direction="vertical" size={18} style={{ width: "100%" }}>
      <div>
        <Title level={3} style={{ margin: 0 }}>Theo dõi tiến triển</Title>
        <Text type="secondary">
          So sánh ảnh theo thời gian, sàng lọc Top 3 tín hiệu và lưu lịch sử điều trị.
        </Text>
      </div>
      <Tabs
        defaultActiveKey="ai-comparison"
        items={[
          {
            key: "ai-comparison",
            label: "Tiến trình tổn thương",
            children: (
              <DermaTimeline
                patientId={currentPatient.id}
                patient={currentPatient}
                user={{
                  id: currentUser.id,
                  name: currentUser.name,
                  role: currentUser.role,
                  avatarUrl: currentUser.avatarUrl,
                }}
              />
            ),
          },
          {
            key: "history",
            label: "Lịch sử & ảnh đã lưu",
            children: (
              <Space direction="vertical" size={18} style={{ width: "100%" }}>
                <Card
                  extra={(
                    <Upload
                      accept="image/*"
                      showUploadList={false}
                      beforeUpload={(file) => {
                        void submitPhoto(file);
                        return false;
                      }}
                      disabled={uploading}
                    >
                      <Button
                        type="primary"
                        icon={<UploadCloud size={16} />}
                        loading={uploading}
                      >
                        Tải ảnh tiến triển
                      </Button>
                    </Upload>
                  )}
                >
                  <Statistic
                    title="Ảnh tiến triển đã lưu"
                    value={summary?.dataAvailability.progressPhotos ?? 0}
                  />
                  <Text type="secondary">{summary?.notice}</Text>
                </Card>
                <Card title="Lịch sử điểm theo ảnh">
                  {scored.length ? (
                    <Space direction="vertical" size={16} style={{ width: "100%" }}>
                      <HighchartsReact highcharts={Highcharts} options={options} />
                      <Table<ScoreRow>
                        size="small"
                        rowKey="id"
                        pagination={{ pageSize: 8, hideOnSinglePage: true }}
                        dataSource={scoreRows}
                        scroll={{ x: "max-content" }}
                        columns={[
                          { title: "#", dataIndex: "index", width: 56 },
                          {
                            title: "Ngày chụp",
                            dataIndex: "takenAt",
                            render: (v: string) => formatDateTime(v),
                          },
                          {
                            title: "Điểm AI",
                            dataIndex: "aiScore",
                            width: 220,
                            render: (v: number) => (
                              <ProgressBar percent={Math.round(v)} size="small" />
                            ),
                          },
                          {
                            title: "So với lần trước",
                            dataIndex: "delta",
                            render: (v: number | null) =>
                              v === null ? (
                                <Tag>Lần đầu</Tag>
                              ) : v === 0 ? (
                                <Tag>Không đổi</Tag>
                              ) : (
                                <Tag color={v > 0 ? "blue" : "purple"}>
                                  {v > 0 ? "+" : ""}
                                  {v.toFixed(1)} điểm
                                </Tag>
                              ),
                          },
                        ]}
                      />
                    </Space>
                  ) : (
                    <Empty description="Chưa có ảnh được chấm điểm" />
                  )}
                </Card>
                <Card title="Lịch sử khám">
                  {encounterError ? (
                    <Alert type="error" showIcon message="Không tải được lịch sử khám" description={encounterError} />
                  ) : (
                    <Table<MedicalEncounter>
                      size="small"
                      rowKey="id"
                      loading={encountersLoading}
                      pagination={{ pageSize: 8, hideOnSinglePage: true }}
                      dataSource={encounters}
                      scroll={{ x: "max-content" }}
                      locale={{ emptyText: <Empty description="Chưa có lượt khám nào" /> }}
                      columns={[
                        {
                          title: "Ngày khám",
                          dataIndex: "createdAt",
                          render: (v: string) => formatDateTime(v),
                        },
                        {
                          title: "Loại",
                          dataIndex: "type",
                          render: (v: MedicalEncounter["type"]) => ENCOUNTER_TYPE_LABEL[v] ?? v,
                        },
                        {
                          title: "Nguồn",
                          dataIndex: "origin",
                          render: (v: MedicalEncounter["origin"]) => ENCOUNTER_ORIGIN_LABEL[v] ?? v,
                        },
                        {
                          title: "Khoa / Phòng",
                          render: (_: unknown, row) => [row.department, row.room].filter(Boolean).join(" · ") || "—",
                        },
                        {
                          title: "Trạng thái",
                          dataIndex: "status",
                          render: (v: MedicalEncounter["status"]) => (
                            <Tag color={v === "closed" || v === "record_signed" || v === "discharge_ready" ? "success" : "processing"}>
                              {ENCOUNTER_STATUS_LABEL[v] ?? v}
                            </Tag>
                          ),
                        },
                        {
                          title: "Cập nhật",
                          dataIndex: "updatedAt",
                          render: (v: string) => formatDateTime(v),
                        },
                      ]}
                    />
                  )}
                </Card>
              </Space>
            ),
          },
        ]}
      />
    </Space>
  );
}
