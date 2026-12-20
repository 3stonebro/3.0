import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import '../../public/shared/styles.css'
import '../../public/shared/home.css'
import '../../public/200wma/styles.css'
import '../../public/fng/styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
