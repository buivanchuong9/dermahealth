import { createContext, useContext } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Capability } from '../security/capabilities';

export interface NavItem {
  key: string;
  label: string;
  /** Nhãn ngắn cho thanh tab điện thoại. */
  short?: string;
  icon: LucideIcon;
  capability?: Capability;
  permissions?: string[];
  children?: NavItem[];
  /** Count for the red badge beside the item. Must be a stable function. */
  unread?: () => Promise<number>;
}

/** The menu of one portal. Each portal supplies its own, so the other's labels are never bundled. */
export interface PortalNavigation {
  main: NavItem[];
  bottom: NavItem[];
}

export const NavigationContext = createContext<PortalNavigation | null>(null);

export function usePortalNavigation(): PortalNavigation {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error('A portal layout must provide its navigation.');
  return navigation;
}
