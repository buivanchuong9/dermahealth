# Two portals: user (patients) and admin (staff)

## How a build gets its portal
- The Vite **mode** is the portal: `user` or `admin`. Anything else stops the build with an error. There is no default and no environment override.
- `vite.config.ts` picks the entry `src/portals/<portal>/main.tsx`, writes to `dist-<portal>/`, sets the constant `__APP_PORTAL__`, adds `<meta name="app-portal">` and emits `portal.json` (portal, git sha, build time).
- At startup the app compares the constant, the meta tag and the entry marker. If they differ it shows an error screen and starts nothing.

## Commands
| Need | Command |
|---|---|
| Dev | `npm run dev:user` (5173) · `npm run dev:admin` (5174) |
| Build one | `npm run build:user` · `npm run build:admin` |
| Build both | `npm run build` (same as `build:all`) |
| Preview | `npm run preview:user` · `npm run preview:admin` |
| Check an output | `node scripts/verify-portal-build.mjs dist-user user` |

`npm run build` builds **both** rather than failing: one command stays safe, and no output is ever ambiguous (`dist/` no longer exists). `npm run dev` fails and asks for a portal.

Dev against a local API: put `VITE_DEV_API_PROXY_TARGET` and `VITE_DEV_PORTAL_ORIGIN` in `.env.user.local` / `.env.admin.local`. Without them the dev proxy targets production.

## Layout
```
src/portals/user/    main.tsx  routes.tsx  Layout.tsx  navigation.ts  theme.ts
src/portals/admin/   the same, plus AdminDashboard.tsx, StaffDashboard.tsx
src/shared/          mountPortal.tsx  navigation.ts (types)  portalAgreement.ts
src/security/        capabilities.ts: the ONLY authorisation map of the UI
```
Rules (checked by `npm run check:boundaries`, run by `test` and every build): a portal may not import the other portal; nothing outside `src/portals` may import a portal.

## Add a screen to one portal
1. Create it inside `src/portals/<portal>/` (or in `src/pages/` only if both portals will use it).
2. If it needs a new capability, add it to `src/security/capabilities.ts` and its test.
3. Register the route in `src/portals/<portal>/routes.tsx` inside `RoleProtectedRoute`.
4. Add the menu item in `src/portals/<portal>/navigation.ts` with the same capability.
5. For a staff-only screen in `src/pages/`, add its chunk name to `ONLY_IN.admin` in `scripts/verify-portal-build.mjs`.

## Add a shared component
Put it in `src/shared/` (or `src/components/`). It must not import from `src/portals`. If its behaviour differs per portal, take that as a prop or a context provided by the portal's layout.

## How CI and deploy verify
CI (also on pull requests) runs the tests, builds both portals and verifies each output. Two deploy jobs, **user** and **admin**, run `scripts/deploy/deploy-frontend.sh` with `PORTAL` set; each replaces only its own folder and carries the other over. If one fails, the other may still go live, so the two portals can briefly run different commits: re-run the failed job. The script it refuses a wrong or stale artifact before touching anything, releases both folders behind one symlink, checks that each host serves its own build, and rolls back otherwise. `scripts/deploy/deploy.test.mjs` runs both server scripts in a sandbox.

## Server layout and the one-time switch
A release holds `user/` and `admin/`; nginx picks the folder by host through `map $host $portal_dir`. **Before the first merge**, run on the server, from a checkout of this branch:

```sh
bash scripts/deploy/switch-to-portal-layout.sh           # dry run, shows the nginx diff
bash scripts/deploy/switch-to-portal-layout.sh --apply   # backs up nginx.conf, restores it on any failure
```

It changes nothing visitors see: both folders start as copies of the running release.

## What remains
- `src/pages`, `src/components`, `src/layouts`, `src/state`, `src/api`, `src/domain` are still a common pool; move portal-specific files into their portal over time.
- Screens used by both (appointments, records, journey, profile, settings, care, AI analysis, patient workspace) still branch on role internally, so some staff code can still reach the user build inside them. The verify script only detects whole staff screens and admin menu items.
- `Login` still shows the register link on the admin portal (the route does not exist there).
- `domain/core/permission.ts` and `role.ts` name staff features and are in both bundles.
- Both themes are currently the same.
