import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/main.scss'
import App from './App.tsx'
import { BUILD_PORTAL } from './security/buildPortal.ts'
import { purgeLegacySensitiveStorage } from './security/purgeLegacySensitiveStorage.ts'

purgeLegacySensitiveStorage()

const root = createRoot(document.getElementById('root')!)

if (BUILD_PORTAL) {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
} else {
  // A build without a valid portal flag must not start: it would not know which screens to expose.
  root.render(<p style={{ padding: 24 }}>Cấu hình bản build không hợp lệ (thiếu VITE_PORTAL).</p>)
}
