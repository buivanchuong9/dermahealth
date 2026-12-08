import React from 'react';
import { Card, Typography, Table, Tag, Empty } from 'antd';
import { FileText } from 'lucide-react';
import type { LifetimeMedicalRecord, LifetimeRecordEvent } from '../../api/lifetimeMedicalRecord';
import { recordStatusLabel } from '../../domain/medicalLabels';

const { Title } = Typography;

interface RecentPrescriptionsCardProps {
  record?: LifetimeMedicalRecord;
}

export const RecentPrescriptionsCard: React.FC<RecentPrescriptionsCardProps> = ({ record }) => {
  const rxEvents = (record?.events || []).filter(
    (e) => e.type === 'prescription' || e.medications.length > 0
  );

  return (
    <Card
      bordered={false}
      className="emr-card"
      title={
        <div className="emr-card-header">
          <FileText size={17} className="emr-card-header__icon" />
          <Title level={5} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Lịch sử đơn thuốc
          </Title>
        </div>
      }
    >
      {rxEvents.length > 0 ? (
        <Table<LifetimeRecordEvent>
          className="emr-table"
          pagination={false}
          rowKey={"id"}
          dataSource={rxEvents}
          scroll={{ x: 560, y: 320 }}
          columns={[
            {
              title: 'Ngày kê',
              width: 130,
              render: (_, ev) => (ev.occurredAt ? new Date(ev.occurredAt).toLocaleDateString('vi-VN') : 'Mới nhất'),
            },
            { title: 'Lượt khám', dataIndex: 'title' },
            {
              title: 'Thuốc',
              render: (_, ev) =>
                ev.medications.length
                  ? ev.medications.map((item, index) => (
                      <div key={item.id || index}>{[item.display, item.value].filter(Boolean).join(' · ')}</div>
                    ))
                  : '—',
            },
            {
              title: 'Trạng thái',
              width: 140,
              render: (_, ev) => <Tag color="green">{ev.status ? recordStatusLabel(ev.status) : 'Đã ghi nhận'}</Tag>,
            },
          ]}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch sử kê đơn thuốc" />
      )}
    </Card>
  );
};
