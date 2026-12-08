// A developer's machine must not send requests to a deployed server by accident.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { loadConfigFromFile } from 'vite'

const file = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url))

/** The real dev-server config. An empty variable also hides any local .env value. */
async function devProxy(mode, target = '') {
  process.env.VITE_DEV_API_PROXY_TARGET = target
  process.env.VITE_DEV_PORTAL_ORIGIN = ''
  const loaded = await loadConfigFromFile({ command: 'serve', mode }, file('vite.config.ts'), file(''), 'silent')
  const proxy = loaded.config.server.proxy['/api']
  let origin
  proxy.configure({
    on: (_event, handler) =>
      handler({ getHeader: () => 'x', setHeader: (name, value) => name === 'origin' && (origin = value) }),
  })
  return { target: proxy.target, origin }
}

test('without configuration each portal talks to the backend on this machine', async () => {
  assert.deepEqual(await devProxy('user'), { target: 'http://localhost:3000', origin: 'http://localhost:5173' })
  assert.deepEqual(await devProxy('admin'), { target: 'http://localhost:3000', origin: 'http://localhost:5174' })
})

test('another server is reached only when it is named', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  assert.deepEqual(await devProxy('user', 'https://staging.example.test/'), {
    target: 'https://staging.example.test/',
    origin: 'https://staging.example.test',
  })
  assert.match(warn.mock.calls[0].arguments[0], /REMOTE/)
})

test('the example environment points at this machine', () => {
  const example = readFileSync(file('.env.example'), 'utf8')
  assert.match(example, /^VITE_DEV_API_PROXY_TARGET=http:\/\/localhost:3000$/m)
  assert.doesNotMatch(example, /fitdnu/)
})
