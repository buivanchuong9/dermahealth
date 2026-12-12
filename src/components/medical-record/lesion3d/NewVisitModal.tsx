import { useState } from "react";
import { Alert, Input, Modal, Typography } from "antd";
import { createObservation, submitObservation } from "../../../api/lifetimeMedicalRecord";
import { uploadFile } from "../../../api/uploads";
import { MIN_PHOTO_SIDE, originalPhotoProblem } from "../../../features/selfSkin/logic";
import { MAX_PHOTOS, photoSelectionError } from "./logic";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;

const localNow = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Every photo that breaks the size rule, named, so the user knows which to replace. */
async function sizeProblems(files: File[]): Promise<string[]> {
  const found = await Promise.all(
    files.map(async (file) => {
      try {
        const bitmap = await createImageBitmap(file);
        const problem = originalPhotoProblem(bitmap.width, bitmap.height);
        bitmap.close();
        return problem && `${file.name}: ${problem}`;
      } catch {
        return `${file.name}: không đọc được ảnh.`;
      }
    }),
  );
  return found.filter((item): item is string => Boolean(item));
}

/** One visit with one to three photos of the same lesion. */
export function NewVisitModal({
  lesionId,
  onClose,
  onCreated,
}: {
  lesionId: string;
  onClose: () => void;
  onCreated: (observationId: string) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [capturedAt, setCapturedAt] = useState(localNow);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [checked, setChecked] = useState<{ files: File[]; problems: string[] }>();
  const invalid = photoSelectionError(files);
  const checking = files.length > 0 && checked?.files !== files;
  const problems = checked?.files === files ? checked.problems : [];

  const choose = (next: File[]) => {
    setFiles(next);
    void sizeProblems(next).then((found) => setChecked({ files: next, problems: found }));
  };

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const uploads = [];
      for (const file of files) uploads.push(await uploadFile(file, "lesion-image"));
      const observation = await createObservation(lesionId, {
        capturedAt: new Date(capturedAt).toISOString(),
        imageAssetIds: uploads.map((upload) => upload.fileId),
        patientReportedSymptoms: [],
        clinicalMetrics: [],
      }, crypto.randomUUID());
      await submitObservation(observation.id, crypto.randomUUID());
      onCreated(observation.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được lần khám.");
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Thêm lần khám với 1–3 ảnh"
      okText="Lưu lần khám"
      cancelText="Huỷ"
      confirmLoading={saving}
      okButtonProps={{ disabled: Boolean(invalid) || checking || problems.length > 0 }}
      onOk={() => void save()}
      onCancel={onClose}
    >
      <div className={styles.visitForm}>
        <label>
          <Text>Thời điểm chụp <span style={{ color: "var(--danger)" }}>*</span></Text>
          <Input type="datetime-local" value={capturedAt} max={localNow()} onChange={(e) => setCapturedAt(e.target.value)} />
        </label>
        <label>
          <Text>
            Ảnh (tối đa {MAX_PHOTOS}, mỗi ảnh dưới 10 MB, tối thiểu {MIN_PHOTO_SIDE} × {MIN_PHOTO_SIDE} px) <span style={{ color: "var(--danger)" }}>*</span>
          </Text>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            data-testid="visit-photos"
            onChange={(event) => choose(Array.from(event.target.files ?? []))}
          />
        </label>
        <Text type="secondary">
          Chụp thẳng góc, đủ sáng, thấy cả da lành quanh tổn thương. Muốn có số đo mm, đặt{" "}
          <a href="/dermahealth-calibration-card.svg" target="_blank" rel="noreferrer">
            thẻ đo DermaHealth
          </a>{" "}
          (in tỉ lệ 100%) sát và cùng mặt phẳng với tổn thương.
        </Text>
        {files.length > 0 && invalid && <Alert type="error" message={invalid} />}
        {problems.map((problem) => <Alert key={problem} type="error" showIcon message={problem} />)}
        {error && <Alert type="error" message={error} />}
      </div>
    </Modal>
  );
}
