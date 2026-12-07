import { useCallback, useState } from "react";
import { Alert, Button, Checkbox, Modal, Space, Steps } from "antd";
import {
  previewMeasurement,
  saveMeasurement,
  segmentForMeasurement,
  type AcceptedMask,
} from "../../../api/lesionMeasurement";
import type { SegmentationBox, SegmentationPoint } from "../lesion3d/logic";
import { MaskEditor } from "../lesion3d/MaskEditor";
import type { MeasurementPreview } from "./logic";
import { MeasurementSummary } from "./MeasurementSummary";
import styles from "./Measurement.module.scss";

/** Outline → numbers → confirmation. Nothing is stored before the last button. */
export function MeasureModal({
  observationId,
  sourceAssetId,
  photoUrl,
  title,
  onClose,
  onSaved,
}: {
  observationId: string;
  sourceAssetId: string;
  photoUrl: string;
  title: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [review, setReview] = useState<{ accepted: AcceptedMask; result: MeasurementPreview }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [cardChecked, setCardChecked] = useState(false);

  const segment = useCallback(
    (points: SegmentationPoint[], signal: AbortSignal, box?: SegmentationBox) =>
      segmentForMeasurement(observationId, sourceAssetId, points, signal, box),
    [observationId, sourceAssetId],
  );

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  const hasPhysical = Boolean(review?.result.measurements.physical);

  return (
    <Modal open title={title} footer={null} onCancel={onClose} width={960} maskClosable={false} destroyOnHidden>
      <Space direction="vertical" size={12} className={styles.full}>
        <Steps
          size="small"
          current={review ? 1 : 0}
          items={[{ title: "Khoanh và kiểm tra vùng tổn thương" }, { title: "Xem số đo và lưu" }]}
        />
        {error && <Alert type="error" showIcon message={error} />}
        {/* Kept mounted so that returning from the numbers keeps the outline. */}
        <div hidden={Boolean(review)}>
          <MaskEditor
            segment={segment}
            photoUrl={photoUrl}
            submitting={busy}
            acceptLabel="Chấp nhận vùng khoanh và đo"
            blockedTitle="Ảnh không đạt để đo"
            onCancel={onClose}
            onAccept={(mask) => {
              const accepted = { sourceAssetId, ...mask };
              void run(async () => {
                setReview({ accepted, result: await previewMeasurement(observationId, accepted) });
              }, "Không đo được ảnh này.");
            }}
          />
        </div>
        {review && (
          <>
            <MeasurementSummary result={review.result} showPhysical={cardChecked} />
            {hasPhysical ? (
              <Checkbox checked={cardChecked} onChange={(e) => setCardChecked(e.target.checked)}>
                Tôi đã kiểm bằng thước: ô vuông đen trên thẻ in dài đúng 20 mm (bắt buộc để quy đổi cm²)
              </Checkbox>
            ) : (
              <Alert
                type="info"
                showIcon
                message="Ảnh này chỉ đo được theo điểm ảnh nên không so sánh được với lần khác. Nên chụp lại có thẻ đo."
              />
            )}
            <Space wrap>
              <Button
                type="primary"
                loading={busy}
                onClick={() =>
                  void run(async () => {
                    await saveMeasurement(observationId, {
                      ...review.accepted,
                      cardSizeConfirmed: hasPhysical && cardChecked,
                    });
                    onSaved();
                  }, "Không lưu được số đo.")
                }
              >
                {hasPhysical && cardChecked ? "Lưu số đo" : "Lưu số đo theo điểm ảnh"}
              </Button>
              <Button onClick={() => setReview(undefined)} disabled={busy}>Sửa lại vùng khoanh</Button>
              <Button onClick={onClose} disabled={busy}>Huỷ</Button>
            </Space>
          </>
        )}
      </Space>
    </Modal>
  );
}
