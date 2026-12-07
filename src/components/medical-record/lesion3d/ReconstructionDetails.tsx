import { Alert, Descriptions } from "antd";
import { SEGMENTATION_LABEL, type Reconstruction } from "./logic";
import styles from "./Lesion3d.module.scss";

export function ReconstructionDetails({ item }: { item: Reconstruction }) {
  const { measurements, metadata } = item;
  const physical = measurements?.physical;
  const pixel = measurements?.pixel;
  const warnings = [
    ...(metadata?.fallbackReason ? [metadata.fallbackReason] : []),
    ...(item.quality?.warnings ?? []),
    ...(measurements?.warnings ?? []),
  ];
  return (
    <>
      <Descriptions size="small" column={1} bordered>
        <Descriptions.Item label="Dài × rộng">
          {physical
            ? `≈ ${physical.lengthMm} × ${physical.widthMm} mm`
            : pixel
              ? `${Math.round(pixel.length)} × ${Math.round(pixel.width)} điểm ảnh`
              : "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Diện tích 2D">
          {physical ? `≈ ${physical.areaCm2} cm²` : pixel ? `${pixel.area.toLocaleString("vi-VN")} điểm ảnh` : "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Cao, thể tích, diện tích bề mặt">
          Không đo được từ ảnh đơn
        </Descriptions.Item>
        <Descriptions.Item label="Mask">
          {SEGMENTATION_LABEL[item.segmentationMethod] ?? item.segmentationMethod}
          {item.maskEdited ? " + sửa tay" : ""}
        </Descriptions.Item>
        <Descriptions.Item label="Hình học">
          2.5D ước tính ·{" "}
          {metadata?.geometrySource === "flat-plane" ? "mặt phẳng (thiếu mô hình độ sâu)" : "Depth Anything V2 Small"}
        </Descriptions.Item>
        <Descriptions.Item label="Ảnh phủ bề mặt">
          {metadata?.textureWidth} × {metadata?.textureHeight} px ·{" "}
          {metadata?.triangleCount?.toLocaleString("vi-VN")} tam giác ·{" "}
          {((metadata?.modelBytes ?? 0) / 1_048_576).toFixed(1)} MB
        </Descriptions.Item>
      </Descriptions>
      {warnings.length > 0 && (
        <Alert type="warning" message={<ul className={styles.list}>{warnings.map((text) => <li key={text}>{text}</li>)}</ul>} />
      )}
    </>
  );
}
