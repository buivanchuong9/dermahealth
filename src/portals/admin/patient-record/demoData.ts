// Dữ liệu mẫu để xem giao diện khi hồ sơ đầy. Chỉ nạp ở bản chạy local (?demo=1),
// không gửi gì lên server.
import type { ClinicalSummary } from '../../../api/doctor';
import type { LifetimeMedicalRecord, LifetimeRecordEvent } from '../../../api/lifetimeMedicalRecord';

const picture = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><rect width="320" height="220" fill="#e3c3ae"/><ellipse cx="160" cy="110" rx="70" ry="48" fill="${color}"/></svg>`,
  )}`;

const clinic = { organizationId: 'o1', organizationName: 'DermaHealth', facilityName: 'DermaHealth - Cơ sở chính' };
const hospital = { organizationId: 'o2', organizationName: 'Bệnh viện Da liễu Trung ương', facilityName: 'Bệnh viện Da liễu Trung ương' };

const event = (
  id: string,
  date: string,
  type: LifetimeRecordEvent['type'],
  title: string,
  extra: Partial<LifetimeRecordEvent> = {},
): LifetimeRecordEvent => ({
  id,
  occurredAt: `${date}T09:15:00`,
  type,
  title,
  status: type === 'encounter' ? 'closed' : null,
  practitionerName: 'BS Vũ Thị Mai Lan',
  source: clinic,
  diagnoses: [],
  medications: [],
  orders: [],
  results: [],
  procedures: [],
  documents: [],
  provenance: { sourceRecordId: `MAU-${id}`, sourceSystem: 'EMR', lastVerifiedAt: null },
  ...extra,
});

const psoriasis = { id: 'd1', display: 'Vảy nến thể mảng', code: 'L40.0', note: 'Khuỷu tay hai bên và da đầu' };
const gel = { id: 'm1', display: 'Calcipotriol/Betamethasone gel', value: 'Bôi 1 lần/ngày', status: 'active' };
const cetirizine = { id: 'm2', display: 'Cetirizine 10 mg', value: '1 viên buổi tối', status: 'active' };
const photo = (id: string, title: string, color: string) => ({ id, title, contentType: 'image/svg+xml', downloadUrl: picture(color) });

