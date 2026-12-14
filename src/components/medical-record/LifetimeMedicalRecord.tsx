import { useState, useEffect } from 'react';
import { Row, Col, Alert, Spin, App as AntApp } from 'antd';
import { useAppState } from '../../state/useAppState';
import { BUILD_PORTAL } from '../../security/buildPortal';
import { getLifetimeMedicalRecord, type LifetimeMedicalRecord as LifetimeMedicalRecordData } from '../../api/lifetimeMedicalRecord';

// Modular EMR Components
import { HeaderToolbar } from './HeaderToolbar';
import { PatientHeaderCard } from './PatientHeaderCard';
import { PatientIntroductionCard } from './PatientIntroductionCard';
import { ClinicalDetailsTabsCard } from './ClinicalDetailsTabsCard';
import { ShareRecordQrModal } from './ShareRecordQrModal';
import { EditProfileModal } from './EditProfileModal';

import './LifetimeMedicalRecord.css';

export function LifetimeMedicalRecord() {
  const { message } = AntApp.useApp();
  const { currentPatient, currentUser, role } = useAppState();
  const [record, setRecord] = useState<LifetimeMedicalRecordData>();
  const [loadedPatientId, setLoadedPatientId] = useState<string>();
  const [error, setError] = useState<string>();
  const [shareOpen, setShareOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const patientId = currentPatient?.id;
  const loading = Boolean(patientId) && loadedPatientId !== patientId;

  const loadRecord = (id: string) => {
    let active = true;
    void getLifetimeMedicalRecord(id)
      .then((result) => {
        if (!active) return;
        setRecord(result);
        setError(undefined);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.warn('Lifetime medical record API status:', cause);
        setError('Không thể tải đầy đủ hồ sơ bệnh án. Vui lòng thử lại.');
      })
      .finally(() => {
        if (active) setLoadedPatientId(id);
      });
    return () => { active = false; };
  };

  useEffect(() => {
    if (!patientId) return;
    return loadRecord(patientId);
  }, [patientId]);

  const handleRecordUpdated = () => {
    if (patientId) loadRecord(patientId);
  };

  const avatarUrl = currentUser.avatarUrl;
  // Chỉ bệnh nhân ở cổng user được sửa thông tin của mình.
  const editProfile = BUILD_PORTAL === 'user' ? () => setEditOpen(true) : undefined;

  if (!currentPatient) {
    return (
      <Alert
        type="info"
        showIcon
        message="Chưa có hồ sơ bệnh nhân"
        description="Tài khoản này chưa được liên kết với hồ sơ bệnh nhân nào."
      />
    );
  }

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = () => {
    void message.info('Hệ thống đang xuất tệp PDF hồ sơ bệnh án...');
  };

  const handleShare = () => {
    if (BUILD_PORTAL === 'user') {
      setShareOpen(true);
      return;
    }
    void message.success('Đã khởi tạo mã chia sẻ hồ sơ an toàn.');
  };

  return (
    <div className="emr-container emr-flat">
      {/* Top Header Action Toolbar */}
      <HeaderToolbar
        nationalHealthId={record?.patient.nationalHealthId}
        synchronizedAt={record?.synchronizedAt}
        onPrint={handlePrint}
        onExportPdf={handleExportPdf}
        onShare={handleShare}
        onEdit={editProfile}
      />

      {error && (
        <Alert
          type="warning"
          showIcon
          message="Thông báo dữ liệu"
          description={error}
          style={{ marginBottom: 16 }}
        />
      )}

      <ShareRecordQrModal open={shareOpen} onClose={() => setShareOpen(false)} patient={currentPatient} />

      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} onSaved={handleRecordUpdated} />

      <Spin spinning={loading}>
        {/* SECTION 1: Master Patient Identity & Safety Stack */}
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col span={24}>
            <PatientHeaderCard patient={currentPatient} record={record} avatarUrl={avatarUrl} />
          </Col>
        </Row>

        {/* SECTION 2: thông tin cơ bản và quan trọng, hiện sẵn */}
        <PatientIntroductionCard
          record={record}
          patientId={currentPatient.id}
          onRecordUpdated={handleRecordUpdated}
          selfProfile={editProfile && currentPatient.profile}
        />

        {/* SECTION 3: xem chi tiết khi cần */}
        <ClinicalDetailsTabsCard
          record={record}
          patientId={currentPatient.id}
          user={{ id: currentUser.id, name: currentUser.name, role }}
        />
      </Spin>
    </div>
  );
}
