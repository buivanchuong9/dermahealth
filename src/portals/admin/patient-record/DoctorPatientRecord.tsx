// Hồ sơ bệnh nhân phía bác sĩ, dùng đúng các thẻ của "Hồ sơ trọn đời" bên bệnh nhân (chỉ xem).
// Muốn quay lại giao diện cũ thì đổi lại dòng import trong src/portals/admin/routes.tsx.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert, Button, Card, Col, ConfigProvider, Empty, Input, Modal, Row, Select, Skeleton, Space, Table, Tabs, Tag, Typography,
} from 'antd';
import { ArrowLeft,Camera, Clock, Eye, Printer, Search, ShieldCheck, Stethoscope, UserCheck } from 'lucide-react';
import {
  getLifetimeMedicalRecord,
  type LifetimeMedicalRecord,
  type LifetimeRecordEvent,
  type LifetimeRecordEventType,
} from '../../../api/lifetimeMedicalRecord';
import { getClinicalSummary, type ClinicalSummary } from '../../../api/doctor';
import { ENCOUNTER_STATUS_LABEL } from '../../../domain/core/enums';
import { doctorName, recordStatusLabel } from '../../../domain/medicalLabels';
import { useAppState } from '../../../state/useAppState';
import { LesionGalleryCard } from '../../../components/medical-record/LesionGalleryCard';
import { MedicationHistory } from '../../../components/medical-record/MedicationHistory';
import { PatientHeaderCard } from '../../../components/medical-record/PatientHeaderCard';
import { PatientIntroductionCard } from '../../../components/medical-record/PatientIntroductionCard';
import { TreatmentRegimenCard } from '../../../components/medical-record/TreatmentRegimenCard';
import { VitalsSection } from './PatientReportedSections';
// Cùng font chữ với hồ sơ bên cổng bệnh nhân, chỉ áp dụng cho trang này.
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/500.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import '../../../components/medical-record/LifetimeMedicalRecord.css';
import './DoctorPatientRecord.css';

const DermaTimeline = lazy(() =>
  import('../../../components/medical-record/DermaTimeline').then((module) => ({
    default: module.DermaTimeline,
  })),
);

const { Title, Text } = Typography;

const RECORD_THEME = {
  token: {
    fontFamily: "'Source Sans 3', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    fontSize: 15,
    colorTextBase: '#111111',
    colorTextSecondary: '#3f3f46',
    colorTextTertiary: '#5f6368',
  },
};

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const EVENT_LABEL: Record<LifetimeRecordEventType, string> = {
  encounter: 'Lượt khám',
  diagnosis: 'Chẩn đoán',
  procedure: 'Thủ thuật',
  prescription: 'Đơn thuốc',
  laboratory: 'Xét nghiệm',
  imaging: 'Chẩn đoán hình ảnh',
  vaccination: 'Tiêm chủng',
  allergy: 'Dị ứng',
  document: 'Tài liệu',
  care_plan: 'Kế hoạch chăm sóc',
};

/** Gộp nhiều nguồn, mỗi tên chỉ hiện một lần; nguồn sau bổ sung giá trị còn thiếu. */
const mergeByName = (...lists: { display: string; code?: string | null; value?: string | null }[][]) => {
  const merged = new Map<string, { id: string; display: string; code?: string | null; value?: string | null }>();
  lists.flat().forEach(({ display, code, value }) => {
    const key = display.trim().toLocaleLowerCase('vi');
    const seen = merged.get(key);
    merged.set(key, { id: key, display: seen?.display ?? display, code: seen?.code || code, value: seen?.value || value });
  });
  return [...merged.values()];
};

function SectionCard({ icon, title, extra, children }: { icon: React.ReactNode; title: string; extra?: React.ReactNode; children: React.ReactNode }) {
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
      extra={extra}
    >
      {children}
    </Card>
  );
}

