import React from 'react';
import { Card, Typography, Empty, Table, Tag } from 'antd';
import { Activity } from 'lucide-react';
import type { LifetimeMedicalRecord, LifetimeRecordClinicalItem } from '../../api/lifetimeMedicalRecord';
import { recordStatusLabel } from '../../domain/medicalLabels';

const { Title, Text } = Typography;

interface LatestLabResultsCardProps {
  record?: LifetimeMedicalRecord;
}

export const LatestLabResultsCard: React.FC<LatestLabResultsCardProps> = ({ record }) => {
  const labEvents = (record?.events || []).filter(
    (e) => e.type === 'laboratory' || e.type === 'imaging' || e.results.length > 0 || e.orders.length > 0
  );

  const labItems: LifetimeRecordClinicalItem[] = labEvents.flatMap((e) =>
    e.results.length > 0 ? e.results : e.orders
  );

  return (
    <Card
      bordered={false}
      className="emr-card"
      title={
        <div className="emr-card-header">
          <Activity size={17} className="emr-card-header__icon" />
          <Title level={5} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Kết quả cận lâm sàng
          </Title>
        </div>
      }
    >
      {labItems.length > 0 ? (
        <Table<LifetimeRecordClinicalItem>
          className="emr-table"
          pagination={false}
          rowKey={(item) => item.id || item.display}
          dataSource={labItems}
          scroll={{ x: 560, y: 320 }}
          columns={[
            { title: 'Xét nghiệm / Chỉ định', dataIndex: 'display' },
            { title: 'Mã', width: 120, render: (_, item) => item.code || '—' },
            { title: 'Kết quả', render: (_, item) => item.value || <Text type="secondary">Chưa có kết quả</Text> },
            {
              title: 'Trạng thái',
              width: 180,
              render: (_, item) => (item.status ? <Tag color="blue">{recordStatusLabel(item.status)}</Tag> : '—'),
            },
          ]}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có chỉ định cận lâm sàng trong hồ sơ" />
      )}
    </Card>
  );
};
