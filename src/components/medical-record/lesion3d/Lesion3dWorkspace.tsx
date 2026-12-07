import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Alert, App, Button, Col, Empty, Row, Select, Space, Spin, Tabs, Typography } from "antd";
import { Download, ImagePlus, ScanLine } from "lucide-react";
import {
  createReconstruction,
  listReconstructions,
  retryReconstruction,
  saveViewState,
  segmentLesionPhoto,
} from "../../../api/lesionReconstruction";
import type { LesionObservation } from "../../../domain/skinProgress";
import {
  isPending,
  preferredReconstruction,
  type CameraView,
  type Reconstruction,
  type SegmentationBox, type SegmentationPoint,
} from "./logic";
import { MaskEditor } from "./MaskEditor";
import { NewVisitModal } from "./NewVisitModal";
import { ReconstructionCompare } from "./ReconstructionCompare";
import { ReconstructionDetails } from "./ReconstructionDetails";
import { SurfaceViewer } from "./SurfaceViewer";
import { useReconstructionFiles } from "./useReconstructionFiles";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;
const POLL_MS = 3000;
const visitLabel = (observation: LesionObservation) =>
  new Date(observation.capturedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

function ModelView({
  item,
  canWrite,
  onSaved,
}: {
  item: Reconstruction;
  canWrite: boolean;
  onSaved: (updated: Reconstruction) => void;
}) {
  const { files, error } = useReconstructionFiles(item.id);
  const pending = useRef<{ timer?: number; view?: CameraView }>({});
  const [saveError, setSaveError] = useState(false);

  const flush = useCallback(() => {
    const { view, timer } = pending.current;
    window.clearTimeout(timer);
    pending.current = {};
    if (!view) return;
    saveViewState(item.id, view)
      .then((updated) => {
        setSaveError(false);
        onSaved(updated);
      })
      .catch(() => setSaveError(true));
  }, [item.id, onSaved]);

  // Leaving the model saves the last camera position at once.
  useEffect(() => flush, [flush]);

  const remember = useCallback(
    (view: CameraView) => {
      if (!canWrite) return;
      window.clearTimeout(pending.current.timer);
      pending.current = { view, timer: window.setTimeout(flush, 1200) };
    },
    [canWrite, flush],
  );

  const download = () => {
    const url = URL.createObjectURL(files!.model);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lesion-${item.capturedAt.slice(0, 10)}.glb`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!files) return <Spin />;
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={16}>
        <SurfaceViewer model={files.model} mask={files.mask} initialView={item.viewState} onViewChange={remember} />
        <Text type="secondary">
          Kéo để xoay, cuộn để phóng, chuột phải để dịch. Góc nhìn được lưu cho lần khám này; mức phóng không phải số đo.
        </Text>
        {saveError && <Alert type="warning" message="Chưa lưu được góc nhìn." />}
      </Col>
      <Col xs={24} xl={8}>
        <div className={styles.side}>
          <figure className={styles.reference}>
            <img src={files.photoUrl} alt="Ảnh gốc tham chiếu" />
            <figcaption>Ảnh gốc</figcaption>
          </figure>
          <ReconstructionDetails item={item} />
          <Button icon={<Download size={14} />} onClick={download}>Tải mô hình GLB</Button>
        </div>
      </Col>
    </Row>
  );
}

/** The mask editor bound to one stored photo of a visit. */
function VisitMaskEditor({
  observationId,
  sourceAssetId,
  ...editor
}: { observationId: string; sourceAssetId: string } & Omit<ComponentProps<typeof MaskEditor>, "segment">) {
  const segment = useCallback(
    (points: SegmentationPoint[], signal: AbortSignal, box?: SegmentationBox) =>
      segmentLesionPhoto(observationId, sourceAssetId, points, signal, box),
    [observationId, sourceAssetId],
  );
  return <MaskEditor {...editor} segment={segment} />;
}

export function Lesion3dWorkspace({
  lesionId,
  observations,
  canWrite,
  onVisitCreated,
}: {
  lesionId: string;
  observations: LesionObservation[];
  canWrite: boolean;
  onVisitCreated: () => void;
}) {
  const { message } = App.useApp();
  const [items, setItems] = useState<Reconstruction[]>();
  const [loadError, setLoadError] = useState<string>();
  const [observationId, setObservationId] = useState<string>();
  const [assetId, setAssetId] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [addingVisit, setAddingVisit] = useState(false);

  const reload = useCallback(
    (signal?: AbortSignal) =>
      listReconstructions(lesionId, signal)
        .then((rows) => {
          setItems(rows);
          setLoadError(undefined);
        })
        .catch((cause: unknown) => {
          if (!signal?.aborted) {
            setLoadError(cause instanceof Error ? cause.message : "Không tải được mô hình 3D.");
          }
        }),
    [lesionId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  const waiting = items?.some(isPending);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void reload(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [waiting, reload]);

  const visits = useMemo(
    () => observations.filter((o) => o.imageAssets.some((a) => a.type === "ORIGINAL")),
    [observations],
  );
  const observation = visits.find((o) => o.id === observationId) ?? visits[visits.length - 1];
  const photos = observation?.imageAssets.filter((a) => a.type === "ORIGINAL") ?? [];
  const remembered = observation && preferredReconstruction(items ?? [], observation.id);
  const photo =
    photos.find((a) => a.id === assetId) ??
    photos.find((a) => a.id === remembered?.sourceAssetId) ??
    photos[0];
  const item = observation && photo && preferredReconstruction(items ?? [], observation.id, photo.id);

  const onSaved = useCallback((updated: Reconstruction) => {
    setItems((rows) => rows?.map((row) => (row.id === updated.id ? updated : row)));
  }, []);

  if (loadError && !items) {
    return <Alert type="warning" showIcon message={loadError} action={<Button onClick={() => void reload()}>Thử lại</Button>} />;
  }
  if (!items) return <Spin />;

  const accept = async (result: { mask: Blob; segmentationMethod: string; maskEdited: boolean }) => {
    if (!observation || !photo) return;
    setSubmitting(true);
    try {
      await createReconstruction(observation.id, { sourceAssetId: photo.id, ...result });
      setEditing(false);
      await reload();
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : "Không gửi được yêu cầu dựng mô hình.");
    } finally {
      setSubmitting(false);
    }
  };

  const perVisit = !observation ? (
    <Empty description="Chưa có lần khám nào có ảnh gốc." />
  ) : (
    <div className={styles.compare}>
      <div className={styles.compareControls}>
        <label>
          <Text type="secondary">Lần khám</Text>
          <Select
            value={observation.id}
            options={visits.map((o) => ({ value: o.id, label: visitLabel(o) }))}
            onChange={(value) => {
              setObservationId(value);
              setAssetId(undefined);
              setEditing(false);
            }}
          />
        </label>
        <div className={styles.photoStrip} role="group" aria-label="Ảnh của lần khám">
          {photos.map((asset, index) => (
            <button
              type="button"
              key={asset.id}
              aria-pressed={asset.id === photo?.id}
              onClick={() => {
                setAssetId(asset.id);
                setEditing(false);
              }}
            >
              {asset.protectedUrl ? <img src={asset.protectedUrl} alt={`Ảnh ${index + 1}`} /> : `Ảnh ${index + 1}`}
            </button>
          ))}
        </div>
        {canWrite && !editing && photo?.protectedUrl && (
          <Button type={item ? "default" : "primary"} icon={<ScanLine size={14} />} onClick={() => setEditing(true)}>
            {item ? "Phân đoạn lại" : "Phân đoạn ảnh này"}
          </Button>
        )}
      </div>
      {photos.length > 1 && (
        <Text type="secondary">
          Mỗi mô hình dựng từ một ảnh; hệ thống không ghép nhiều ảnh thành một mô hình.
        </Text>
      )}
      {editing && photo?.protectedUrl ? (
        <VisitMaskEditor
          key={photo.id}
          observationId={observation.id}
          sourceAssetId={photo.id}
          photoUrl={photo.protectedUrl}
          submitting={submitting}
          onAccept={(result) => void accept(result)}
          onCancel={() => setEditing(false)}
        />
      ) : !item ? (
        <Empty description="Ảnh này chưa có mô hình 3D." />
      ) : isPending(item) ? (
        <Alert type="info" showIcon icon={<Spin size="small" />} message="Đang dựng mô hình 3D…" description={item.failureReason ? `Lần trước lỗi: ${item.failureReason} Đang thử lại.` : "Bạn có thể rời trang, kết quả sẽ được lưu."} />
      ) : item.status === "FAILED" ? (
        <Alert
          type="error"
          showIcon
          message="Không dựng được mô hình"
          description={item.failureReason}
          action={
            canWrite && (
              <Button
                onClick={() =>
                  void retryReconstruction(item.id)
                    .then(() => reload())
                    .catch((cause: Error) => message.error(cause.message))
                }
              >
                Thử lại
              </Button>
            )
          }
        />
      ) : (
        <ModelView key={item.id} item={item} canWrite={canWrite} onSaved={onSaved} />
      )}
    </div>
  );

  return (
    <>
      <Space direction="vertical" size={12} className={styles.full}>
        <Alert
          type="info"
          showIcon
          message="Bản demo nghiên cứu: bề mặt 2.5D ước tính từ ảnh, không phải bản quét y khoa và không dùng để chẩn đoán."
        />
        {canWrite && (
          <Button icon={<ImagePlus size={14} />} onClick={() => setAddingVisit(true)}>
            Thêm lần khám (1–3 ảnh)
          </Button>
        )}
        <Tabs
          destroyOnHidden
          items={[
            { key: "visit", label: "Theo lần khám", children: perVisit },
            { key: "compare", label: "So sánh hai lần khám", children: <ReconstructionCompare items={items} /> },
          ]}
        />
      </Space>
      {addingVisit && (
        <NewVisitModal
          lesionId={lesionId}
          onClose={() => setAddingVisit(false)}
          onCreated={(id) => {
            setAddingVisit(false);
            setObservationId(id);
            setAssetId(undefined);
            onVisitCreated();
          }}
        />
      )}
    </>
  );
}
