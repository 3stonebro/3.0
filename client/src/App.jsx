import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home.jsx'
import MvrvPage from './pages/MvrvPage.jsx'
import WmaPage from './pages/WmaPage.jsx'
import FngPage from './pages/FngPage.jsx'

function TrimSlash() {
  const { pathname, search, hash } = useLocation()
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return <Navigate to={`${pathname.replace(/\/+$/, '')}${search}${hash}`} replace />
  }
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <TrimSlash />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/mvrv" element={<MvrvPage />} />
        <Route path="/200wma" element={<WmaPage />} />
        <Route path="/fng" element={<FngPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
