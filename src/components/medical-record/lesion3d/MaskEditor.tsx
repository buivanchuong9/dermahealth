import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Segmented, Slider, Space, Spin, Typography } from "antd";
import { Eraser, MinusCircle, Paintbrush, PlusCircle, Sparkles, SquareDashed, Undo2 } from "lucide-react";
import type { SegmentationProposal } from "../../../api/lesionReconstruction";
import { boxFromDrag, normalisedPoint, SEGMENTATION_LABEL, type SegmentationBox, type SegmentationPoint } from "./logic";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;
const LONG_SIDE = 1536;
const UNDO_LIMIT = 12;

type Tool = "box" | "include" | "exclude" | "brush" | "erase";

interface Snapshot {
  image: ImageData;
  points: SegmentationPoint[];
  box?: SegmentationBox;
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
  acceptLabel = "Chấp nhận mask và dựng mô hình 3D",
  blockedTitle = "Ảnh không đạt để dựng mô hình",
}: {
  /** Asks the model for a mask. Must keep the same identity between renders. */
  segment: (
    points: SegmentationPoint[],
    signal: AbortSignal,
    box?: SegmentationBox,
  ) => Promise<SegmentationProposal>;
  photoUrl: string;
  submitting: boolean;
  onAccept: (result: { mask: Blob; segmentationMethod: string; maskEdited: boolean }) => void;
  onCancel?: () => void;
  acceptLabel?: string;
  blockedTitle?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [tool, setTool] = useState<Tool>("box");
  const [brush, setBrush] = useState(24);
  const [zoom, setZoom] = useState(1);
  const [opacity, setOpacity] = useState(45);
  const [hint, setHint] = useState<string>();
  const [points, setPoints] = useState<SegmentationPoint[]>([]);
  const [edited, setEdited] = useState(false);
  const [box, setBox] = useState<SegmentationBox>();
  const drag = useRef<{ from: { x: number; y: number }; previous?: SegmentationBox } | null>(null);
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

  const snapshot = useCallback((previousBox: SegmentationBox | undefined = box) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    history.current.push({
      image: context().getImageData(0, 0, canvas.width, canvas.height),
      points,
      box: previousBox,
      edited,
    });
    if (history.current.length > UNDO_LIMIT) history.current.shift();
    setUndoCount(history.current.length);
  }, [points, box, edited]);

  const hasPixels = () => {
    const canvas = canvasRef.current!;
    const { data } = context().getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] > 127) return true;
    return false;
  };

  const propose = useCallback(
    async (next: SegmentationPoint[], area?: SegmentationBox, draw = true) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setBusy(true);
      setError(undefined);
      setHint(undefined);
      try {
        const result = await segment(next, controller.signal, area);
        if (!draw) {
          // Only the photo checks are wanted: an unprompted outline is usually wrong.
          if (!controller.signal.aborted) setProposal({ ...result, method: "none", warnings: [] });
          return;
        }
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

  // Checks the photo and the card on opening; nothing is outlined until asked.
  useEffect(() => {
    if (!size) return;
    const timer = window.setTimeout(() => void propose([], undefined, false), 0);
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
    if (tool === "exclude" && !box && !points.some((point) => point.label)) {
      // Healthy-skin clicks alone would replace the mask with something arbitrary.
      setHint("Điểm da lành chỉ dùng kèm khung hoặc điểm tổn thương. Muốn bớt vùng đã tô, hãy dùng Tẩy.");
      return;
    }
    if (tool === "box") {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { from: at.unit, previous: box };
      return;
    }
    snapshot();
    if (tool === "include" || tool === "exclude") {
      const next: SegmentationPoint[] = [
        ...points,
        { ...at.unit, label: tool === "include" ? 1 : 0 },
      ].slice(-32) as SegmentationPoint[];
      setPoints(next);
      void propose(next, box);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = at;
    paint(at, at);
    setEdited(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) {
      setBox(boxFromDrag(drag.current.from, position(event).unit) ?? drag.current.previous);
      return;
    }
    if (!stroke.current) return;
    const at = position(event);
    paint(stroke.current, at);
    stroke.current = at;
  };

  const endStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) {
      const { from, previous } = drag.current;
      const area = event.type === "pointercancel" ? undefined : boxFromDrag(from, position(event).unit);
      drag.current = null;
      // A tap or an interrupted drag changes nothing.
      setBox(previous);
      if (area) {
        snapshot(previous);
        setBox(area);
        // A new box starts over: old clicks may belong to another lesion.
        setPoints([]);
        void propose([], area);
      }
      return;
    }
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
    setBox(previous.box);
    setEdited(previous.edited);
    setUndoCount(history.current.length);
    setEmpty(!hasPixels());
  };

  const clear = () => {
    snapshot();
    const canvas = canvasRef.current!;
    context().clearRect(0, 0, canvas.width, canvas.height);
    setPoints([]);
    setBox(undefined);
    // The photo checks still apply; only the outline is gone.
    setProposal((current) => current && { ...current, method: "none", warnings: [] });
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
            { value: "box", label: <span className={styles.tool}><SquareDashed size={14} />Khung</span> },
            { value: "include", label: <span className={styles.tool}><PlusCircle size={14} />Điểm tổn thương</span> },
            { value: "exclude", label: <span className={styles.tool}><MinusCircle size={14} />Điểm da lành</span> },
            { value: "brush", label: <span className={styles.tool}><Paintbrush size={14} />Cọ</span> },
            { value: "erase", label: <span className={styles.tool}><Eraser size={14} />Tẩy</span> },
          ]}
        />
        <Button icon={<Sparkles size={14} />} disabled={busy} onClick={() => { snapshot(); setPoints([]); setBox(undefined); void propose([]); }}>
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
        <label>
          <Text type="secondary">Độ đậm vùng khoanh</Text>
          <Slider min={10} max={80} value={opacity} onChange={setOpacity} />
        </label>
      </div>
      <Text type="secondary">
        Kéo một khung sát quanh tổn thương để khoanh. Kéo khung hoặc bấm điểm sẽ tạo lại mask (ghi đè nét cọ), nên tô sửa sau cùng.
      </Text>
      {error && <Alert type="error" showIcon message={error} />}
      {hint && <Alert type="info" showIcon message={hint} />}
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
              style={{ opacity: opacity / 100 }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
            />
            {box && (
              <span
                className={styles.promptBox}
                style={{
                  left: `${box[0] * 100}%`,
                  top: `${box[1] * 100}%`,
                  width: `${(box[2] - box[0]) * 100}%`,
                  height: `${(box[3] - box[1]) * 100}%`,
                }}
              />
            )}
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
        <Alert type="error" showIcon message={blockedTitle} description={proposal.quality.blocking.join(" ")} />
      )}
      {warnings.length > 0 && (
        <Alert type="warning" showIcon message={<ul className={styles.list}>{warnings.map((item) => <li key={item}>{item}</li>)}</ul>} />
      )}
      <Space>
        <Button type="primary" disabled={busy || empty || Boolean(blocked) || !size} loading={submitting} onClick={accept}>
          {acceptLabel}
        </Button>
        {onCancel && <Button onClick={onCancel} disabled={submitting}>Huỷ</Button>}
      </Space>
    </div>
  );
}