export const demoRecord: LifetimeMedicalRecord = {
  patient: {
    id: 'demo', code: 'BN-MẪU', name: 'Nguyễn Thị Dữ Liệu Mẫu', dob: '1988-04-17', gender: 'female', bloodType: 'O+',
    phone: '0900000000', email: 'benhnhan.mau@example.com', address: '12 Đường Mẫu, Phường Phú Lãm, Hà Đông, Hà Nội',
    nationalHealthId: 'VN-MAU-001', heightCm: 160, weightKg: 58,
  },
  summary: {
    encounterCount: 7, organizationCount: 2, facilityCount: 2, lastRecordedAt: '2026-12-02T09:15:00',
    activeConditions: [psoriasis, { id: 'c2', display: 'Viêm da tiếp xúc dị ứng', code: 'L23.9' }],
    allergies: [{ id: 'a1', display: 'Penicillin', value: 'severe' }, { id: 'a2', display: 'Tôm', value: 'moderate' }],
    currentMedications: [gel, cetirizine, { id: 'm3', display: 'Kem dưỡng ẩm Urea 10%' }],
    allergyKnowledgeState: { state: 'known_allergies' },
  },
  allergies: [
    { id: 'a1', substance: 'Penicillin', category: 'medication', severity: 'severe', reaction: 'Mề đay, khó thở', verificationStatus: 'clinician_verified', active: true, recordedAt: '2026-03-10', sourceType: 'clinical_assessment', organizationId: 'o1' },
    { id: 'a2', substance: 'Tôm', category: 'food', severity: 'moderate', reaction: 'Ngứa, nổi mẩn', verificationStatus: 'patient_reported', active: true, recordedAt: '2026-05-02', sourceType: 'patient_reported', organizationId: 'o1' },
  ],
  vitals: [
    ['height_cm', 160, 'cm'], ['weight_kg', 58, 'kg'], ['bmi', 22.7, ''], ['systolic_bp', 118, 'mmHg'],
    ['diastolic_bp', 76, 'mmHg'], ['heart_rate', 74, 'lần/phút'], ['temperature_c', 36.7, '°C'],
  ].map(([type, value, unit], index) => ({
    id: `v${index}`, type: String(type), value: Number(value), unit: String(unit), observedAt: '2026-12-02T08:50:00',
    recordedAt: '2026-12-02T08:50:00', sourceType: 'clinical_measurement', organizationId: 'o1',
  })),
  narrative: {
    chiefComplaint: 'Mảng đỏ bong vảy ở hai khuỷu tay tái phát 3 tuần, ngứa nhiều về đêm.',
    currentSymptoms: 'Ngứa, bong vảy trắng, da đầu có gàu dày; không đau khớp.',
    medicalHistory: 'Vảy nến phát hiện năm 2022, đã điều trị bôi tại chỗ nhiều đợt. Không đái tháo đường, không tăng huyết áp.',
    familyHistory: 'Bố mắc vảy nến.',
    surgicalHistory: 'Mổ ruột thừa năm 2015.',
    lifestyle: 'Thức khuya, căng thẳng công việc, không hút thuốc.',
    occupation: 'Nhân viên văn phòng',
    vaccinationNotes: 'Tiêm cúm tháng 10/2026.',
    isPatientProvided: true,
    updatedAt: '2026-12-02T08:30:00',
  },
  problemList: [
    { id: 'p1', conditionName: 'Vảy nến thể mảng', conditionCode: 'L40.0', status: 'active', severity: 'moderate', onsetDate: '2022-06-01', note: 'Tái phát theo mùa', addedByUserId: 'u', addedAt: '2026-03-10' },
    { id: 'p2', conditionName: 'Mụn trứng cá', conditionCode: 'L70.0', status: 'resolved', onsetDate: '2019-01-01', addedByUserId: 'u', addedAt: '2026-03-10' },
  ],
  currentMedications: [
    { id: 'cm1', medicationName: 'Calcipotriol/Betamethasone gel', dosage: 'Lớp mỏng', frequency: '1 lần/ngày', startedAt: '2026-11-04', active: true, addedByUserId: 'u', addedAt: '2026-11-04' },
    { id: 'cm2', medicationName: 'Cetirizine 10 mg', dosage: '1 viên', frequency: 'Buổi tối', startedAt: '2026-11-04', active: true, addedByUserId: 'u', addedAt: '2026-11-04' },
  ],
  events: [
    event('e1', '2026-12-02', 'encounter', 'Tái khám Da liễu', {
      summary: 'Tổn thương giảm khoảng 40% diện tích so với lần trước, còn ngứa nhẹ. Tiếp tục phác đồ, hẹn tái khám sau 4 tuần.',
      diagnoses: [psoriasis], medications: [gel, cetirizine],
      documents: [photo('f1', 'Khuỷu tay trái - lần 3', '#d98c7a'), photo('f2', 'Khuỷu tay phải - lần 3', '#cf8f80')],
    }),
    event('e2', '2026-12-02', 'prescription', 'Đơn thuốc', { medications: [gel, cetirizine] }),
    event('e3', '2026-11-18', 'laboratory', 'Xét nghiệm trước điều trị', {
      results: [
        { id: 'r1', display: 'Soi nấm da', code: 'XN-NAM', value: 'Âm tính', status: 'final' },
        { id: 'r2', display: 'Men gan ALT', code: 'XN-ALT', value: '28 U/L', status: 'final' },
        { id: 'r3', display: 'Sinh thiết da', code: 'GPB-01', value: null, status: 'pending' },
      ],
    }),
    event('e4', '2026-11-04', 'encounter', 'Khám chuyên khoa Da liễu', {
      diagnoses: [psoriasis], medications: [gel],
      documents: [photo('f3', 'Khuỷu tay trái - lần 1', '#b9493a'), { id: 'f4', title: 'ket-qua-kham.pdf', contentType: 'application/pdf', downloadUrl: '#' }],
    }),
    event('e5', '2026-08-21', 'encounter', 'Khám dị ứng', {
      source: hospital, practitionerName: 'ThS.BS Trần Văn Mẫu',
      diagnoses: [{ id: 'd2', display: 'Viêm da tiếp xúc dị ứng', code: 'L23.9' }],
      provenance: { sourceRecordId: 'MAU-BV-881', sourceSystem: 'HIS', lastVerifiedAt: '2026-08-25' },
    }),
    event('e6', '2026-05-02', 'procedure', 'Chiếu UVB dải hẹp (đợt 1)', { source: hospital }),
    event('e7', '2026-03-10', 'vaccination', 'Tiêm vắc xin viêm gan B'),
  ],
  page: 1,
  limit: 20,
  total: 7,
  synchronizedAt: '2026-12-08T08:00:00',
};

export const demoSummary: ClinicalSummary = {
  allergies: [{ substance: 'Penicillin', severity: 'severe' }],
  activeMedications: [{ name: 'Cetirizine 10 mg', dose: '1 viên buổi tối' }],
  lastDiagnosis: { name: 'Vảy nến thể mảng', code: 'L40.0', confirmedAt: '2026-12-02' },
  lastEncounters: [{ id: 'e1', createdAt: '2026-12-02', status: 'closed', department: 'Da liễu' }],
  activeLesions: 3,
  pendingAiReviews: 1,
};

export const demoMedicationHistory = {
  prescriptions: ['2026-12-02', '2026-11-04'].map((date, index) => ({
    id: `rx${index}`,
    issuedAt: `${date}T09:30:00`,
    medications: [
      { name: 'Calcipotriol/Betamethasone gel', dosage: 'Lớp mỏng', frequency: '1 lần/ngày', duration: '4 tuần' },
      { name: 'Cetirizine 10 mg', dosage: '1 viên', frequency: 'Buổi tối', duration: '14 ngày' },
    ],
  })),
  reminders: [
    {
      id: 'n1', patientId: 'demo', medicationName: 'Calcipotriol/Betamethasone gel', takenAt: null, createdAt: '2026-12-02',
      schedule: { startDate: '2026-12-02', endDate: '2026-12-30', times: ['21:00'] },
    },
  ],
};
