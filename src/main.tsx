import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// import App from './App.tsx'
import OSI from './components/osi-main.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OSI />
  </StrictMode>,
)