export default function DoctorPatientRecord() {
  const navigate = useNavigate();
  const { patientId } = useParams<{ patientId: string }>();
  const { currentPatient, currentUser, role } = useAppState();
  const effectivePatientId = patientId ?? currentPatient?.id ?? '';
  const isDoctor = role === 'doctor';
  // Xem giao diện với dữ liệu mẫu: thêm ?demo=1 vào địa chỉ (chỉ bản chạy local).
  const [searchParams] = useSearchParams();
  const isDemo = import.meta.env.DEV && searchParams.has('demo');
  const [demo, setDemo] = useState<typeof import('./demoData')>();
  useEffect(() => {
    if (import.meta.env.DEV && isDemo) void import('./demoData').then(setDemo);
  }, [isDemo]);
  const [loadedRecord, setRecord] = useState<LifetimeMedicalRecord>();
  const [loading, setLoading] = useState(() => Boolean(effectivePatientId));
  const [error, setError] = useState<string>();
  const [visit, setVisit] = useState<{ id: string; data?: ClinicalSummary; error?: string }>();
  const [eventType, setEventType] = useState<LifetimeRecordEventType | 'all'>('all');
  const [sourceOrganizationId, setSourceOrganizationId] = useState('all');
  const [eventSearch, setEventSearch] = useState('');
  const [compareImageIds, setCompareImageIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [vitalsOpen, setVitalsOpen] = useState(false);

  useEffect(() => {
    if (!effectivePatientId || isDemo) return;
    let active = true;
    getLifetimeMedicalRecord(effectivePatientId)
      .then((value) => { if (active) setRecord(value); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Không tải được hồ sơ lâm sàng.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [effectivePatientId, isDemo]);

  // Tóm tắt trước khám chỉ dành cho bác sĩ.
  useEffect(() => {
    if (!isDoctor || !effectivePatientId || isDemo) return;
    let active = true;
    getClinicalSummary(effectivePatientId)
      .then((data) => { if (active) setVisit({ id: effectivePatientId, data }); })
      .catch((cause: unknown) => {
        if (active) setVisit({ id: effectivePatientId, error: cause instanceof Error ? cause.message : 'Không tải được tóm tắt lâm sàng.' });
      });
    return () => { active = false; };
  }, [isDoctor, effectivePatientId, isDemo]);

  const record = isDemo ? demo?.demoRecord : loadedRecord;

  const sortedEvents = useMemo(
    () => [...(record?.events ?? [])].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [record?.events],
  );
  const sourceOptions = useMemo(() => {
    const organizations = new Map<string, string>();
    sortedEvents.forEach((event) => {
      if (event.source.organizationId) {
        organizations.set(event.source.organizationId, event.source.organizationName || 'Đơn vị y tế');
      }
    });
    return [...organizations.entries()].map(([value, label]) => ({ value, label }));
  }, [sortedEvents]);

  const visibleEvents = useMemo(() => {
    const search = eventSearch.trim().toLocaleLowerCase('vi');
    return sortedEvents.filter((event) => {
      if (eventType !== 'all' && event.type !== eventType) return false;
      if (sourceOrganizationId !== 'all' && event.source.organizationId !== sourceOrganizationId) return false;
      if (!search) return true;
      return [
        event.title,
        event.summary,
        event.practitionerName,
        event.source.organizationName,
        event.source.facilityName,
        ...event.diagnoses.map((item) => item.display),
        ...event.medications.map((item) => item.display),
      ].filter(Boolean).join(' ').toLocaleLowerCase('vi').includes(search);
    });
  }, [eventSearch, eventType, sortedEvents, sourceOrganizationId]);

  const clinicalImages = useMemo(
    () => sortedEvents.flatMap((event) =>
      event.documents
        .filter((document) => document.contentType?.startsWith('image/') && document.downloadUrl)
        .map((document) => ({
          ...document,
          occurredAt: event.occurredAt,
          sourceLabel: event.source.facilityName || event.source.organizationName,
        })),
    ).slice(0, 12),
    [sortedEvents],
  );
  const compareImages = clinicalImages.filter((image) => compareImageIds.includes(image.id));

  const preVisit = isDoctor && visit?.id === effectivePatientId ? visit : undefined;
  const visitData = isDemo ? demo?.demoSummary : preVisit?.data;
  const summary = record?.summary;
  const livePatient = currentPatient?.id === effectivePatientId ? currentPatient : undefined;
  // API không trả ảnh đại diện của người khác, chỉ có của chính tài khoản đang đăng nhập.
  const avatarUrl = livePatient ? currentUser?.avatarUrl : undefined;

  // Gộp tóm tắt trước khám vào thẻ đầu trang: vẫn thấy dị ứng, thuốc khi không xem được hồ sơ trọn đời.
  const lastDiagnosis = visitData?.lastDiagnosis;
  const headerRecord = (record || visitData) && ({
    ...record,
    patient: record?.patient ?? { id: effectivePatientId },
    summary: {
      ...summary,
      allergies: mergeByName(
        summary?.allergies ?? [],
        (visitData?.allergies ?? []).map((a) => ({ display: a.substance, value: a.severity })),
      ),
      activeConditions: mergeByName(
        summary?.activeConditions ?? [],
        lastDiagnosis ? [{ display: lastDiagnosis.name, code: lastDiagnosis.code }] : [],
      ),
      currentMedications: mergeByName(
        summary?.currentMedications ?? [],
        (visitData?.activeMedications ?? []).map((m) => ({ display: m.name, value: m.dose })),
      ),
    },
  } as LifetimeMedicalRecord);

  const careTeam = [...new Set(sortedEvents.map((event) => event.practitionerName).filter(Boolean))]
    .map((name) => doctorName(name!));
  const lastVisit = visitData?.lastEncounters[0]?.createdAt;
  const doctorRows = [
    ...(visitData
      ? [{
          label: 'Cần theo dõi',
          value: `${visitData.activeLesions ?? '—'} tổn thương · ${visitData.pendingAiReviews ?? '—'} AI chờ review`
            + (lastVisit ? ` · khám gần nhất ${formatDate(lastVisit)}` : ''),
        }]
      : []),
    ...(careTeam.length ? [{ label: 'Bác sĩ điều trị', value: careTeam.join(', ') }] : []),
  ];

  const labs = sortedEvents.flatMap((event) =>
    (event.results.length > 0 ? event.results : event.orders).map((item, index) => ({
      ...item,
      key: `${event.id}-${item.id || index}`,
      occurredAt: event.occurredAt,
    })),
  );
  const unverifiedEventCount = sortedEvents.filter((event) => !event.provenance.lastVerifiedAt).length;
  const statusText = (status?: string | null) =>
    status ? (ENCOUNTER_STATUS_LABEL as Record<string, string>)[status] ?? status : null;

  const timeline = (
    <SectionCard
      icon={<Clock size={17} className="emr-card-header__icon" />}
      title="Dòng thời gian khám chữa bệnh"
      extra={(
        <Text type="secondary">
          {visibleEvents.length}/{sortedEvents.length} sự kiện
          {unverifiedEventCount > 0 && ` · ${unverifiedEventCount} chưa đối soát`}
        </Text>
      )}
    >
      <div className="dpr-filters">
        <Input
          allowClear
          prefix={<Search size={14} />}
          placeholder="Tìm chẩn đoán, thuốc, bác sĩ..."
          value={eventSearch}
          onChange={(event) => setEventSearch(event.target.value)}
        />
        <Select
          value={eventType}
          onChange={setEventType}
          options={[{ value: 'all', label: 'Mọi loại sự kiện' }, ...Object.entries(EVENT_LABEL).map(([value, label]) => ({ value, label }))]}
        />
        <Select
          value={sourceOrganizationId}
          onChange={setSourceOrganizationId}
          options={[{ value: 'all', label: 'Mọi đơn vị CSYT' }, ...sourceOptions]}
        />
      </div>
      <Table<LifetimeRecordEvent>
        className="emr-table"
        pagination={false}
        rowKey="id"
        dataSource={visibleEvents}
        scroll={{ x: 720, y: 420 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có sự kiện phù hợp" /> }}
        expandable={{
          expandedRowRender: (event) => (
            <div className="dpr-event-more">
              <div>{EVENT_LABEL[event.type]}{statusText(event.status) ? ` · ${statusText(event.status)}` : ''}</div>
              {event.summary && <div>{event.summary}</div>}
              {([
                ['Chẩn đoán', event.diagnoses],
                ['Thuốc', event.medications],
                ['Chỉ định', event.orders],
                ['Kết quả', event.results],
                ['Thủ thuật', event.procedures],
              ] as const).map(([label, items]) => items.length > 0 && (
                <div key={label}>
                  {label}: {items.map((item) => [item.display, item.value, item.note].filter(Boolean).join(' - ')).join('; ')}
                </div>
              ))}
              {event.documents.length > 0 && (
                <div>
                  Tài liệu:{' '}
                  {event.documents.map((document) => (
                    <a key={document.id} className="dpr-doc" href={document.downloadUrl ?? undefined} target="_blank" rel="noreferrer">
                      {document.title}
                    </a>
                  ))}
                </div>
              )}
              <Text type="secondary" style={{ fontSize: 13 }}>
                Nguồn: {event.provenance.sourceSystem || event.source.system || 'Hệ thống CSYT'}
                {event.provenance.sourceRecordId ? ` · Mã bản ghi: ${event.provenance.sourceRecordId}` : ''}
                {event.provenance.lastVerifiedAt ? ` · Đối soát ngày ${formatDate(event.provenance.lastVerifiedAt)}` : ' · Chưa đối soát nguồn'}
              </Text>
            </div>
          ),
        }}
        columns={[
          { title: 'Thời gian', width: 130, render: (_, event) => formatDate(event.occurredAt) },
          { title: 'Nội dung', dataIndex: 'title' },
          { title: 'Cơ sở', width: 260, render: (_, event) => event.source.facilityName || event.source.organizationName || '—' },
          { title: 'Bác sĩ', width: 210, render: (_, event) => (event.practitionerName ? doctorName(event.practitionerName) : '—') },
        ]}
      />
    </SectionCard>
  );

  const images = (
    <SectionCard
      icon={<Camera size={17} className="emr-card-header__icon" />}
      title="Ảnh lâm sàng"
      extra={clinicalImages.length > 1 && (
        <Button size="small" disabled={compareImages.length !== 2} icon={<Eye size={13} />} onClick={() => setCompareOpen(true)}>
          Đối chiếu ({compareImageIds.length}/2)
        </Button>
      )}
    >
      {clinicalImages.length ? (
        <div className="dpr-images">
          {clinicalImages.map((image) => {
            const selected = compareImageIds.includes(image.id);
            return (
              <figure key={image.id} className={selected ? 'is-selected' : undefined}>
                <img src={image.downloadUrl!} alt={image.title} />
                <figcaption>
                  <Text>{image.title}</Text>
                  <Text type="secondary">{formatDate(image.occurredAt)}</Text>
                  <Button
                    size="small"
                    type={selected ? 'primary' : 'default'}
                    disabled={compareImageIds.length >= 2 && !selected}
                    onClick={() => setCompareImageIds((ids) => (selected ? ids.filter((id) => id !== image.id) : [...ids, image.id]))}
                  >
                    {selected ? 'Đã chọn' : 'Chọn đối chiếu'}
                  </Button>
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có ảnh tổn thương" />
      )}
    </SectionCard>
  );

  const medicationHistory = (section: 'prescriptions' | 'reminders') => (
    <MedicationHistory
      patientId={effectivePatientId}
      readOnly
      section={section}
      sample={isDemo ? demo?.demoMedicationHistory : undefined}
    />
  );

  return (
    <ConfigProvider theme={RECORD_THEME}>
      <div className="emr-container emr-flat dpr">
        <div className="emr-header-toolbar">
          <Space wrap>
            <Button className="emr-action-btn" icon={<ArrowLeft size={16} className="emr-btn-icon" />} onClick={() => navigate(-1)}>
              Quay lại hồ sơ
            </Button>
            <Button className="emr-action-btn" icon={<Printer size={16} className="emr-btn-icon" />} onClick={() => window.print()}>
              In tóm tắt 360°
            </Button>
            {(isDoctor || role === 'medical_administrator') && (
              <Button className="emr-action-btn" icon={<Stethoscope size={16} className="emr-btn-icon" />} onClick={() => navigate('/app/records')}>
                Cập nhật đợt khám mới
              </Button>
            )}
          </Space>
          <div className="emr-header-toolbar__info">
            {record?.patient.nationalHealthId && (
              <Tag className="emr-status-tag" icon={<ShieldCheck size={14} className="emr-tag-icon" />}>
                VNeID: {record.patient.nationalHealthId}
              </Tag>
            )}
            {record?.synchronizedAt && (
              <Tag className="emr-status-tag" icon={<UserCheck size={14} className="emr-tag-icon" />}>
                Đồng bộ: {new Date(record.synchronizedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}
              </Tag>
            )}
          </div>
        </div>

        {error && <Alert type="warning" showIcon message={error} style={{ marginBottom: 16 }} />}
        {preVisit?.error && <Alert type="error" showIcon message={`Không tải được tóm tắt trước khi khám: ${preVisit.error}`} style={{ marginBottom: 16 }} />}
        {isDemo && <Alert type="warning" showIcon message="Đang xem DỮ LIỆU MẪU, không phải hồ sơ bệnh nhân thật." style={{ marginBottom: 16 }} />}

        <Skeleton loading={isDemo ? !demo : loading} active paragraph={{ rows: 8 }}>
          <div className="dpr-header">
            <PatientHeaderCard patient={livePatient} record={headerRecord} avatarUrl={avatarUrl} extraRows={doctorRows} />
          </div>

          {record && (
            <PatientIntroductionCard
              record={record}
              patientId={effectivePatientId}
              readOnly
              title="Thông tin lâm sàng"
              leftExtra={(
                <div className="dpr-extra">
                  <Button type="link" className="dpr-link" onClick={() => setVitalsOpen(true)}>Xem lịch sử đo sinh hiệu</Button>
                  {isDoctor && <div className="dpr-reminders">{medicationHistory('reminders')}</div>}
                </div>
              )}
              rightExtra={(
                <div className="dpr-extra">
                  <Text strong style={{ fontSize: 13 }}>Kết quả cận lâm sàng</Text>
                  {labs.length ? (
                    <Table
                      className="emr-table"
                      size="small"
                      pagination={false}
                      rowKey="key"
                      dataSource={labs}
                      scroll={{ y: 260 }}
                      columns={[
                        { title: 'Ngày', width: 105, render: (_, item) => formatDate(item.occurredAt) },
                        { title: 'Xét nghiệm / Chỉ định', render: (_, item) => (item.code ? `${item.display} [${item.code}]` : item.display) },
                        { title: 'Kết quả', render: (_, item) => item.value || <Text type="secondary">Chưa có kết quả</Text> },
                        { title: 'Trạng thái', width: 150, render: (_, item) => (item.status ? recordStatusLabel(item.status) : '—') },
                      ]}
                    />
                  ) : (
                    <div><Text type="secondary">Chưa có chỉ định cận lâm sàng trong hồ sơ</Text></div>
                  )}
                </div>
              )}
            />
          )}

          <Tabs
            className="emr-pill-tabs"
            // forceRender: nội dung có sẵn để bản in đủ các phần, không chỉ tab đang mở.
            items={[
              { key: 'timeline', label: 'Dòng thời gian', forceRender: true, children: timeline },
              {
                key: 'treatment',
                label: 'Điều trị & thuốc',
                forceRender: true,
                children: (
                  <Row gutter={[16, 16]}>
                    {record && <Col xs={24} lg={12}><TreatmentRegimenCard record={record} /></Col>}
                    {isDoctor && effectivePatientId && <Col xs={24} lg={12}>{medicationHistory('prescriptions')}</Col>}
                  </Row>
                ),
              },
              {
                key: 'derma-timeline',
                label: 'Tiến triển tổn thương',
                children: (
                  <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
                    <DermaTimeline patientId={effectivePatientId} user={{ id: currentUser.id, name: currentUser.name, role }} />
                  </Suspense>
                ),
              },
              {
                key: 'documents',
                label: 'Ảnh & tài liệu',
                forceRender: true,
                children: (
                  <Row gutter={[16, 16]}>
                    <Col xs={24} lg={12}>{images}</Col>
                    {record && <Col xs={24} lg={12}><LesionGalleryCard record={record} /></Col>}
                  </Row>
                ),
              },
            ]}
          />
          {record && <div className="dpr-print-only"><VitalsSection record={record} /></div>}
        </Skeleton>

        <Modal title="Lịch sử đo" open={vitalsOpen} onCancel={() => setVitalsOpen(false)} footer={null} width={720}>
          {record && <VitalsSection record={record} />}
        </Modal>

        <Modal
          title="Đối chiếu ảnh lâm sàng"
          open={compareOpen}
          onCancel={() => setCompareOpen(false)}
          footer={<Button onClick={() => setCompareOpen(false)}>Đóng đối chiếu</Button>}
          width={960}
        >
          <Row gutter={[16, 16]}>
            {compareImages.map((image) => (
              <Col xs={24} md={12} key={image.id}>
                <img src={image.downloadUrl!} alt={image.title} style={{ width: '100%', height: 380, objectFit: 'contain', background: '#0f172a' }} />
                <Text style={{ display: 'block', marginTop: 8 }}>{image.title}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>{formatDate(image.occurredAt)} · {image.sourceLabel}</Text>
              </Col>
            ))}
          </Row>
        </Modal>
      </div>
    </ConfigProvider>
  );
}
