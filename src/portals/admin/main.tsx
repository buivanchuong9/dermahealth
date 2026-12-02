import { mountPortal } from '../../shared/mountPortal';
import PortalRoutes from './routes';
import { theme } from './theme';

// Build marker: scripts/verify-portal-build.mjs rejects a bundle that holds the other one.
mountPortal({ marker: 'dh-portal-marker:admin', theme, routes: <PortalRoutes /> });
