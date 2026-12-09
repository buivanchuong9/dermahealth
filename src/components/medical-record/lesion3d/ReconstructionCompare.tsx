import { useEffect, useMemo, useState } from "react";
import { Alert, Empty, Select, Spin, Switch } from "antd";
import { ArrowDown, ArrowUp, Box, Equal, TriangleAlert } from "lucide-react";
import { compareReconstructions } from "../../../api/lesionReconstruction";
import {
  areaText,
  calibrationOf,
  comparableVisits,
  comparisonStatus,
  daysBetween,
  elapsedText,
  percentText,
  physicalScales,
  type ComparisonStatus,
  type Reconstruction,
  type ReconstructionComparison,
} from "./logic";
import { AreaTrendChart } from "./AreaTrendChart";
import { LesionPhoto } from "./LesionPhoto";
import { ReconstructionDetails } from "./ReconstructionDetails";
import { SurfaceViewer } from "./SurfaceViewer";
import { useReconstructionFiles } from "./useReconstructionFiles";
import { createViewerLink, type ViewerLink } from "./viewerLink";
import styles from "./Lesion3d.module.scss";

const day = (value: string) => new Date(value).toLocaleDateString("vi-VN");

function Side({
  item,
  heading,
  link,
  name,
  scale,
  showOutline,
  show3d,
  fieldMm,
  onExtent,
}: {
  item: Reconstruction;
  heading: string;
  link?: ViewerLink;
  name: string;
  scale: number;
  showOutline: boolean;
  show3d: boolean;
  fieldMm: number | null;
  onExtent: (id: string, extentMm: number | null) => void;
}) {
  const { files, error } = useReconstructionFiles(item.id);
  const calibration = calibrationOf(item);
  return (
    <section className={styles.side} aria-label={`${heading} ${day(item.capturedAt)}`}>
      <header className={styles.sideHead}>
        <span className={styles.sideTag}>{heading}</span>
        <span className={styles.sideDate}>{day(item.capturedAt)}</span>
      </header>
      {error && <Alert type="error" title={error} />}
      {!files && !error && <Spin />}
      {files && (
        <>
          <LesionPhoto
            photoUrl={files.photoUrl}
            mask={files.mask}
            label={`Ảnh gốc ngày ${day(item.capturedAt)}${showOutline ? " kèm đường viền tổn thương" : ""}`}
            showOutline={showOutline}
            pxPerMm={calibration.state === "unavailable" ? null : calibration.pxPerMm}
            fieldMm={fieldMm}
            onExtent={(extent) => onExtent(item.id, extent)}
          />
          <ReconstructionDetails item={item} />
          {show3d && (
            // Remounting on a sync change lets the viewer join or leave the link.
            <SurfaceViewer
              key={`${item.id}:${link ? "linked" : "free"}`}
              model={files.model}
              mask={files.mask}
              link={link}
              name={name}
              modelScale={scale}
              compact
              defaultShowMask
            />
          )}
        </>
      )}
    </section>
  );
}

const TREND_ICON = {
  empty: Equal,
  nearZero: ArrowDown,
  shrinking: ArrowDown,
  slightlySmaller: ArrowDown,
  stable: Equal,
  larger: ArrowUp,
} as const;

function Measured({ status }: { status: Extract<ComparisonStatus, { kind: "measured" }> }) {
  const Icon = TREND_ICON[status.trend];
  const grew = status.percent < 0;
  const remaining = grew ? 100 : Math.min(100, Math.max(0, (status.after / status.before) * 100));
  const word = grew ? "tăng" : "giảm";
  return (
    <div className={styles.measured} role="status">
      <div className={styles.hero}>
        <div className={styles.bigNumber}>
          <span className={styles.bigValue}>{percentText(status.percent)}</span>
          <span className={styles.bigCaption}>diện tích quan sát {word}</span>
        </div>
        <div className={styles.areas}>
          <div>
            <span className={styles.label}>Diện tích ban đầu</span>
            <span className={styles.value}>{areaText(status.before)}</span>
          </div>
          <div>
            <span className={styles.label}>Diện tích hiện tại</span>
            <span className={styles.value}>{areaText(status.after)}</span>
          </div>
          <div>
            <span className={styles.label}>{grew ? "Đã tăng" : "Đã giảm"}</span>
            <span className={styles.value}>{areaText(Math.abs(status.difference))}</span>
          </div>
        </div>
      </div>
      <div
        className={styles.progressTrack}
        role="img"
        aria-label={`Diện tích hiện tại ${areaText(status.after)} so với ban đầu ${areaText(status.before)}`}
      >
        <div className={styles.progressNow} style={{ width: `${remaining}%` }} />
      </div>
      <p className={styles.trendLine}>
        <Icon size={16} aria-hidden /> {status.headline}
      </p>
      {status.trend === "empty" && (
        <p className={styles.lowNote}>
          <TriangleAlert size={14} aria-hidden /> Ảnh hiện tại không có vùng được khoanh. Có thể vùng khoanh chưa đúng, hãy kiểm tra ảnh và trao đổi với bác sĩ.
        </p>
      )}
      {status.low && status.trend !== "empty" && (
        <p className={styles.lowNote}>
          <TriangleAlert size={14} aria-hidden /> Độ tin cậy thấp. Nên chụp lại ảnh có thẻ chuẩn tỷ lệ để kiểm tra.
        </p>
      )}
    </div>
  );
}

