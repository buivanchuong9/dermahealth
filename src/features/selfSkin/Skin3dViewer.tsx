import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Segmented, Space, Spin, Typography } from 'antd';
import { buildOwnModel, segmentOwnPhoto, type SelfSkin3dModel } from '../../api/selfSkin3d';
import type { SegmentationPoint } from '../../components/medical-record/lesion3d/logic';
import { MaskEditor } from '../../components/medical-record/lesion3d/MaskEditor';
import { SurfaceViewer } from '../../components/medical-record/lesion3d/SurfaceViewer';

const { Text } = Typography;

export interface Skin3dPhoto {
  key: string;
  title: string;
  file: File;
}

type Entry =
  | { phase: 'view'; model: Blob; mask: Blob; measurements: SelfSkin3dModel['measurements'] }
  | { phase: 'edit'; reason?: string }
  | { phase: 'error'; message: string };

const blobOf = (base64: string, type: string) =>
  new Blob([Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))], { type });

const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Không dựng được mô hình 3D.';

const asView = (built: SelfSkin3dModel): Entry => ({
  phase: 'view',
  model: blobOf(built.glbBase64, 'model/gltf-binary'),
  mask: blobOf(built.maskPngBase64, 'image/png'),
  measurements: built.measurements,
});

/** 3D view of the photos being analysed. Everything lives in this component's memory. */
export default function Skin3dViewer({ photos }: { photos: Skin3dPhoto[] }) {
  const [selected, setSelected] = useState(photos[0].key);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [submitting, setSubmitting] = useState(false);
  const [editorPhoto, setEditorPhoto] = useState<{ key: string; url: string }>();
  const photo = photos.find((item) => item.key === selected) ?? photos[0];
  const entry = entries[photo.key];
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const store = useCallback((key: string, next: Entry) => {
    if (mounted.current) setEntries((current) => ({ ...current, [key]: next }));
  }, []);

  // First visit of a photo: outline and build without asking, when the outline is credible.
  const known = Boolean(entry);
  useEffect(() => {
    if (known) return;
    const controller = new AbortController();
    const run = async () => {
      const proposal = await segmentOwnPhoto(photo.file, [], controller.signal);
      if (!proposal.quality.usable) {
        return { phase: 'error', message: proposal.quality.blocking.join(' ') } as const;
      }
      if (proposal.method === 'none' || proposal.lesionFraction === 0) {
        return { phase: 'edit', reason: 'AI chưa tự khoanh được vùng bệnh. Hãy bấm vào chỗ bệnh trên ảnh.' } as const;
      }
      const mask = blobOf(proposal.maskPngBase64, 'image/png');
      return asView(await buildOwnModel(photo.file, mask, controller.signal));
    };
    run()
      .then((next) => !controller.signal.aborted && store(photo.key, next))
      .catch((cause) => !controller.signal.aborted && store(photo.key, { phase: 'error', message: messageOf(cause) }));
    return () => controller.abort();
  }, [photo, known, store]);

  const editing = entry?.phase === 'edit';
  useEffect(() => {
    if (!editing) return;
    const url = URL.createObjectURL(photo.file);
    queueMicrotask(() => setEditorPhoto({ key: photo.key, url }));
    return () => URL.revokeObjectURL(url);
  }, [editing, photo]);

  const segment = useCallback(
    (points: SegmentationPoint[], signal: AbortSignal) => segmentOwnPhoto(photo.file, points, signal),
    [photo],
  );

  const accept = async ({ mask }: { mask: Blob }) => {
    setSubmitting(true);
    try {
      store(photo.key, asView(await buildOwnModel(photo.file, mask)));
    } catch (cause) {
      store(photo.key, { phase: 'error', message: messageOf(cause) });
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  const retry = () =>
    setEntries((current) => {
      const next = { ...current };
      delete next[photo.key];
      return next;
    });

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="Bề mặt 3D ước tính từ một ảnh để dễ quan sát. Độ nổi chỉ minh hoạ, không phải bản quét y khoa."
      />
      {photos.length > 1 && (
        <Segmented
          value={photo.key}
          onChange={(value) => setSelected(String(value))}
          disabled={submitting}
          options={photos.map((item) => ({ value: item.key, label: item.title }))}
        />
      )}
      {!entry && (
        <div role="status">
          <Spin size="small" /> <Text>Đang khoanh vùng bệnh và dựng mô hình 3D…</Text>
        </div>
      )}
      {entry?.phase === 'error' && (
        <Alert type="error" showIcon message={entry.message} action={<Button size="small" onClick={retry}>Thử lại</Button>} />
      )}
      {entry?.phase === 'edit' && editorPhoto?.key === photo.key && (
        <>
          {entry.reason && <Alert type="warning" showIcon message={entry.reason} />}
          <MaskEditor
            key={photo.key}
            segment={segment}
            photoUrl={editorPhoto.url}
            submitting={submitting}
            onAccept={(result) => void accept(result)}
            onCancel={retry}
          />
        </>
      )}
      {entry?.phase === 'view' && (
        <>
          <SurfaceViewer key={photo.key} model={entry.model} mask={entry.mask} autoSpin tall />
          <Text type="secondary">Kéo để xoay mọi hướng, cuộn để phóng, chuột phải để dịch.</Text>
          <Text>
            {entry.measurements.physical
              ? `Ước tính: dài ${entry.measurements.physical.lengthMm} mm, rộng ${entry.measurements.physical.widthMm} mm, diện tích ${entry.measurements.physical.areaCm2} cm².`
              : 'Ảnh không có thẻ đo nên không quy đổi kích thước sang mm.'}
          </Text>
          <Button onClick={() => store(photo.key, { phase: 'edit' })}>Khoanh lại vùng bệnh</Button>
        </>
      )}
    </Space>
  );
}
