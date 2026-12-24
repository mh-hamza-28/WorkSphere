import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useLayoutEffect, useState } from 'react'
import { useAuth } from './context/AuthContext.jsx'
import Navbar from './components/layout/Navbar.jsx'
import Sidebar from './components/layout/Sidebar.jsx'
import Loader from './components/common/Loader.jsx'
import Modal from './components/common/Modal.jsx'

import Landing from './pages/Landing.jsx'
import Login from './pages/auth/Login.jsx'
import Register from './pages/auth/Register.jsx'
import ForgotPassword from './pages/auth/ForgotPassword.jsx'
import ResetPassword from './pages/auth/ResetPassword.jsx'
import VerifyEmail from './pages/auth/VerifyEmail.jsx'

import Dashboard from './pages/Dashboard.jsx'
import Projects from './pages/projects/Projects.jsx'
import ProjectDetails from './pages/projects/ProjectDetails.jsx'
import ProjectLogs from './pages/projects/ProjectLogs.jsx'
import ActivityPage from './pages/Activity.jsx'
import Tasks from './pages/tasks/Tasks.jsx'
import Profile from './pages/Profile.jsx'
import NotFound from './pages/NotFound.jsx'

const themeIds = ['light', 'dark']

const getSavedTheme = () => {
  try {
    const savedTheme = window.localStorage.getItem('worksphere-theme')
    return themeIds.includes(savedTheme) ? savedTheme : themeIds[0]
  } catch {
    return themeIds[0]
  }
}

const ProtectedRoute = () => {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <Loader fullScreen />
  }

  return isAuthenticated
    ? <Outlet />
    : <Navigate to="/login" replace state={{ from: location }} />
}

const PublicRoute = () => {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <Loader fullScreen />
  }

  return !isAuthenticated
    ? <Outlet />
    : <Navigate to={location.state?.from || '/dashboard'} replace />
}

const AppLayout = ({ theme, onThemeChange }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [logoutModalOpen, setLogoutModalOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const { logout } = useAuth()
  const handleSignOut = () => {
    setLogoutModalOpen(true)
  }
  const confirmSignOut = async () => {
    setIsSigningOut(true)
    try {
      await logout()
      setLogoutModalOpen(false)
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className="app-layout">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSignOut={handleSignOut}
      />
      <main className={`main-content ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <Navbar
          onMenuToggle={() => setSidebarOpen(!sidebarOpen)}
          theme={theme}
          onThemeChange={onThemeChange}
        />
        <div className="content-area">
          <Outlet />
        </div>
      </main>
      <Modal
        isOpen={logoutModalOpen}
        onClose={() => {
          if (!isSigningOut) setLogoutModalOpen(false)
        }}
        title="Sign out"
        size="sm"
      >
        <p className="logout-confirmation-message">
          Are you sure you want to log out of your WorkSphere account?
        </p>
        <div className="logout-confirmation-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setLogoutModalOpen(false)}
            disabled={isSigningOut}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={confirmSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? 'Logging out...' : 'Log Out'}
          </button>
        </div>
      </Modal>
    </div>
  )
}

function App() {
  const [theme, setTheme] = useState(getSavedTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem('worksphere-theme', theme)
    } catch {
      // The selected theme still applies for this session when storage is unavailable.
    }
  }, [theme])

  return (
    <Routes>
      <Route path="/" element={<Landing theme={theme} onThemeChange={setTheme} />} />
      
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<Login theme={theme} onThemeChange={setTheme} />} />
        <Route path="/register" element={<Register theme={theme} onThemeChange={setTheme} />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
      </Route>
      <Route path="/verify-email/:token" element={<VerifyEmail />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout theme={theme} onThemeChange={setTheme} />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:projectId" element={<ProjectDetails />} />
          <Route path="/projects/:projectId/logs" element={<ProjectLogs />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App
