import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Segmented, Space, Typography } from 'antd';
import { buildOwnModel, segmentOwnPhoto, type SelfSkin3dModel } from '../../api/selfSkin3d';
import type { SegmentationBox, SegmentationPoint } from '../../components/medical-record/lesion3d/logic';
import { MaskEditor } from '../../components/medical-record/lesion3d/MaskEditor';
import { SurfaceViewer } from '../../components/medical-record/lesion3d/SurfaceViewer';

const { Text } = Typography;

export interface Skin3dPhoto {
  key: string;
  title: string;
  file: File;
}

type Entry =
  | { phase: 'view'; model: Blob; mask: Blob }
  | { phase: 'error'; message: string };

const blobOf = (base64: string, type: string) =>
  new Blob([Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))], { type });

const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Không dựng được mô hình 3D.';

const asView = (built: SelfSkin3dModel): Entry => ({
  phase: 'view',
  model: blobOf(built.glbBase64, 'model/gltf-binary'),
  mask: blobOf(built.maskPngBase64, 'image/png'),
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

  // A photo without a model is being outlined. Nothing is built before the user accepts a mask.
  const editing = !entry;
  useEffect(() => {
    if (!editing) return;
    const url = URL.createObjectURL(photo.file);
    queueMicrotask(() => setEditorPhoto({ key: photo.key, url }));
    return () => URL.revokeObjectURL(url);
  }, [editing, photo]);

  const segment = useCallback(
    (points: SegmentationPoint[], signal: AbortSignal, box?: SegmentationBox) => segmentOwnPhoto(photo.file, points, signal, box),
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
      {entry?.phase === 'error' && (
        <Alert type="error" showIcon message={entry.message} action={<Button size="small" onClick={retry}>Thử lại</Button>} />
      )}
      {editing && editorPhoto?.key === photo.key && (
        <MaskEditor
          key={photo.key}
          segment={segment}
          photoUrl={editorPhoto.url}
          submitting={submitting}
          onAccept={(result) => void accept(result)}
        />
      )}
      {entry?.phase === 'view' && (
        <>
          <SurfaceViewer key={photo.key} model={entry.model} mask={entry.mask} autoSpin tall />
          <Text type="secondary">Kéo để xoay mọi hướng, cuộn để phóng, chuột phải để dịch.</Text>
          <Text type="secondary">
            Màn hình này không đưa ra số đo. Muốn theo dõi kích thước, dùng “Đo tổn thương bằng thẻ đo” ở mục Tiến triển.
          </Text>
          <Button onClick={retry}>Khoanh lại vùng bệnh</Button>
        </>
      )}
    </Space>
  );
}
