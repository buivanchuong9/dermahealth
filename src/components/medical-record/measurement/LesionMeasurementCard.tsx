import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Card, Empty, Select, Space, Spin, Table, Tag, Typography } from "antd";
import { Check, ImagePlus, Ruler } from "lucide-react";
import { confirmMeasurement, getMeasurementSeries } from "../../../api/lesionMeasurement";
import Highcharts, { HighchartsReact } from "../../../charts/highchartsSetup";
import type { LesionObservation } from "../../../domain/skinProgress";
import { NewVisitModal } from "../lesion3d/NewVisitModal";
import { CaptureGuide } from "./CaptureGuide";
import { ImageCompare } from "./ImageCompare";
import {
  CALIBRATION_LABEL,
  chartPoints,
  currentVisit,
  differenceText,
  formatValue,
  METRIC_LABEL,
  metricChange,
  percentText,
  RELIABILITY_LABEL,
  type Measurement,
  type MeasurementSeries,
  type MeasurementVisit,
  type MetricKey,
} from "./logic";
import { MeasureModal } from "./MeasureModal";
import styles from "./Measurement.module.scss";

const { Text, Title } = Typography;
const day = (value: string) => new Date(value).toLocaleDateString("vi-VN");
const moment = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
const ROLE_LABEL = { DOCTOR: "Bác sĩ", PATIENT: "Bệnh nhân", NURSE: "Điều dưỡng" };

const originals = (observation?: LesionObservation) =>
  observation?.imageAssets.filter((asset) => asset.type === "ORIGINAL" && asset.protectedUrl) ?? [];

function History({ visit }: { visit: MeasurementVisit }) {
  return (
    <Table<Measurement>
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={visit.revisions}
      scroll={{ x: "max-content" }}
      columns={[
        { title: "Bản", dataIndex: "revision" },
        { title: "Lưu lúc", render: (_, row) => `${moment(row.createdAt)} · ${ROLE_LABEL[row.createdByRole]} ${row.createdBy}` },
        { title: "Diện tích", render: (_, row) => row.measurements.physical ? formatValue(row.measurements.physical.areaCm2, "cm²") : formatValue(row.measurements.pixel.area, "px") },
        { title: "Vùng khoanh", render: (_, row) => (row.maskEdited ? "Đã sửa tay" : "Đề xuất của mô hình") },
        {
          title: "Hiệu chỉnh",
          render: (_, row) =>
            row.calibration.method === "NONE"
              ? "Không"
              : `Thẻ ${row.calibration.markerSizeMm} mm · ${formatValue(row.calibration.pxPerMm)} px/mm · ${row.calibration.correction === "PLANAR_HOMOGRAPHY" ? "hiệu chỉnh phối cảnh" : "tỉ lệ phẳng"}`,
        },
        { title: "Thuật toán", dataIndex: "algorithmVersion" },
        { title: "Xác nhận", render: (_, row) => (row.confirmedAt ? `${row.confirmedBy} · ${moment(row.confirmedAt)}` : "Chưa") },
        {
          title: "Cảnh báo",
          width: 320,
          render: (_, row) => <ul className={styles.list}>{row.measurements.warnings.map((item) => <li key={item}>{item}</li>)}</ul>,
        },
      ]}
    />
  );
}

