import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from '../routes/app-router'
import '../styles/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Application root element is missing')

createRoot(root).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
