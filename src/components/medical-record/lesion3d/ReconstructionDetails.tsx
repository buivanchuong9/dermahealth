import { Alert, Descriptions } from "antd";
import { SEGMENTATION_LABEL, calibrationOf, areaText, lengthText, type Reconstruction } from "./logic";
import { diagnosticsEnabled } from "./diagnostics";
import styles from "./Lesion3d.module.scss";

const isPixelNote = (text: string) => /điểm ảnh|\bpx\b/i.test(text);

/** Size of the outlined area in familiar units, or a quiet note that it is unknown. */
export function MeasurementSummary({ item }: { item: Reconstruction }) {
  const calibration = calibrationOf(item);
  if (calibration.state === "unavailable") {
    return <p className={styles.noScale}>Chưa có số đo thực tế: không thấy thẻ chuẩn tỷ lệ hợp lệ trong ảnh.</p>;
  }
  const { reading } = calibration;
  return (
    <p className={styles.facts}>
      <strong>{areaText(reading.areaCm2)}</strong>
      <span>≈ {lengthText(reading.lengthMm)} × {lengthText(reading.widthMm)}</span>
      {calibration.state === "low" && <em>Độ tin cậy thấp</em>}
    </p>
  );
}

export function ReconstructionDetails({ item }: { item: Reconstruction }) {
  const { measurements, metadata } = item;
  const developer = diagnosticsEnabled();
  const pixel = measurements?.pixel;
  const raw = [
    ...(metadata?.fallbackReason ? [metadata.fallbackReason] : []),
    ...(item.quality?.warnings ?? []),
    ...(measurements?.warnings ?? []),
  ];
  const warnings = developer ? raw : raw.filter((text) => !isPixelNote(text));
  return (
    <>
      <MeasurementSummary item={item} />
      {warnings.length > 0 && (
        <Alert type="warning" message={<ul className={styles.list}>{warnings.map((text) => <li key={text}>{text}</li>)}</ul>} />
      )}
      {developer && (
        <details className={styles.more}>
          <summary>Chi tiết kỹ thuật (chỉ dành cho nhà phát triển)</summary>
          <Descriptions size="small" column={1} bordered>
            <Descriptions.Item label="Dài × rộng (px)">
              {pixel ? `${Math.round(pixel.length)} × ${Math.round(pixel.width)} px` : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Diện tích (px)">
              {pixel ? `${pixel.area.toLocaleString("vi-VN")} px` : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Mask">
              {SEGMENTATION_LABEL[item.segmentationMethod] ?? item.segmentationMethod}
              {item.maskEdited ? " + sửa tay" : ""}
            </Descriptions.Item>
            <Descriptions.Item label="Hình học">
              {metadata?.geometryCategory ?? "IMAGE_DERIVED_2_5D"} · {metadata?.geometrySource ?? "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Hiệu chuẩn">
              {item.calibration ? `${item.calibration.method ?? "?"} · ${item.calibration.pxPerMm ?? "—"} px/mm` : "—"}
            </Descriptions.Item>
            {metadata?.meshCheck && (
              <Descriptions.Item label="Kiểm tra lưới">{metadata.meshCheck.valid ? "Hợp lệ" : "Lỗi cấu trúc"}</Descriptions.Item>
            )}
            <Descriptions.Item label="Texture / lưới">
              {metadata?.textureWidth} × {metadata?.textureHeight} px · {metadata?.triangleCount?.toLocaleString("vi-VN")} tam giác ·{" "}
              {((metadata?.modelBytes ?? 0) / 1_048_576).toFixed(1)} MB
            </Descriptions.Item>
          </Descriptions>
        </details>
      )}
    </>
  );
}
