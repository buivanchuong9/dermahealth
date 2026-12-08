import React from 'react';
import { Card, Typography, Empty, Table, Tag } from 'antd';
import { Pill } from 'lucide-react';
import type { LifetimeMedicalRecord, LifetimeRecordClinicalItem } from '../../api/lifetimeMedicalRecord';
import { medicationStatusLabel } from '../../domain/medicalLabels';

const { Title } = Typography;

interface TreatmentRegimenCardProps {
  record?: LifetimeMedicalRecord;
}

export const TreatmentRegimenCard: React.FC<TreatmentRegimenCardProps> = ({ record }) => {
  const currentMedications = record?.summary.currentMedications || [];
  const eventMedications: LifetimeRecordClinicalItem[] = (record?.events || []).flatMap((e) => e.medications);

  const allMeds = Array.from(
    new Map([...currentMedications, ...eventMedications].map((m) => [m.id || m.display, m])).values()
  );

  return (
    <Card
      bordered={false}
      className="emr-card"
      title={
        <div className="emr-card-header">
          <Pill size={17} className="emr-card-header__icon" />
          <Title level={5} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Phác đồ điều trị & Thuốc
          </Title>
        </div>
      }
    >
      {allMeds.length > 0 ? (
        <Table<LifetimeRecordClinicalItem>
          className="emr-table"
          pagination={false}
          rowKey={(med) => med.id || med.display}
          dataSource={allMeds}
          scroll={{ x: 560, y: 320 }}
          columns={[
            { title: 'Thuốc', dataIndex: 'display' },
            { title: 'Liều / số lượng', render: (_, med) => med.value || '—' },
            { title: 'Hướng dẫn', render: (_, med) => med.note || '—' },
            {
              title: 'Trạng thái',
              width: 140,
              render: (_, med) =>
                med.status ? (
                  <Tag color={med.status === 'active' ? 'green' : 'default'}>{medicationStatusLabel(med.status)}</Tag>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông tin thuốc trong hồ sơ" />
      )}
    </Card>
  );
};
