import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Slider } from 'antd';
import { Camera, Check, Trash2 } from 'lucide-react';
import { cropRect, cropToFile } from './crop';
import { ACCEPTED_IMAGE_TYPES, imageProblem } from './logic';
import './photoSlot.css';

/** Đọc file thành data URL để xem trước; ảnh chỉ nằm trong bộ nhớ trang. */
function useDataUrl(file?: File) {
  const [loaded, setLoaded] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLoaded({ file, url: String(reader.result) });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  return file && loaded?.file === file ? loaded.url : undefined;
}

function CropDialog({
  file,
  onCancel,
  onDone,
}: {
  file: File;
  onCancel: () => void;
  onDone: (file: File) => void;
}) {
  const url = useDataUrl(file);
  const image = useRef<HTMLImageElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const [center, setCenter] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const rect = size ? cropRect(size.w, size.h, center.x, center.y, zoom) : undefined;

  const move = (dx: number, dy: number, viewport: number) => {
    if (!size) return;
    setCenter((current) => {
      const now = cropRect(size.w, size.h, current.x, current.y, zoom);
      const perPixel = now.side / viewport;
      const next = cropRect(size.w, size.h, now.x + now.side / 2 - dx * perPixel, now.y + now.side / 2 - dy * perPixel, zoom);
      return { x: next.x + next.side / 2, y: next.y + next.side / 2 };
    });
  };

  const confirm = async () => {
    if (!image.current || !rect) return;
    setSaving(true);
    try {
      onDone(await cropToFile(image.current, rect, file.name));
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Căn chỉnh vùng da vào giữa khung tròn"
      onCancel={onCancel}
      destroyOnHidden
      width={420}
      footer={[
        <Button key="original" onClick={() => onDone(file)}>Dùng ảnh gốc</Button>,
        <Button key="ok" type="primary" icon={<Check size={15} />} loading={saving} disabled={!rect} onClick={() => void confirm()}>
          Xác nhận
        </Button>,
      ]}
    >
      <div
        className="crop-view"
        tabIndex={0}
        role="application"
        aria-label="Kéo hoặc dùng phím mũi tên để căn ảnh"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          move(e.clientX - last.current.x, e.clientY - last.current.y, e.currentTarget.clientWidth);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { last.current = null; }}
        onPointerCancel={() => { last.current = null; }}
        onKeyDown={(e) => {
          const step: Record<string, [number, number]> = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] };
          if (!step[e.key]) return;
          e.preventDefault();
          move(...step[e.key], e.currentTarget.clientWidth);
        }}
      >
        {url && (
          <img
            ref={image}
            src={url}
            alt="Ảnh đang căn chỉnh"
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              setSize({ w, h });
              setCenter({ x: w / 2, y: h / 2 });
            }}
            onError={() => setFailed(true)}
            style={size && rect ? {
              width: `${(size.w / rect.side) * 100}%`,
              left: `${(-rect.x / rect.side) * 100}%`,
              top: `${(-rect.y / rect.side) * 100}%`,
            } : { visibility: 'hidden' }}
          />
        )}
        <div className="crop-view__ring" aria-hidden />
      </div>
      <p className="crop-view__hint">
        {failed ? 'Không xử lý được ảnh này. Hãy chọn ảnh khác.' : 'Kéo ảnh để di chuyển, dùng thanh trượt để phóng to.'}
      </p>
      <Slider aria-label="Phóng to" min={1} max={4} step={0.05} value={zoom} onChange={setZoom} tooltip={{ open: false }} />
    </Modal>
  );
}

export function PhotoSlot({
  title,
  hint,
  required,
  file,
  disabled,
  onPick,
}: {
  title: string;
  hint: string;
  required?: boolean;
  file?: File;
  disabled: boolean;
  onPick: (file: File | undefined) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File>();
  const [over, setOver] = useState(false);
  const preview = useDataUrl(file);

  const receive = (next?: File) => {
    if (!next || disabled) return;
    // Ảnh sai định dạng / quá lớn: chuyển thẳng cho trang để báo lỗi như cũ
    if (imageProblem(next)) onPick(next);
    else setPending(next);
  };

  return (
    <div className="photo-slot">
      <div className="photo-slot__title">
        <strong>{title}</strong>
        <span className={required ? 'photo-slot__badge photo-slot__badge--required' : 'photo-slot__badge'}>
          {required ? 'Bắt buộc' : 'Tùy chọn'}
        </span>
      </div>
      <button
        type="button"
        className={`photo-slot__drop${over ? ' is-over' : ''}${file ? ' has-file' : ''}`}
        disabled={disabled}
        aria-label={`${file ? 'Đổi' : 'Chọn'} ${title.toLowerCase()}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          receive(e.dataTransfer.files[0]);
        }}
      >
        <span className="photo-slot__circle">
          {preview ? <img src={preview} alt={title} /> : <Camera size={34} />}
        </span>
        <span className="photo-slot__action">{file ? 'Bấm để đổi ảnh' : 'Bấm hoặc kéo ảnh vào đây'}</span>
      </button>
      <p className="photo-slot__hint">{hint}</p>
      {file && (
        <Button type="link" danger size="small" disabled={disabled} icon={<Trash2 size={13} />} onClick={() => onPick(undefined)}>
          Xóa ảnh
        </Button>
      )}
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPTED_IMAGE_TYPES.join(',')}
        onChange={(e) => {
          receive(e.target.files?.[0]);
          e.target.value = ''; // cho phép chọn lại đúng file vừa chọn
        }}
      />
      {pending && (
        <CropDialog
          file={pending}
          onCancel={() => setPending(undefined)}
          onDone={(result) => {
            setPending(undefined);
            onPick(result);
          }}
        />
      )}
    </div>
  );
}
