import { lazy, Suspense, useState } from 'react';
import { App, Button, Modal, Spin } from 'antd';
import { Download, FileText } from 'lucide-react';
import { extensionOf } from './logic';
import './chat.css';

// The viewers are large and only needed once somebody opens a document.
const FilePreview = lazy(() => import('./FilePreview'));
const PREVIEWABLE = ['pdf', 'docx', 'xlsx', 'webp'];

const readable = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** A document in a message. `load` fetches it with the session. */
export default function FileCard({ name, size, load }: { name: string; size?: number; load: () => Promise<Blob> }) {
  const { message: toast } = App.useApp();
  const [open, setOpen] = useState(false);
  const kind = extensionOf(name);

  const download = async () => {
    try {
      const url = URL.createObjectURL(await load());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      void toast.error((error as Error).message);
    }
  };

  return (
    <div className="chat-file">
      <FileText size={28} aria-hidden="true" />
      <span className="chat-file__name">
        <b>{name}</b>
        <small>{kind.toUpperCase()}{size ? ` · ${readable(size)}` : ''}</small>
      </span>
      {PREVIEWABLE.includes(kind) && <Button size="small" onClick={() => setOpen(true)}>Xem</Button>}
      <Button size="small" icon={<Download size={14} />} aria-label={`Tải về ${name}`} title="Tải về" onClick={() => void download()} />
      <Modal open={open} onCancel={() => setOpen(false)} footer={null} width="min(1000px, 96vw)" destroyOnHidden title={name}>
        <Suspense fallback={<Spin />}>
          <FilePreview kind={kind} load={load} />
        </Suspense>
      </Modal>
    </div>
  );
}
