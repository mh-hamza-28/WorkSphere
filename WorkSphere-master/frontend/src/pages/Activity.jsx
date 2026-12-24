import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, ArrowUpRight } from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import projectService from '../services/projectService.js'
import Loader from '../components/common/Loader.jsx'
import './projects/ProjectLogs.css'

const ActivityPage = () => {
  const navigate = useNavigate()
  const [logs, setLogs] = useState([])
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadActivity = async () => {
      try {
        const activity = await projectService.getMyActivity()
        if (active) setLogs(activity || [])
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Could not load your activity.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadActivity()
    return () => { active = false }
  }, [])

  const actions = useMemo(
    () => [...new Set(logs.map((log) => log.action))].sort(),
    [logs],
  )

  const filteredLogs = useMemo(() => logs.filter((log) => {
    const matchesAction = actionFilter === 'all' || log.action === actionFilter
    const query = search.trim().toLowerCase()
    const matchesSearch = !query ||
      log.details?.toLowerCase().includes(query) ||
      log.project?.name?.toLowerCase().includes(query) ||
      log.action?.toLowerCase().includes(query)
    return matchesAction && matchesSearch
  }), [logs, actionFilter, search])

  if (loading) return <div className="loading-state"><Loader /></div>

  return (
    <div className="project-logs-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity</h1>
          <p className="page-subtitle">A history of your actions across WorkSphere.</p>
        </div>
      </div>

      <div className="project-logs-toolbar">
        <div className="project-logs-tabs">
          <span className="tab active"><Activity size={16} /> Activity ({logs.length})</span>
        </div>
        <input
          className="form-input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search your activity..."
          aria-label="Search your activity"
        />
        <select
          className="form-select"
          value={actionFilter}
          onChange={(event) => setActionFilter(event.target.value)}
          aria-label="Filter activity type"
        >
          <option value="all">All activity types</option>
          {actions.map((action) => <option key={action} value={action}>{action}</option>)}
        </select>
      </div>

      {error ? (
        <div className="card project-logs-error" role="alert">{error}</div>
      ) : (
        <div className="project-log-list">
          {filteredLogs.length === 0 ? (
            <div className="card project-logs-empty">No activity matches your filters.</div>
          ) : filteredLogs.map((log) => (
            <article className="project-log-entry card" key={log._id}>
              <div className="project-log-entry-heading">
                <span className="badge badge-member">{log.action.replace(/\./g, ' ')}</span>
                <time dateTime={log.createdAt} title={format(new Date(log.createdAt), 'PPpp')}>
                  {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                </time>
              </div>
              <p>{log.details}</p>
              <div className="project-log-entry-heading">
                <span className="project-log-actor">{log.project?.name || 'Account activity'}</span>
                {log.project?._id && (
                  <button
                    type="button"
                    className="activity-project-link"
                    onClick={() => navigate(`/projects/${log.project._id}`)}
                  >
                    Open project <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default ActivityPage
