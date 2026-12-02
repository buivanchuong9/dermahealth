import { useAppState } from '../state/useAppState';
import { can, type Capability } from './capabilities';
import { requireBuildPortal } from './buildPortal';

/** True when the active role holds the capability. Use it to hide or disable an action;
 * the backend still decides whether the request is allowed. */
export function useCan(capability: Capability): boolean {
  const { role, currentUser } = useAppState();
  return can(role, capability, requireBuildPortal(), currentUser?.demoFullAccess);
}
