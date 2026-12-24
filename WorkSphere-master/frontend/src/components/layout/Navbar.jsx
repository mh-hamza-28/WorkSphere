import { Bell, CheckSquare, Maximize2, Menu, Minimize2, Palette, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import UserAvatar from '../common/UserAvatar.jsx'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { useNotifications } from '../../hooks/useNotifications.js'
import toast from 'react-hot-toast'
import BrandLogo from '../common/BrandLogo.jsx'
import './Navbar.css'

const themes = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const Navbar = ({ onMenuToggle, theme, onThemeChange }) => {
  const { user, isAuthenticated } = useAuth()
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelExpanded, setPanelExpanded] = useState(false)
  const { notifications, unreadCount, loading, markRead, markAllRead, respondToInvite } = useNotifications(isAuthenticated)
  const navigate = useNavigate()

  useEffect(() => {
    if (!panelOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setPanelOpen(false)
        setPanelExpanded(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [panelOpen])

  const displayName = user?.fullname || user?.fullName || user?.username

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      try {
        await markRead(notification._id)
      } catch (error) {
        console.error('Failed to mark notification as read:', error)
        toast.error(error.response?.data?.message || 'Could not mark notification as read')
      }
    }
    if (notification.type === 'task_deadline_reminder' && notification.project?._id) {
      const query = new URLSearchParams({ project: notification.project._id })
      if (notification.task?._id) query.set('task', notification.task._id)
      setPanelOpen(false)
      setPanelExpanded(false)
      navigate(`/tasks?${query.toString()}`)
    }
  }

  const toggleNotificationPanel = () => {
    if (panelOpen) {
      setPanelExpanded(false)
      setPanelOpen(false)
      return
    }
    markAllRead()
    setPanelOpen(true)
  }

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <button className="menu-toggle" onClick={onMenuToggle} aria-label="Open navigation menu">
          <Menu size={24} />
        </button>
        <div className="navbar-brand" onClick={() => navigate('/dashboard')} style={{ cursor: 'pointer' }}>
          <div className="navbar-logo">
            <BrandLogo className="navbar-logo-image" />
          </div>
          <div className="navbar-brand-copy">
            <span className="navbar-title">WorkSphere</span>
            <span className="navbar-tagline">Connect. Collaborate. Innovate.</span>
          </div>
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
            onClick={toggleNotificationPanel}
            title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            aria-expanded={panelOpen}
            aria-controls="notification-panel"
          >
            <Bell size={20} />
          </button>

          {panelOpen && (
            <section
              className={`notification-panel ${panelExpanded ? 'expanded' : ''}`}
              id="notification-panel"
              aria-label="Notifications"
            >
              <div className="notification-header">
                <div className="notification-heading">
                  <span className="notification-heading-icon"><Bell size={17} aria-hidden="true" /></span>
                  <span>Notifications</span>
                </div>
                {unreadCount > 0 && <span className="notification-count">{unreadCount} new</span>}
                <div className="notification-panel-actions">
                  <button
                    type="button"
                    onClick={() => setPanelExpanded((expanded) => !expanded)}
                    aria-label={panelExpanded ? 'Restore notification panel size' : 'Expand notification panel'}
                    title={panelExpanded ? 'Restore size' : 'Expand'}
                  >
                    {panelExpanded
                      ? <Minimize2 size={16} aria-hidden="true" />
                      : <Maximize2 size={16} aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPanelOpen(false)
                      setPanelExpanded(false)
                    }}
                    aria-label="Close notifications"
                    title="Close"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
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
                    className={`notification-item ${notification.read ? '' : 'unread'} ${notification.type ? `notification-type-${notification.type.replace(/_/g, '-')}` : ''}`}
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
                    {notification.type === 'task_deadline_reminder' && (
                      <button
                        type="button"
                        className="notification-open-task"
                        onClick={() => handleNotificationClick(notification)}
                      >
                        <CheckSquare size={14} aria-hidden="true" /> Open task board
                      </button>
                    )}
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

        <button
          type="button"
          className="navbar-user"
          onClick={() => navigate('/profile')}
          aria-label="Open profile"
          title="Open profile"
        >
          <UserAvatar user={user} className="user-avatar" />
          <div className="user-info">
            <span className="user-name">{displayName}</span>
            <span className="user-email">{user?.email}</span>
          </div>
        </button>
      </div>
    </nav>
  )
}

export default Navbar
