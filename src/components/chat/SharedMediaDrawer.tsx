import { Drawer, Empty, Tabs } from 'antd';
import ChatImage from './ChatImage';
import FileCard from './FileCard';
import { loadAttachment, type ChatMessage } from '../../api/chat';

/** Ảnh và tệp đã gửi trong hội thoại (trong số tin đã tải), mới nhất ở trên. */
export default function SharedMediaDrawer({
  open,
  onClose,
  messages,
}: {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
}) {
  const files = [...messages].reverse().flatMap((message) => message.attachments.map((file) => ({ file, message })));
  const images = files.filter((item) => item.file.kind !== 'document');
  const documents = files.filter((item) => item.file.kind === 'document');

  return (
    <Drawer title="Ảnh và tệp đã gửi" open={open} onClose={onClose} width={420}>
      <Tabs
        items={[
          {
            key: 'images',
            label: `Ảnh (${images.length})`,
            children: images.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {images.map(({ file, message }) => (
                  <ChatImage key={file.id} id={file.id} alt={`Ảnh gửi lúc ${new Date(message.createdAt).toLocaleString('vi-VN')}`} />
                ))}
              </div>
            ) : (
              <Empty description="Chưa có ảnh nào" />
            ),
          },
          {
            key: 'files',
            label: `Tệp (${documents.length})`,
            children: documents.length ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {documents.map(({ file }) => (
                  <FileCard key={file.id} name={file.name ?? 'tai-lieu'} size={file.size} load={() => loadAttachment(file.id, false)} />
                ))}
              </div>
            ) : (
              <Empty description="Chưa có tệp nào" />
            ),
          },
        ]}
      />
    </Drawer>
  );
}
