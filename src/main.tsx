import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ensureSeed } from './lib/db'
import { startCloud } from './lib/cloud'
import './index.css'

void ensureSeed().then(() => {
  void startCloud()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
