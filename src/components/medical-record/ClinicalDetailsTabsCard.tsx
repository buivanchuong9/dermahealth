import { lazy, Suspense } from 'react';
import { Col, Row, Skeleton, Tabs } from 'antd';
import type { LifetimeMedicalRecord } from '../../api/lifetimeMedicalRecord';
import { BUILD_PORTAL } from '../../security/buildPortal';
import { CareTeamCard } from './CareTeamCard';
import { ClinicalProgressChartCard } from './ClinicalProgressChartCard';
import { DiagnosticClassificationCard } from './DiagnosticClassificationCard';
import { InsuranceIntegrationCard } from './InsuranceIntegrationCard';
import { LatestLabResultsCard } from './LatestLabResultsCard';
import { LesionGalleryCard } from './LesionGalleryCard';
import { RecentPrescriptionsCard } from './RecentPrescriptionsCard';
import { TreatmentRegimenCard } from './TreatmentRegimenCard';
import { TreatmentTimelineCard } from './TreatmentTimelineCard';

const DermaTimeline = lazy(() =>
  import('./DermaTimeline').then((module) => ({
    default: module.DermaTimeline,
  })),
);

interface ClinicalDetailsTabsCardProps {
  record?: LifetimeMedicalRecord;
  patientId: string;
  user: { id: string; name: string; role: string };
}

export function ClinicalDetailsTabsCard({ record, patientId, user }: ClinicalDetailsTabsCardProps) {
  return (
    <Tabs
      className="emr-pill-tabs"
      defaultActiveKey="timeline"
      items={[
        {
          key: 'timeline',
          label: 'Dòng thời gian',
          children: <TreatmentTimelineCard record={record} />,
        },
        {
          key: 'treatment',
          label: 'Điều trị & thuốc',
          children: (
            <>
              <TreatmentRegimenCard record={record} />
              <RecentPrescriptionsCard record={record} />
            </>
          ),
        },
        // Cổng bệnh nhân không hiển thị mục cận lâm sàng.
        ...(BUILD_PORTAL === 'user' ? [] : [{
          key: 'results',
          label: 'Cận lâm sàng',
          children: <LatestLabResultsCard record={record} />,
        }]),
        {
          key: 'derma-timeline',
          label: 'Tiến triển tổn thương',
          children: (
            <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
              <DermaTimeline patientId={patientId} user={user} />
            </Suspense>
          ),
        },
        {
          key: 'documents',
          label: 'Tài liệu',
          children: <LesionGalleryCard record={record} />,
        },
        {
          key: 'care',
          label: 'Chẩn đoán & BHYT',
          children: (
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={12}>
                <DiagnosticClassificationCard record={record} />
                <CareTeamCard record={record} />
              </Col>
              <Col xs={24} lg={12}>
                <ClinicalProgressChartCard record={record} patientId={patientId} />
                <InsuranceIntegrationCard record={record} />
              </Col>
            </Row>
          ),
        },
      ]}
    />
  );
}
