import { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RoleProtectedRoute } from '../../components/feedback/AccessDenied';
import Layout from './Layout';
import { useAppState } from '../../state/useAppState';

// Routes of the admin portal only. A screen listed here is shipped in the admin build.
const Login = lazy(() => import('../../pages/Login'));
const ActivateAccount = lazy(() => import('../../pages/ActivateAccount'));
const ResetPassword = lazy(() => import('../../pages/ResetPassword'));
const ReceptionCheckIn = lazy(() => import('../../pages/ReceptionCheckIn'));
const ClinicQueue = lazy(() => import('../../pages/ClinicQueue'));
const DoctorPatients = lazy(() => import('../../pages/DoctorPatients'));
const Appointments = lazy(() => import('../../pages/Appointments'));
const AppointmentDetail = lazy(() => import('../../pages/AppointmentDetail'));
const MeetingPage = lazy(() => import('../../pages/meeting/MeetingPage'));
const CallPage = lazy(() => import('../../pages/call/CallPage'));
const SelfSkinAnalysis = lazy(() => import('../../pages/SelfSkinAnalysis'));
const DoctorReview = lazy(() => import('../../pages/DoctorReview'));
const Journey = lazy(() => import('../../pages/Journey'));
const Records = lazy(() => import('../../pages/Records'));
const PatientClinicalWorkspace = lazy(() => import('./patient-record/DoctorPatientRecord'));
const Profile = lazy(() => import('../../pages/Profile'));
const Care = lazy(() => import('../../pages/Care'));
const WorkflowInstancePage = lazy(() => import('../../pages/workflows/WorkflowInstancePage'));
const EncounterWorkflow = lazy(() => import('../../pages/EncounterWorkflow'));
const PatientJourneyDetail = lazy(() => import('../../pages/PatientJourneyDetail'));
const WorkQueue = lazy(() => import('../../pages/WorkQueue'));
const OwnerOperations = lazy(() => import('../../pages/OwnerOperations'));
const StaffManagement = lazy(() => import('../../pages/StaffManagement'));
const PractitionerSchedule = lazy(() => import('../../pages/PractitionerSchedule'));
const Reception = lazy(() => import('../../pages/Reception'));
const QueueStations = lazy(() => import('../../pages/QueueStations'));
const SettingsPage = lazy(() => import('../../pages/SettingsPage'));
const VisitDetail = lazy(() => import('../../pages/visits/VisitDetail'));
const VisitList = lazy(() => import('../../pages/visits/VisitList'));
const ScanVisit = lazy(() => import('../../pages/visits/ScanVisit'));
const ClinicRooms = lazy(() => import('../../pages/visits/ClinicRooms'));
const LabWorklist = lazy(() => import('../../pages/lab/LabWorklist'));
const PharmacyVisits = lazy(() => import('../../pages/pharmacy/PharmacyVisits'));
const ProductOrders = lazy(() => import('../../pages/pharmacy/ProductOrders'));
const Products = lazy(() => import('../../pages/pharmacy/Products'));
const Support = lazy(() => import('../../pages/Support'));
const AdminDashboard = lazy(() => import('./AdminDashboard'));
const InboxPage = lazy(() => import('./inbox/InboxPage'));
const GroupsPage = lazy(() => import('./groups/GroupsPage'));
const SystemLoadPage = lazy(() => import('./load/SystemLoadPage'));

/** Kỹ thuật viên xét nghiệm và dược sĩ không có trang tổng quan: về thẳng nơi làm việc. */
function DashboardEntry() {
  const { role } = useAppState();
  if (role === 'lab_technician') return <Navigate to="/app/lab" replace />;
  if (role === 'pharmacist') return <Navigate to="/app/pharmacy" replace />;
  return (
    <RoleProtectedRoute capability="screen.dashboard" permissions={['module.dashboard.view']} featureName="Tổng quan">
      <AdminDashboard />
    </RoleProtectedRoute>
  );
}

