import { useEffect, useRef, useState } from "react";
import { Alert, Button, Segmented, Slider, Space, Spin, Switch, Typography } from "antd";
import { fetchMeasurementMask } from "../../../api/lesionMeasurement";
import styles from "./Measurement.module.scss";

const { Text } = Typography;

export interface ComparedPhoto {
  heading: string;
  photoUrl: string;
  measurementId: string;
}

interface View {
  zoom: number;
  x: number;
  y: number;
}
const HOME: View = { zoom: 1, x: 0, y: 0 };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The stored mask drawn as an outline only, so the skin stays visible. */
function useOutline(measurementId: string) {
  const [outline, setOutline] = useState<{ id: string; url?: string; failed?: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    fetchMeasurementMask(measurementId, controller.signal)
      .then(async (blob) => {
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const source = context.getImageData(0, 0, canvas.width, canvas.height);
        const inside = (x: number, y: number) =>
          x >= 0 && y >= 0 && x < canvas.width && y < canvas.height && source.data[(y * canvas.width + x) * 4] > 127;
        const edge = context.createImageData(canvas.width, canvas.height);
        for (let y = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) {
            if (inside(x, y) && !(inside(x - 2, y) && inside(x + 2, y) && inside(x, y - 2) && inside(x, y + 2))) {
              edge.data.set([0, 229, 255, 255], (y * canvas.width + x) * 4);
            }
          }
        }
        context.putImageData(edge, 0, 0);
        if (!controller.signal.aborted) setOutline({ id: measurementId, url: canvas.toDataURL() });
      })
      .catch(() => {
        if (!controller.signal.aborted) setOutline({ id: measurementId, failed: true });
      });
    return () => controller.abort();
  }, [measurementId]);
  return outline?.id === measurementId ? outline : undefined;
}

function Layer({ photo, showMask, style }: { photo: ComparedPhoto; showMask: boolean; style?: React.CSSProperties }) {
  const outline = useOutline(photo.measurementId);
  return (
    <div className={styles.layer} style={style}>
      <img src={photo.photoUrl} alt={photo.heading} draggable={false} />
      {showMask && outline?.url && <img src={outline.url} alt="" className={styles.outline} draggable={false} />}
      {!outline && <Spin size="small" className={styles.loading} />}
    </div>
  );
}

function Pane({ view, onView, children }: { view: View; onView: (next: View) => void; children: React.ReactNode }) {
  const drag = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className={styles.pane}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const box = event.currentTarget.getBoundingClientRect();
        const limit = (view.zoom - 1) / 2;
        // Offsets are fractions of the pane, so linked panes of any size agree.
        onView({
          zoom: view.zoom,
          x: clamp(view.x + (event.clientX - drag.current.x) / box.width, -limit, limit),
          y: clamp(view.y + (event.clientY - drag.current.y) / box.height, -limit, limit),
        });
        drag.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <div className={styles.moving} style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.zoom})` }}>
        {children}
      </div>
    </div>
  );
}

export function ImageCompare({ baseline, current }: { baseline: ComparedPhoto; current: ComparedPhoto }) {
  const [mode, setMode] = useState<"side" | "overlay">("side");
  const [showMask, setShowMask] = useState(true);
  const [linked, setLinked] = useState(true);
  const [views, setViews] = useState<[View, View]>([HOME, HOME]);
  const [opacity, setOpacity] = useState(0.5);
  const [align, setAlign] = useState({ x: 0, y: 0, scale: 1, rotate: 0 });

  const setView = (index: 0 | 1, next: View) =>
    setViews((all) => (linked ? [next, next] : index === 0 ? [next, all[1]] : [all[0], next]));
  const setZoom = (zoom: number) => {
    const limit = (zoom - 1) / 2;
    const fit = (view: View) => ({ zoom, x: clamp(view.x, -limit, limit), y: clamp(view.y, -limit, limit) });
    setViews(([a, b]) => [fit(a), fit(b)]);
  };

  return (
    <Space direction="vertical" size={10} className={styles.full}>
      <Space wrap size={16}>
        <Segmented
          value={mode}
          onChange={(value) => setMode(value as "side" | "overlay")}
          options={[{ value: "side", label: "Đặt cạnh nhau" }, { value: "overlay", label: "Chồng mờ" }]}
        />
        <label className={styles.toggle}><Switch size="small" checked={showMask} onChange={setShowMask} />Viền vùng đo</label>
        {mode === "side" && (
          <label className={styles.toggle}><Switch size="small" checked={linked} onChange={setLinked} />Đồng bộ phóng và kéo</label>
        )}
        <label className={styles.sliderLabel}>
          <Text type="secondary">Phóng</Text>
          <Slider min={1} max={5} step={0.25} value={views[0].zoom} onChange={setZoom} />
        </label>
        <Button size="small" onClick={() => { setViews([HOME, HOME]); setAlign({ x: 0, y: 0, scale: 1, rotate: 0 }); }}>
          Đặt lại
        </Button>
      </Space>
      {mode === "side" ? (
        <div className={styles.pair}>
          {[baseline, current].map((photo, index) => (
            <figure key={photo.measurementId}>
              <Pane view={views[index]} onView={(next) => setView(index as 0 | 1, next)}>
                <Layer photo={photo} showMask={showMask} />
              </Pane>
              <figcaption>{photo.heading}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className={styles.overlay}>
          <Pane view={views[0]} onView={(next) => setView(0, next)}>
            <Layer photo={baseline} showMask={showMask} />
            <Layer
              photo={current}
              showMask={showMask}
              style={{
                position: "absolute",
                inset: 0,
                opacity,
                transform: `translate(${align.x}%, ${align.y}%) rotate(${align.rotate}deg) scale(${align.scale})`,
              }}
            />
          </Pane>
          <div className={styles.alignControls}>
            {(
              [
                ["Độ rõ ảnh sau", opacity, 0, 1, 0.05, setOpacity],
                ["Dịch ngang", align.x, -50, 50, 0.5, (x: number) => setAlign((a) => ({ ...a, x }))],
                ["Dịch dọc", align.y, -50, 50, 0.5, (y: number) => setAlign((a) => ({ ...a, y }))],
                ["Cỡ", align.scale, 0.5, 2, 0.01, (scale: number) => setAlign((a) => ({ ...a, scale }))],
                ["Xoay", align.rotate, -180, 180, 1, (rotate: number) => setAlign((a) => ({ ...a, rotate }))],
              ] as const
            ).map(([label, value, min, max, step, change]) => (
              <label key={label}>
                <Text type="secondary">{label}</Text>
                <Slider min={min} max={max} step={step} value={value} onChange={change} />
              </label>
            ))}
          </div>
          <Alert
            type="info"
            showIcon
            message="Căn chỉnh bằng tay, chỉ để quan sát. Không dùng ảnh chồng để suy ra số đo hay mức thay đổi."
          />
        </div>
      )}
    </Space>
  );
}
