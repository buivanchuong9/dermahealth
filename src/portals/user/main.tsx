import { mountPortal } from '../../shared/mountPortal';
import PortalRoutes from './routes';
import { theme } from './theme';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/500.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import './typography.css';

// Build marker: scripts/verify-portal-build.mjs rejects a bundle that holds the other one.
mountPortal({ marker: 'dh-portal-marker:user', theme, routes: <PortalRoutes /> });
