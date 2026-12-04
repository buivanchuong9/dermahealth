import { useEffect, useState } from 'react';
import { Modal, Spin } from 'antd';
import { loadAttachment } from '../../api/chat';
import { readFileUrl, saveFileUrl } from '../../api/chatCache';

/** Protected images are fetched with the session and shown from memory only. */
function useAttachmentUrl(id: string, thumbnail: boolean) {
  const key = `${id}:${thumbnail ? 'thumb' : 'full'}`;
  const [state, setState] = useState<{ url?: string; failed?: boolean }>(() => ({ url: readFileUrl(key) }));
  useEffect(() => {
    if (readFileUrl(key)) return;
    const controller = new AbortController();
    loadAttachment(id, thumbnail, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) setState({ url: saveFileUrl(key, blob) });
      })
      .catch(() => !controller.signal.aborted && setState({ failed: true }));
    return () => controller.abort();
  }, [id, thumbnail, key]);
  return state;
}

function FullImage({ id, alt }: { id: string; alt: string }) {
  const { url, failed } = useAttachmentUrl(id, false);
  if (failed) return <p>Không tải được ảnh.</p>;
  return url ? <img className="chat-lightbox" src={url} alt={alt} /> : <Spin />;
}

export default function ChatImage({ id, alt }: { id: string; alt: string }) {
  const { url, failed } = useAttachmentUrl(id, true);
  const [open, setOpen] = useState(false);
  if (failed) return <span className="chat-image chat-image--missing">Ảnh không còn khả dụng</span>;
  return (
    <>
      <button type="button" className="chat-image" onClick={() => setOpen(true)} aria-label={`Phóng to: ${alt}`}>
        {url ? <img src={url} alt={alt} /> : <Spin size="small" />}
      </button>
      <Modal open={open} onCancel={() => setOpen(false)} footer={null} width="min(960px, 96vw)" destroyOnHidden title={alt}>
        <FullImage id={id} alt={alt} />
      </Modal>
    </>
  );
}
