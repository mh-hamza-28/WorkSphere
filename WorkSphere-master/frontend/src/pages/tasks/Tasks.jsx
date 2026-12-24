import { useState, useEffect } from 'react'
import { Plus, Search, Filter, CheckSquare, FolderKanban } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useProjects } from '../../hooks/useProjects.js'
import { useTasks } from '../../hooks/useTasks.js'
import { useAuth } from '../../context/AuthContext.jsx'
import projectService from '../../services/projectService.js'
import TaskCard from '../../components/tasks/TaskCard.jsx'
import Modal from '../../components/common/Modal.jsx'
import Loader from '../../components/common/Loader.jsx'
import toast from 'react-hot-toast'
import './Tasks.css'

const toDateTimeInputValue = (value) => {
  if (!value) return ''
  const date = new Date(value)
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return offsetDate.toISOString().slice(0, 16)
}

const getTaskErrorMessage = (error, fallback) => {
  const errors = error.response?.data?.errors
  const details = Array.isArray(errors)
    ? errors.map((item) => Object.values(item).join(': ')).filter(Boolean).join('; ')
    : ''
  return details || error.response?.data?.message || fallback
}

const Tasks = () => {
  const { projects } = useProjects()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [selectedProject, setSelectedProject] = useState(searchParams.get('project') || '')
  const [currentMembers, setCurrentMembers] = useState([])
  const {
    tasks,
    loading,
    createTask,
    updateTask,
    deleteTask,
    assignTask,
    changeTaskStatus,
    submitTaskForReview,
    reviewTask,
  } = useTasks(selectedProject)
  
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => {
    const requestedStatus = searchParams.get('status')
    return ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'].includes(requestedStatus)
      ? requestedStatus
      : 'all'
  })
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditTaskModalOpen] = useState(false)
  const [isSubmitReviewModalOpen, setIsSubmitReviewModalOpen] = useState(false)
  const [isRequestChangesModalOpen, setIsRequestChangesModalOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submissionDescription, setSubmissionDescription] = useState('')
  const [changeRequestFeedback, setChangeRequestFeedback] = useState('')
  
  const [taskForm, setTaskForm] = useState({ 
    title: '', 
    description: '', 
    assignedTo: '', 
    status: 'TODO',
    deadline: ''
  })

  useEffect(() => {
    if (projects.length === 0) return
    const projectIds = projects.map((project) => project.project?._id || project._id)
    const requestedProject = searchParams.get('project')
    if (requestedProject && projectIds.includes(requestedProject)) {
      if (selectedProject !== requestedProject) setSelectedProject(requestedProject)
      return
    }
    if (!projectIds.includes(selectedProject)) setSelectedProject(projectIds[0])
  }, [projects, selectedProject, searchParams])

  const selectedProjectRecord = projects.find((project) => {
    const projectData = project.project || project
    return projectData._id === selectedProject
  })
  const isAdmin = selectedProjectRecord?.role === 'admin'

  useEffect(() => {
    const fetchMembers = async () => {
      if (!selectedProject) {
        setCurrentMembers([])
        return
      }
      const members = await projectService.getProjectMembers(selectedProject)
      setCurrentMembers(members || [])
    }

    fetchMembers().catch(() => setCurrentMembers([]))
    window.addEventListener('projects:changed', fetchMembers)
    return () => window.removeEventListener('projects:changed', fetchMembers)
  }, [selectedProject])

  const filteredTasks = tasks.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         task.description?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || task.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const handleCreateTask = async (e) => {
    e.preventDefault()
    if (!selectedProject) return
    
    setSubmitting(true)
    try {
      await createTask(taskForm)
      setIsCreateModalOpen(false)
      setTaskForm({ title: '', description: '', assignedTo: '', status: 'TODO', deadline: '' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditTask = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await updateTask(selectedTask._id, taskForm)
      setIsEditTaskModalOpen(false)
      setSelectedTask(null)
      setTaskForm({ title: '', description: '', assignedTo: '', status: 'TODO', deadline: '' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteTask = async (taskId) => {
    if (window.confirm('Are you sure you want to delete this task?')) {
      await deleteTask(taskId)
    }
  }

  const openSubmitReviewModal = (task) => {
    setSelectedTask(task)
    setSubmissionDescription(task.description || '')
    setIsSubmitReviewModalOpen(true)
  }

  const handleSubmitTaskForReview = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    try {
      await submitTaskForReview(selectedTask._id, submissionDescription)
      setIsSubmitReviewModalOpen(false)
      setSelectedTask(null)
      setSubmissionDescription('')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not submit this task for review')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReviewTask = async (taskId, action) => {
    if (action === 'request_changes') {
      const task = tasks.find((item) => item._id === taskId)
      if (!task) return
      setSelectedTask(task)
      setChangeRequestFeedback('')
      setIsRequestChangesModalOpen(true)
      return
    }

    try {
      await reviewTask(taskId, action)
    } catch (error) {
      toast.error(getTaskErrorMessage(error, 'Could not review this task'))
    }
  }

  const handleRequestChanges = async (event) => {
    event.preventDefault()
    const feedback = changeRequestFeedback.trim()
    if (!selectedTask || !feedback) return
    if (!window.confirm(`Send this requested feedback for "${selectedTask.title}"?`)) return

    setSubmitting(true)
    try {
      await reviewTask(selectedTask._id, 'request_changes', feedback)
      setIsRequestChangesModalOpen(false)
      setSelectedTask(null)
      setChangeRequestFeedback('')
    } catch (error) {
      toast.error(getTaskErrorMessage(error, 'Could not send the change request'))
    } finally {
      setSubmitting(false)
    }
  }

  const openEditTaskModal = (task) => {
    setSelectedTask(task)
    setTaskForm({
      title: task.title,
      description: task.description || '',
      assignedTo: task.assignedTo?._id || '',
      status: task.status,
      deadline: toDateTimeInputValue(task.deadline)
    })
    setIsEditTaskModalOpen(true)
  }

  const todoCount = tasks.filter(t => t.status === 'TODO').length
  const inProgressCount = tasks.filter(t => t.status === 'IN_PROGRESS').length
  const doneCount = tasks.filter(t => t.status === 'DONE').length
  const pendingApprovalCount = tasks.filter(t => t.status === 'PENDING_APPROVAL').length

  return (
    <div className="tasks-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">Manage and track all your tasks</p>
        </div>
        {isAdmin && (
          <button
            className="btn btn-primary"
            onClick={() => setIsCreateModalOpen(true)}
            disabled={!selectedProject}
          >
            <Plus size={18} /> New Task
          </button>
        )}
      </div>

      <div className="tasks-toolbar">
        <div className="project-selector">
          <label className="form-label">Select Project</label>
          <select
            className="form-select"
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
          >
            {projects.map((project) => {
              const projectData = project.project || project
              return (
                <option key={projectData._id} value={projectData._id}>
                  {projectData.name}
                </option>
              )
            })}
          </select>
        </div>

        <div className="filters">
          <div className="search-wrapper">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search tasks..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="filter-wrapper">
            <Filter size={18} className="filter-icon" />
            <select
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PENDING_APPROVAL">Pending approval</option>
              <option value="DONE">Done</option>
            </select>
          </div>
        </div>
      </div>

      <div className={`tasks-workspace ${selectedProject ? '' : 'without-overview'}`}>
        {selectedProject && (
          <aside className="tasks-quick-dashboard" aria-label="Task status overview">
            <div className="tasks-quick-dashboard-header">
              <h2>Overview</h2>
              <span>{tasks.length} total</span>
            </div>
            <div className="tasks-overview-list">
              {[
                { value: 'all', label: 'All tasks', count: tasks.length, tone: 'all' },
                { value: 'TODO', label: 'To do', count: todoCount, tone: 'todo' },
                { value: 'IN_PROGRESS', label: 'In progress', count: inProgressCount, tone: 'progress' },
                { value: 'PENDING_APPROVAL', label: 'Needs review', count: pendingApprovalCount, tone: 'pending' },
                { value: 'DONE', label: 'Completed', count: doneCount, tone: 'done' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={`tasks-overview-item ${statusFilter === item.value ? 'active' : ''}`}
                  onClick={() => setStatusFilter(item.value)}
                  aria-pressed={statusFilter === item.value}
                >
                  <span className={`tasks-overview-line ${item.tone}`} />
                  <span className="tasks-overview-label">{item.label}</span>
                  <strong>{item.count}</strong>
                </button>
              ))}
            </div>
          </aside>
        )}

        <div className="tasks-content">
          {loading ? (
            <div className="loading-state">
              <Loader />
            </div>
          ) : !selectedProject ? (
            <div className="empty-state card">
              <FolderKanban size={64} className="empty-state-icon" />
              <h3 className="empty-state-title">No project selected</h3>
              <p className="empty-state-text">Please select a project to view tasks</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-state card">
              <CheckSquare size={64} className="empty-state-icon" />
              <h3 className="empty-state-title">
                {searchTerm || statusFilter !== 'all' ? 'No tasks found' : 'No tasks yet'}
              </h3>
              <p className="empty-state-text">
                {searchTerm || statusFilter !== 'all'
                  ? 'Try adjusting your filters'
                  : 'Create your first task to get started'}
              </p>
              {isAdmin && !searchTerm && statusFilter === 'all' && (
                <button className="btn btn-primary" onClick={() => setIsCreateModalOpen(true)}>
                  <Plus size={18} /> Create Task
                </button>
              )}
            </div>
          ) : (
            <div className="tasks-grid">
              {filteredTasks.map((task) => (
                <TaskCard
                  key={task._id}
                  task={task}
                  projectName={selectedProjectRecord?.project?.name || selectedProjectRecord?.name}
                  projectMembers={currentMembers}
                  isAdmin={isAdmin}
                  currentUserId={user?._id}
                  onEdit={openEditTaskModal}
                  onDelete={handleDeleteTask}
                  onStatusChange={changeTaskStatus}
                  onAssign={assignTask}
                  onSubmitForReview={openSubmitReviewModal}
                  onReview={handleReviewTask}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={isSubmitReviewModalOpen}
        onClose={() => {
          setIsSubmitReviewModalOpen(false)
          setSelectedTask(null)
        }}
        title="Submit task for review"
      >
        <form onSubmit={handleSubmitTaskForReview} className="task-form">
          <p>
            Submit a description of the completed work for an administrator to review. Approval
            marks the task as done.
          </p>
          <div className="form-group">
            <label className="form-label">Work description *</label>
            <textarea
              className="form-textarea"
              value={submissionDescription}
              onChange={(event) => setSubmissionDescription(event.target.value)}
              placeholder="Describe the work completed"
              rows={5}
              required
              maxLength={2000}
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsSubmitReviewModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !submissionDescription.trim()}>
              {submitting ? <Loader size="sm" /> : 'Submit for review'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isRequestChangesModalOpen}
        onClose={() => {
          setIsRequestChangesModalOpen(false)
          setSelectedTask(null)
          setChangeRequestFeedback('')
        }}
        title="Request task changes"
      >
        <form onSubmit={handleRequestChanges} className="task-form">
          <p>Describe what the assigned member needs to change. The latest feedback will appear on their task card.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="task-change-feedback-page">Requested changes *</label>
            <textarea
              id="task-change-feedback-page"
              className="form-textarea"
              value={changeRequestFeedback}
              onChange={(event) => setChangeRequestFeedback(event.target.value)}
              placeholder="Explain the changes required"
              rows={5}
              maxLength={2000}
              required
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => {
              setIsRequestChangesModalOpen(false)
              setSelectedTask(null)
              setChangeRequestFeedback('')
            }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !changeRequestFeedback.trim()}>
              {submitting ? <Loader size="sm" /> : 'Review and send'}
            </button>
          </div>
        </form>
      </Modal>

      {isAdmin && <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Task"
      >
        <form onSubmit={handleCreateTask} className="task-form">
          <div className="form-group">
            <label className="form-label">Task Title *</label>
            <input
              type="text"
              className="form-input"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Enter task title"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              placeholder="Enter task description"
              rows={3}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Assign To</label>
            <select
              className="form-select"
              value={taskForm.assignedTo}
              onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
            >
              <option value="">Unassigned</option>
              {currentMembers.map((member) => (
                <option key={member.user?._id} value={member.user?._id}>
                  {member.user?.fullname || member.user?.fullName || member.user?.username} ({member.user?.email})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select
              className="form-select"
              value={taskForm.status}
              onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
            >
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Deadline</label>
            <input
              type="datetime-local"
              className="form-input"
              value={taskForm.deadline}
              onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })}
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>}

      {isAdmin && <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditTaskModalOpen(false)}
        title="Edit Task"
      >
        <form onSubmit={handleEditTask} className="task-form">
          <div className="form-group">
            <label className="form-label">Task Title *</label>
            <input
              type="text"
              className="form-input"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Enter task title"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              placeholder="Enter task description"
              rows={3}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Assign To</label>
            <select
              className="form-select"
              value={taskForm.assignedTo}
              onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
            >
              <option value="">Unassigned</option>
              {currentMembers.map((member) => (
                <option key={member.user?._id} value={member.user?._id}>
                  {member.user?.fullname || member.user?.fullName || member.user?.username}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select
              className="form-select"
              value={taskForm.status}
              onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
            >
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              {selectedTask?.status === 'DONE' && <option value="DONE">Done</option>}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Deadline</label>
            <input
              type="datetime-local"
              className="form-input"
              value={taskForm.deadline}
              onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })}
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsEditTaskModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>}
    </div>
  )
}

export default Tasks
