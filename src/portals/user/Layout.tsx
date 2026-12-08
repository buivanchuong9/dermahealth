import IncomingCalls from '../../pages/call/IncomingCalls';
import { AppStateProvider } from '../../state/AppStateContext';
import PatientShell from './PatientShell';

// Cổng bệnh nhân dùng khung giao diện riêng, không dùng AppShell của nhân viên.
export default function Layout() {
  return (
    <AppStateProvider>
      <PatientShell />
      <IncomingCalls />
    </AppStateProvider>
  );
}
