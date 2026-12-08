import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// mkcert-generated (see README/.certs) so the dev origin is HTTPS — the
// backend's production frontend-origin whitelist rejects plain HTTP origins
// outright (env.validation.ts), so http://localhost:5173 can never be
// trusted there. Run `mkcert -install` once, then:
//   mkdir -p .certs && mkcert -key-file .certs/localhost-key.pem -cert-file .certs/localhost.pem localhost 127.0.0.1 ::1
const httpsKey = '.certs/localhost-key.pem'
const httpsCert = '.certs/localhost.pem'
const hasLocalCert = existsSync(httpsKey) && existsSync(httpsCert)

const PORTALS = ['user', 'admin'] as const
type Portal = (typeof PORTALS)[number]

/** The portal is the Vite mode and nothing else: no default, no env override. */
function portalFromMode(mode: string): Portal {
  if ((PORTALS as readonly string[]).includes(mode)) return mode as Portal
  throw new Error(
    `Portal is missing or invalid: got mode "${mode}". Use --mode user or --mode admin ` +
      '(npm run build:user | build:admin | dev:user | dev:admin).',
  )
}

function gitSha(): string {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return process.env.GITHUB_SHA || 'unknown'
  }
}

/**
 * Lets the browser reach the video server. The build adds exactly one host to
 * connect-src, and none when the variable is unset. The web server's own CSP
 * header must allow the same host.
 */
function allowVideoServer(html: string, liveKitUrl: string | undefined): string {
  if (!liveKitUrl) return html
  const match = /^(wss?):\/\/([a-z0-9.-]+(?::\d+)?)\/?$/i.exec(liveKitUrl)
  if (!match) throw new Error('VITE_LIVEKIT_URL must be a plain ws:// or wss:// address.')
  const [, scheme, host] = match
  const sources = `${scheme}://${host} ${scheme === 'wss' ? 'https' : 'http'}://${host}`
  if (!html.includes("connect-src 'self';")) throw new Error('index.html connect-src has changed.')
  return html.replace("connect-src 'self';", `connect-src 'self' ${sources};`)
}

/** Picks the portal entry and stamps the build so it can be told apart from the other one. */
function portalIdentity(portal: Portal, liveKitUrl: string | undefined): Plugin {
  return {
    name: 'portal-identity',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('/src/portals/__PORTAL__/main.tsx')) {
          throw new Error('index.html no longer holds the portal entry placeholder.')
        }
        return {
          html: allowVideoServer(html, liveKitUrl).replace('__PORTAL__', portal),
          tags: [{ tag: 'meta', attrs: { name: 'app-portal', content: portal }, injectTo: 'head' }],
        }
      },
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'portal.json',
        source: JSON.stringify({ portal, gitSha: gitSha(), builtAt: new Date().toISOString() }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const portal = portalFromMode(mode)
  const env = loadEnv(mode, process.cwd(), '')
  // Development talks to a backend on this machine. Another server is only ever reached
  // because VITE_DEV_API_PROXY_TARGET names it.
  const apiProxyTarget = env.VITE_DEV_API_PROXY_TARGET || 'http://localhost:3000'
  const target = new URL(apiProxyTarget)
  const targetIsLocal = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
  if (command === 'serve' && !targetIsLocal) {
    console.warn(`\n[dev] /api is proxied to a REMOTE server: ${target.origin}\n`)
  }
  // The API picks the portal from the request Origin. In dev the proxy must present the
  // origin of the portal being served; locally that is the dev server of that portal.
  const portalOrigin =
    env.VITE_DEV_PORTAL_ORIGIN ||
    (targetIsLocal ? `http://localhost:${portal === 'admin' ? 5174 : 5173}` : target.origin)

  return {
    plugins: [react(), portalIdentity(portal, env.VITE_LIVEKIT_URL)],
    define: { __APP_PORTAL__: JSON.stringify(portal) },
    build: { outDir: `dist-${portal}` },
    server: {
      https: hasLocalCert
        ? { key: readFileSync(httpsKey), cert: readFileSync(httpsCert) }
        : undefined,
      proxy: {
        '/api': {
          // Keep browser requests same-origin in development.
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
