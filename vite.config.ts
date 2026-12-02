import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// mkcert-generated (see README/.certs) so the dev origin is HTTPS — the
// backend's production frontend-origin whitelist rejects plain HTTP origins
// outright (env.validation.ts), so http://localhost:5173 can never be
// trusted there. Run `mkcert -install` once, then:
//   mkdir -p .certs && mkcert -key-file .certs/localhost-key.pem -cert-file .certs/localhost.pem localhost 127.0.0.1 ::1
const httpsKey = '.certs/localhost-key.pem'
const httpsCert = '.certs/localhost.pem'
const hasLocalCert = existsSync(httpsKey) && existsSync(httpsCert)

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget =
    env.VITE_DEV_API_PROXY_TARGET || 'https://dermahealth.fitdnu.id.vn'
  // The API picks the portal from the request Origin. In dev the proxy must present the
  // origin of the portal being served, so run the admin build with the admin portal origin.
  const portalOrigin = env.VITE_DEV_PORTAL_ORIGIN || new URL(apiProxyTarget).origin

  return {
    plugins: [react()],
    server: {
      https: hasLocalCert
        ? { key: readFileSync(httpsKey), cert: readFileSync(httpsCert) }
        : undefined,
      proxy: {
        '/api': {
          // Keep browser requests same-origin in development; override this
          // target with a local backend when needed.
          target: apiProxyTarget,
          changeOrigin: true,
          secure: false,
          cookieDomainRewrite: '',
          // Backend's CsrfOriginGuard rejects Origins that aren't whitelisted.
          // changeOrigin only rewrites Host, so present the backend's own
          // origin instead of https://localhost:5173.
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const origin = portalOrigin
              if (proxyReq.getHeader('origin')) proxyReq.setHeader('origin', origin)
              if (proxyReq.getHeader('referer')) proxyReq.setHeader('referer', `${origin}/`)
            })
          },
        },
      },
    },
  }
})
