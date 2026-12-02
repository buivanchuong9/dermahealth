import { AppStateProvider } from '../../state/AppStateContext';
import AppShell from '../../layouts/AppShell';
import { NavigationContext } from '../../shared/navigation';
import { navigation } from './navigation';

export default function Layout() {
  return (
    <NavigationContext.Provider value={navigation}>
      <AppStateProvider>
        <AppShell />
      </AppStateProvider>
    </NavigationContext.Provider>
  );
}
