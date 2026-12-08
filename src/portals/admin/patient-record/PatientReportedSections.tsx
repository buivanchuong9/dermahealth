// Bảng các lần đo thể trạng và sinh hiệu, chỉ đọc.
import { Card, Empty, Table, Typography } from 'antd';
import { Activity } from 'lucide-react';
import type { LifetimeMedicalRecord } from '../../../api/lifetimeMedicalRecord';

const { Title } = Typography;

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const VITAL_LABEL: Record<string, string> = {
  height_cm: 'Chiều cao',
  weight_kg: 'Cân nặng',
  bmi: 'BMI',
  systolic_bp: 'HA tâm thu',
  diastolic_bp: 'HA tâm trương',
  heart_rate: 'Nhịp tim',
  respiratory_rate: 'Nhịp thở',
  temperature_c: 'Nhiệt độ',
  spo2: 'SpO₂',
  blood_glucose: 'Đường huyết',
};

const SOURCE_LABEL: Record<string, string> = {
  clinical_measurement: 'Đo lâm sàng',
  patient_reported: 'Bệnh nhân tự khai',
  device_imported: 'Thiết bị nhập',
  ehr_imported: 'Hệ thống khác',
  legacy_backfill: 'Dữ liệu cũ',
};

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card
      bordered={false}
      className="emr-card"
      title={(
        <div className="emr-card-header">
          {icon}
          <Title level={5} style={{ margin: 0 }}>{title}</Title>
        </div>
      )}
    >
      {children}
    </Card>
  );
}

const empty = (text: string) => <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text} />;

export function VitalsSection({ record }: { record: LifetimeMedicalRecord }) {
  return (
      <Section icon={<Activity size={17} />} title="Thể trạng & sinh hiệu">
        {record.vitals.length ? (
          <Table
            className="emr-table"
            size="middle"
            pagination={false}
            rowKey="id"
            dataSource={record.vitals}
            scroll={{ x: 560, y: 320 }}
            columns={[
              { title: 'Chỉ số', render: (_, v) => VITAL_LABEL[v.type] ?? v.type },
              { title: 'Giá trị', render: (_, v) => `${v.value} ${v.unit}` },
              { title: 'Ngày đo', render: (_, v) => formatDate(v.observedAt) },
              { title: 'Nguồn', render: (_, v) => SOURCE_LABEL[v.sourceType] ?? v.sourceType },
            ]}
          />
        ) : empty('Chưa có đo lường thể trạng')}
      </Section>
  );
}
