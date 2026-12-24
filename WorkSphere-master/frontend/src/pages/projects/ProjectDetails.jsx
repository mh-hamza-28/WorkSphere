import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { 
  ArrowLeft, 
  Users, 
  Plus, 
  Trash2,
  ClipboardList,
  Copy,
  CalendarDays,
} from 'lucide-react'
import { useProject } from '../../hooks/useProjects.js'
import { useTasks } from '../../hooks/useTasks.js'
import { useAuth } from '../../context/AuthContext.jsx'
import TaskCard from '../../components/tasks/TaskCard.jsx'
import Modal from '../../components/common/Modal.jsx'
import Loader from '../../components/common/Loader.jsx'
import UserAvatar, {
  getAvatarUserKey,
  getUniqueUserInitials,
} from '../../components/common/UserAvatar.jsx'
import toast from 'react-hot-toast'
import './ProjectDetails.css'

const toDateTimeInputValue = (value) => {
  if (!value) return ''
  const date = new Date(value)
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return offsetDate.toISOString().slice(0, 16)
}

const toDateInputValue = (value) => {
  if (!value) return ''
  const dateOnly = String(value).match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/)
  if (dateOnly) return dateOnly[1]
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

const ProjectDetails = () => {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  
  const { project, members, loading: projectLoading, addMember, removeMember, updateProject } = useProject(projectId)
  const { 
    tasks, 
    loading: tasksLoading, 
    createTask, 
    updateTask, 
    deleteTask, 
    assignTask, 
    changeTaskStatus,
    submitTaskForReview,
    reviewTask,
  } = useTasks(projectId)

  const [activeTab, setActiveTab] = useState('tasks')
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false)
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false)
  const [isEditTaskModalOpen, setIsEditTaskModalOpen] = useState(false)
  const [isSubmitReviewModalOpen, setIsSubmitReviewModalOpen] = useState(false)
  const [isRequestChangesModalOpen, setIsRequestChangesModalOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submissionDescription, setSubmissionDescription] = useState('')
  const [changeRequestFeedback, setChangeRequestFeedback] = useState('')
  const [memberNotFound, setMemberNotFound] = useState(false)
  const [isTimelineEditing, setIsTimelineEditing] = useState(false)
  const [timelineForm, setTimelineForm] = useState({ startDate: '', targetDate: '', readiness: 'NOT_STARTED' })
  
  const [memberForm, setMemberForm] = useState({ email: '', role: 'member' })
  const [taskForm, setTaskForm] = useState({ title: '', description: '', assignedTo: '', status: 'TODO', deadline: '' })

  const loading = projectLoading || tasksLoading
  const isAdmin = project?.role === 'admin'
  const memberAvatarInitials = getUniqueUserInitials(members.map((member) => member.user || {}))
  const projectInviteLink = project?.inviteCode
    ? `${window.location.origin}/projects?join=${encodeURIComponent(project.inviteCode)}`
    : ''

  const copyProjectInviteLink = async () => {
    if (!projectInviteLink) {
      toast.error('A project invitation link is not available.')
      return
    }

    try {
      await navigator.clipboard.writeText(projectInviteLink)
      toast.success('Invitation link copied')
    } catch (error) {
      console.error('Failed to copy the project invitation link:', error)
      toast.error('Could not copy the invitation link')
    }
  }

  const handleAddMember = async (e) => {
    e.preventDefault()
    setMemberNotFound(false)
    setSubmitting(true)
    try {
      await addMember(memberForm.email, memberForm.role)
      setIsAddMemberModalOpen(false)
      setMemberForm({ email: '', role: 'member' })
    } catch (error) {
      if (error.response?.status === 404 && /user does not exist/i.test(error.response?.data?.message || '')) {
        setMemberNotFound(true)
        toast.error('User does not exist in WorkSphere. Send them the project link to join.')
      } else {
        toast.error(error.response?.data?.message || 'Could not add project member')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const openTimelineEditor = () => {
    setTimelineForm({
      startDate: toDateInputValue(project.timeline?.startDate),
      targetDate: toDateInputValue(project.timeline?.targetDate),
      readiness: project.timeline?.readiness || 'NOT_STARTED',
    })
    setIsTimelineEditing(true)
  }

  const handleTimelineUpdate = async (event) => {
    event.preventDefault()
    if (
      timelineForm.startDate &&
      timelineForm.targetDate &&
      timelineForm.targetDate < timelineForm.startDate
    ) {
      toast.error('Target date must be on or after the start date')
      return
    }

    setSubmitting(true)
    try {
      await updateProject({
        timeline: {
          ...timelineForm,
          startDate: timelineForm.startDate || null,
          targetDate: timelineForm.targetDate || null,
        },
      })
      setIsTimelineEditing(false)
    } catch (error) {
      console.error('Failed to update project timeline:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemoveMember = async (member) => {
    const name = member.user?.fullname || member.user?.fullName || member.user?.username || member.user?.email
    if (!window.confirm(`Remove ${name} from this project? Their previous assigned and done tasks will stay linked if they are added again.`)) return
    await removeMember(member.user._id)
  }

  const handleCreateTask = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await createTask(taskForm)
      setIsCreateTaskModalOpen(false)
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

  const handleAssignTask = async (taskId, userId) => {
    await assignTask(taskId, userId)
  }

  const handleChangeTaskStatus = async (taskId, status) => {
    await changeTaskStatus(taskId, status)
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
      setSelectedTask(tasks.find((task) => task._id === taskId) || null)
      setChangeRequestFeedback('')
      setIsRequestChangesModalOpen(true)
      return
    }

    try {
      await reviewTask(taskId, action)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not review this task')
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
      toast.error(error.response?.data?.message || 'Could not send the change request')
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

  if (loading) {
    return (
      <div className="loading-state">
        <Loader fullScreen />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="error-state">
        <h2>Project not found</h2>
        <button className="btn btn-primary" onClick={() => navigate('/projects')}>
          Back to Projects
        </button>
      </div>
    )
  }

  const todoTasks = tasks.filter(t => t.status === 'TODO')
  const inProgressTasks = tasks.filter(t => t.status === 'IN_PROGRESS')
  const pendingApprovalTasks = tasks.filter(t => t.status === 'PENDING_APPROVAL')
  const doneTasks = tasks.filter(t => t.status === 'DONE')

  return (
    <div className="project-details-page">
      <button className="back-btn" onClick={() => navigate('/projects')}>
        <ArrowLeft size={18} /> Back to Projects
      </button>

      <div className="project-header">
        <div className="project-info">
          <div className="project-icon large">
            <span>{project.name?.charAt(0).toUpperCase()}</span>
          </div>
          <div>
            <h1 className="project-name">{project.name}</h1>
            <p className="project-description">{project.description || 'No description'}</p>
          </div>
        </div>
        <div className="project-actions">
          {isAdmin && (
            <>
              <button className="btn btn-secondary" onClick={() => navigate(`/projects/${projectId}/logs`)}>
                <ClipboardList size={18} /> Activity & notifications
              </button>
              <button className="btn btn-secondary" onClick={() => setIsAddMemberModalOpen(true)}>
                <Users size={18} /> Add member
              </button>
            </>
          )}
        </div>
      </div>

      {isAdmin && project.inviteCode && (
        <div className="project-invite-code">
          <div>
            <strong>Project join code</strong>
            <p>Share this code with someone who does not have a WorkSphere account yet.</p>
            <code>{project.inviteCode}</code>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={copyProjectInviteLink}
          >
            <Copy size={16} /> Copy link
          </button>
        </div>
      )}

      <section className="project-timeline">
        <div className="project-timeline-heading">
          <div className="project-timeline-title">
            <CalendarDays size={18} aria-hidden="true" />
            <h2>Project timeline</h2>
          </div>
          {isAdmin && !isTimelineEditing && (
            <button type="button" className="btn btn-secondary" onClick={openTimelineEditor}>
              Edit timeline
            </button>
          )}
        </div>
        {isTimelineEditing ? (
          <form className="project-timeline-form" onSubmit={handleTimelineUpdate}>
            <div className="project-timeline-inputs">
              <div className="form-group">
                <label className="form-label" htmlFor="timeline-start-date">Start date</label>
                <input
                  id="timeline-start-date"
                  type="date"
                  className="form-input"
                  value={timelineForm.startDate}
                  onChange={(event) => setTimelineForm({ ...timelineForm, startDate: event.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="timeline-target-date">Target date</label>
                <input
                  id="timeline-target-date"
                  type="date"
                  className="form-input"
                  min={timelineForm.startDate || undefined}
                  value={timelineForm.targetDate}
                  onChange={(event) => setTimelineForm({ ...timelineForm, targetDate: event.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="timeline-readiness">Readiness</label>
                <select
                  id="timeline-readiness"
                  className="form-input"
                  value={timelineForm.readiness}
                  onChange={(event) => setTimelineForm({ ...timelineForm, readiness: event.target.value })}
                >
                  <option value="NOT_STARTED">Not started</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="READY_FOR_REVIEW">Ready for review</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setIsTimelineEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? <Loader size="sm" /> : 'Save timeline'}
              </button>
            </div>
          </form>
        ) : (
          <div className="project-timeline-summary">
            <div>
              <span>Start date</span>
              <strong>{project.timeline?.startDate || 'Not set'}</strong>
            </div>
            <div>
              <span>Target date</span>
              <strong>{project.timeline?.targetDate || 'Not set'}</strong>
            </div>
            <div>
              <span>Readiness</span>
              <strong>{(project.timeline?.readiness || 'NOT_STARTED').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())}</strong>
            </div>
          </div>
        )}
      </section>

      <div className="tabs">
        <button 
          className={`tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          Tasks ({tasks.length})
        </button>
        <button 
          className={`tab ${activeTab === 'members' ? 'active' : ''}`}
          onClick={() => setActiveTab('members')}
        >
          Members ({members.length})
        </button>
      </div>

      {activeTab === 'tasks' && (
        <div className="tasks-section">
          <div className="tasks-header">
            <h2 className="section-title">Tasks</h2>
            {isAdmin && (
              <button className="btn btn-primary" onClick={() => setIsCreateTaskModalOpen(true)}>
                <Plus size={18} /> Add Task
              </button>
            )}
          </div>

          <div className="kanban-board">
            <div className="kanban-column">
              <div className="kanban-header todo">
                <span className="kanban-dot" />
                <span>To Do</span>
                <span className="kanban-count">{todoTasks.length}</span>
              </div>
              <div className="kanban-tasks">
                {todoTasks.map(task => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    projectName={project.name}
                    projectMembers={members}
                    isAdmin={isAdmin}
                    currentUserId={user?._id}
                    onEdit={openEditTaskModal}
                    onDelete={handleDeleteTask}
                    onStatusChange={handleChangeTaskStatus}
                    onAssign={handleAssignTask}
                    onSubmitForReview={openSubmitReviewModal}
                    onReview={handleReviewTask}
                  />
                ))}
              </div>
            </div>

            <div className="kanban-column">
              <div className="kanban-header inprogress">
                <span className="kanban-dot" />
                <span>In Progress</span>
                <span className="kanban-count">{inProgressTasks.length}</span>
              </div>
              <div className="kanban-tasks">
                {inProgressTasks.map(task => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    projectName={project.name}
                    projectMembers={members}
                    isAdmin={isAdmin}
                    currentUserId={user?._id}
                    onEdit={openEditTaskModal}
                    onDelete={handleDeleteTask}
                    onStatusChange={handleChangeTaskStatus}
                    onAssign={handleAssignTask}
                    onSubmitForReview={openSubmitReviewModal}
                    onReview={handleReviewTask}
                  />
                ))}
              </div>
            </div>

            <div className="kanban-column">
              <div className="kanban-header pending">
                <span className="kanban-dot" />
                <span>Pending approval</span>
                <span className="kanban-count">{pendingApprovalTasks.length}</span>
              </div>
              <div className="kanban-tasks">
                {pendingApprovalTasks.map(task => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    projectName={project.name}
                    projectMembers={members}
                    isAdmin={isAdmin}
                    currentUserId={user?._id}
                    onEdit={openEditTaskModal}
                    onDelete={handleDeleteTask}
                    onStatusChange={handleChangeTaskStatus}
                    onAssign={handleAssignTask}
                    onSubmitForReview={openSubmitReviewModal}
                    onReview={handleReviewTask}
                  />
                ))}
              </div>
            </div>

            <div className="kanban-column">
              <div className="kanban-header done">
                <span className="kanban-dot" />
                <span>Done</span>
                <span className="kanban-count">{doneTasks.length}</span>
              </div>
              <div className="kanban-tasks">
                {doneTasks.map(task => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    projectName={project.name}
                    projectMembers={members}
                    isAdmin={isAdmin}
                    currentUserId={user?._id}
                    onEdit={openEditTaskModal}
                    onDelete={handleDeleteTask}
                    onStatusChange={handleChangeTaskStatus}
                    onAssign={handleAssignTask}
                    onSubmitForReview={openSubmitReviewModal}
                    onReview={handleReviewTask}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div className="members-section">
          <div className="members-header">
            <h2 className="section-title">Project Members</h2>
            {isAdmin && (
              <button className="btn btn-primary" onClick={() => setIsAddMemberModalOpen(true)}>
                <Plus size={18} /> Add Member
              </button>
            )}
          </div>

          <div className="members-list">
            {members.map((member, index) => (
              <div key={member.user?._id || `member-${index}`} className="member-card">
                <UserAvatar
                  user={member.user}
                  className="member-avatar"
                  initials={memberAvatarInitials.get(getAvatarUserKey(member.user, index))}
                />
                <div className="member-info">
                  <span className="member-name">{member.user?.fullname || member.user?.fullName || member.user?.username}</span>
                  <span className="member-email">{member.user?.email}</span>
                </div>
                <span className={`badge badge-${member.role}`}>
                  {member.role}
                </span>
                {isAdmin && member.role !== 'admin' && (
                  <button
                    className="member-remove"
                    onClick={() => handleRemoveMember(member)}
                    aria-label={`Remove ${member.user?.fullname || member.user?.username || 'member'}`}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={isAddMemberModalOpen}
        onClose={() => setIsAddMemberModalOpen(false)}
        title="Add Member"
      >
        <form onSubmit={handleAddMember} className="member-form">
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-input"
              value={memberForm.email}
              onChange={(e) => {
                setMemberForm({ ...memberForm, email: e.target.value })
                setMemberNotFound(false)
              }}
              placeholder="Enter member's email"
              required
            />
          </div>
          {memberNotFound && (
            <div className="member-not-found" role="alert">
              <p>This email is not registered yet. Send them this link and ask them to sign in or create an account, then paste the same link under Projects → Join with link.</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={copyProjectInviteLink}
                disabled={!projectInviteLink}
              >
                <Copy size={16} /> Copy project link
              </button>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Role</label>
            <select
              className="form-select"
              value={memberForm.role}
              onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsAddMemberModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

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
          <p>Describe what the assigned member needs to change. The feedback will be included with their task notification.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="task-change-feedback">Requested changes *</label>
            <textarea
              id="task-change-feedback"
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
            <button type="button" className="btn btn-secondary" onClick={() => setIsRequestChangesModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !changeRequestFeedback.trim()}>
              {submitting ? <Loader size="sm" /> : 'Review and send'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isCreateTaskModalOpen}
        onClose={() => setIsCreateTaskModalOpen(false)}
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
              {members.map((member) => (
                <option key={member.user._id} value={member.user._id}>
                  {member.user.fullname || member.user.fullName || member.user.username} ({member.user.email})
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
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateTaskModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isEditTaskModalOpen}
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
              {members.map((member) => (
                <option key={member.user._id} value={member.user._id}>
                  {member.user.fullname || member.user.fullName || member.user.username}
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
      </Modal>
    </div>
  )
}

export default ProjectDetails
