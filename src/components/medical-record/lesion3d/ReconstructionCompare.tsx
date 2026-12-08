import { useEffect, useMemo, useState } from "react";
import { Alert, Col, Empty, Row, Select, Spin, Switch, Table, Typography } from "antd";
import { compareReconstructions } from "../../../api/lesionReconstruction";
import {
  changeText,
  comparableVisits,
  physicalScales,
  progressVerdict,
  type Reconstruction,
  type ReconstructionComparison,
} from "./logic";
import { ReconstructionDetails } from "./ReconstructionDetails";
import { SurfaceViewer } from "./SurfaceViewer";
import { useReconstructionFiles } from "./useReconstructionFiles";
import { createViewerLink, type ViewerLink } from "./viewerLink";
import styles from "./Lesion3d.module.scss";

const { Text, Title } = Typography;
const METRIC_LABEL = { areaCm2: "Diện tích 2D", lengthMm: "Chiều dài", widthMm: "Chiều rộng" };
const day = (value: string) => new Date(value).toLocaleDateString("vi-VN");

function Side({
  item,
  heading,
  link,
  name,
  scale,
}: {
  item: Reconstruction;
  heading: string;
  link?: ViewerLink;
  name: string;
  scale: number;
}) {
  const { files, error } = useReconstructionFiles(item.id);
  return (
    <div className={styles.side}>
      <Title level={5}>{heading} · {day(item.capturedAt)}</Title>
      {error && <Alert type="error" message={error} />}
      {!files && !error && <Spin />}
      {files && (
        <>
          {/* Remounting on a sync change lets the viewer join or leave the link. */}
          <SurfaceViewer
            key={`${item.id}:${link ? "linked" : "free"}`}
            model={files.model}
            mask={files.mask}
            link={link}
            name={name}
            modelScale={scale}
          />
          <div className={styles.photoPair}>
            <figure>
              <img src={files.photoUrl} alt={`Ảnh gốc ngày ${day(item.capturedAt)}`} />
              <figcaption>Ảnh gốc</figcaption>
            </figure>
            <figure>
              <MaskImage mask={files.mask} />
              <figcaption>Mask đã chấp nhận</figcaption>
            </figure>
          </div>
        </>
      )}
      <ReconstructionDetails item={item} />
    </div>
  );
}

function MaskImage({ mask }: { mask: Blob }) {
  const url = useMemo(() => URL.createObjectURL(mask), [mask]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <img src={url} alt="Mask vùng tổn thương" />;
}

export function ReconstructionCompare({ items }: { items: Reconstruction[] }) {
  const visits = useMemo(() => comparableVisits(items), [items]);
  const [chosen, setChosen] = useState<{ previous?: string; current?: string }>({});
  const [synced, setSynced] = useState(true);
  const [link] = useState(createViewerLink);
  const [result, setResult] = useState<{ key: string; data?: ReconstructionComparison; error?: string }>();

  const previous = visits.find((v) => v.id === chosen.previous) ?? visits[0];
  const current = visits.find((v) => v.id === chosen.current) ?? visits[visits.length - 1];
  const ordered = previous && current && previous.capturedAt < current.capturedAt;
  const key = ordered ? `${previous.id}:${current.id}` : "";

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const [previousId, currentId] = key.split(":");
    compareReconstructions(previous.lesionId, previousId, currentId, controller.signal)
      .then((data) => setResult({ key, data }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key, error: cause instanceof Error ? cause.message : "Không so sánh được." });
        }
      });
    return () => controller.abort();
  }, [key, previous?.lesionId]);

  if (visits.length < 2) {
    return <Empty description="Cần mô hình đã dựng xong ở ít nhất hai lần khám." />;
  }
  const comparison = result?.key === key ? result : undefined;
  const options = visits.map((v) => ({ value: v.id, label: `Ngày ${day(v.capturedAt)}` }));
  const [previousScale, currentScale] = physicalScales(previous, current);
  const verdict = comparison?.data && progressVerdict(comparison.data.measurements);
  const automatic = [previous, current].some((v) => !v.maskEdited && v.segmentationMethod !== "manual");

  return (
    <div className={styles.compare}>
      <div className={styles.compareControls}>
        <label>
          <Text type="secondary">Lần khám trước</Text>
          <Select value={previous.id} options={options} onChange={(value) => setChosen((c) => ({ ...c, previous: value }))} />
        </label>
        <label>
          <Text type="secondary">Lần khám sau</Text>
          <Select value={current.id} options={options} onChange={(value) => setChosen((c) => ({ ...c, current: value }))} />
        </label>
        <label className={styles.toggle}>
          <Switch checked={synced} onChange={setSynced} />
          Đồng bộ xoay và phóng
        </label>
      </div>
      {!ordered ? (
        <Alert type="warning" showIcon message="Lần khám trước phải sớm hơn lần khám sau." />
      ) : (
        <>
          {verdict && (
            <Alert
              type={verdict.type}
              showIcon
              message={<Text strong>{verdict.title}</Text>}
              description={
                automatic
                  ? `${verdict.description} Vùng tổn thương được khoanh tự động, hãy xem “Mask đã chấp nhận” bên dưới có đúng không.`
                  : verdict.description
              }
            />
          )}
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={12}>
              <Side key={previous.id} item={previous} heading="Lần trước" name="previous" scale={previousScale} link={synced ? link : undefined} />
            </Col>
            <Col xs={24} lg={12}>
              <Side key={current.id} item={current} heading="Lần sau" name="current" scale={currentScale} link={synced ? link : undefined} />
            </Col>
          </Row>
          {comparison?.error && <Alert type="error" message={comparison.error} />}
          {!comparison && <Spin />}
          {comparison?.data && (
            <>
              <Table
                size="small"
                pagination={false}
                rowKey="key"
                dataSource={comparison.data.measurements.changes}
                columns={[
                  { title: "Chỉ số ước tính", dataIndex: "key", render: (k: keyof typeof METRIC_LABEL) => METRIC_LABEL[k] },
                  { title: "Lần trước", render: (_, row) => (row.previous === null ? "—" : `${row.previous} ${row.unit}`) },
                  { title: "Lần sau", render: (_, row) => (row.current === null ? "—" : `${row.current} ${row.unit}`) },
                  {
                    title: "Thay đổi",
                    render: (_, row) =>
                      row.missingReason ? <Text type="secondary">{row.missingReason}</Text> : changeText(row.reductionPercent),
                  },
                ]}
              />
              <Alert
                type={comparison.data.measurements.lowConfidence ? "warning" : "info"}
                showIcon
                message={<ul className={styles.list}>{comparison.data.measurements.notes.map((note) => <li key={note}>{note}</li>)}<li>Cỡ in thẻ chưa được kiểm ở màn hình này. Số dùng để theo dõi nằm ở mục “Đo tổn thương bằng thẻ đo”.</li></ul>}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
