import MessageNotifier from '../../features/attention/MessageNotifier';
import { staffSources } from './attentionSources';
import AttentionBridge from '../../features/attention/AttentionBridge';
import IncomingCalls from '../../pages/call/IncomingCalls';
import MeetingDock from '../../pages/meeting/MeetingDock';
import { MeetingSessionProvider } from '../../features/meeting/MeetingSession';
import { useEffect } from 'react';
import { AppStateProvider } from '../../state/AppStateContext';
import { useAppState } from '../../state/useAppState';
import { setPrefOwner } from './groups/prefs';
import AppShell from '../../layouts/AppShell';
import { NavigationContext } from '../../shared/navigation';
import { navigation } from './navigation';

// Đứng trước AppShell để effect của nó chạy trước khi menu đếm tin chưa đọc.
function GroupPrefOwner() {
  const { currentUser } = useAppState();
  useEffect(() => setPrefOwner(currentUser.id), [currentUser.id]);
  return null;
}

export default function Layout() {
  return (
    <NavigationContext.Provider value={navigation}>
      {/* The call sits above AppStateProvider: reloading the app state must not hang up. */}
      <MeetingSessionProvider>
        <AppStateProvider>
          <GroupPrefOwner />
          <AppShell />
          <IncomingCalls />
        <AttentionBridge />
        <MessageNotifier sources={staffSources} />
        </AppStateProvider>
        <MeetingDock />
      </MeetingSessionProvider>
    </NavigationContext.Provider>
  );
}
