import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider, App as AntApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { antdTheme } from './theme/antdTheme';
import { AppStateProvider } from './state/AppStateContext';
import { AppErrorBoundary } from './layouts/AppErrorBoundary';
import { FullPageLoadingFallback } from './layouts/RouteFallback';
import AppShell from './layouts/AppShell';
import { GlobalErrorListener } from './components/feedback/GlobalErrorListener';
import { BUILD_PORTAL } from './security/buildPortal';
import { GlobalEmpty } from './components/feedback/ProfessionalEmpty';
import { RoleProtectedRoute } from './components/feedback/AccessDenied';


// Phân tách router cấp trang
const Login = lazy(() => import('./pages/Login'));
const ActivateAccount = lazy(() => import('./pages/ActivateAccount'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Register = lazy(() => import('./pages/Register')); // Đăng ký đã được tách riêng
const DashboardEntry = lazy(() => import('./pages/DashboardEntry'));
const DoctorPatients = lazy(() => import('./pages/DoctorPatients'));
const Appointments = lazy(() => import('./pages/Appointments'));
const AIAnalysis = lazy(() => import('./pages/AIAnalysis'));
const DoctorReview = lazy(() => import('./pages/DoctorReview'));
const Journey = lazy(() => import('./pages/Journey'));
const Records = lazy(() => import('./pages/Records'));
const Profile = lazy(() => import('./pages/Profile'));
const Progress = lazy(() => import('./pages/Progress'));
const Care = lazy(() => import('./pages/Care'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const Support = lazy(() => import('./pages/Support'));
const WorkflowInstancePage = lazy(() => import('./pages/workflows/WorkflowInstancePage'));
const WorkQueue = lazy(() => import('./pages/WorkQueue'));
const KioskCheckIn = lazy(() => import('./pages/KioskCheckIn'));
const KioskResult = lazy(() => import('./pages/KioskResult'));
const WalkInQueue = lazy(() => import('./pages/WalkInQueue'));
const ClinicQueue = lazy(() => import('./pages/ClinicQueue'));
const AppointmentDetail = lazy(() => import('./pages/AppointmentDetail'));
const Reception = lazy(() => import('./pages/Reception'));
const QueueStations = lazy(() => import('./pages/QueueStations'));
const PatientJourneyDetail = lazy(() => import('./pages/PatientJourneyDetail'));
const EncounterWorkflow = lazy(() => import('./pages/EncounterWorkflow'));
const OwnerOperations = lazy(() => import('./pages/OwnerOperations'));
const StaffManagement = lazy(() => import('./pages/StaffManagement'));
const PractitionerSchedule = lazy(() => import('./pages/PractitionerSchedule'));
const PatientClinicalWorkspace = lazy(() => import('./pages/PatientClinicalWorkspace'));

const IS_USER_PORTAL = BUILD_PORTAL === 'user';
const IS_ADMIN_PORTAL = BUILD_PORTAL === 'admin';

export default function App() {
  return (
    <ConfigProvider theme={antdTheme} locale={viVN} renderEmpty={(componentName) => <GlobalEmpty componentName={componentName} />}>
      <AntApp>
        <GlobalErrorListener />
        <AppErrorBoundary>
          <BrowserRouter>
            <Suspense fallback={<FullPageLoadingFallback />}>
              <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<Login />} />
                {/* Both builds: the emailed one-time links land here. */}
                <Route path="/activate-account" element={<ActivateAccount />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                {/* User build only: patient self-service. */}
                {IS_USER_PORTAL && <Route path="/register" element={<Register />} />}
                {IS_USER_PORTAL && <Route path="/queue/join" element={<WalkInQueue />} />}
                {/* Admin build only: clinic devices and staff displays. */}
                {IS_ADMIN_PORTAL && <Route path="/kiosk/check-in" element={<KioskCheckIn />} />}
                {IS_ADMIN_PORTAL && <Route path="/kiosk/check-in/result" element={<KioskResult />} />}
                {IS_ADMIN_PORTAL && <Route path="/display/queue" element={<ClinicQueue board />} />}
                {IS_ADMIN_PORTAL && <Route path="/queue-display/:locationId" element={<ClinicQueue board />} />}
                {IS_ADMIN_PORTAL && <Route path="/queue-display/station/:stationId" element={<ClinicQueue board />} />}
                <Route path="*" element={<Navigate to="/login" replace />} />
                <Route
                  path="/app"
                  element={
                    <AppStateProvider>
                      <AppShell />
                    </AppStateProvider>
                  }
                >
                  <Route index element={<Navigate to="/app/dashboard" replace />} />
                  <Route path="dashboard" element={<RoleProtectedRoute capability="screen.dashboard" permissions={['module.dashboard.view']} featureName="Tổng quan"><DashboardEntry /></RoleProtectedRoute>} />
                  <Route path="patients" element={<RoleProtectedRoute capability="screen.patients" featureName="Danh sách bệnh nhân"><DoctorPatients /></RoleProtectedRoute>} />
                  <Route path="appointments" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Lịch hẹn"><Appointments /></RoleProtectedRoute>} />
                  <Route path="appointments/:appointmentId" element={<RoleProtectedRoute capability="screen.appointments" permissions={['module.appointments.access']} featureName="Chi tiết lịch hẹn"><AppointmentDetail /></RoleProtectedRoute>} />
                  <Route path="appointments/:appointmentId/consultation" element={<RoleProtectedRoute capability="screen.consultation" featureName="Chuẩn bị lượt khám"><AppointmentDetail consultation /></RoleProtectedRoute>} />
                  <Route path="ai-analysis" element={<RoleProtectedRoute capability="screen.ai-analysis" permissions={['module.ai_analysis.access']} featureName="Phân tích AI"><AIAnalysis /></RoleProtectedRoute>} />
                  <Route path="doctor-review" element={<RoleProtectedRoute capability="screen.doctor-review" permissions={['module.doctor_review.access']} featureName="Xem xét và chẩn đoán"><DoctorReview /></RoleProtectedRoute>} />
                  <Route path="journey" element={<RoleProtectedRoute capability="screen.journey" permissions={['module.journey.access']} featureName="Tiến trình khám bệnh"><Journey /></RoleProtectedRoute>} />
                  <Route path="records" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bệnh án trọn đời"><Records /></RoleProtectedRoute>} />
                  <Route path="patients/:patientId/clinical-workspace" element={<RoleProtectedRoute capability="screen.records" permissions={['module.records.access']} featureName="Bàn làm việc lâm sàng"><PatientClinicalWorkspace /></RoleProtectedRoute>} />
                  <Route path="profile" element={<RoleProtectedRoute capability="screen.profile" featureName="Hồ sơ cá nhân"><Profile /></RoleProtectedRoute>} />
                  <Route path="progress" element={<RoleProtectedRoute capability="screen.progress" permissions={['module.progress.access']} featureName="Theo dõi tiến triển"><Progress /></RoleProtectedRoute>} />
                  <Route path="care" element={<RoleProtectedRoute capability="screen.care" permissions={['module.care.access']} featureName="Chăm sóc sau khám"><Care /></RoleProtectedRoute>} />
                  <Route path="workflows/instances/:id" element={<RoleProtectedRoute capability="screen.workflow" featureName="Quy trình đang chạy"><WorkflowInstancePage /></RoleProtectedRoute>} />
                  <Route path="workflows/instances/:id/edit" element={<RoleProtectedRoute capability="screen.workflow" featureName="Điều hành quy trình"><WorkflowInstancePage /></RoleProtectedRoute>} />
                  <Route path="encounters/:encounterId/workflow" element={<RoleProtectedRoute capability="screen.workflow" featureName="Quy trình lượt khám"><EncounterWorkflow /></RoleProtectedRoute>} />
                  <Route path="patient-journey/:encounterId" element={<PatientJourneyDetail />} />
                  <Route path="work-queue" element={<RoleProtectedRoute capability="screen.work-queue" permissions={['module.work_queue.access']} featureName="Hàng đợi công việc"><WorkQueue /></RoleProtectedRoute>} />
                  <Route path="owner" element={<RoleProtectedRoute capability="screen.owner" permissions={['module.owner.access']} featureName="Owner Control Center"><OwnerOperations /></RoleProtectedRoute>} />
                  <Route path="staff" element={<RoleProtectedRoute capability="screen.staff" permissions={['module.staff.access']} featureName="Quản lý nhân sự"><StaffManagement /></RoleProtectedRoute>} />
                  <Route path="practitioner-schedule" element={<RoleProtectedRoute capability="screen.practitioner-schedule" permissions={['module.practitioner_schedule.access']} featureName="Lịch làm việc bác sĩ"><PractitionerSchedule /></RoleProtectedRoute>} />
                  <Route path="reception/qr-check-in" element={<RoleProtectedRoute capability="screen.reception" permissions={['module.checkin.access']} featureName="Check-in QR tại lễ tân"><KioskCheckIn reception /></RoleProtectedRoute>} />
                  <Route path="reception" element={<RoleProtectedRoute capability="screen.reception" permissions={['module.reception.access']} featureName="Trung tâm lễ tân"><Reception /></RoleProtectedRoute>} />
                  <Route path="reception/queue" element={<RoleProtectedRoute capability="screen.reception" featureName="Hàng đợi lễ tân"><ClinicQueue /></RoleProtectedRoute>} />
                  <Route path="queue" element={<RoleProtectedRoute capability="screen.queue" featureName="Điều phối hàng đợi"><ClinicQueue /></RoleProtectedRoute>} />
                  <Route path="queue/stations" element={<RoleProtectedRoute capability="screen.queue" featureName="Trạm phục vụ"><QueueStations /></RoleProtectedRoute>} />
                  <Route path="clinic-queue" element={<RoleProtectedRoute capability="screen.queue" permissions={['module.queue.access']} featureName="Điều phối hàng đợi"><ClinicQueue /></RoleProtectedRoute>} />
                  <Route path="settings" element={<RoleProtectedRoute capability="screen.settings" permissions={['module.settings.access']} featureName="Cài đặt"><SettingsPage /></RoleProtectedRoute>} />
                  <Route path="support" element={<RoleProtectedRoute capability="screen.support" permissions={['module.support.access']} featureName="Hỗ trợ"><Support /></RoleProtectedRoute>} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AppErrorBoundary>
      </AntApp>
    </ConfigProvider>
  );
}
