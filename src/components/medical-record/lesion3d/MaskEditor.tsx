import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Segmented, Slider, Space, Spin, Typography } from "antd";
import { Eraser, MinusCircle, Paintbrush, PlusCircle, Sparkles, Undo2 } from "lucide-react";
import type { SegmentationProposal } from "../../../api/lesionReconstruction";
import { normalisedPoint, SEGMENTATION_LABEL, type SegmentationPoint } from "./logic";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;
const LONG_SIDE = 1536;
const UNDO_LIMIT = 12;

type Tool = "include" | "exclude" | "brush" | "erase";

interface Snapshot {
  image: ImageData;
  points: SegmentationPoint[];
  edited: boolean;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Không đọc được ảnh."));
    image.src = src;
  });

/**
 * Review and correction of the proposed mask. The photo is only displayed; the
 * mask lives on its own canvas (opaque pixel = lesion) and is exported as a PNG.
 */
export function MaskEditor({
  segment,
  photoUrl,
  submitting,
  onAccept,
  onCancel,
}: {
  /** Asks the model for a mask. Must keep the same identity between renders. */
  segment: (points: SegmentationPoint[], signal: AbortSignal) => Promise<SegmentationProposal>;
  photoUrl: string;
  submitting: boolean;
  onAccept: (result: { mask: Blob; segmentationMethod: string; maskEdited: boolean }) => void;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [tool, setTool] = useState<Tool>("include");
  const [brush, setBrush] = useState(24);
  const [zoom, setZoom] = useState(1);
  const [points, setPoints] = useState<SegmentationPoint[]>([]);
  const [edited, setEdited] = useState(false);
  const [empty, setEmpty] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [proposal, setProposal] = useState<SegmentationProposal>();
  const history = useRef<Snapshot[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const stroke = useRef<{ x: number; y: number } | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    loadImage(photoUrl)
      .then((image) => {
        if (!active) return;
        const scale = Math.min(1, LONG_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
        setSize({
          width: Math.round(image.naturalWidth * scale),
          height: Math.round(image.naturalHeight * scale),
        });
      })
      .catch((cause: Error) => active && setError(cause.message));
    return () => {
      active = false;
    };
  }, [photoUrl]);

  const context = () => canvasRef.current!.getContext("2d", { willReadFrequently: true })!;

  const snapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    history.current.push({
      image: context().getImageData(0, 0, canvas.width, canvas.height),
      points,
      edited,
    });
    if (history.current.length > UNDO_LIMIT) history.current.shift();
    setUndoCount(history.current.length);
  }, [points, edited]);

  const hasPixels = () => {
    const canvas = canvasRef.current!;
    const { data } = context().getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] > 127) return true;
    return false;
  };

  const propose = useCallback(
    async (next: SegmentationPoint[]) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setBusy(true);
      setError(undefined);
      try {
        const result = await segment(next, controller.signal);
        const image = await loadImage(`data:image/png;base64,${result.maskPngBase64}`);
        if (controller.signal.aborted) return;
        const canvas = canvasRef.current!;
        const target = context();
        target.clearRect(0, 0, canvas.width, canvas.height);
        target.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = target.getImageData(0, 0, canvas.width, canvas.height);
        let any = false;
        for (let i = 0; i < pixels.data.length; i += 4) {
          const lesion = pixels.data[i] > 127;
          any ||= lesion;
          pixels.data.set([46, 196, 182, lesion ? 255 : 0], i);
        }
        target.putImageData(pixels, 0, 0);
        setEmpty(!any);
        setEdited(false);
        setProposal(result);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Không phân đoạn được ảnh.");
        }
      } finally {
        if (request.current === controller) setBusy(false);
      }
    },
    [segment],
  );

  // First proposal without any click.
  useEffect(() => {
    if (!size) return;
    const timer = window.setTimeout(() => void propose([]), 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
  }, [size, propose]);

  const position = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const unit = normalisedPoint(
      { x: event.clientX, y: event.clientY },
      canvas.getBoundingClientRect(),
    );
    return { unit, x: unit.x * canvas.width, y: unit.y * canvas.height };
  };

  const paint = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current!;
    const target = context();
    target.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over";
    target.strokeStyle = "rgb(46,196,182)";
    target.lineCap = "round";
    target.lineWidth = (brush / 700) * Math.max(canvas.width, canvas.height);
    target.beginPath();
    target.moveTo(from.x, from.y);
    target.lineTo(to.x + 0.01, to.y);
    target.stroke();
    target.globalCompositeOperation = "source-over";
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (busy || submitting) return;
    const at = position(event);
    snapshot();
    if (tool === "include" || tool === "exclude") {
      const next: SegmentationPoint[] = [
        ...points,
        { ...at.unit, label: tool === "include" ? 1 : 0 },
      ].slice(-32) as SegmentationPoint[];
      setPoints(next);
      void propose(next);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = at;
    paint(at, at);
    setEdited(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stroke.current) return;
    const at = position(event);
    paint(stroke.current, at);
    stroke.current = at;
  };

  const endStroke = () => {
    if (!stroke.current) return;
    stroke.current = null;
    setEmpty(!hasPixels());
  };

  const undo = () => {
    const previous = history.current.pop();
    if (!previous) return;
    request.current?.abort();
    setBusy(false);
    context().putImageData(previous.image, 0, 0);
    setPoints(previous.points);
    setEdited(previous.edited);
    setUndoCount(history.current.length);
    setEmpty(!hasPixels());
  };

  const clear = () => {
    snapshot();
    const canvas = canvasRef.current!;
    context().clearRect(0, 0, canvas.width, canvas.height);
    setPoints([]);
    setProposal(undefined);
    setEdited(true);
    setEmpty(true);
  };

  const accept = () => {
    const source = canvasRef.current!;
    const output = document.createElement("canvas");
    output.width = source.width;
    output.height = source.height;
    const target = output.getContext("2d")!;
    const pixels = context().getImageData(0, 0, source.width, source.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = pixels.data[i + 3] > 127 ? 255 : 0;
      pixels.data.set([value, value, value, 255], i);
    }
    target.putImageData(pixels, 0, 0);
    const method = proposal && proposal.method !== "none" ? proposal.method : "manual";
    output.toBlob((mask) => {
      if (mask) onAccept({ mask, segmentationMethod: method, maskEdited: edited });
    }, "image/png");
  };

  const blocked = proposal && !proposal.quality.usable;
  const warnings = proposal ? [...proposal.quality.warnings, ...proposal.warnings] : [];

  return (
    <div className={styles.editor}>
      <Space wrap>
        <Segmented<Tool>
          value={tool}
          onChange={setTool}
          options={[
            { value: "include", label: <span className={styles.tool}><PlusCircle size={14} />Điểm tổn thương</span> },
            { value: "exclude", label: <span className={styles.tool}><MinusCircle size={14} />Điểm da lành</span> },
            { value: "brush", label: <span className={styles.tool}><Paintbrush size={14} />Cọ</span> },
            { value: "erase", label: <span className={styles.tool}><Eraser size={14} />Tẩy</span> },
          ]}
        />
        <Button icon={<Sparkles size={14} />} disabled={busy} onClick={() => { snapshot(); setPoints([]); void propose([]); }}>
          Đề xuất tự động
        </Button>
        <Button icon={<Undo2 size={14} />} disabled={!undoCount} onClick={undo}>
          Hoàn tác
        </Button>
        <Button onClick={clear}>Xoá mask</Button>
      </Space>
      <div className={styles.sliders}>
        {(tool === "brush" || tool === "erase") && (
          <label>
            <Text type="secondary">Cỡ cọ</Text>
            <Slider min={6} max={90} value={brush} onChange={setBrush} />
          </label>
        )}
        <label>
          <Text type="secondary">Phóng ảnh</Text>
          <Slider min={1} max={4} step={0.25} value={zoom} onChange={setZoom} />
        </label>
      </div>
      <Text type="secondary">
        Bấm điểm sẽ tạo lại mask bằng mô hình (ghi đè nét cọ). Hãy bấm điểm trước, tô sửa sau.
      </Text>
      {error && <Alert type="error" showIcon message={error} />}
      <div className={styles.stageScroll}>
        {!size ? (
          <Spin />
        ) : (
          <div
            className={styles.stage}
            // At 1x the whole photo fits the 70vh scroll box, so nothing is hidden.
            style={{
              width: `${zoom * 100}%`,
              maxWidth:
                zoom === 1
                  ? `min(${size.width}px, ${(70 * size.width) / size.height}vh)`
                  : undefined,
            }}
          >
            <img src={photoUrl} alt="Ảnh tổn thương cần phân đoạn" draggable={false} />
            <canvas
              ref={canvasRef}
              width={size.width}
              height={size.height}
              data-testid="mask-canvas"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
            />
            {points.map((point, index) => (
              <span
                key={`${index}-${point.x}`}
                className={point.label ? styles.pointIn : styles.pointOut}
                style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              />
            ))}
            {busy && <Spin className={styles.overlayState} />}
          </div>
        )}
      </div>
      {proposal && (
        <Text type="secondary">
          Phương pháp: {SEGMENTATION_LABEL[proposal.method] ?? "Chưa có đề xuất"}
          {edited ? " · đã sửa tay" : ""} · Thẻ đo:{" "}
          {proposal.calibration.method === "NONE" ? "không phát hiện" : "đã phát hiện"}
        </Text>
      )}
      {blocked && (
        <Alert type="error" showIcon message="Ảnh không đạt để dựng mô hình" description={proposal.quality.blocking.join(" ")} />
      )}
      {warnings.length > 0 && (
        <Alert type="warning" showIcon message={<ul className={styles.list}>{warnings.map((item) => <li key={item}>{item}</li>)}</ul>} />
      )}
      <Space>
        <Button type="primary" disabled={busy || empty || Boolean(blocked) || !size} loading={submitting} onClick={accept}>
          Chấp nhận mask và dựng mô hình 3D
        </Button>
        <Button onClick={onCancel} disabled={submitting}>Huỷ</Button>
      </Space>
    </div>
  );
}
