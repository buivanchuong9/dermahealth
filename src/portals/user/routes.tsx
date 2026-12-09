import { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RoleProtectedRoute } from '../../components/feedback/AccessDenied';
import Layout from './Layout';
import AppointmentRedirect from '../../components/routing/AppointmentRedirect';

// Routes of the user portal only. A screen listed here is shipped in the user build.
const ClinicOverview = lazy(() => import('./clinic/ClinicOverview'));
const PublicClinic = lazy(() => import('./clinic/PublicClinic'));
const Login = lazy(() => import('../../pages/Login'));
const ActivateAccount = lazy(() => import('../../pages/ActivateAccount'));
const ResetPassword = lazy(() => import('../../pages/ResetPassword'));
const Register = lazy(() => import('../../pages/Register'));
const WalkInQueue = lazy(() => import('../../pages/WalkInQueue'));
const Appointments = lazy(() => import('../../pages/Appointments'));
const MeetingPage = lazy(() => import('../../pages/meeting/MeetingPage'));
const CallPage = lazy(() => import('../../pages/call/CallPage'));
const SelfSkinAnalysis = lazy(() => import('../../pages/SelfSkinAnalysis'));
const Journey = lazy(() => import('../../pages/Journey'));
const Records = lazy(() => import('../../pages/Records'));
const PatientClinicalWorkspace = lazy(() => import('../../pages/PatientClinicalWorkspace'));
const Profile = lazy(() => import('../../pages/Profile'));
const Progress = lazy(() => import('../../pages/Progress'));
const Care = lazy(() => import('../../pages/Care'));
const PatientJourneyDetail = lazy(() => import('../../pages/PatientJourneyDetail'));
const SettingsPage = lazy(() => import('../../pages/SettingsPage'));
const Store = lazy(() => import('../../pages/store/Store'));
const VisitDetail = lazy(() => import('../../pages/visits/VisitDetail'));
const Support = lazy(() => import('../../pages/Support'));
const Dashboard = lazy(() => import('../../pages/Dashboard'));
const MessagesPage = lazy(() => import('./messages/MessagesPage'));

export default function PortalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PublicClinic />} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate-account" element={<ActivateAccount />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/register" element={<Register />} />
      <Route path="/queue/join" element={<WalkInQueue />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<Navigate to="/app/clinic" replace />} />
        <Route path="clinic" element={<ClinicOverview />} />
        <Route path="dashboard" element={<RoleProtectedRoute capability="screen.dashboard" permissions={['module.dashboard.view']} featureName="Tổng quan"><Dashboard /></RoleProtectedRoute>} />
        <Route path="appointments" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Lịch hẹn"><Appointments view="book" /></RoleProtectedRoute>} />
        <Route path="appointments/history" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Lịch sử lịch hẹn"><Appointments view="history" /></RoleProtectedRoute>} />
        <Route path="appointments/:appointmentId" element={<AppointmentRedirect to={(id) => `/app/journey?visit=${id}`} />} />
        <Route path="appointments/:appointmentId/consultation" element={<AppointmentRedirect to={(id) => `/app/journey?visit=${id}`} />} />
        <Route path="calls/:callId" element={<RoleProtectedRoute capability="screen.messages" featureName="Cuộc gọi"><CallPage /></RoleProtectedRoute>} />
        <Route path="appointments/:appointmentId/meeting" element={<RoleProtectedRoute capability="screen.meeting" featureName="Khám trực tuyến"><MeetingPage /></RoleProtectedRoute>} />
        <Route path="ai-analysis" element={<RoleProtectedRoute capability="screen.ai-analysis" permissions={['module.ai_analysis.access']} featureName="Phân tích AI"><SelfSkinAnalysis /></RoleProtectedRoute>} />
        <Route path="store" element={<RoleProtectedRoute capability="screen.store" featureName="Cửa hàng"><Store /></RoleProtectedRoute>} />
        <Route path="journey" element={<RoleProtectedRoute capability="screen.journey" permissions={['module.journey.access']} featureName="Tiến trình khám bệnh"><Journey /></RoleProtectedRoute>} />
        <Route path="records" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bệnh án trọn đời"><Records /></RoleProtectedRoute>} />
        <Route path="patients/:patientId/clinical-workspace" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bàn làm việc lâm sàng"><PatientClinicalWorkspace /></RoleProtectedRoute>} />
        <Route path="profile" element={<RoleProtectedRoute capability="screen.profile" featureName="Hồ sơ cá nhân"><Profile /></RoleProtectedRoute>} />
        <Route path="progress" element={<RoleProtectedRoute capability="screen.progress" permissions={['module.progress.access']} featureName="Theo dõi tiến triển"><Progress /></RoleProtectedRoute>} />
        <Route path="care" element={<RoleProtectedRoute capability="screen.care" permissions={['module.care.access']} featureName="Chăm sóc sau khám"><Care /></RoleProtectedRoute>} />
        <Route path="patient-journey/:encounterId" element={<PatientJourneyDetail />} />
        <Route path="messages" element={<RoleProtectedRoute capability="screen.messages" featureName="Tin nhắn"><MessagesPage /></RoleProtectedRoute>} />
        <Route path="visits/:appointmentId" element={<RoleProtectedRoute capability="screen.visits" featureName="Tiến trình khám bệnh"><VisitDetail /></RoleProtectedRoute>} />
        <Route path="settings" element={<RoleProtectedRoute capability="screen.settings" permissions={['module.settings.access']} featureName="Cài đặt"><SettingsPage /></RoleProtectedRoute>} />
        <Route path="support" element={<RoleProtectedRoute capability="screen.support" permissions={['module.support.access']} featureName="Hỗ trợ"><Support chatPath="/app/messages" /></RoleProtectedRoute>} />
      </Route>
    </Routes>
  );
}