export function ReconstructionCompare({ items }: { items: Reconstruction[] }) {
  const visits = useMemo(() => comparableVisits(items), [items]);
  const [chosen, setChosen] = useState<{ previous?: string; current?: string }>({});
  const [synced, setSynced] = useState(true);
  const [showOutline, setShowOutline] = useState(true);
  const [show3d, setShow3d] = useState(false);
  const [extents, setExtents] = useState<Record<string, number | null>>({});
  const [link] = useState(createViewerLink);
  const [result, setResult] = useState<{ key: string; data?: ReconstructionComparison; error?: string }>();

  const previous = visits.find((v) => v.id === chosen.previous) ?? visits[0];
  const current = visits.find((v) => v.id === chosen.current) ?? visits[visits.length - 1];
  const ordered = previous && current && previous.capturedAt < current.capturedAt;
  // Only two visits that each carry a valid scale can be compared in cm².
  const calibrated =
    Boolean(ordered) && calibrationOf(previous).state !== "unavailable" && calibrationOf(current).state !== "unavailable";
  const key = ordered && calibrated ? `${previous.id}:${current.id}` : "";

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
  const options = visits.map((v) => ({ value: v.id, label: day(v.capturedAt) }));
  const [previousScale, currentScale] = physicalScales(previous, current);
  const status =
    ordered && (!calibrated || comparison)
      ? comparisonStatus(previous, current, comparison?.data?.measurements)
      : undefined;
  const loading = Boolean(ordered && calibrated && !comparison);
  const sharedExtents = [extents[previous.id], extents[current.id]];
  // A common frame only when both photos have a physical size.
  const fieldMm =
    calibrated && sharedExtents.every((value): value is number => typeof value === "number")
      ? Math.max(...sharedExtents)
      : null;
  const setExtent = (id: string, extent: number | null) =>
    setExtents((all) => (all[id] === extent ? all : { ...all, [id]: extent }));

  return (
    <div className={styles.compare}>
      <header className={styles.pageHead}>
        <h3 id="progress-title">Theo dõi diện tích tổn thương</h3>
        {ordered && (
          <span className={styles.span}>
            {day(previous.capturedAt)} → {day(current.capturedAt)} · {elapsedText(daysBetween(previous.capturedAt, current.capturedAt))}
          </span>
        )}
        {visits.length > 2 && (
          <div className={styles.pickers}>
            <Select aria-label="Khám ban đầu" size="small" value={previous.id} options={options} onChange={(value) => setChosen((c) => ({ ...c, previous: value }))} />
            <Select aria-label="Khám hiện tại" size="small" value={current.id} options={options} onChange={(value) => setChosen((c) => ({ ...c, current: value }))} />
          </div>
        )}
      </header>
      {!ordered ? (
        <Alert type="warning" showIcon title="Lần khám ban đầu phải sớm hơn lần khám hiện tại." />
      ) : (
        <>
          <section className={styles.overview} aria-labelledby="progress-title">
            {loading && <Spin />}
            {status?.kind === "unavailable" && (
              <div className={styles.unavailable} role="status">
                <strong>{status.headline}</strong>
                <span>Bạn vẫn có thể xem hai ảnh bên dưới, nhưng kích thước trong ảnh còn tùy khoảng cách chụp nên chưa thể kết luận to hơn hay nhỏ hơn.</span>
              </div>
            )}
            {status?.kind === "measured" && <Measured status={status} />}
          </section>
          {comparison?.error && <Alert type="error" title={comparison.error} />}
          <AreaTrendChart visits={visits} />
          <div className={styles.viewOptions}>
            <label className={styles.toggle}>
              <Switch size="small" checked={showOutline} onChange={setShowOutline} />
              Đường viền tổn thương
            </label>
            <label className={styles.toggle}>
              <Switch size="small" checked={show3d} onChange={setShow3d} />
              <Box size={14} aria-hidden /> Mô hình 3D ước tính
            </label>
            {show3d && (
              <label className={styles.toggle}>
                <Switch size="small" checked={synced} onChange={setSynced} />
                Xoay đồng bộ
              </label>
            )}
          </div>
          <div className={styles.sides}>
            <Side key={previous.id} item={previous} heading="Ban đầu" name="previous" scale={previousScale}
              link={synced ? link : undefined} showOutline={showOutline} show3d={show3d} fieldMm={fieldMm} onExtent={setExtent} />
            <Side key={current.id} item={current} heading="Hiện tại" name="current" scale={currentScale}
              link={synced ? link : undefined} showOutline={showOutline} show3d={show3d} fieldMm={fieldMm} onExtent={setExtent} />
          </div>
          <p className={styles.disclaimer}>
            Kết quả phản ánh sự thay đổi diện tích quan sát được qua ảnh. Đây không phải kết luận chẩn đoán hoặc xác nhận khỏi bệnh.
          </p>
        </>
      )}
    </div>
  );
}
