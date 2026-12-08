import React from 'react';
import { Card, Typography, Empty, Table } from 'antd';
import { Image as ImageIcon } from 'lucide-react';
import type { LifetimeMedicalRecord } from '../../api/lifetimeMedicalRecord';

const { Title } = Typography;

interface LesionGalleryCardProps {
  record?: LifetimeMedicalRecord;
}

export const LesionGalleryCard: React.FC<LesionGalleryCardProps> = ({ record }) => {
  const documents = (record?.events || []).flatMap((e) =>
    e.documents.map((doc) => ({
      ...doc,
      eventTitle: e.title,
      occurredAt: e.occurredAt,
    }))
  );

  return (
    <Card
      bordered={false}
      className="emr-card"
      title={
        <div className="emr-card-header">
          <ImageIcon size={17} className="emr-card-header__icon" />
          <Title level={5} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Tài liệu & Hình ảnh đính kèm
          </Title>
        </div>
      }
    >
      {documents.length > 0 ? (
        <Table<(typeof documents)[number]>
          className="emr-table"
          pagination={false}
          rowKey={(doc) => doc.id || doc.title}
          dataSource={documents}
          scroll={{ x: 560, y: 320 }}
          columns={[
            { title: 'Tên tài liệu', dataIndex: 'title' },
            { title: 'Lượt khám', dataIndex: 'eventTitle' },
            {
              title: 'Ngày',
              width: 130,
              render: (_, doc) => (doc.occurredAt ? new Date(doc.occurredAt).toLocaleDateString('vi-VN') : '—'),
            },
            {
              title: '',
              width: 100,
              render: (_, doc) =>
                doc.downloadUrl ? (
                  <a href={doc.downloadUrl} target="_blank" rel="noreferrer">Tải về</a>
                ) : null,
            },
          ]}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có hình ảnh / tài liệu đính kèm" />
      )}
    </Card>
  );
};