export default function PortalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate-account" element={<ActivateAccount />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/display/queue" element={<ClinicQueue board />} />
      <Route path="/queue-display/:locationId" element={<ClinicQueue board />} />
      <Route path="/queue-display/station/:stationId" element={<ClinicQueue board />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardEntry />} />
        <Route path="patients" element={<RoleProtectedRoute capability="screen.patients" featureName="Danh sách bệnh nhân"><DoctorPatients /></RoleProtectedRoute>} />
        <Route path="appointments" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Lịch hẹn"><Appointments /></RoleProtectedRoute>} />
        <Route path="appointments/:appointmentId" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Chi tiết lịch hẹn"><AppointmentDetail /></RoleProtectedRoute>} />
        <Route path="appointments/:appointmentId/consultation" element={<RoleProtectedRoute capability="screen.consultation" featureName="Chuẩn bị lượt khám"><AppointmentDetail consultation /></RoleProtectedRoute>} />
        <Route path="calls/:callId" element={<RoleProtectedRoute capability="screen.groups" featureName="Cuộc gọi"><CallPage /></RoleProtectedRoute>} />
        <Route path="appointments/:appointmentId/meeting" element={<RoleProtectedRoute capability="screen.meeting" featureName="Khám trực tuyến"><MeetingPage /></RoleProtectedRoute>} />
        <Route path="ai-analysis" element={<RoleProtectedRoute capability="screen.ai-analysis" permissions={['module.ai_analysis.access']} featureName="Phân tích AI"><SelfSkinAnalysis /></RoleProtectedRoute>} />
        <Route path="doctor-review" element={<RoleProtectedRoute capability="screen.doctor-review" permissions={['module.doctor_review.access']} featureName="Xem xét và chẩn đoán"><DoctorReview /></RoleProtectedRoute>} />
        <Route path="journey" element={<RoleProtectedRoute capability="screen.journey" permissions={['module.journey.access']} featureName="Tiến trình khám bệnh"><Journey /></RoleProtectedRoute>} />
        <Route path="records" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bệnh án trọn đời"><Records /></RoleProtectedRoute>} />
        <Route path="patients/:patientId/clinical-workspace" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bàn làm việc lâm sàng"><PatientClinicalWorkspace /></RoleProtectedRoute>} />
        <Route path="profile" element={<RoleProtectedRoute capability="screen.profile" featureName="Hồ sơ cá nhân"><Profile /></RoleProtectedRoute>} />
        <Route path="care" element={<RoleProtectedRoute capability="screen.care" permissions={['module.care.access']} featureName="Chăm sóc sau khám"><Care /></RoleProtectedRoute>} />
        <Route path="workflows/instances/:id" element={<RoleProtectedRoute capability="screen.workflow" featureName="Quy trình đang chạy"><WorkflowInstancePage /></RoleProtectedRoute>} />
        <Route path="workflows/instances/:id/edit" element={<RoleProtectedRoute capability="screen.workflow" featureName="Điều hành quy trình"><WorkflowInstancePage /></RoleProtectedRoute>} />
        <Route path="encounters/:encounterId/workflow" element={<RoleProtectedRoute capability="screen.workflow" featureName="Quy trình lượt khám"><EncounterWorkflow /></RoleProtectedRoute>} />
        <Route path="patient-journey/:encounterId" element={<PatientJourneyDetail />} />
        <Route path="work-queue" element={<RoleProtectedRoute capability="screen.work-queue" permissions={['module.work_queue.access']} featureName="Hàng đợi công việc"><WorkQueue /></RoleProtectedRoute>} />
        <Route path="owner" element={<RoleProtectedRoute capability="screen.owner" permissions={['module.owner.access']} featureName="Owner Control Center"><OwnerOperations /></RoleProtectedRoute>} />
        <Route path="staff" element={<RoleProtectedRoute capability="screen.staff" permissions={['module.staff.access']} featureName="Quản lý nhân sự"><StaffManagement /></RoleProtectedRoute>} />
        <Route path="practitioner-schedule" element={<RoleProtectedRoute capability="screen.practitioner-schedule" permissions={['module.practitioner_schedule.access']} featureName="Lịch làm việc bác sĩ"><PractitionerSchedule /></RoleProtectedRoute>} />
        <Route path="reception/qr-check-in" element={<RoleProtectedRoute capability="screen.reception" permissions={['module.checkin.access']} featureName="Check-in QR tại lễ tân"><ReceptionCheckIn /></RoleProtectedRoute>} />
        <Route path="reception" element={<RoleProtectedRoute capability="screen.reception" permissions={['module.reception.access']} featureName="Trung tâm lễ tân"><Reception /></RoleProtectedRoute>} />
        <Route path="reception/queue" element={<RoleProtectedRoute capability="screen.reception" permissions={['module.reception.access']} featureName="Hàng đợi lễ tân"><ClinicQueue /></RoleProtectedRoute>} />
        <Route path="queue" element={<RoleProtectedRoute capability="screen.queue" permissions={['module.queue.access']} featureName="Điều phối hàng đợi"><ClinicQueue /></RoleProtectedRoute>} />
        <Route path="queue/stations" element={<RoleProtectedRoute capability="screen.queue" permissions={['module.queue.access']} featureName="Trạm phục vụ"><QueueStations /></RoleProtectedRoute>} />
        <Route path="clinic-queue" element={<RoleProtectedRoute capability="screen.queue" permissions={['module.queue.access']} featureName="Điều phối hàng đợi"><ClinicQueue /></RoleProtectedRoute>} />
        <Route path="inbox" element={<RoleProtectedRoute capability="screen.inbox" featureName="Hộp thư bệnh nhân"><InboxPage /></RoleProtectedRoute>} />
        <Route path="groups" element={<RoleProtectedRoute capability="screen.groups" featureName="Nhóm nội bộ"><GroupsPage /></RoleProtectedRoute>} />
        <Route path="visits/:appointmentId" element={<RoleProtectedRoute capability="screen.visits" featureName="Tiến trình khám bệnh"><VisitDetail /></RoleProtectedRoute>} />
        <Route path="visits/scan" element={<RoleProtectedRoute capability="screen.visits" featureName="Quét QR phiếu khám"><ScanVisit /></RoleProtectedRoute>} />
        <Route path="visits" element={<RoleProtectedRoute capability="screen.visits" featureName="Lượt khám trong ngày"><VisitList /></RoleProtectedRoute>} />
        <Route path="clinic-rooms" element={<RoleProtectedRoute capability="screen.clinic-rooms" featureName="Phòng khám và ca trực"><ClinicRooms /></RoleProtectedRoute>} />
        <Route path="lab" element={<RoleProtectedRoute capability="screen.lab" featureName="Phòng xét nghiệm"><LabWorklist /></RoleProtectedRoute>} />
        <Route path="pharmacy" element={<RoleProtectedRoute capability="screen.pharmacy" featureName="Phiếu khám và gợi ý"><PharmacyVisits /></RoleProtectedRoute>} />
        <Route path="pharmacy/orders" element={<RoleProtectedRoute capability="screen.pharmacy" featureName="Đơn đặt online"><ProductOrders /></RoleProtectedRoute>} />
        <Route path="pharmacy/products" element={<RoleProtectedRoute capability="screen.pharmacy" featureName="Sản phẩm và quầy thuốc"><Products /></RoleProtectedRoute>} />
        <Route path="system-load" element={<RoleProtectedRoute capability="screen.system-load" featureName="Tải hệ thống"><SystemLoadPage /></RoleProtectedRoute>} />
        <Route path="settings" element={<RoleProtectedRoute capability="screen.settings" permissions={['module.settings.access']} featureName="Cài đặt"><SettingsPage /></RoleProtectedRoute>} />
        <Route path="support" element={<RoleProtectedRoute capability="screen.support" permissions={['module.support.access']} featureName="Hỗ trợ"><Support /></RoleProtectedRoute>} />
      </Route>
    </Routes>
  );
}
