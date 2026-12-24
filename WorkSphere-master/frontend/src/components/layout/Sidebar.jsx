import { NavLink } from 'react-router-dom'
import { LayoutDashboard, FolderKanban, CheckSquare, UserCircle, Activity, LifeBuoy, LogOut, X } from 'lucide-react'
import BrandLogo from '../common/BrandLogo.jsx'
import './Sidebar.css'

const Sidebar = ({ isOpen, onClose, onSignOut }) => {
  const menuItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { path: '/projects', icon: FolderKanban, label: 'Projects' },
    { path: '/tasks', icon: CheckSquare, label: 'Tasks' },
    { path: '/profile', icon: UserCircle, label: 'Profile' },
    { path: '/activity', icon: Activity, label: 'Activity Log' },
  ]

  return (
    <>
      <aside className={`sidebar ${isOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <div className="sidebar-logo">
              <BrandLogo className="sidebar-logo-image" />
            </div>
            <div className="sidebar-brand-copy">
              <span className="sidebar-title">WorkSphere</span>
            </div>
          </div>
          <button className="sidebar-close" onClick={onClose}>
            <X size={24} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              title={item.label}
              data-tooltip={item.label}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              onClick={() => onClose()}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
          <a
            href="mailto:workspheremanagement@gmail.com"
            className="sidebar-link"
            title="Help & Support"
            data-tooltip="Help & Support"
            onClick={onClose}
          >
            <LifeBuoy size={20} />
            <span>Help &amp; Support</span>
          </a>
          <button
            type="button"
            className="sidebar-link sidebar-signout"
            onClick={onSignOut}
            title="Sign Out"
            data-tooltip="Sign Out"
          >
            <LogOut size={20} />
            <span>Sign Out</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <p className="sidebar-copyright"> 2024 WorkSphere</p>
        </div>
      </aside>

      {isOpen && <div className="sidebar-overlay" onClick={onClose} />}
    </>
  )
}

export default Sidebar
