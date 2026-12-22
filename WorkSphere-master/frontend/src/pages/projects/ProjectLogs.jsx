import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ClipboardList, Bell } from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import projectService from '../../services/projectService.js'
import notificationService from '../../services/notificationService.js'
import Loader from '../../components/common/Loader.jsx'
import toast from 'react-hot-toast'
import './ProjectLogs.css'

const ProjectLogs = () => {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [project, setProject] = useState(null)
  const [logs, setLogs] = useState([])
  const [notifications, setNotifications] = useState([])
  const [activeTab, setActiveTab] = useState('activity')
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadProjectActivity = async () => {
      try {
        const projectData = await projectService.getProjectById(projectId)
        if (projectData.role !== 'admin') {
          setError('Only project administrators can view activity logs.')
          return
        }
        const [projectLogs, userNotifications] = await Promise.all([
          projectService.getProjectLogs(projectId),
          notificationService.getNotifications(),
        ])
        if (!active) return
        setProject(projectData)
        setLogs(projectLogs || [])
        setNotifications((userNotifications || []).filter(
          (notification) => notification.project?._id === projectId,
        ))
      } catch (requestError) {
        if (!active) return
        setError(requestError.response?.data?.message || 'Could not load project activity.')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadProjectActivity()
    return () => { active = false }
  }, [projectId])

  useEffect(() => {
    let active = true
    const refreshNotifications = async () => {
      try {
        const userNotifications = await notificationService.getNotifications()
        if (active) {
          setNotifications((userNotifications || []).filter(
            (notification) => notification.project?._id === projectId,
          ))
        }
      } catch (requestError) {
        if (active) {
          toast.error(requestError.response?.data?.message || 'Could not refresh project notifications')
        }
      }
    }
    window.addEventListener('notifications:changed', refreshNotifications)
    return () => {
      active = false
      window.removeEventListener('notifications:changed', refreshNotifications)
    }
  }, [projectId])

  const actions = useMemo(
    () => [...new Set(logs.map((log) => log.action))].sort(),
    [logs],
  )

  const filteredLogs = useMemo(() => logs.filter((log) => {
    const matchesAction = actionFilter === 'all' || log.action === actionFilter
    const query = search.trim().toLowerCase()
    const matchesSearch = !query ||
      log.details?.toLowerCase().includes(query) ||
      log.actor?.fullname?.toLowerCase().includes(query) ||
      log.actor?.username?.toLowerCase().includes(query) ||
      log.action?.toLowerCase().includes(query)
    return matchesAction && matchesSearch
  }), [logs, actionFilter, search])

  const filteredNotifications = useMemo(() => notifications.filter((notification) => {
    const query = search.trim().toLowerCase()
    return !query ||
      notification.title?.toLowerCase().includes(query) ||
      notification.message?.toLowerCase().includes(query)
  }), [notifications, search])

  const respondToJoinRequest = async (notificationId, action) => {
    try {
      await notificationService.respondToInvite(notificationId, action)
      const refreshed = await notificationService.getNotifications()
      setNotifications((refreshed || []).filter(
        (notification) => notification.project?._id === projectId,
      ))
      window.dispatchEvent(new CustomEvent('notifications:changed'))
      toast.success(action === 'accept' ? 'Join request approved' : 'Join request declined')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not respond to join request')
    }
  }

  const markRead = async (notificationId) => {
    try {
      const updated = await notificationService.markRead(notificationId)
      setNotifications((current) => current.map((item) =>
        item._id === notificationId ? { ...item, ...updated } : item,
      ))
      window.dispatchEvent(new CustomEvent('notifications:changed'))
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not mark notification as read')
    }
  }

  if (loading) return <div className="loading-state"><Loader /></div>

  if (error) {
    return (
      <div className="project-logs-page">
        <button className="back-btn" onClick={() => navigate(`/projects/${projectId}`)}>
          <ArrowLeft size={18} /> Back to project
        </button>
        <div className="card project-logs-error">{error}</div>
      </div>
    )
  }

  return (
    <div className="project-logs-page">
      <button className="back-btn" onClick={() => navigate(`/projects/${projectId}`)}>
        <ArrowLeft size={18} /> Back to project
      </button>
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity & notifications</h1>
          <p className="page-subtitle">{project?.name}</p>
        </div>
      </div>

      <div className="project-logs-toolbar">
        <div className="project-logs-tabs">
          <button
            className={`tab ${activeTab === 'activity' ? 'active' : ''}`}
            onClick={() => setActiveTab('activity')}
          >
            <ClipboardList size={16} /> Activity ({logs.length})
          </button>
          <button
            className={`tab ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('notifications')}
          >
            <Bell size={16} /> Notifications ({notifications.length})
          </button>
        </div>
        <input
          className="form-input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={activeTab === 'activity' ? 'Search activity...' : 'Search notifications...'}
          aria-label="Search project activity"
        />
        {activeTab === 'activity' && (
          <select
            className="form-select"
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            aria-label="Filter activity type"
          >
            <option value="all">All activity types</option>
            {actions.map((action) => <option key={action} value={action}>{action}</option>)}
          </select>
        )}
      </div>

      {activeTab === 'activity' ? (
        <div className="project-log-list">
          {filteredLogs.length === 0 ? (
            <div className="card project-logs-empty">No activity matches your filters.</div>
          ) : filteredLogs.map((log) => (
            <article className="project-log-entry card" key={log._id}>
              <div className="project-log-entry-heading">
                <span className="badge badge-member">{log.action.replaceAll('.', ' ')}</span>
                <time dateTime={log.createdAt} title={format(new Date(log.createdAt), 'PPpp')}>
                  {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                </time>
              </div>
              <p>{log.details}</p>
              <span className="project-log-actor">
                {log.actor?.fullname || log.actor?.username || log.actor?.email || 'A project user'}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <div className="project-log-list">
          {filteredNotifications.length === 0 ? (
            <div className="card project-logs-empty">No project notifications match your search.</div>
          ) : filteredNotifications.map((notification) => (
            <article
              className={`project-log-entry card ${notification.read ? '' : 'unread'}`}
              key={notification._id}
            >
              <div className="project-log-entry-heading">
                <strong>{notification.title}</strong>
                <time dateTime={notification.createdAt}>
                  {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                </time>
              </div>
              <p>{notification.message}</p>
              {!notification.read && (
                <button className="btn btn-ghost btn-sm" onClick={() => markRead(notification._id)}>
                  Mark as read
                </button>
              )}
              {notification.type === 'project_join_request' && notification.invitationStatus === 'pending' && (
                <div className="project-log-actions">
                  <button className="btn btn-primary btn-sm" onClick={() => respondToJoinRequest(notification._id, 'accept')}>
                    Approve
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => respondToJoinRequest(notification._id, 'reject')}>
                    Decline
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProjectLogs
