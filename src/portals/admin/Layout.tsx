import IncomingCalls from '../../pages/call/IncomingCalls';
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
      <AppStateProvider>
        <GroupPrefOwner />
        <AppShell />
        <IncomingCalls />
      </AppStateProvider>
    </NavigationContext.Provider>
  );
}
