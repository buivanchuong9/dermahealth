import { Alert, Descriptions, Space, Tag } from "antd";
import {
  CALIBRATION_LABEL,
  formatValue,
  RELIABILITY_LABEL,
  type MeasurementPreview,
} from "./logic";
import styles from "./Measurement.module.scss";

const CALIBRATION_COLOR = { VALID: "blue", LOW: "gold", INVALID: "red", NONE: "default" } as const;

/** The numbers of one measurement with everything that limits them. */
export function MeasurementSummary({
  result,
  showPhysical,
}: {
  result: MeasurementPreview;
  /** False until the printed card size has been checked. */
  showPhysical: boolean;
}) {
  const { measurements, calibration, quality } = result;
  const physical = showPhysical ? measurements.physical : null;
  const error = showPhysical ? measurements.uncertainty : null;
  const plusMinus = (value: number | undefined, unit: string) =>
    value === undefined ? "" : ` (± ${formatValue(value, unit)})`;
  const warnings = [...new Set([...measurements.warnings, ...quality.warnings])];

  return (
    <Space direction="vertical" size={10} className={styles.full}>
      <Space wrap>
        <Tag color={CALIBRATION_COLOR[calibration.status]}>{CALIBRATION_LABEL[calibration.status]}</Tag>
        <Tag>{RELIABILITY_LABEL[physical ? measurements.reliability : "PIXEL_ONLY"]}</Tag>
      </Space>
      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 2 }}
        items={
          physical
            ? [
                { key: "a", label: "Diện tích 2D", children: formatValue(physical.areaCm2, "cm²") + plusMinus(error?.areaCm2, "cm²") },
                { key: "l", label: "Chiều dài lớn nhất", children: formatValue(physical.lengthMm, "mm") + plusMinus(error?.lengthMm, "mm") },
                { key: "w", label: "Chiều rộng vuông góc", children: formatValue(physical.widthMm, "mm") + plusMinus(error?.widthMm, "mm") },
                { key: "p", label: "Chu vi", children: formatValue(physical.perimeterMm, "mm") },
                { key: "d", label: "Đường kính tương đương", children: formatValue(physical.equivalentDiameterMm, "mm") },
              ]
            : [
                { key: "a", label: "Diện tích", children: formatValue(measurements.pixel.area, "px") },
                { key: "l", label: "Chiều dài lớn nhất", children: formatValue(measurements.pixel.length, "px") },
                { key: "w", label: "Chiều rộng vuông góc", children: formatValue(measurements.pixel.width, "px") },
              ]
        }
      />
      {error && <div className={styles.note}>{error.note}</div>}
      {warnings.length > 0 && (
        <Alert type="warning" showIcon message={<ul className={styles.list}>{warnings.map((item) => <li key={item}>{item}</li>)}</ul>} />
      )}
    </Space>
  );
}