export function LesionMeasurementCard({
  lesionId,
  observations,
  canWrite,
  canConfirm,
  onVisitCreated,
}: {
  lesionId: string;
  observations: LesionObservation[];
  canWrite: boolean;
  /** The doctor review button; the server still checks the assignment. */
  canConfirm: boolean;
  onVisitCreated: () => void;
}) {
  const { message } = App.useApp();
  const [baselineId, setBaselineId] = useState<string>();
  const [currentId, setCurrentId] = useState<string>();
  const [result, setResult] = useState<{ data?: MeasurementSeries; error?: string }>({});
  const [revision, setRevision] = useState(0);
  const [measuring, setMeasuring] = useState<{ observationId: string; assetId: string }>();
  const [adding, setAdding] = useState(false);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    getMeasurementSeries(lesionId, baselineId, controller.signal)
      .then((data) => setResult({ data }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult((previous) => ({
            data: previous.data,
            error: cause instanceof Error ? cause.message : "Không tải được số đo.",
          }));
        }
      });
    return () => controller.abort();
    // A newly uploaded visit changes the list of observations.
  }, [lesionId, baselineId, revision, observations.length]);

  const series = result.data;
  const byId = useMemo(() => new Map(observations.map((item) => [item.id, item])), [observations]);
  const baseline = series?.visits.find((v) => v.observationId === series.baselineObservationId);
  const current = series ? currentVisit(series, currentId) : undefined;
  const points = series ? chartPoints(series.visits) : [];

  const photoOf = (visit: MeasurementVisit | undefined, heading: string) => {
    const measurement = visit?.accepted;
    if (!visit || !measurement) return undefined;
    const asset = originals(byId.get(visit.observationId)).find((a) => a.id === measurement.sourceAssetId);
    return asset?.protectedUrl
      ? { heading: `${heading} · ${day(visit.capturedAt)}`, photoUrl: asset.protectedUrl, measurementId: measurement.id }
      : undefined;
  };
  const baselinePhoto = photoOf(baseline, "Mốc ban đầu");
  const currentPhoto = photoOf(current, "Lần so sánh");

  const startMeasuring = (observationId: string) => {
    const photos = originals(byId.get(observationId));
    const previous = series?.visits.find((v) => v.observationId === observationId)?.accepted;
    const asset = photos.find((a) => a.id === previous?.sourceAssetId) ?? photos[0];
    if (!asset) return void message.warning("Lần khám này chưa có ảnh gốc để đo.");
    setMeasuring({ observationId, assetId: asset.id });
  };

  const confirm = (measurementId: string) =>
    confirmMeasurement(measurementId)
      .then(() => {
        void message.success("Đã xác nhận số đo.");
        reload();
      })
      .catch((cause: Error) => message.error(cause.message));

  const area = metricChange(current?.comparison, "areaCm2");
  const stat = (label: string, value: string, hint?: string) => (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <span>{hint}</span>}
    </div>
  );
  const measuredPhoto = measuring && originals(byId.get(measuring.observationId));

  return (
    <Card
      title="Đo tổn thương bằng thẻ đo"
      extra={canWrite && (
        <Button type="primary" icon={<ImagePlus size={14} />} onClick={() => setAdding(true)}>
          Thêm ảnh lần khám
        </Button>
      )}
    >
      <Space direction="vertical" size={16} className={styles.full}>
        <CaptureGuide open={!series?.visits.some((visit) => visit.accepted)} />
        {result.error && <Alert type="warning" showIcon message={result.error} action={<Button onClick={reload}>Thử lại</Button>} />}
        {!series ? (
          !result.error && <Spin />
        ) : !series.visits.length ? (
          <Empty description="Chưa có ảnh nào. Thêm ảnh lần khám đầu tiên làm mốc ban đầu." />
        ) : (
          <>
            {baseline?.accepted?.measurements.physical && (
              <>
                <div className={styles.controls}>
                  <label>
                    <Text type="secondary">Mốc ban đầu</Text>
                    <Select
                      value={baseline.observationId}
                      onChange={setBaselineId}
                      options={series.visits.filter((v) => v.accepted?.measurements.physical).map((v) => ({ value: v.observationId, label: moment(v.capturedAt) }))}
                    />
                  </label>
                  {current && (
                    <label>
                      <Text type="secondary">So sánh với</Text>
                      <Select
                        value={current.observationId}
                        onChange={setCurrentId}
                        options={series.visits
                          .filter((v) => v.accepted && v.capturedAt > baseline.capturedAt)
                          .map((v) => ({ value: v.observationId, label: moment(v.capturedAt) }))}
                      />
                    </label>
                  )}
                </div>
                <div className={styles.stats} data-testid="measurement-stats">
                  {stat("Diện tích ban đầu", formatValue(baseline.accepted.measurements.physical.areaCm2, "cm²"), day(baseline.capturedAt))}
                  {current?.comparison?.comparable ? (
                    <>
                      {stat("Diện tích lần so sánh", formatValue(area?.current, "cm²"), day(current.capturedAt))}
                      {stat("Thay đổi diện tích", area ? differenceText(area) : "—", area?.withinUncertainty ? "Nằm trong sai số đo" : undefined)}
                      {stat("Tỉ lệ thay đổi", percentText(area?.reductionPercent ?? null))}
                      {(["lengthMm", "widthMm"] as MetricKey[]).map((key) => {
                        const change = metricChange(current.comparison, key)!;
                        return (
                          <div key={key}>
                            <span>{METRIC_LABEL[key]}</span>
                            <strong>{formatValue(change.baseline)} → {formatValue(change.current, change.unit)}</strong>
                            <span>{differenceText(change)}</span>
                          </div>
                        );
                      })}
                    </>
                  ) : null}
                </div>
                {!current && <Alert type="info" showIcon message="Cần đo thêm một lần khám sau mốc ban đầu để so sánh." />}
                {current?.comparison?.reason && <Alert type="warning" showIcon message={current.comparison.reason} />}
                {current?.comparison?.lowConfidence && (
                  <Alert type="warning" showIcon message="Ít nhất một trong hai lần đo có độ tin cậy thấp; xem cảnh báo ở lịch sử đo." />
                )}
                {current?.comparison?.unconfirmed && <Alert type="info" showIcon message="Số đo đang chờ bác sĩ xác nhận vùng khoanh." />}
              </>
            )}

            {points.length > 1 && (
              <div>
                <Title level={5}>Diện tích 2D theo thời gian</Title>
                <HighchartsReact
                  highcharts={Highcharts}
                  options={{
                    chart: { type: "line", height: 260 },
                    title: { text: undefined },
                    legend: { enabled: false },
                    credits: { enabled: false },
                    exporting: { enabled: false },
                    // One tick per visit, so every point has its own date.
                    xAxis: {
                      type: "datetime",
                      tickPositions: points.map((p) => p.x),
                      labels: {
                        formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                          return new Date(this.value as number).toLocaleDateString("vi-VN");
                        },
                      },
                    },
                    yAxis: { min: 0, title: { text: "cm²" } },
                    tooltip: {
                      formatter(this: Highcharts.Point) {
                        return `${new Date(this.x as number).toLocaleDateString("vi-VN")}: <b>${formatValue(this.y, "cm²")}</b>`;
                      },
                    },
                    series: [{ type: "line", name: "Diện tích", data: points.map((p) => [p.x, p.y]) }],
                  }}
                />
              </div>
            )}

            {baselinePhoto && currentPhoto && (
              <div>
                <Title level={5}>So sánh ảnh</Title>
                <ImageCompare key={`${baselinePhoto.measurementId}:${currentPhoto.measurementId}`} baseline={baselinePhoto} current={currentPhoto} />
              </div>
            )}

            <div>
              <Title level={5}>Lịch sử đo</Title>
              <Table<MeasurementVisit>
                size="small"
                rowKey="observationId"
                dataSource={series.visits}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
                scroll={{ x: "max-content" }}
                expandable={{
                  rowExpandable: (visit) => visit.revisions.length > 0,
                  expandedRowRender: (visit) => <History visit={visit} />,
                }}
                columns={[
                  {
                    title: "Ngày chụp",
                    render: (_, visit) => (
                      <Space size={6}>
                        {moment(visit.capturedAt)}
                        {visit.observationId === series.baselineObservationId && <Tag color="blue">Mốc</Tag>}
                      </Space>
                    ),
                  },
                  { title: "Diện tích", render: (_, v) => v.accepted?.measurements.physical ? formatValue(v.accepted.measurements.physical.areaCm2, "cm²") : v.accepted ? formatValue(v.accepted.measurements.pixel.area, "px") : "Chưa đo" },
                  { title: "Dài × rộng", render: (_, v) => v.accepted?.measurements.physical ? `${formatValue(v.accepted.measurements.physical.lengthMm)} × ${formatValue(v.accepted.measurements.physical.widthMm, "mm")}` : "—" },
                  { title: "So với mốc", render: (_, v) => percentText(metricChange(v.comparison, "areaCm2")?.reductionPercent ?? null) },
                  { title: "Hiệu chỉnh", render: (_, v) => (v.accepted ? CALIBRATION_LABEL[v.accepted.calibration.status] : "—") },
                  { title: "Độ tin cậy", render: (_, v) => (v.accepted ? RELIABILITY_LABEL[v.accepted.measurements.reliability] : "—") },
                  {
                    title: "Bác sĩ",
                    render: (_, v) =>
                      !v.accepted ? "—" : v.accepted.confirmedAt ? (
                        <Tag color="blue">Đã xác nhận</Tag>
                      ) : canConfirm ? (
                        <Button size="small" icon={<Check size={13} />} onClick={() => void confirm(v.accepted!.id)}>Xác nhận</Button>
                      ) : (
                        <Tag color="gold">Chờ xác nhận</Tag>
                      ),
                  },
                  {
                    title: "",
                    render: (_, v) =>
                      canWrite && (
                        <Button size="small" type={v.accepted ? "default" : "primary"} icon={<Ruler size={13} />} onClick={() => startMeasuring(v.observationId)}>
                          {v.accepted ? "Đo lại" : "Đo"}
                        </Button>
                      ),
                  },
                ]}
              />
            </div>
            <ul className={`${styles.list} ${styles.note}`}>{series.notes.map((note) => <li key={note}>{note}</li>)}</ul>
          </>
        )}
      </Space>

      {measuring && (
        <MeasureModal
          key={`${measuring.observationId}:${measuring.assetId}`}
          observationId={measuring.observationId}
          sourceAssetId={measuring.assetId}
          photoUrl={measuredPhoto!.find((a) => a.id === measuring.assetId)!.protectedUrl!}
          title={
            measuredPhoto!.length > 1
              ? `Đo tổn thương (ảnh ${measuredPhoto!.findIndex((a) => a.id === measuring.assetId) + 1}/${measuredPhoto!.length})`
              : "Đo tổn thương"
          }
          onClose={() => setMeasuring(undefined)}
          onSaved={() => {
            setMeasuring(undefined);
            void message.success("Đã lưu số đo.");
            reload();
          }}
        />
      )}
      {adding && (
        <NewVisitModal
          lesionId={lesionId}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            onVisitCreated();
          }}
        />
      )}
    </Card>
  );
}
