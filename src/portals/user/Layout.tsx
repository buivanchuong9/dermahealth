import MessageNotifier from '../../features/attention/MessageNotifier';
import { patientSources } from './attentionSources';
import AttentionBridge from '../../features/attention/AttentionBridge';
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
        <AttentionBridge />
        <MessageNotifier sources={patientSources} />
      </AppStateProvider>
      <MeetingDock />
    </MeetingSessionProvider>
  );
}
