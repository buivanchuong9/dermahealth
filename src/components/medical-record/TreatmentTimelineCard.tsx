import React from 'react';
import { Card, Typography, Empty, Table } from 'antd';
import { Clock } from 'lucide-react';
import { doctorName } from '../../domain/medicalLabels';
import type { LifetimeMedicalRecord, LifetimeRecordEvent } from '../../api/lifetimeMedicalRecord';

const { Title } = Typography;

interface TreatmentTimelineCardProps {
  record?: LifetimeMedicalRecord;
}

export const TreatmentTimelineCard: React.FC<TreatmentTimelineCardProps> = ({ record }) => {
  const events = record?.events || [];

  return (
    <Card
      bordered={false}
      className="emr-card"
      title={
        <div className="emr-card-header">
          <Clock size={17} className="emr-card-header__icon" />
          <Title level={5} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Dòng thời gian khám chữa bệnh
          </Title>
        </div>
      }
    >
      {events.length > 0 ? (
        <Table<LifetimeRecordEvent>
          className="emr-table"
          size="middle"
          pagination={false}
          rowKey="id"
          dataSource={events}
          scroll={{ x: 640, y: 320 }}
          columns={[
            {
              title: 'Thời gian',
              width: 190,
              render: (_, item) => (item.occurredAt ? new Date(item.occurredAt).toLocaleString('vi-VN') : 'Mới nhất'),
            },
            { title: 'Nội dung', dataIndex: 'title' },
            {
              title: 'Cơ sở',
              render: (_, item) => item.source?.facilityName || item.source?.organizationName || '—',
            },
            {
              title: 'Bác sĩ',
              width: 210,
              render: (_, item) => (item.practitionerName ? doctorName(item.practitionerName) : '—'),
            },
          ]}
        />
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có dòng thời gian khám chữa bệnh"
        />
      )}
    </Card>
  );
};
