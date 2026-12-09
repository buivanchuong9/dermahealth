import IncomingCalls from '../../pages/call/IncomingCalls';
import MeetingDock from '../../pages/meeting/MeetingDock';
import { MeetingSessionProvider } from '../../features/meeting/MeetingSession';
import { AppStateProvider } from '../../state/AppStateContext';
import PatientShell from './PatientShell';

// Cổng bệnh nhân dùng khung giao diện riêng, không dùng AppShell của nhân viên.
export default function Layout() {
  return (
    // The call sits above AppStateProvider: reloading the app state must not hang up.
    <MeetingSessionProvider>
      <AppStateProvider>
        <PatientShell />
        <IncomingCalls />
      </AppStateProvider>
      <MeetingDock />
    </MeetingSessionProvider>
  );
}
