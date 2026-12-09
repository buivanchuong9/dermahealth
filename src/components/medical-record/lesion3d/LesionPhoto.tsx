import { useEffect, useRef, useState } from "react";
import { Spin } from "antd";
import { photoExtentMm } from "./logic";

const FRAME_W = 960;
const FRAME_H = 720;
const OUTLINE = [13, 148, 136] as const;
const SCALE_STEPS_MM = [5, 10, 20, 50];

function outlineLayer(mask: ImageBitmap, width: number, height: number): HTMLCanvasElement {
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const context = layer.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(mask, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  const inside = new Uint8Array(width * height);
  for (let i = 0; i < inside.length; i++) inside[i] = image.data[i * 4] > 127 ? 1 : 0;
  const edge = Math.max(2, Math.round(Math.max(width, height) / 300));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const boundary =
        inside[i] === 1 &&
        (x < edge || y < edge || x >= width - edge || y >= height - edge ||
          !inside[i - edge] || !inside[i + edge] ||
          !inside[i - edge * width] || !inside[i + edge * width]);
      image.data.set([...OUTLINE, boundary ? 255 : inside[i] ? 40 : 0], i * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return layer;
}

/**
 * The clinical photo with its accepted lesion boundary. With a card scale and a
 * shared field of view, both visits are drawn at the same physical scale and a
 * ruler bar is shown; without one the photo is only fitted to the frame.
 */
export function LesionPhoto({
  photoUrl,
  mask,
  label,
  showOutline,
  pxPerMm,
  fieldMm,
  onExtent,
}: {
  photoUrl: string;
  mask: Blob;
  label: string;
  showOutline: boolean;
  pxPerMm: number | null;
  /** Physical size of the shared frame; set only when both visits are calibrated. */
  fieldMm: number | null;
  onExtent?: (extentMm: number | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<{ image: HTMLImageElement; mask: ImageBitmap } | "error">();
  const report = useRef(onExtent);
  useEffect(() => {
    report.current = onExtent;
  });

  useEffect(() => {
    let cancelled = false;
    let bitmap: ImageBitmap | undefined;
    const image = new Image();
    image.onload = () => {
      createImageBitmap(mask)
        .then((decoded) => {
          bitmap = decoded;
          if (cancelled) return decoded.close();
          setAssets({ image, mask: decoded });
          report.current?.(photoExtentMm(image.naturalWidth, image.naturalHeight, pxPerMm));
        })
        .catch(() => !cancelled && setAssets("error"));
    };
    image.onerror = () => !cancelled && setAssets("error");
    image.src = photoUrl;
    return () => {
      cancelled = true;
      bitmap?.close();
    };
  }, [photoUrl, mask, pxPerMm]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !assets || assets === "error") return;
    const context = element.getContext("2d")!;
    const { image } = assets;
    context.fillStyle = "#eef2f6";
    context.fillRect(0, 0, FRAME_W, FRAME_H);
    // Pixels per millimetre of the frame when physically scaled, else a plain fit.
    const unit = pxPerMm && fieldMm ? Math.min(FRAME_W, FRAME_H) / fieldMm : null;
    const fit = Math.min(FRAME_W / image.naturalWidth, FRAME_H / image.naturalHeight);
    const factor = unit && pxPerMm ? unit / pxPerMm : fit;
    const width = Math.round(image.naturalWidth * factor);
    const height = Math.round(image.naturalHeight * factor);
    const left = Math.round((FRAME_W - width) / 2);
    const top = Math.round((FRAME_H - height) / 2);
    context.drawImage(image, left, top, width, height);
    if (showOutline) context.drawImage(outlineLayer(assets.mask, width, height), left, top);
    if (unit) {
      const step = SCALE_STEPS_MM.find((mm) => mm * unit >= 90) ?? SCALE_STEPS_MM[SCALE_STEPS_MM.length - 1];
      const length = step * unit;
      const x = 28;
      const y = FRAME_H - 34;
      context.fillStyle = "rgba(255,255,255,0.88)";
      context.fillRect(x - 10, y - 30, length + 20, 54);
      context.fillStyle = "#0f172a";
      context.fillRect(x, y, length, 5);
      context.fillRect(x, y - 8, 3, 21);
      context.fillRect(x + length - 3, y - 8, 3, 21);
      context.font = "600 22px system-ui, sans-serif";
      context.fillText(step >= 10 ? `${step / 10} cm` : `${step} mm`, x, y - 12);
    }
  }, [assets, showOutline, pxPerMm, fieldMm]);

  if (assets === "error") return <p role="alert">Không hiển thị được ảnh.</p>;
  return (
    <div style={{ position: "relative", aspectRatio: `${FRAME_W} / ${FRAME_H}` }}>
      {!assets && <Spin style={{ position: "absolute", inset: 0, margin: "auto" }} />}
      <canvas
        ref={canvas}
        width={FRAME_W}
        height={FRAME_H}
        role="img"
        aria-label={label}
        style={{ width: "100%", height: "100%", display: "block", borderRadius: 8 }}
      />
    </div>
  );
}
