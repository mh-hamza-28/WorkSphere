import { Bell, LogOut, Menu, Palette } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { useNotifications } from '../../hooks/useNotifications.js'
import './Navbar.css'

const themes = [
  { value: 'nordic-slate', label: 'Nordic Slate' },
  { value: 'warm-alabaster', label: 'Warm Alabaster & Forest' },
  { value: 'midnight-obsidian', label: 'Midnight Obsidian' },
]

const Navbar = ({ onMenuToggle, theme, onThemeChange }) => {
  const { user, logout, isAuthenticated } = useAuth()
  const [panelOpen, setPanelOpen] = useState(false)
  const { notifications, unreadCount, loading, markRead, markAllRead, respondToInvite } = useNotifications(isAuthenticated)
  const navigate = useNavigate()

  useEffect(() => {
    if (!panelOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setPanelOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [panelOpen])

  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to log out?')) return
    await logout()
  }

  const getInitial = () => {
    const source = user?.fullname || user?.fullName || user?.username || user?.email || 'U'
    return source.charAt(0).toUpperCase()
  }

  const displayName = user?.fullname || user?.fullName || user?.username

  const handleNotificationClick = async (notification) => {
    if (!notification.read) await markRead(notification._id)
  }

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <button className="menu-toggle" onClick={onMenuToggle} aria-label="Open navigation menu">
          <Menu size={24} />
        </button>
        <div className="navbar-brand" onClick={() => navigate('/dashboard')} style={{ cursor: 'pointer' }}>
          <div className="navbar-logo">
            <span className="logo-icon">W</span>
          </div>
          <span className="navbar-title">WorkSphere</span>
        </div>
      </div>

      <div className="navbar-right">
        <label className="theme-control">
          <Palette size={17} aria-hidden="true" />
          <span className="visually-hidden">Color theme</span>
          <select
            value={theme}
            onChange={(event) => onThemeChange(event.target.value)}
            aria-label="Color theme"
            title="Choose color theme"
          >
            {themes.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <div className="notification-wrap">
          <button
            type="button"
            className={`navbar-btn ${unreadCount > 0 ? 'has-notification' : ''}`}
            onClick={() => {
              setPanelOpen((open) => !open)
              markAllRead()
            }}
            title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            aria-expanded={panelOpen}
            aria-controls="notification-panel"
          >
            <Bell size={20} />
          </button>

          {panelOpen && (
            <section className="notification-panel" id="notification-panel" aria-label="Notifications">
              <div className="notification-header">
                <div className="notification-heading">
                  <span className="notification-heading-icon"><Bell size={17} aria-hidden="true" /></span>
                  <span>Notifications</span>
                </div>
                {unreadCount > 0 && <span className="notification-count">{unreadCount} new</span>}
              </div>
              <div className="notification-list">
                {loading && <div className="notification-empty" role="status">Loading notifications…</div>}
                {!loading && notifications.length === 0 && (
                  <div className="notification-empty">
                    <span className="notification-empty-icon"><Bell size={20} aria-hidden="true" /></span>
                    <strong>You’re all caught up</strong>
                    <span>No notifications yet</span>
                  </div>
                )}
                {!loading && notifications.map((notification) => (
                  <article
                    key={notification._id}
                    className={`notification-item ${notification.read ? '' : 'unread'}`}
                  >
                    <button
                      type="button"
                      className="notification-content"
                      onClick={() => handleNotificationClick(notification)}
                      aria-label={`${notification.read ? '' : 'Unread: '}${notification.title}`}
                    >
                      <div className="notification-topline">
                        <span className="notification-title">{notification.title}</span>
                        {!notification.read && <span className="new-dot" aria-label="Unread" />}
                      </div>
                      <p>{notification.message}</p>
                      <div className="notification-meta">
                        {notification.project?.name && <span>{notification.project.name}</span>}
                        <span>{formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}</span>
                      </div>
                      {notification.targetUser && (
                        <div className="notification-meta notification-target">
                          <span>
                            {notification.targetUser.fullname || notification.targetUser.username}
                          </span>
                          <span>{notification.targetUser.email}</span>
                        </div>
                      )}
                    </button>
                    {(notification.type === 'project_invite' || notification.type === 'project_join_request') &&
                      notification.invitationStatus === 'pending' && (
                      <div className="notification-actions">
                        <button type="button" onClick={() => respondToInvite(notification._id, 'accept')}>
                          {notification.type === 'project_join_request' ? 'Approve' : 'Accept'}
                        </button>
                        <button type="button" onClick={() => respondToInvite(notification._id, 'reject')}>
                          {notification.type === 'project_join_request' ? 'Decline' : 'Reject'}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="navbar-user">
          <div className="user-avatar">
            {user?.avatar?.url ? (
              <img src={user.avatar.url} alt={user.username} />
            ) : (
              <span>{getInitial()}</span>
            )}
          </div>
          <div className="user-info">
            <span className="user-name">{displayName}</span>
            <span className="user-email">{user?.email}</span>
          </div>
        </div>

        <button className="navbar-btn logout-btn" onClick={handleLogout} title="Logout" aria-label="Log out">
          <LogOut size={20} />
        </button>
      </div>
    </nav>
  )
}

export default Navbar
