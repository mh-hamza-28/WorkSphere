import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { 
  FolderKanban, 
  CheckSquare, 
  Plus, 
  Link2,
  ArrowRight,
  Clock,
  CheckCircle2,
  Circle,
  ClipboardCheck,
} from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import ProjectCard from '../components/projects/ProjectCard.jsx'
import Loader from '../components/common/Loader.jsx'
import taskService from '../services/taskService.js'
import toast from 'react-hot-toast'
import './Dashboard.css'

const Dashboard = () => {
  const navigate = useNavigate()
  const { projects, loading } = useProjects()
  const [taskStats, setTaskStats] = useState(null)
  const [taskStatsLoading, setTaskStatsLoading] = useState(true)
  const [taskStatsError, setTaskStatsError] = useState('')

  useEffect(() => {
    if (loading) return undefined

    let active = true
    const loadTaskStats = async () => {
      setTaskStatsLoading(true)
      setTaskStatsError('')
      try {
        const taskLists = await Promise.all(projects.map((project) => {
          const projectId = project.project?._id || project._id
          return taskService.getTasksByProject(projectId)
        }))
        if (!active) return
        const allTasks = taskLists.flat()
        setTaskStats({
          total: allTasks.length,
          todo: allTasks.filter((task) => task.status === 'TODO').length,
          inProgress: allTasks.filter((task) => task.status === 'IN_PROGRESS').length,
          needsReview: allTasks.filter((task) => task.status === 'PENDING_APPROVAL').length,
          completed: allTasks.filter((task) => task.status === 'DONE').length,
        })
      } catch (error) {
        if (!active) return
        setTaskStatsError(error.response?.data?.message || 'Could not load task statistics.')
        toast.error(error.response?.data?.message || 'Could not load task statistics.')
      } finally {
        if (active) setTaskStatsLoading(false)
      }
    }

    loadTaskStats()
    window.addEventListener('tasks:changed', loadTaskStats)
    window.addEventListener('projects:changed', loadTaskStats)
    return () => {
      active = false
      window.removeEventListener('tasks:changed', loadTaskStats)
      window.removeEventListener('projects:changed', loadTaskStats)
    }
  }, [projects, loading])

  const recentProjects = projects.slice(0, 3)
  const completionRate = taskStats?.total
    ? Math.round((taskStats.completed / taskStats.total) * 100)
    : 0
  const taskStatValue = (value) => taskStatsLoading ? '…' : taskStatsError ? '—' : value

  return (
    <div className="dashboard-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Welcome back! Here's what's happening with your projects.</p>
        </div>
        <div className="page-header-actions">
          <Link to="/projects" state={{ openJoinModal: true }} className="btn btn-secondary">
            <Link2 size={18} /> Join with link
          </Link>
          <Link to="/projects" className="btn btn-primary">
            <Plus size={18} /> New Project
          </Link>
        </div>
      </div>

      <section className="dashboard-task-overview" aria-labelledby="task-overview-heading">
        <div className="dashboard-task-overview-heading">
          <div>
            <h2 id="task-overview-heading" className="section-title">Task Overview</h2>
            <p>{taskStatsError || 'A live summary of tasks across your projects.'}</p>
          </div>
          <Link to="/tasks" className="section-link">View tasks <ArrowRight size={16} /></Link>
        </div>
        <div className="stats-grid">
        <Link to="/projects" className="stat-card stat-card-link stat-card-projects">
          <div className="stat-icon projects">
            <FolderKanban size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{loading ? '…' : projects.length}</span>
            <span className="stat-label">Total Projects</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>

        <Link to="/tasks" className="stat-card stat-card-link stat-card-tasks">
          <div className="stat-icon tasks">
            <CheckSquare size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{taskStatValue(taskStats?.total ?? 0)}</span>
            <span className="stat-label">Total Tasks</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>

        <Link to="/tasks?status=TODO" className="stat-card stat-card-link stat-card-todo">
          <div className="stat-icon todo">
            <Circle size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{taskStatValue(taskStats?.todo ?? 0)}</span>
            <span className="stat-label">To Do</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>

        <Link to="/tasks?status=IN_PROGRESS" className="stat-card stat-card-link stat-card-in-progress">
          <div className="stat-icon inprogress">
            <Clock size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{taskStatValue(taskStats?.inProgress ?? 0)}</span>
            <span className="stat-label">In Progress</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>
        <Link to="/tasks?status=PENDING_APPROVAL" className="stat-card stat-card-link stat-card-review">
          <div className="stat-icon review">
            <ClipboardCheck size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{taskStatValue(taskStats?.needsReview ?? 0)}</span>
            <span className="stat-label">Need Reviews</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>
        <Link to="/tasks?status=DONE" className="stat-card stat-card-link stat-card-completed">
          <div className="stat-icon completed">
            <CheckCircle2 size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{taskStatValue(taskStats?.completed ?? 0)}</span>
            <span className="stat-label">Completed</span>
          </div>
          <ArrowRight className="stat-card-arrow" size={17} />
        </Link>
      </div>
      </section>

      <div className="dashboard-progress">
        <div className="dashboard-progress-heading">
          <div>
            <h2 className="section-title">Task completion</h2>
            <p>{taskStatsLoading ? 'Loading task totals…' : taskStatsError ? taskStatsError : `${taskStats.completed} of ${taskStats.total} tasks completed`}</p>
          </div>
          <Link to="/tasks?status=DONE" className="section-link">
            View completed <ArrowRight size={16} />
          </Link>
        </div>
        <div
          className="dashboard-progress-track"
          role="progressbar"
          aria-label="Task completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionRate}
        >
          <span style={{ width: `${completionRate}%` }} />
        </div>
      </div>

      <div className="dashboard-sections">
        <div className="dashboard-section">
          <div className="section-header">
            <h2 className="section-title">Recent Projects</h2>
            <Link to="/projects" className="section-link">
              View all <ArrowRight size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="loading-state">
              <Loader />
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="empty-state card">
              <FolderKanban size={48} className="empty-state-icon" />
              <h3 className="empty-state-title">No projects yet</h3>
              <p className="empty-state-text">Create your first project to get started</p>
              <Link to="/projects" className="btn btn-primary">
                <Plus size={18} /> Create Project
              </Link>
            </div>
          ) : (
            <div className="projects-grid grid grid-cols-3">
              {recentProjects.map((project) => (
                <ProjectCard 
                  key={project.project?._id || project._id} 
                  project={project}
                  isAdmin={project.role === 'admin'}
                  isOwner={project.project?.isOwner}
                  onEdit={(projectData) => navigate('/projects', { state: { openEditProject: projectData } })}
                  onDelete={(projectId) => {
                    const match = projects.find((item) => (item.project?._id || item._id) === projectId)
                    if (match) {
                      navigate('/projects', { state: { openDeleteProject: match.project || match } })
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Dashboard
